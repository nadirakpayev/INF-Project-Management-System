import { beforeEach, describe, expect, it, vi } from "vitest";

import { createSeedState } from "../src/data/seed";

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
    if (normalized.startsWith("update inf_shared_state")) {
      if (!fakeDb.row) throw new Error("missing fake row");
      fakeDb.row = {
        revision: fakeDb.row.revision + 1,
        schema_version: params?.[1] as number,
        state: JSON.parse(params?.[2] as string),
        updated_at: "2026-07-14T12:00:01.000Z",
      };
      return { rows: [] };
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
  });

  it("locks and migrates the primary v2 JSON row with exactly one revision increment", async () => {
    const legacy = structuredClone(seed()) as unknown as Record<string, unknown>;
    legacy.schemaVersion = 2;
    delete legacy.savedWorkItemViews;
    delete legacy.savedViewFavorites;
    fakeDb.row = {
      revision: 7,
      schema_version: 2,
      state: legacy,
      updated_at: "2026-07-14T11:00:00.000Z",
    };
    const store = new PostgresSharedStateStore({
      connectionString: "postgresql://test:test@localhost/test",
    });

    await store.initialize(seed());

    expect(fakeDb.row).toMatchObject({ revision: 8, schema_version: 3 });
    expect(fakeDb.row?.state).toMatchObject({
      schemaVersion: 3,
      savedWorkItemViews: [],
      savedViewFavorites: [],
    });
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

  it("does not increment the revision when the primary row is already current", async () => {
    fakeDb.row = {
      revision: 11,
      schema_version: 3,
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
      schema_version: 2,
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
