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
  delete legacy.workItemAttachments;
  delete legacy.workItemChecklists;
  delete legacy.workItemChecklistItems;
  delete legacy.workItemApprovalRequests;
  delete legacy.workItemApprovalResponses;
  delete legacy.projectDecisions;
  delete legacy.clientCompanies;
  delete legacy.projectBudgets;
  delete legacy.budgetServices;
  for (const worklog of legacy.worklogs as Array<Record<string, unknown>>) {
    delete worklog.projectId;
  }
  return legacy;
}

describe("domain state migrations", () => {
  it("migrates v3 through v6 deterministically without changing legacy payload", () => {
    const legacy = legacyV3();
    const untouched = structuredClone(legacy);

    const first = migrateDomainState(legacy);
    const second = migrateDomainState(legacy);

    expect(first).toMatchObject({ migrated: true, fromVersion: 3 });
    expect(first.state.schemaVersion).toBe(6);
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
    for (const key of [
      "schemaVersion",
      "resourceBookings",
      "resourceAbsences",
      "workItemAttachments",
      "workItemChecklists",
      "workItemChecklistItems",
      "workItemApprovalRequests",
      "workItemApprovalResponses",
      "projectDecisions",
      "clientCompanies",
      "projectBudgets",
      "budgetServices",
    ]) {
      delete migratedPayload[key];
      delete legacyPayload[key];
    }
    const migratedWorklogs = migratedPayload.worklogs as Array<Record<string, unknown>>;
    for (const worklog of migratedWorklogs) delete worklog.projectId;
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

  it("migrates v4 through v6 while adding collaboration and finance collections", () => {
    const legacy = structuredClone(createSeedState(now)) as unknown as Record<
      string,
      unknown
    >;
    legacy.schemaVersion = 4;
    for (const key of [
      "workItemAttachments",
      "workItemChecklists",
      "workItemChecklistItems",
      "workItemApprovalRequests",
      "workItemApprovalResponses",
      "projectDecisions",
    ]) {
      delete legacy[key];
    }
    const untouched = structuredClone(legacy);

    const result = migrateDomainState(legacy);

    expect(result).toMatchObject({ migrated: true, fromVersion: 4 });
    expect(result.state).toMatchObject({
      schemaVersion: 6,
      workItemAttachments: [],
      workItemChecklists: [],
      workItemChecklistItems: [],
      workItemApprovalRequests: [],
      workItemApprovalResponses: [],
      projectDecisions: [],
      clientCompanies: [],
      projectBudgets: [],
      budgetServices: [],
    });
    const migratedPayload = structuredClone(result.state) as unknown as Record<
      string,
      unknown
    >;
    for (const key of [
      "schemaVersion",
      "workItemAttachments",
      "workItemChecklists",
      "workItemChecklistItems",
      "workItemApprovalRequests",
      "workItemApprovalResponses",
      "projectDecisions",
    ]) {
      delete migratedPayload[key];
    }
    const legacyPayload = structuredClone(legacy);
    delete legacyPayload.schemaVersion;
    expect(migratedPayload).toEqual(legacyPayload);
    expect(legacy).toEqual(untouched);
    expect(() => assertDomainStateIntegrity(result.state)).not.toThrow();
  });

  it("migrates v5 to v6 with only finance collections and worklog project attribution", () => {
    const legacy = structuredClone(createSeedState(now)) as unknown as Record<
      string,
      unknown
    >;
    legacy.schemaVersion = 5;
    delete legacy.clientCompanies;
    delete legacy.projectBudgets;
    delete legacy.budgetServices;
    for (const worklog of legacy.worklogs as Array<Record<string, unknown>>) {
      delete worklog.projectId;
    }
    const untouched = structuredClone(legacy);

    const result = migrateDomainState(legacy);

    expect(result).toMatchObject({ migrated: true, fromVersion: 5 });
    expect(result.state).toMatchObject({
      schemaVersion: 6,
      clientCompanies: [],
      projectBudgets: [],
      budgetServices: [],
    });
    expect(
      result.state.worklogs.every((worklog) => {
        const item = result.state.workItems.find(
          (candidate) => candidate.id === worklog.workItemId,
        );
        return worklog.projectId === item?.projectId;
      }),
    ).toBe(true);
    expect(
      result.state.worklogs.every(
        (worklog) =>
          worklog.budgetServiceId === undefined &&
          worklog.billingModelSnapshot === undefined &&
          worklog.currencyCodeSnapshot === undefined,
      ),
    ).toBe(true);
    expect(legacy).toEqual(untouched);
    expect(() => assertDomainStateIntegrity(result.state)).not.toThrow();
  });

  it("applies the complete v1 to v2 to v3 to v4 to v5 to v6 chain", () => {
    const legacy = legacyV3();
    legacy.schemaVersion = 1;
    delete legacy.worklogs;
    delete legacy.activeTimers;
    delete legacy.savedWorkItemViews;
    delete legacy.savedViewFavorites;

    const result = migrateDomainState(legacy);

    expect(result.state).toMatchObject({
      schemaVersion: 6,
      worklogs: [],
      activeTimers: [],
      savedWorkItemViews: [],
      savedViewFavorites: [],
      resourceAbsences: [],
      workItemAttachments: [],
      workItemChecklists: [],
      workItemChecklistItems: [],
      workItemApprovalRequests: [],
      workItemApprovalResponses: [],
      projectDecisions: [],
      clientCompanies: [],
      projectBudgets: [],
      budgetServices: [],
    });
    expect(result.state.resourceBookings.length).toBeGreaterThan(0);
    expect(() => assertDomainStateIntegrity(result.state)).not.toThrow();
  });

  it("is a restart no-op for an already current state", () => {
    const current = createSeedState(now);
    const result = migrateDomainState(current);

    expect(result).toMatchObject({ migrated: false, fromVersion: 6 });
    expect(result.state).toEqual(current);
    expect(result.state).not.toBe(current);
  });

  it("rejects unsupported and malformed versions", () => {
    expect(() => migrateDomainState({ schemaVersion: 7 })).toThrow();
    expect(() => migrateDomainState({ schemaVersion: "3" })).toThrow();
  });
});
