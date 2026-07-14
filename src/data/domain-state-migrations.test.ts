import { describe, expect, it } from "vitest";

import { assertDomainStateIntegrity } from "../domain/invariants";
import { migrateDomainState } from "./domain-state-migrations";
import { createSeedState } from "./seed";

const now = new Date("2026-07-14T09:00:00.000Z");

function legacyV3(): Record<string, unknown> {
  const legacy = structuredClone(createSeedState(now)) as unknown as Record<
    string,
    unknown
  >;
  legacy.schemaVersion = 3;
  delete legacy.resourceBookings;
  delete legacy.resourceAbsences;
  return legacy;
}

describe("domain state migrations", () => {
  it("migrates v3 to v4 deterministically without changing legacy payload", () => {
    const legacy = legacyV3();
    const untouched = structuredClone(legacy);

    const first = migrateDomainState(legacy);
    const second = migrateDomainState(legacy);

    expect(first).toMatchObject({ migrated: true, fromVersion: 3 });
    expect(first.state.schemaVersion).toBe(4);
    expect(first.state.resourceBookings).toEqual(second.state.resourceBookings);
    expect(first.state.resourceAbsences).toEqual([]);
    expect(
      first.state.resourceBookings.find(
        (booking) => booking.workItemId === "work-item-pm-3",
      ),
    ).toMatchObject({
      id: "resource-booking-migrated-work-item-pm-3",
      projectId: "project-pm-system",
      userId: "user-daniyar",
      totalMinutes: 420,
      status: "CONFIRMED",
    });
    expect(
      first.state.resourceBookings.some(
        (booking) => booking.workItemId === "work-item-pm-5",
      ),
    ).toBe(false);
    expect(
      first.state.resourceBookings.some(
        (booking) => booking.workItemId === "work-item-web-1",
      ),
    ).toBe(false);
    expect(
      first.state.resourceBookings.every(
        (booking) => booking.status === "CONFIRMED",
      ),
    ).toBe(true);

    const migratedPayload = structuredClone(first.state) as unknown as Record<
      string,
      unknown
    >;
    const legacyPayload = structuredClone(legacy);
    for (const key of ["schemaVersion", "resourceBookings", "resourceAbsences"]) {
      delete migratedPayload[key];
      delete legacyPayload[key];
    }
    expect(migratedPayload).toEqual(legacyPayload);
    expect(legacy).toEqual(untouched);
    expect(() => assertDomainStateIntegrity(first.state)).not.toThrow();
  });

  it("uses remaining estimate when present and falls back to original estimate", () => {
    const legacy = legacyV3();
    const workItems = legacy.workItems as Array<Record<string, unknown>>;
    const withZeroRemaining = workItems.find(
      (item) => item.id === "work-item-pm-3",
    )!;
    withZeroRemaining.remainingEstimateMinutes = 0;
    withZeroRemaining.originalEstimateMinutes = 600;
    const withFallback = workItems.find(
      (item) => item.id === "work-item-pm-4",
    )!;
    delete withFallback.remainingEstimateMinutes;
    withFallback.originalEstimateMinutes = 240;
    const weekendOnly = workItems.find(
      (item) => item.id === "work-item-pm-2",
    )!;
    weekendOnly.startDate = "2026-07-18";
    weekendOnly.dueDate = "2026-07-19";
    const completedProject = (legacy.projects as Array<Record<string, unknown>>)
      .find((project) => project.id === "project-portal")!;
    completedProject.status = "COMPLETED";

    const result = migrateDomainState(legacy);

    expect(
      result.state.resourceBookings.some(
        (booking) => booking.workItemId === "work-item-pm-3",
      ),
    ).toBe(false);
    expect(
      result.state.resourceBookings.find(
        (booking) => booking.workItemId === "work-item-pm-4",
      )?.totalMinutes,
    ).toBe(240);
    expect(
      result.state.resourceBookings.some(
        (booking) => booking.workItemId === "work-item-pm-2",
      ),
    ).toBe(false);
    expect(
      result.state.resourceBookings.some(
        (booking) => booking.projectId === "project-portal",
      ),
    ).toBe(false);
  });

  it("applies the complete v1 to v2 to v3 to v4 chain", () => {
    const legacy = legacyV3();
    legacy.schemaVersion = 1;
    delete legacy.worklogs;
    delete legacy.activeTimers;
    delete legacy.savedWorkItemViews;
    delete legacy.savedViewFavorites;

    const result = migrateDomainState(legacy);

    expect(result.state).toMatchObject({
      schemaVersion: 4,
      worklogs: [],
      activeTimers: [],
      savedWorkItemViews: [],
      savedViewFavorites: [],
      resourceAbsences: [],
    });
    expect(result.state.resourceBookings.length).toBeGreaterThan(0);
    expect(() => assertDomainStateIntegrity(result.state)).not.toThrow();
  });

  it("is a restart no-op for an already current state", () => {
    const current = createSeedState(now);
    const result = migrateDomainState(current);

    expect(result).toMatchObject({ migrated: false, fromVersion: 4 });
    expect(result.state).toEqual(current);
    expect(result.state).not.toBe(current);
  });

  it("rejects unsupported and malformed versions", () => {
    expect(() => migrateDomainState({ schemaVersion: 5 })).toThrow();
    expect(() => migrateDomainState({ schemaVersion: "3" })).toThrow();
  });
});
