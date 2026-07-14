import { beforeEach, describe, expect, it, vi } from "vitest";

import { createSeedState, SEED_IDS } from "../src/data/seed";
import { applyDomainCommand } from "../src/domain/commands";
import type { StateMutationRequest } from "./shared-state-store";

interface FakeRow {
  revision: number;
  schema_version: number;
  state: unknown;
  updated_at: string;
}

const fakeDb = vi.hoisted(() => ({
  row: undefined as FakeRow | undefined,
  clientSql: [] as string[],
  poolSql: [] as string[],
  receipts: new Map<
    string,
    { request_hash: string; result_revision: number }
  >(),
}));

vi.mock("pg", () => {
  const normalize = (sql: unknown) => String(sql).replace(/\s+/g, " ").trim();
  const execute = async (sql: unknown, params?: unknown[]) => {
    const normalized = normalize(sql);
    fakeDb.clientSql.push(normalized);
    if (
      normalized.startsWith("select revision, schema_version, state, updated_at") &&
      normalized.endsWith("for update")
    ) {
      return { rows: fakeDb.row ? [structuredClone(fakeDb.row)] : [] };
    }
    if (
      normalized.startsWith(
        "select request_hash, result_revision from inf_command_receipts",
      )
    ) {
      const receipt = fakeDb.receipts.get(params?.[0] as string);
      return { rows: receipt ? [structuredClone(receipt)] : [] };
    }
    if (normalized.startsWith("insert into inf_command_receipts")) {
      fakeDb.receipts.set(params?.[0] as string, {
        request_hash: params?.[1] as string,
        result_revision: params?.[2] as number,
      });
      return { rows: [] };
    }
    if (normalized.startsWith("update inf_shared_state")) {
      if (!fakeDb.row) throw new Error("missing fake row");
      fakeDb.row = {
        revision: fakeDb.row.revision + 1,
        schema_version: params?.[1] as number,
        state: JSON.parse(params?.[2] as string),
        updated_at: "2026-07-14T12:00:01.000Z",
      };
      return {
        rows: normalized.includes("returning")
          ? [structuredClone(fakeDb.row)]
          : [],
      };
    }
    return { rows: [] };
  };

  class Pool {
    on() {}
    async connect() {
      return { query: execute, release() {} };
    }
    async query(sql: unknown) {
      const normalized = normalize(sql);
      fakeDb.poolSql.push(normalized);
      if (normalized.startsWith("select revision, schema_version, state, updated_at")) {
        return { rows: fakeDb.row ? [structuredClone(fakeDb.row)] : [] };
      }
      return { rows: [] };
    }
    async end() {}
  }

  return { Pool };
});

import { PostgresSharedStateStore } from "./postgres-shared-state-store";

const seed = () => createSeedState(new Date("2026-07-14T09:00:00.000Z"));

describe("PostgresSharedStateStore schema migration", () => {
  beforeEach(() => {
    fakeDb.clientSql = [];
    fakeDb.poolSql = [];
    fakeDb.receipts.clear();
  });

  it("stores and replays a no-op receipt without updating the shared row", async () => {
    fakeDb.row = {
      revision: 13,
      schema_version: 6,
      state: seed(),
      updated_at: "2026-07-14T11:00:00.000Z",
    };
    const booking = (fakeDb.row.state as ReturnType<typeof seed>)
      .resourceBookings[0];
    let applyCount = 0;
    const request: StateMutationRequest = {
      requestId: "request-noop-resource-booking",
      requestHash: "a".repeat(64),
      expectedRevision: 13,
      apply: (state) => {
        applyCount += 1;
        return applyDomainCommand(state, {
          type: "UPDATE_RESOURCE_BOOKING",
          actorId: SEED_IDS.users.alina,
          bookingId: booking.id,
          input: { totalMinutes: booking.totalMinutes },
        });
      },
    };
    const store = new PostgresSharedStateStore({
      connectionString: "postgresql://test:test@localhost/test",
    });

    const applied = await store.applyMutation(request);
    const replayed = await store.applyMutation(request);

    expect(applied).toMatchObject({ kind: "applied", snapshot: { revision: 13 } });
    expect(applied.snapshot.updatedAt).toBe("2026-07-14T11:00:00.000Z");
    expect(replayed).toMatchObject({ kind: "replayed", snapshot: { revision: 13 } });
    expect(applyCount).toBe(1);
    expect(fakeDb.receipts.get(request.requestId)).toEqual({
      request_hash: request.requestHash,
      result_revision: 13,
    });
    expect(
      fakeDb.clientSql.filter((sql) => sql.startsWith("update inf_shared_state")),
    ).toHaveLength(0);
    await store.close();
  });

  it("locks and migrates the primary v3 JSON row to the current schema with exactly one revision increment", async () => {
    const legacy = structuredClone(seed()) as unknown as Record<string, unknown>;
    legacy.schemaVersion = 3;
    delete legacy.resourceBookings;
    delete legacy.resourceAbsences;
    fakeDb.row = {
      revision: 7,
      schema_version: 3,
      state: legacy,
      updated_at: "2026-07-14T11:00:00.000Z",
    };
    const store = new PostgresSharedStateStore({
      connectionString: "postgresql://test:test@localhost/test",
    });

    await store.initialize(seed());

    expect(fakeDb.row).toMatchObject({ revision: 8, schema_version: 6 });
    expect(fakeDb.row?.state).toMatchObject({
      schemaVersion: 6,
      resourceAbsences: [],
      workItemAttachments: [],
      projectDecisions: [],
    });
    expect(
      (fakeDb.row?.state as ReturnType<typeof seed>).resourceBookings.find(
        (booking) => booking.workItemId === "work-item-pm-3",
      )?.id,
    ).toBe("resource-booking-migrated-work-item-pm-3");
    expect(
      fakeDb.clientSql.filter((sql) => sql.startsWith("update inf_shared_state")),
    ).toHaveLength(1);
    const lockIndex = fakeDb.clientSql.findIndex((sql) => sql.endsWith("for update"));
    const updateIndex = fakeDb.clientSql.findIndex((sql) =>
      sql.startsWith("update inf_shared_state"),
    );
    expect(lockIndex).toBeGreaterThan(-1);
    expect(updateIndex).toBeGreaterThan(lockIndex);
    await store.close();
  });

  it("migrates the PREPROD v5 row to v6 with one revision and no invented finance values", async () => {
    const legacy = structuredClone(seed()) as unknown as Record<string, unknown>;
    legacy.schemaVersion = 5;
    delete legacy.clientCompanies;
    delete legacy.projectBudgets;
    delete legacy.budgetServices;
    for (const worklog of legacy.worklogs as Array<Record<string, unknown>>) {
      delete worklog.projectId;
    }
    fakeDb.row = {
      revision: 21,
      schema_version: 5,
      state: legacy,
      updated_at: "2026-07-14T11:00:00.000Z",
    };
    const store = new PostgresSharedStateStore({
      connectionString: "postgresql://test:test@localhost/test",
    });

    await store.initialize(seed());

    expect(fakeDb.row).toMatchObject({ revision: 22, schema_version: 6 });
    const migrated = fakeDb.row?.state as ReturnType<typeof seed>;
    expect(migrated.clientCompanies).toEqual([]);
    expect(migrated.projectBudgets).toEqual([]);
    expect(migrated.budgetServices).toEqual([]);
    expect(
      migrated.worklogs.every((worklog) => {
        const item = migrated.workItems.find(
          (candidate) => candidate.id === worklog.workItemId,
        );
        return (
          worklog.projectId === item?.projectId &&
          worklog.budgetServiceId === undefined &&
          worklog.currencyCodeSnapshot === undefined
        );
      }),
    ).toBe(true);
    expect(
      fakeDb.clientSql.filter((sql) => sql.startsWith("update inf_shared_state")),
    ).toHaveLength(1);
    await store.close();
  });

  it("does not increment the revision when the primary row is already current", async () => {
    fakeDb.row = {
      revision: 11,
      schema_version: 6,
      state: seed(),
      updated_at: "2026-07-14T11:00:00.000Z",
    };
    const store = new PostgresSharedStateStore({
      connectionString: "postgresql://test:test@localhost/test",
    });

    await store.initialize(seed());

    expect(fakeDb.row.revision).toBe(11);
    expect(
      fakeDb.clientSql.filter((sql) => sql.startsWith("update inf_shared_state")),
    ).toHaveLength(0);
    await store.close();
  });

  it("rolls back a mismatched column and payload schema version", async () => {
    const current = seed();
    fakeDb.row = {
      revision: 4,
      schema_version: 3,
      state: current,
      updated_at: "2026-07-14T11:00:00.000Z",
    };
    const store = new PostgresSharedStateStore({
      connectionString: "postgresql://test:test@localhost/test",
    });

    await expect(store.initialize(seed())).rejects.toMatchObject({
      code: "STATE_CORRUPTED",
    });
    expect(fakeDb.clientSql.at(-1)).toBe("rollback");
    expect(fakeDb.row.revision).toBe(4);
    await store.close();
  });
});
