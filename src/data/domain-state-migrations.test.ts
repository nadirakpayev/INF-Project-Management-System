import { describe, expect, it } from "vitest";

import { assertDomainStateIntegrity } from "../domain/invariants";
import { migrateDomainState } from "./domain-state-migrations";
import { createSeedState } from "./seed";

const now = new Date("2026-07-14T09:00:00.000Z");

describe("domain state migrations", () => {
  it("migrates v2 to v3 without losing existing entities", () => {
    const current = createSeedState(now);
    const legacy = structuredClone(current) as unknown as Record<string, unknown>;
    legacy.schemaVersion = 2;
    delete legacy.savedWorkItemViews;
    delete legacy.savedViewFavorites;

    const result = migrateDomainState(legacy);

    expect(result).toMatchObject({ migrated: true, fromVersion: 2 });
    expect(result.state.schemaVersion).toBe(3);
    expect(result.state.projects).toEqual(current.projects);
    expect(result.state.workItems).toEqual(current.workItems);
    expect(result.state.savedWorkItemViews).toEqual([]);
    expect(result.state.savedViewFavorites).toEqual([]);
    const currentPayload = structuredClone(current) as unknown as Record<string, unknown>;
    const migratedPayload = structuredClone(result.state) as unknown as Record<
      string,
      unknown
    >;
    for (const key of ["schemaVersion", "savedWorkItemViews", "savedViewFavorites"]) {
      delete currentPayload[key];
      delete migratedPayload[key];
    }
    expect(migratedPayload).toEqual(currentPayload);
    expect(() => assertDomainStateIntegrity(result.state)).not.toThrow();
    expect(legacy).not.toHaveProperty("savedWorkItemViews");
  });

  it("applies the complete v1 to v2 to v3 chain", () => {
    const legacy = structuredClone(createSeedState(now)) as unknown as Record<
      string,
      unknown
    >;
    legacy.schemaVersion = 1;
    delete legacy.worklogs;
    delete legacy.activeTimers;
    delete legacy.savedWorkItemViews;
    delete legacy.savedViewFavorites;

    const result = migrateDomainState(legacy);

    expect(result.state).toMatchObject({
      schemaVersion: 3,
      worklogs: [],
      activeTimers: [],
      savedWorkItemViews: [],
      savedViewFavorites: [],
    });
    expect(() => assertDomainStateIntegrity(result.state)).not.toThrow();
  });

  it("does not report migration for an already current clone", () => {
    const current = createSeedState(now);
    const result = migrateDomainState(current);

    expect(result).toMatchObject({ migrated: false, fromVersion: 3 });
    expect(result.state).toEqual(current);
    expect(result.state).not.toBe(current);
  });

  it("rejects unsupported and malformed versions", () => {
    expect(() => migrateDomainState({ schemaVersion: 4 })).toThrow(
      /не поддерживается/i,
    );
    expect(() => migrateDomainState({ schemaVersion: "2" })).toThrow(
      /не поддерживается/i,
    );
  });
});
