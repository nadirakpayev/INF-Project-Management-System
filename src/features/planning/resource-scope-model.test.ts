import { describe, expect, it } from "vitest";

import { createSeedState, SEED_IDS } from "../../data/seed";
import {
  buildScopedResourcePlanningModel,
  type ResourcePlanningScope,
} from "./resource-scope-model";

function stateWithCrossProjectLoad() {
  const state = createSeedState(new Date("2026-07-13T09:00:00.000Z"));
  const pmItem = state.workItems.find(
    (item) => item.projectId === SEED_IDS.projects.pmSystem,
  )!;
  const portalItem = state.workItems.find(
    (item) => item.projectId === SEED_IDS.projects.portal,
  )!;

  Object.assign(pmItem, {
    assigneeId: SEED_IDS.users.daniyar,
    planningBucket: "ACTIVE",
    startDate: "2026-07-13",
    dueDate: "2026-07-17",
    remainingEstimateMinutes: 1_200,
  });
  Object.assign(portalItem, {
    assigneeId: SEED_IDS.users.daniyar,
    planningBucket: "ACTIVE",
    startDate: "2026-07-13",
    dueDate: "2026-07-17",
    remainingEstimateMinutes: 3_000,
  });
  return state;
}

describe("scoped resource planning", () => {
  it("агрегирует людей и задачи нескольких проектов без повторного учета capacity", () => {
    const state = stateWithCrossProjectLoad();
    const model = buildScopedResourcePlanningModel(
      state,
      { kind: "WORKSPACE", workspaceId: SEED_IDS.workspace },
      "2026-07-13",
      1,
    );
    const daniyar = model.rows.find(
      (row) => row.user.id === SEED_IDS.users.daniyar,
    )!;

    expect(new Set(model.rows.map((row) => row.user.id)).size).toBe(
      model.rows.length,
    );
    expect(daniyar.capacityMinutes).toBe(2_400);
    expect(daniyar.projects.map((project) => project.id)).toEqual(
      expect.arrayContaining([
        SEED_IDS.projects.pmSystem,
        SEED_IDS.projects.portal,
      ]),
    );
    expect(daniyar.plannedMinutes).toBeGreaterThan(daniyar.capacityMinutes!);
    expect(model.totals.overloadedPeople).toBeGreaterThan(0);
    expect(
      new Set(
        daniyar.allocations.map((allocation) => allocation.project.id),
      ).size,
    ).toBeGreaterThan(1);
  });

  it("в проекте показывает свои bars, но считает доступность по всему workspace", () => {
    const state = stateWithCrossProjectLoad();
    const scope: ResourcePlanningScope = {
      kind: "PROJECT",
      projectId: SEED_IDS.projects.pmSystem,
    };
    const model = buildScopedResourcePlanningModel(
      state,
      scope,
      "2026-07-13",
      1,
    );
    const daniyar = model.rows.find(
      (row) => row.user.id === SEED_IDS.users.daniyar,
    )!;

    expect(
      daniyar.allocations.every(
        (allocation) => allocation.project.id === SEED_IDS.projects.pmSystem,
      ),
    ).toBe(true);
    expect(daniyar.scopePlannedMinutes).toBeGreaterThan(0);
    expect(daniyar.externalPlannedMinutes).toBeGreaterThan(0);
    expect(daniyar.plannedMinutes).toBe(
      daniyar.scopePlannedMinutes + daniyar.externalPlannedMinutes,
    );
    expect(daniyar.availableMinutes).toBeLessThan(0);
    expect(
      model.pool.every(
        (item) => item.project.id === SEED_IDS.projects.pmSystem,
      ),
    ).toBe(true);
  });

  it("фильтр проекта в общем плане меняет видимые задачи, но не скрывает внешнюю нагрузку", () => {
    const state = stateWithCrossProjectLoad();
    const model = buildScopedResourcePlanningModel(
      state,
      {
        kind: "WORKSPACE",
        workspaceId: SEED_IDS.workspace,
        projectIds: [SEED_IDS.projects.portal],
      },
      "2026-07-13",
      1,
    );
    const daniyar = model.rows.find(
      (row) => row.user.id === SEED_IDS.users.daniyar,
    )!;

    expect(model.projects.map((project) => project.id)).toEqual([
      SEED_IDS.projects.portal,
    ]);
    expect(
      daniyar.allocations.every(
        (allocation) => allocation.project.id === SEED_IDS.projects.portal,
      ),
    ).toBe(true);
    expect(daniyar.externalPlannedMinutes).toBeGreaterThan(0);
  });

  it.each([
    [1, 5],
    [2, 10],
    [4, 20],
  ] as const)("строит %s-недельный рабочий диапазон", (weeks, days) => {
    const state = createSeedState(
      new Date("2026-07-13T09:00:00.000Z"),
    );
    const model = buildScopedResourcePlanningModel(
      state,
      { kind: "WORKSPACE", workspaceId: SEED_IDS.workspace },
      "2026-07-13",
      weeks,
    );

    expect(model.days).toHaveLength(days);
    expect(model.rangeWeeks).toBe(weeks);
    expect(model.weekStart).toBe("2026-07-13");
  });

  it("исключает архивный проект из общего плана и очереди", () => {
    const state = createSeedState(new Date("2026-07-13T09:00:00.000Z"));
    const archived = state.projects.find(
      (project) => project.id === SEED_IDS.projects.portal,
    )!;
    archived.archivedAt = "2026-07-13T10:00:00.000Z";

    const model = buildScopedResourcePlanningModel(
      state,
      { kind: "WORKSPACE", workspaceId: SEED_IDS.workspace },
      "2026-07-13",
      1,
    );

    expect(model.projects.some((project) => project.id === archived.id)).toBe(
      false,
    );
    expect(model.pool.some((item) => item.project.id === archived.id)).toBe(
      false,
    );
  });

  it("исключает завершённый проект из активного портфельного плана", () => {
    const state = createSeedState(new Date("2026-07-13T09:00:00.000Z"));
    const completed = state.projects.find(
      (project) => project.id === SEED_IDS.projects.website,
    )!;
    expect(completed.status).toBe("COMPLETED");

    const model = buildScopedResourcePlanningModel(
      state,
      { kind: "WORKSPACE", workspaceId: SEED_IDS.workspace },
      "2026-07-13",
      1,
    );

    expect(model.projects.some((project) => project.id === completed.id)).toBe(
      false,
    );
    expect(model.pool.some((item) => item.project.id === completed.id)).toBe(
      false,
    );
  });

  it("учитывает списанное время по завершённым задачам, но не планирует их", () => {
    const state = createSeedState(new Date("2026-07-13T09:00:00.000Z"));
    const projectItemIds = new Set(
      state.workItems
        .filter((item) => item.projectId === SEED_IDS.projects.pmSystem)
        .map((item) => item.id),
    );
    const worklog = state.worklogs.find(
      (candidate) =>
        projectItemIds.has(candidate.workItemId) &&
        candidate.workDate >= "2026-07-13" &&
        candidate.workDate <= "2026-07-17",
    )!;
    const completedItem = state.workItems.find(
      (item) => item.id === worklog.workItemId,
    )!;
    const doneStatus = state.workflowStatuses.find(
      (status) => status.category === "DONE",
    )!;
    completedItem.statusId = doneStatus.id;

    const model = buildScopedResourcePlanningModel(
      state,
      { kind: "PROJECT", projectId: SEED_IDS.projects.pmSystem },
      "2026-07-13",
      1,
    );
    const author = model.rows.find((row) => row.user.id === worklog.authorId)!;

    expect(author.scopeActualMinutes).toBeGreaterThan(0);
    expect(
      author.allocations.some(
        (allocation) => allocation.workItem.id === completedItem.id,
      ),
    ).toBe(false);
  });

  it("сигнализирует о дневной перегрузке в длинном периоде", () => {
    const state = createSeedState(new Date("2026-07-13T09:00:00.000Z"));
    for (const item of state.workItems) {
      item.planningBucket = "BACKLOG";
    }
    const item = state.workItems.find(
      (candidate) => candidate.projectId === SEED_IDS.projects.pmSystem,
    )!;
    const openStatus = state.workflowStatuses.find(
      (status) => status.category !== "DONE",
    )!;
    Object.assign(item, {
      assigneeId: SEED_IDS.users.daniyar,
      dueDate: "2026-07-13",
      planningBucket: "ACTIVE",
      remainingEstimateMinutes: 600,
      startDate: "2026-07-13",
      statusId: openStatus.id,
    });

    const model = buildScopedResourcePlanningModel(
      state,
      { kind: "WORKSPACE", workspaceId: SEED_IDS.workspace },
      "2026-07-13",
      4,
    );
    const daniyar = model.rows.find(
      (row) => row.user.id === SEED_IDS.users.daniyar,
    )!;

    expect(daniyar.utilizationPercent).toBeLessThan(100);
    expect(daniyar.overloaded).toBe(true);
    expect(model.totals.overloadedPeople).toBe(1);
  });

  it("сохраняет исторический факт неактивного пользователя без доступной ёмкости", () => {
    const state = createSeedState(new Date("2026-07-13T09:00:00.000Z"));
    const activeProjectIds = new Set(
      state.projects
        .filter(
          (project) =>
            !project.archivedAt &&
            project.status !== "ARCHIVED" &&
            project.status !== "COMPLETED",
        )
        .map((project) => project.id),
    );
    const activeItemIds = new Set(
      state.workItems
        .filter((item) => activeProjectIds.has(item.projectId))
        .map((item) => item.id),
    );
    const worklog = state.worklogs.find(
      (candidate) =>
        activeItemIds.has(candidate.workItemId) &&
        candidate.workDate >= "2026-07-13" &&
        candidate.workDate <= "2026-07-17",
    )!;
    const author = state.users.find((user) => user.id === worklog.authorId)!;
    author.status = "INACTIVE";
    const membership = state.workspaceMembers.find(
      (candidate) => candidate.userId === author.id,
    )!;
    membership.role = "VIEWER";

    const model = buildScopedResourcePlanningModel(
      state,
      { kind: "WORKSPACE", workspaceId: SEED_IDS.workspace },
      "2026-07-13",
      1,
    );
    const historicalRow = model.rows.find((row) => row.user.id === author.id)!;

    expect(historicalRow.actualMinutes).toBeGreaterThan(0);
    expect(historicalRow.schedulable).toBe(false);
    expect(historicalRow.capacityMinutes).toBeUndefined();
  });

  it("не показывает пустую историческую строку из старого назначения", () => {
    const state = createSeedState(new Date("2026-07-13T09:00:00.000Z"));
    const oldItem = state.workItems.find(
      (item) => item.projectId === SEED_IDS.projects.pmSystem,
    )!;
    const doneStatus = state.workflowStatuses.find(
      (status) => status.category === "DONE",
    )!;
    Object.assign(oldItem, {
      assigneeId: SEED_IDS.users.olga,
      statusId: doneStatus.id,
      startDate: "2026-05-04",
      dueDate: "2026-05-08",
    });

    const model = buildScopedResourcePlanningModel(
      state,
      { kind: "WORKSPACE", workspaceId: SEED_IDS.workspace },
      "2026-07-13",
      1,
    );

    expect(model.rows.some((row) => row.user.id === SEED_IDS.users.olga)).toBe(
      false,
    );
  });
});
