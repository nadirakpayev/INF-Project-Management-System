import { isDeepStrictEqual } from "node:util";

import { Pool, type PoolClient, type PoolConfig } from "pg";

import { assertDomainStateIntegrity } from "../src/domain/invariants";
import type { DomainState } from "../src/domain/types";
import { migrateDomainState } from "../src/data/domain-state-migrations";
import {
  DEFAULT_RECEIPT_MAX_ROWS,
  DEFAULT_RECEIPT_RETENTION_HOURS,
  SharedStateStoreError,
  type SharedStateSnapshot,
  type SharedStateStore,
  type StateMutationRequest,
  type StateMutationResult,
} from "./shared-state-store";

const PRIMARY_STATE_ID = "primary";

interface StateRow {
  revision: string | number;
  schema_version: number;
  state: unknown;
  updated_at: Date | string;
}

interface ReceiptRow {
  request_hash: string;
  result_revision: string | number;
}

export interface PostgresSharedStateStoreOptions {
  connectionString: string;
  maxConnections?: number;
  idleTimeoutMs?: number;
  statementTimeoutMs?: number;
  receiptRetentionHours?: number;
  receiptMaxRows?: number;
  onPoolError?: (error: Error) => void;
}

function cloneState(state: DomainState): DomainState {
  return JSON.parse(JSON.stringify(state)) as DomainState;
}

function parseRevision(value: string | number): number {
  const revision = typeof value === "number" ? value : Number(value);
  if (!Number.isSafeInteger(revision) || revision < 0) {
    throw new SharedStateStoreError(
      "STATE_CORRUPTED",
      "Stored state has an invalid revision.",
    );
  }
  return revision;
}

function parseUpdatedAt(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new SharedStateStoreError(
      "STATE_CORRUPTED",
      "Stored state has an invalid update timestamp.",
    );
  }
  return date.toISOString();
}

function assertStoredState(value: unknown): DomainState {
  try {
    const state = value as DomainState;
    assertDomainStateIntegrity(state);
    return state;
  } catch (cause) {
    throw new SharedStateStoreError(
      "STATE_CORRUPTED",
      "Stored shared domain state failed integrity validation.",
      { cause },
    );
  }
}

function snapshotFromStateRow(row: StateRow): SharedStateSnapshot {
  const state = assertStoredState(row.state);
  if (row.schema_version !== state.schemaVersion) {
    throw new SharedStateStoreError(
      "STATE_CORRUPTED",
      "Stored schema version does not match the shared state payload.",
    );
  }
  return {
    revision: parseRevision(row.revision),
    state: cloneState(state),
    updatedAt: parseUpdatedAt(row.updated_at),
  };
}

export class PostgresSharedStateStore implements SharedStateStore {
  private readonly pool: Pool;
  private readonly statementTimeoutMs: number;
  private readonly receiptRetentionHours: number;
  private readonly receiptMaxRows: number;

  constructor(options: PostgresSharedStateStoreOptions) {
    const poolConfig: PoolConfig = {
      connectionString: options.connectionString,
      max: options.maxConnections ?? 10,
      idleTimeoutMillis: options.idleTimeoutMs ?? 30_000,
      connectionTimeoutMillis: 5_000,
      allowExitOnIdle: false,
    };
    this.pool = new Pool(poolConfig);
    this.statementTimeoutMs = options.statementTimeoutMs ?? 5_000;
    this.receiptRetentionHours =
      options.receiptRetentionHours ?? DEFAULT_RECEIPT_RETENTION_HOURS;
    this.receiptMaxRows = options.receiptMaxRows ?? DEFAULT_RECEIPT_MAX_ROWS;
    if (
      !Number.isSafeInteger(this.receiptRetentionHours) ||
      this.receiptRetentionHours <= 0
    ) {
      throw new Error("receiptRetentionHours must be a positive integer.");
    }
    if (!Number.isSafeInteger(this.receiptMaxRows) || this.receiptMaxRows <= 0) {
      throw new Error("receiptMaxRows must be a positive integer.");
    }
    this.pool.on("error", (error) => options.onPoolError?.(error));
  }

  async initialize(seedState: DomainState): Promise<void> {
    assertDomainStateIntegrity(seedState);
    const client = await this.pool.connect();
    try {
      await client.query("begin");
      await this.setLocalStatementTimeout(client);
      await client.query("select pg_advisory_xact_lock(873421, 1)");
      await client.query(`
        create table if not exists inf_shared_state (
          id text primary key,
          revision bigint not null check (revision >= 0),
          schema_version integer not null check (schema_version > 0),
          state jsonb not null check (jsonb_typeof(state) = 'object'),
          updated_at timestamptz not null default clock_timestamp(),
          constraint inf_shared_state_singleton check (id = 'primary')
        )
      `);
      await client.query(`
        create table if not exists inf_command_receipts (
          request_id text primary key,
          request_hash text not null check (length(request_hash) = 64),
          result_revision bigint not null check (result_revision >= 0),
          created_at timestamptz not null default clock_timestamp()
        )
      `);
      // Release 0.8 initially stored a complete state snapshot per receipt.
      // Dropping those columns is safe: replay now returns the current locked
      // snapshot and the remaining metadata is sufficient to prevent reapply.
      await client.query(`
        alter table inf_command_receipts
          drop column if exists result_state,
          drop column if exists result_updated_at
      `);
      await client.query(`
        create index if not exists inf_command_receipts_created_at_idx
          on inf_command_receipts (created_at, request_id)
      `);
      await this.cleanupReceipts(client);
      await client.query(
        `
          insert into inf_shared_state (
            id,
            revision,
            schema_version,
            state,
            updated_at
          ) values ($1, 0, $2, $3::jsonb, clock_timestamp())
          on conflict (id) do nothing
        `,
        [PRIMARY_STATE_ID, seedState.schemaVersion, JSON.stringify(seedState)],
      );

      const storedResult = await client.query<StateRow>(
        `
          select revision, schema_version, state, updated_at
          from inf_shared_state
          where id = $1
          for update
        `,
        [PRIMARY_STATE_ID],
      );
      const storedRow = storedResult.rows[0];
      if (!storedRow) {
        throw new SharedStateStoreError(
          "STORE_NOT_INITIALIZED",
          "Primary shared state row is missing after initialization.",
        );
      }
      const payloadVersion =
        typeof storedRow.state === "object" &&
        storedRow.state !== null &&
        !Array.isArray(storedRow.state)
          ? (storedRow.state as { schemaVersion?: unknown }).schemaVersion
          : undefined;
      if (storedRow.schema_version !== payloadVersion) {
        throw new SharedStateStoreError(
          "STATE_CORRUPTED",
          "Stored schema version does not match the shared state payload.",
        );
      }
      let migration: ReturnType<typeof migrateDomainState>;
      try {
        migration = migrateDomainState(storedRow.state);
        assertDomainStateIntegrity(migration.state);
      } catch (cause) {
        throw new SharedStateStoreError(
          "STATE_CORRUPTED",
          "Stored shared domain state could not be migrated.",
          { cause },
        );
      }
      if (migration.migrated) {
        await client.query(
          `
            update inf_shared_state
            set
              revision = revision + 1,
              schema_version = $2,
              state = $3::jsonb,
              updated_at = clock_timestamp()
            where id = $1
          `,
          [
            PRIMARY_STATE_ID,
            migration.state.schemaVersion,
            JSON.stringify(migration.state),
          ],
        );
      }
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }

    await this.read();
  }

  async ping(): Promise<void> {
    await this.pool.query("select 1");
  }

  async read(): Promise<SharedStateSnapshot> {
    const result = await this.pool.query<StateRow>(
      `
        select revision, schema_version, state, updated_at
        from inf_shared_state
        where id = $1
      `,
      [PRIMARY_STATE_ID],
    );
    const row = result.rows[0];
    if (!row) {
      throw new SharedStateStoreError(
        "STORE_NOT_INITIALIZED",
        "Primary shared state row is missing.",
      );
    }
    return snapshotFromStateRow(row);
  }

  async applyMutation(
    request: StateMutationRequest,
  ): Promise<StateMutationResult> {
    const client = await this.pool.connect();
    try {
      await client.query("begin");
      await this.setLocalStatementTimeout(client);

      const current = await this.readLocked(client);
      await this.cleanupReceipts(client);
      const receipt = await client.query<ReceiptRow>(
        `
          select
            request_hash,
            result_revision
          from inf_command_receipts
          where request_id = $1
        `,
        [request.requestId],
      );
      const existingReceipt = receipt.rows[0];

      if (existingReceipt) {
        if (existingReceipt.request_hash !== request.requestHash) {
          await client.query("commit");
          return { kind: "request-id-conflict", snapshot: current };
        }
        const resultRevision = parseRevision(existingReceipt.result_revision);
        if (resultRevision > current.revision) {
          throw new SharedStateStoreError(
            "STATE_CORRUPTED",
            "Command receipt points to a future state revision.",
          );
        }
        await client.query("commit");
        return {
          kind: "replayed",
          snapshot: current,
        };
      }

      if (current.revision !== request.expectedRevision) {
        await client.query("commit");
        return { kind: "revision-conflict", snapshot: current };
      }

      const nextState = request.apply(cloneState(current.state));
      assertDomainStateIntegrity(nextState);
      const persistedNextState = cloneState(nextState);
      let nextSnapshot = current;
      if (!isDeepStrictEqual(persistedNextState, current.state)) {
        const updated = await client.query<StateRow>(
          `
            update inf_shared_state
            set
              revision = revision + 1,
              schema_version = $2,
              state = $3::jsonb,
              updated_at = clock_timestamp()
            where id = $1
            returning revision, schema_version, state, updated_at
          `,
          [
            PRIMARY_STATE_ID,
            persistedNextState.schemaVersion,
            JSON.stringify(persistedNextState),
          ],
        );
        const updatedRow = updated.rows[0];
        if (!updatedRow) {
          throw new SharedStateStoreError(
            "STORE_NOT_INITIALIZED",
            "Primary shared state row disappeared during mutation.",
          );
        }
        nextSnapshot = snapshotFromStateRow(updatedRow);
      }

      await client.query(
        `
          insert into inf_command_receipts (
            request_id,
            request_hash,
            result_revision
          ) values ($1, $2, $3)
        `,
        [
          request.requestId,
          request.requestHash,
          nextSnapshot.revision,
        ],
      );
      await this.cleanupReceipts(client);
      await client.query("commit");
      return { kind: "applied", snapshot: nextSnapshot };
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }

  async replace(state: DomainState): Promise<SharedStateSnapshot> {
    assertDomainStateIntegrity(state);
    const client = await this.pool.connect();
    try {
      await client.query("begin");
      await this.setLocalStatementTimeout(client);
      await this.readLocked(client);
      const updated = await client.query<StateRow>(
        `
          update inf_shared_state
          set
            revision = revision + 1,
            schema_version = $2,
            state = $3::jsonb,
            updated_at = clock_timestamp()
          where id = $1
          returning revision, schema_version, state, updated_at
        `,
        [PRIMARY_STATE_ID, state.schemaVersion, JSON.stringify(state)],
      );
      const row = updated.rows[0];
      if (!row) {
        throw new SharedStateStoreError(
          "STORE_NOT_INITIALIZED",
          "Primary shared state row disappeared during replacement.",
        );
      }
      await client.query("commit");
      return snapshotFromStateRow(row);
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  private async readLocked(client: PoolClient): Promise<SharedStateSnapshot> {
    const result = await client.query<StateRow>(
      `
        select revision, schema_version, state, updated_at
        from inf_shared_state
        where id = $1
        for update
      `,
      [PRIMARY_STATE_ID],
    );
    const row = result.rows[0];
    if (!row) {
      throw new SharedStateStoreError(
        "STORE_NOT_INITIALIZED",
        "Primary shared state row is missing.",
      );
    }
    return snapshotFromStateRow(row);
  }

  private async setLocalStatementTimeout(client: PoolClient): Promise<void> {
    await client.query("select set_config('statement_timeout', $1, true)", [
      `${this.statementTimeoutMs}ms`,
    ]);
  }

  private async cleanupReceipts(client: PoolClient): Promise<void> {
    await client.query(
      `
        delete from inf_command_receipts
        where created_at <
          clock_timestamp() - make_interval(hours => $1::integer)
      `,
      [this.receiptRetentionHours],
    );
    await client.query(
      `
        delete from inf_command_receipts
        where request_id in (
          select request_id
          from inf_command_receipts
          order by created_at desc, request_id desc
          offset $1::integer
        )
      `,
      [this.receiptMaxRows],
    );
  }
}
