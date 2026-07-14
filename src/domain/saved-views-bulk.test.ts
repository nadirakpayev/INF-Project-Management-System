import { describe, expect, it } from "vitest";

import { createSeedState, SEED_IDS } from "../data/seed";
import { applyDomainCommand, type CommandExecutionContext } from "./commands";
import { DomainError } from "./errors";
import { assertDomainStateIntegrity } from "./invariants";
import {
  MAX_SAVED_VIEW_CONDITIONS,
  MAX_SAVED_VIEW_FILTER_VALUE_LENGTH,
} from "./types";

const timestamp = "2026-07-14T12:00:00.000Z";

function context(): CommandExecutionContext {
  let sequence = 0;
  return {
    now: () => timestamp,
    createId: (prefix) => `${prefix}-test-${++sequence}`,
  };
}

function seed() {
  return createSeedState(new Date("2026-07-14T09:00:00.000Z"));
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

describe("BULK_UPDATE_WORK_ITEMS", () => {
  it("atomically updates mixed-project fields and emits one activity per changed item", () => {
    const before = seed();
    const activityCount = before.activityEvents.length;
    const next = applyDomainCommand(
      before,
      {
        type: "BULK_UPDATE_WORK_ITEMS",
        actorId: SEED_IDS.users.alina,
        workItemIds: ["work-item-pm-2", "work-item-portal-2"],
        input: {
          assigneeId: SEED_IDS.users.olga,
          priority: "LOW",
          planningBucket: "BACKLOG",
        },
      },
      context(),
    );

    for (const id of ["work-item-pm-2", "work-item-portal-2"]) {
      expect(next.workItems.find((item) => item.id === id)).toMatchObject({
        assigneeId: SEED_IDS.users.olga,
        priority: "LOW",
        planningBucket: "BACKLOG",
        updatedAt: timestamp,
      });
    }
    expect(next.activityEvents.slice(activityCount)).toEqual([
      expect.objectContaining({ entityId: "work-item-pm-2", metadata: { bulk: true } }),
      expect.objectContaining({ entityId: "work-item-portal-2", metadata: { bulk: true } }),
    ]);
    expect(() => assertDomainStateIntegrity(next)).not.toThrow();
  });

  it("does not emit activity for selected items whose values do not change", () => {
    const before = seed();
    const activityCount = before.activityEvents.length;
    const next = applyDomainCommand(
      before,
      {
        type: "BULK_UPDATE_WORK_ITEMS",
        actorId: SEED_IDS.users.alina,
        workItemIds: ["work-item-pm-2", "work-item-portal-2"],
        input: { priority: "URGENT" },
      },
      context(),
    );

    expect(next.activityEvents).toHaveLength(activityCount + 1);
    expect(next.activityEvents.at(-1)?.entityId).toBe("work-item-portal-2");
  });

  it("rejects the whole batch when one status transition is unavailable", () => {
    const before = seed();
    expectDomainCode(
      () =>
        applyDomainCommand(before, {
          type: "BULK_UPDATE_WORK_ITEMS",
          actorId: SEED_IDS.users.alina,
          workItemIds: ["work-item-pm-3", "work-item-pm-4"],
          input: { statusId: SEED_IDS.statuses.review },
        }),
      "INVALID_TRANSITION",
    );
    expect(
      before.workItems.find((item) => item.id === "work-item-pm-3")?.statusId,
    ).toBe(SEED_IDS.statuses.inProgress);
  });

  it("allows a workflow-valid status change and updates completion consistently", () => {
    const before = seed();
    before.workItems = before.workItems.map((item) =>
      item.id === "work-item-pm-3"
        ? { ...item, watcherIds: [SEED_IDS.users.olga] }
        : item,
    );
    const next = applyDomainCommand(
      before,
      {
        type: "BULK_UPDATE_WORK_ITEMS",
        actorId: SEED_IDS.users.alina,
        workItemIds: ["work-item-pm-3", "work-item-portal-3"],
        input: { statusId: SEED_IDS.statuses.done },
      },
      context(),
    );
    expect(
      next.workItems
        .filter((item) => ["work-item-pm-3", "work-item-portal-3"].includes(item.id))
        .map((item) => item.completedAt),
    ).toEqual([timestamp, timestamp]);
    expect(next.notifications).toContainEqual(
      expect.objectContaining({
        userId: SEED_IDS.users.olga,
        workItemId: "work-item-pm-3",
        kind: "WATCHED_STATUS",
      }),
    );
  });

  it("restricts stage changes to one project and validates the target stage", () => {
    const before = seed();
    expectDomainCode(
      () =>
        applyDomainCommand(before, {
          type: "BULK_UPDATE_WORK_ITEMS",
          actorId: SEED_IDS.users.alina,
          workItemIds: ["work-item-pm-1", "work-item-portal-1"],
          input: { stageId: "stage-pm-context" },
        }),
      "INVALID_STAGE",
    );

    const next = applyDomainCommand(
      before,
      {
        type: "BULK_UPDATE_WORK_ITEMS",
        actorId: SEED_IDS.users.alina,
        workItemIds: ["work-item-pm-1", "work-item-pm-5"],
        input: { stageId: "stage-pm-context" },
      },
      context(),
    );
    expect(
      next.workItems
        .filter((item) => ["work-item-pm-1", "work-item-pm-5"].includes(item.id))
        .map((item) => item.directStageId),
    ).toEqual(["stage-pm-context", "stage-pm-context"]);
  });

  it("rejects duplicates, over 100 ids, and inactive assignees before mutation", () => {
    const before = seed();
    for (const workItemIds of [
      ["work-item-pm-2", "work-item-pm-2"],
      Array.from({ length: 101 }, (_, index) => `item-${index}`),
    ]) {
      expectDomainCode(
        () =>
          applyDomainCommand(before, {
            type: "BULK_UPDATE_WORK_ITEMS",
            actorId: SEED_IDS.users.alina,
            workItemIds,
            input: { priority: "HIGH" },
          }),
        "INVALID_INPUT",
      );
    }
    before.users = before.users.map((user) =>
      user.id === SEED_IDS.users.maria ? { ...user, status: "INACTIVE" } : user,
    );
    expectDomainCode(
      () =>
        applyDomainCommand(before, {
          type: "BULK_UPDATE_WORK_ITEMS",
          actorId: SEED_IDS.users.alina,
          workItemIds: ["work-item-pm-2"],
          input: { assigneeId: SEED_IDS.users.maria },
        }),
      "INVALID_INPUT",
    );
  });
});

describe("saved work-item views", () => {
  const sharedInput = {
    id: "saved-view-shared",
    workspaceId: SEED_IDS.workspace,
    name: "Мои активные задачи",
    visibility: "SHARED" as const,
    location: { type: "WORKSPACE" as const },
    query: {
      match: "ALL" as const,
      conditions: [
        { field: "ASSIGNEE" as const, operator: "IS" as const, value: "CURRENT_USER" },
        { field: "PLANNING_BUCKET" as const, operator: "IS" as const, value: "ACTIVE" },
      ],
    },
    sort: [{ field: "UPDATED_AT" as const, direction: "DESC" as const }],
  };

  it("creates, shares, edits, favorites, and owner-deletes a view", () => {
    const ctx = context();
    let state = applyDomainCommand(
      seed(),
      { type: "CREATE_SAVED_VIEW", actorId: SEED_IDS.users.alina, input: sharedInput },
      ctx,
    );
    expect(state.savedWorkItemViews[0]).toMatchObject({
      id: sharedInput.id,
      ownerId: SEED_IDS.users.alina,
      name: sharedInput.name,
    });

    state = applyDomainCommand(
      state,
      {
        type: "UPDATE_SAVED_VIEW",
        actorId: SEED_IDS.users.daniyar,
        viewId: sharedInput.id,
        input: { name: "Командные активные задачи" },
      },
      ctx,
    );
    state = applyDomainCommand(
      state,
      {
        type: "SET_SAVED_VIEW_FAVORITE",
        actorId: SEED_IDS.users.daniyar,
        viewId: sharedInput.id,
        favorite: true,
      },
      ctx,
    );
    expect(state.savedViewFavorites).toEqual([
      expect.objectContaining({ viewId: sharedInput.id, userId: SEED_IDS.users.daniyar }),
    ]);
    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "DELETE_SAVED_VIEW",
          actorId: SEED_IDS.users.daniyar,
          viewId: sharedInput.id,
        }),
      "FORBIDDEN",
    );

    state = applyDomainCommand(state, {
      type: "DELETE_SAVED_VIEW",
      actorId: SEED_IDS.users.alina,
      viewId: sharedInput.id,
    });
    expect(state.savedWorkItemViews).toEqual([]);
    expect(state.savedViewFavorites).toEqual([]);
  });

  it("keeps personal views owner-only", () => {
    const state = applyDomainCommand(seed(), {
      type: "CREATE_SAVED_VIEW",
      actorId: SEED_IDS.users.alina,
      input: { ...sharedInput, id: "saved-view-personal", visibility: "PERSONAL" },
    });
    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "UPDATE_SAVED_VIEW",
          actorId: SEED_IDS.users.daniyar,
          viewId: "saved-view-personal",
          input: { name: "Чужое изменение" },
        }),
      "FORBIDDEN",
    );
    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "SET_SAVED_VIEW_FAVORITE",
          actorId: SEED_IDS.users.daniyar,
          viewId: "saved-view-personal",
          favorite: true,
        }),
      "FORBIDDEN",
    );
  });

  it("retains saved views and favorites when their users are deactivated", () => {
    let state = applyDomainCommand(seed(), {
      type: "CREATE_SAVED_VIEW",
      actorId: SEED_IDS.users.daniyar,
      input: { ...sharedInput, id: "saved-view-inactive-owner" },
    });
    state = applyDomainCommand(state, {
      type: "SET_SAVED_VIEW_FAVORITE",
      actorId: SEED_IDS.users.maria,
      viewId: "saved-view-inactive-owner",
      favorite: true,
    });
    for (const userId of [SEED_IDS.users.daniyar, SEED_IDS.users.maria]) {
      state = applyDomainCommand(state, {
        type: "SET_USER_STATUS",
        actorId: SEED_IDS.users.alexey,
        workspaceId: SEED_IDS.workspace,
        userId,
        status: "INACTIVE",
      });
    }
    expect(state.savedWorkItemViews).toHaveLength(1);
    expect(state.savedViewFavorites).toHaveLength(1);
    expect(() => assertDomainStateIntegrity(state)).not.toThrow();
  });

  it("rejects a project-scoped view outside its workspace", () => {
    const state = seed();
    state.workspaces.push({
      ...state.workspaces[0],
      id: "other-workspace",
      slug: "other-workspace",
    });
    state.workspaceMembers.push({
      ...state.workspaceMembers[0],
      id: "other-membership",
      workspaceId: "other-workspace",
      userId: SEED_IDS.users.alina,
    });
    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "CREATE_SAVED_VIEW",
          actorId: SEED_IDS.users.alina,
          input: {
            ...sharedInput,
            id: "saved-view-invalid-project",
            workspaceId: "other-workspace",
            location: { type: "PROJECT", projectId: SEED_IDS.projects.pmSystem },
          },
        }),
      "INVALID_INPUT",
    );
  });

  it("reports malformed persisted view payloads as corrupted state", () => {
    const state = applyDomainCommand(seed(), {
      type: "CREATE_SAVED_VIEW",
      actorId: SEED_IDS.users.alina,
      input: sharedInput,
    });
    (state.savedWorkItemViews[0] as unknown as { query: unknown }).query = null;

    expectDomainCode(
      () => assertDomainStateIntegrity(state),
      "CORRUPTED_STATE",
    );
  });

  it("enforces the shared filter-value length limit in domain invariants", () => {
    expectDomainCode(
      () =>
        applyDomainCommand(seed(), {
          type: "CREATE_SAVED_VIEW",
          actorId: SEED_IDS.users.alina,
          input: {
            ...sharedInput,
            id: "saved-view-too-long",
            query: {
              match: "ALL",
              conditions: [
                {
                  field: "LABEL",
                  operator: "CONTAINS",
                  value: "a".repeat(MAX_SAVED_VIEW_FILTER_VALUE_LENGTH + 1),
                },
              ],
            },
          },
        }),
      "INVALID_INPUT",
    );
  });

  it("rejects a saved view configuration that exceeds the reliable URL budget", () => {
    expectDomainCode(
      () =>
        applyDomainCommand(seed(), {
          type: "CREATE_SAVED_VIEW",
          actorId: SEED_IDS.users.alina,
          input: {
            ...sharedInput,
            id: "saved-view-too-complex",
            query: {
              match: "ALL",
              conditions: Array.from(
                { length: MAX_SAVED_VIEW_CONDITIONS },
                (_, index) => ({
                  field: "LABEL" as const,
                  operator: "CONTAINS" as const,
                  value: `${"я".repeat(250)}-${index}`,
                }),
              ),
            },
          },
        }),
      "INVALID_INPUT",
    );
  });
});
