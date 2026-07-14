import { isDeepStrictEqual } from "node:util";

import type { DomainState } from "../src/domain/types";

export interface SharedStateSnapshot {
  revision: number;
  state: DomainState;
  updatedAt: string;
}

export interface StateMutationRequest {
  requestId: string;
  requestHash: string;
  expectedRevision: number;
  apply: (state: DomainState) => DomainState;
}

export const DEFAULT_RECEIPT_RETENTION_HOURS = 24 * 7;
export const DEFAULT_RECEIPT_MAX_ROWS = 10_000;

export type StateMutationResult =
  | {
      kind: "applied" | "replayed";
      snapshot: SharedStateSnapshot;
    }
  | {
      kind: "revision-conflict" | "request-id-conflict";
      snapshot: SharedStateSnapshot;
    };

export interface SharedStateStore {
  initialize(seedState: DomainState): Promise<void>;
  ping(): Promise<void>;
  read(): Promise<SharedStateSnapshot>;
  applyMutation(request: StateMutationRequest): Promise<StateMutationResult>;
  replace(state: DomainState): Promise<SharedStateSnapshot>;
  close(): Promise<void>;
}

export type SharedStateStoreErrorCode =
  | "STORE_NOT_INITIALIZED"
  | "STATE_CORRUPTED";

export class SharedStateStoreError extends Error {
  readonly code: SharedStateStoreErrorCode;

  constructor(
    code: SharedStateStoreErrorCode,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "SharedStateStoreError";
    this.code = code;
  }
}

interface MemoryReceipt {
  requestHash: string;
  resultRevision: number;
  createdAtMs: number;
}

export interface InMemorySharedStateStoreOptions {
  receiptRetentionMs?: number;
  receiptMaxRows?: number;
  now?: () => Date;
}

function cloneState(state: DomainState): DomainState {
  return JSON.parse(JSON.stringify(state)) as DomainState;
}

function cloneSnapshot(snapshot: SharedStateSnapshot): SharedStateSnapshot {
  return {
    revision: snapshot.revision,
    state: cloneState(snapshot.state),
    updatedAt: snapshot.updatedAt,
  };
}

/**
 * Deterministic test store with the same mutation/idempotency semantics as the
 * PostgreSQL implementation. It is intentionally not used by production.
 */
export class InMemorySharedStateStore implements SharedStateStore {
  private snapshot?: SharedStateSnapshot;
  private readonly receipts = new Map<string, MemoryReceipt>();
  private readonly receiptRetentionMs: number;
  private readonly receiptMaxRows: number;
  private readonly now: () => Date;
  private queue: Promise<void> = Promise.resolve();

  constructor(
    seedState?: DomainState,
    options: InMemorySharedStateStoreOptions = {},
  ) {
    this.receiptRetentionMs =
      options.receiptRetentionMs ??
      DEFAULT_RECEIPT_RETENTION_HOURS * 60 * 60 * 1_000;
    this.receiptMaxRows = options.receiptMaxRows ?? DEFAULT_RECEIPT_MAX_ROWS;
    this.now = options.now ?? (() => new Date());
    if (!Number.isSafeInteger(this.receiptRetentionMs) || this.receiptRetentionMs <= 0) {
      throw new Error("receiptRetentionMs must be a positive integer.");
    }
    if (!Number.isSafeInteger(this.receiptMaxRows) || this.receiptMaxRows <= 0) {
      throw new Error("receiptMaxRows must be a positive integer.");
    }
    if (seedState) {
      this.snapshot = {
        revision: 0,
        state: cloneState(seedState),
        updatedAt: this.now().toISOString(),
      };
    }
  }

  async initialize(seedState: DomainState): Promise<void> {
    await this.enqueue(() => {
      if (!this.snapshot) {
        this.snapshot = {
          revision: 0,
          state: cloneState(seedState),
          updatedAt: this.now().toISOString(),
        };
      }
    });
  }

  async ping(): Promise<void> {
    await this.queue;
    this.requireSnapshot();
  }

  async read(): Promise<SharedStateSnapshot> {
    await this.queue;
    return cloneSnapshot(this.requireSnapshot());
  }

  applyMutation(request: StateMutationRequest): Promise<StateMutationResult> {
    return this.enqueue(() => {
      const current = this.requireSnapshot();
      const now = this.now();
      this.pruneReceipts(now.getTime());
      const receipt = this.receipts.get(request.requestId);

      if (receipt) {
        if (receipt.requestHash !== request.requestHash) {
          return {
            kind: "request-id-conflict" as const,
            snapshot: cloneSnapshot(current),
          };
        }

        return {
          kind: "replayed" as const,
          snapshot: cloneSnapshot(current),
        };
      }

      if (current.revision !== request.expectedRevision) {
        return {
          kind: "revision-conflict" as const,
          snapshot: cloneSnapshot(current),
        };
      }

      const nextState = request.apply(cloneState(current.state));
      const persistedNextState = cloneState(nextState);
      const stateChanged = !isDeepStrictEqual(persistedNextState, current.state);
      const nextSnapshot: SharedStateSnapshot = stateChanged
        ? {
            revision: current.revision + 1,
            state: persistedNextState,
            updatedAt: now.toISOString(),
          }
        : current;
      if (stateChanged) {
        this.snapshot = nextSnapshot;
      }
      this.receipts.set(request.requestId, {
        requestHash: request.requestHash,
        resultRevision: nextSnapshot.revision,
        createdAtMs: now.getTime(),
      });
      this.pruneReceipts(now.getTime());

      return {
        kind: "applied" as const,
        snapshot: cloneSnapshot(nextSnapshot),
      };
    });
  }

  replace(state: DomainState): Promise<SharedStateSnapshot> {
    return this.enqueue(() => {
      const current = this.requireSnapshot();
      const now = this.now();
      const nextSnapshot: SharedStateSnapshot = {
        revision: current.revision + 1,
        state: cloneState(state),
        updatedAt: now.toISOString(),
      };
      this.snapshot = nextSnapshot;
      return cloneSnapshot(nextSnapshot);
    });
  }

  async close(): Promise<void> {
    await this.queue;
  }

  private requireSnapshot(): SharedStateSnapshot {
    if (!this.snapshot) {
      throw new SharedStateStoreError(
        "STORE_NOT_INITIALIZED",
        "Shared state store has not been initialized.",
      );
    }
    return this.snapshot;
  }

  private pruneReceipts(nowMs: number): void {
    const oldestAllowedMs = nowMs - this.receiptRetentionMs;
    for (const [requestId, receipt] of this.receipts) {
      if (receipt.createdAtMs < oldestAllowedMs) {
        this.receipts.delete(requestId);
      }
    }

    if (this.receipts.size <= this.receiptMaxRows) {
      return;
    }
    const oldest = [...this.receipts.entries()].sort(
      ([leftId, left], [rightId, right]) =>
        left.createdAtMs - right.createdAtMs ||
        left.resultRevision - right.resultRevision ||
        leftId.localeCompare(rightId),
    );
    const deleteCount = this.receipts.size - this.receiptMaxRows;
    for (const [requestId] of oldest.slice(0, deleteCount)) {
      this.receipts.delete(requestId);
    }
  }

  private enqueue<T>(task: () => T | Promise<T>): Promise<T> {
    const result = this.queue.then(task);
    this.queue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }
}
