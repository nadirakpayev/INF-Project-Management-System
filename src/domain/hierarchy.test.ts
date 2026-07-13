import { describe, expect, it } from "vitest";
import { createSeedState, SEED_IDS } from "../data/seed";
import { DomainError } from "./errors";
import {
  getWorkItemAncestors,
  getWorkItemChildren,
  getWorkItemDescendants,
  getWorkItemHierarchyProgress,
  getWorkItemParent,
  getWorkItemPath,
  isWorkItemDescendantOf,
} from "./selectors";
import type { DomainState } from "./types";

function seed(): DomainState {
  return createSeedState(new Date("2026-07-11T09:00:00.000Z"));
}

function ids(items: Array<{ id: string }>): string[] {
  return items.map((item) => item.id);
}

function expectDomainCode(action: () => unknown, code: DomainError["code"]): void {
  try {
    action();
    throw new Error("Expected DomainError");
  } catch (error) {
    expect(error).toBeInstanceOf(DomainError);
    expect((error as DomainError).code).toBe(code);
  }
}

describe("work item hierarchy selectors", () => {
  it("returns the direct parent and children while preserving archive compatibility", () => {
    const state = seed();
    const archivedChild = state.workItems.find(
      (item) => item.id === "work-item-pm-3",
    );
    if (!archivedChild) throw new Error("Seed work item is missing");
    archivedChild.archivedAt = "2026-07-11T10:00:00.000Z";

    expect(getWorkItemParent(state, "work-item-pm-4")?.id).toBe(
      "work-item-pm-3",
    );
    expect(ids(getWorkItemChildren(state, "work-item-pm-1"))).toEqual([
      "work-item-pm-2",
      "work-item-pm-3",
    ]);
    expect(
      ids(
        getWorkItemChildren(state, "work-item-pm-1", {
          includeArchived: false,
        }),
      ),
    ).toEqual(["work-item-pm-2"]);
  });

  it("builds ancestors and an inclusive breadcrumb path from root to selection", () => {
    const state = seed();

    expect(ids(getWorkItemAncestors(state, "work-item-pm-4"))).toEqual([
      "work-item-pm-1",
      "work-item-pm-3",
    ]);
    expect(ids(getWorkItemPath(state, "work-item-pm-4"))).toEqual([
      "work-item-pm-1",
      "work-item-pm-3",
      "work-item-pm-4",
    ]);
    expect(getWorkItemAncestors(state, "work-item-pm-1")).toEqual([]);
  });

  it("returns descendants in stable pre-order and checks strict relationships", () => {
    const state = seed();

    expect(ids(getWorkItemDescendants(state, "work-item-pm-1"))).toEqual([
      "work-item-pm-2",
      "work-item-pm-3",
      "work-item-pm-4",
    ]);
    expect(
      isWorkItemDescendantOf(state, "work-item-pm-4", "work-item-pm-1"),
    ).toBe(true);
    expect(
      isWorkItemDescendantOf(state, "work-item-pm-1", "work-item-pm-4"),
    ).toBe(false);
    expect(
      isWorkItemDescendantOf(state, "work-item-pm-1", "work-item-pm-1"),
    ).toBe(false);
  });

  it("summarizes descendant completion and excludes archived items by default", () => {
    const state = seed();
    const doneStatusId = SEED_IDS.statuses.done;
    const archivedDone = state.workItems.find(
      (item) => item.id === "work-item-pm-2",
    );
    const activeDone = state.workItems.find(
      (item) => item.id === "work-item-pm-4",
    );
    if (!archivedDone || !activeDone) throw new Error("Seed work item is missing");
    archivedDone.statusId = doneStatusId;
    archivedDone.archivedAt = "2026-07-11T10:00:00.000Z";
    activeDone.statusId = doneStatusId;

    expect(getWorkItemHierarchyProgress(state, "work-item-pm-1")).toEqual({
      totalCount: 2,
      completedCount: 1,
      remainingCount: 1,
      percent: 50,
    });
    expect(
      getWorkItemHierarchyProgress(state, "work-item-pm-1", {
        includeArchived: true,
      }),
    ).toEqual({
      totalCount: 3,
      completedCount: 2,
      remainingCount: 1,
      percent: 67,
    });
    expect(getWorkItemHierarchyProgress(state, "work-item-pm-4")).toEqual({
      totalCount: 0,
      completedCount: 0,
      remainingCount: 0,
      percent: 0,
    });
  });

  it("fails deterministically instead of looping on parent cycles", () => {
    const state = seed();
    const root = state.workItems.find((item) => item.id === "work-item-pm-1");
    if (!root) throw new Error("Seed work item is missing");
    root.parentId = "work-item-pm-4";

    expectDomainCode(
      () => getWorkItemAncestors(state, "work-item-pm-4"),
      "PARENT_CYCLE",
    );
    expectDomainCode(
      () => getWorkItemDescendants(state, "work-item-pm-1"),
      "PARENT_CYCLE",
    );
  });

  it("surfaces a missing parent as corrupted hierarchy data", () => {
    const state = seed();
    const child = state.workItems.find((item) => item.id === "work-item-pm-4");
    if (!child) throw new Error("Seed work item is missing");
    child.parentId = "missing-parent";

    expectDomainCode(
      () => getWorkItemAncestors(state, child.id),
      "NOT_FOUND",
    );
  });
});
