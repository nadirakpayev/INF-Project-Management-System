import { describe, expect, it } from "vitest";

import { createSeedState, SEED_IDS } from "../../data/seed";
import type {
  EntityId,
  ResourceAbsence,
  ResourceBooking,
} from "../../domain/types";
import { buildScopedResourcePlanningModel } from "./resource-scope-model";

const NOW = "2026-07-13T09:00:00.000Z";

function seed() {
  return createSeedState(new Date(NOW));
}

function booking(overrides: Partial<ResourceBooking> = {}): ResourceBooking {
  return {
    id: "booking-test",
    createdAt: NOW,
    updatedAt: NOW,
    workspaceId: SEED_IDS.workspace,
    projectId: SEED_IDS.projects.pmSystem,
    userId: SEED_IDS.users.daniyar,
    startDate: "2026-07-13",
    endDate: "2026-07-13",
    totalMinutes: 600,
    status: "CONFIRMED",
    ...overrides,
  };
}

function absence(overrides: Partial<ResourceAbsence> = {}): ResourceAbsence {
  return {
    id: "absence-test",
    createdAt: NOW,
    updatedAt: NOW,
    workspaceId: SEED_IDS.workspace,
    userId: SEED_IDS.users.daniyar,
    kind: "DAY_OFF",
    startDate: "2026-07-13",
    endDate: "2026-07-13",
    unavailableMinutesPerDay: 240,
    ...overrides,
  };
}

function openItem(
  state: ReturnType<typeof seed>,
  projectId: EntityId = SEED_IDS.projects.pmSystem,
) {
  const item = state.workItems.find(
    (candidate) => candidate.projectId === projectId,
  )!;
  item.statusId = SEED_IDS.statuses.todo;
  item.archivedAt = undefined;
  item.remainingEstimateMinutes = 1_200;
  return item;
}

describe("persisted resource planning model", () => {
  it("уменьшает ёмкость отсутствием и учитывает только подтверждённое бронирование", () => {
    const state = seed();
    const item = openItem(state);
    state.resourceBookings = [
      booking({ id: "confirmed", workItemId: item.id }),
      booking({
        id: "tentative",
        workItemId: item.id,
        totalMinutes: 300,
        status: "TENTATIVE",
      }),
    ];
    state.resourceAbsences = [absence()];

    const model = buildScopedResourcePlanningModel(
      state,
      { kind: "PROJECT", projectId: SEED_IDS.projects.pmSystem },
      "2026-07-13",
      1,
    );
    const row = model.rows.find(
      (candidate) => candidate.user.id === SEED_IDS.users.daniyar,
    )!;

    expect(row.days[0]).toMatchObject({
      baseCapacityMinutes: 480,
      absenceMinutes: 240,
      capacityMinutes: 240,
      confirmedMinutes: 600,
      tentativeMinutes: 300,
      plannedMinutes: 600,
      availableMinutes: -360,
      level: "OVERLOADED",
    });
    expect(row.allocations).toHaveLength(2);
    expect(row.overloaded).toBe(true);
    expect(model.totals.tentativeMinutes).toBe(300);
    expect(model.pool.find((entry) => entry.workItem.id === item.id)).toMatchObject({
      estimateMinutes: 1_200,
      bookedMinutes: 900,
      remainingMinutes: 300,
    });
  });

  it("показывает предварительное бронирование и уменьшает остаток задачи, не расходуя ёмкость", () => {
    const state = seed();
    const item = openItem(state);
    state.resourceBookings = [
      booking({ workItemId: item.id, totalMinutes: 300, status: "TENTATIVE" }),
    ];
    state.resourceAbsences = [];

    const model = buildScopedResourcePlanningModel(
      state,
      { kind: "WORKSPACE", workspaceId: SEED_IDS.workspace },
      "2026-07-13",
      1,
    );
    const row = model.rows.find(
      (candidate) => candidate.user.id === SEED_IDS.users.daniyar,
    )!;

    expect(row.days[0]).toMatchObject({
      tentativeMinutes: 300,
      plannedMinutes: 0,
      availableMinutes: 480,
    });
    expect(row.allocations[0]?.booking.status).toBe("TENTATIVE");
    expect(model.pool.find((entry) => entry.workItem.id === item.id)?.remainingMinutes)
      .toBe(900);
  });

  it("в проекте показывает свои полосы, но сохраняет внешнюю нагрузку workspace", () => {
    const state = seed();
    const pmItem = openItem(state, SEED_IDS.projects.pmSystem);
    const portalItem = openItem(state, SEED_IDS.projects.portal);
    state.resourceBookings = [
      booking({ id: "pm", workItemId: pmItem.id, totalMinutes: 600 }),
      booking({
        id: "pm-tentative",
        workItemId: pmItem.id,
        totalMinutes: 100,
        status: "TENTATIVE",
      }),
      booking({
        id: "portal",
        projectId: SEED_IDS.projects.portal,
        workItemId: portalItem.id,
        totalMinutes: 300,
      }),
      booking({
        id: "portal-tentative",
        projectId: SEED_IDS.projects.portal,
        workItemId: portalItem.id,
        totalMinutes: 200,
        status: "TENTATIVE",
      }),
    ];
    state.resourceAbsences = [];

    const model = buildScopedResourcePlanningModel(
      state,
      { kind: "PROJECT", projectId: SEED_IDS.projects.pmSystem },
      "2026-07-13",
      1,
    );
    const row = model.rows.find(
      (candidate) => candidate.user.id === SEED_IDS.users.daniyar,
    )!;

    expect(row.allocations).toHaveLength(2);
    expect(
      row.allocations.every(
        (entry) => entry.project.id === SEED_IDS.projects.pmSystem,
      ),
    ).toBe(true);
    expect(row.scopePlannedMinutes).toBe(600);
    expect(row.externalPlannedMinutes).toBe(300);
    expect(row.plannedMinutes).toBe(900);
    expect(row.tentativeMinutes).toBe(300);
    expect(row.scopeTentativeMinutes).toBe(100);
    expect(model.totals.scopeTentativeMinutes).toBe(100);
  });

  it("ignores project filters outside the selected workspace", () => {
    const state = seed();
    const foreignProject = state.projects.find(
      (project) => project.id === SEED_IDS.projects.portal,
    )!;
    foreignProject.workspaceId = "workspace-foreign";
    const foreignItem = openItem(state, foreignProject.id);
    foreignItem.title = "Foreign workspace task";
    state.resourceBookings = [];
    state.resourceAbsences = [];

    const model = buildScopedResourcePlanningModel(
      state,
      {
        kind: "WORKSPACE",
        workspaceId: SEED_IDS.workspace,
        projectIds: [foreignProject.id],
      },
      "2026-07-13",
      1,
    );

    expect(model.projects).toEqual([]);
    expect(model.pool.some((item) => item.workItem.id === foreignItem.id))
      .toBe(false);
    expect(model.totals.scopeActualMinutes).toBe(0);
  });

  it("исключает бронирование завершённой задачи из активной нагрузки, но сохраняет самостоятельное", () => {
    const state = seed();
    const item = openItem(state);
    item.statusId = SEED_IDS.statuses.done;
    state.resourceBookings = [
      booking({ id: "done-linked", workItemId: item.id }),
      booking({
        id: "standalone",
        title: "Поддержка релиза",
        totalMinutes: 120,
      }),
    ];
    state.resourceAbsences = [];

    const model = buildScopedResourcePlanningModel(
      state,
      { kind: "PROJECT", projectId: SEED_IDS.projects.pmSystem },
      "2026-07-13",
      1,
    );
    const row = model.rows.find(
      (candidate) => candidate.user.id === SEED_IDS.users.daniyar,
    )!;

    expect(row.plannedMinutes).toBe(120);
    expect(row.allocations.map((entry) => entry.booking.id)).toEqual([
      "standalone",
    ]);
    expect(model.pool.some((entry) => entry.workItem.id === item.id)).toBe(false);
  });

  it("применяет отсутствие глобально во всех проектных срезах", () => {
    const state = seed();
    state.resourceBookings = [];
    state.resourceAbsences = [absence()];

    const pm = buildScopedResourcePlanningModel(
      state,
      { kind: "PROJECT", projectId: SEED_IDS.projects.pmSystem },
      "2026-07-13",
      1,
    );
    const portal = buildScopedResourcePlanningModel(
      state,
      { kind: "PROJECT", projectId: SEED_IDS.projects.portal },
      "2026-07-13",
      1,
    );
    const capacity = (model: typeof pm) =>
      model.rows.find((row) => row.user.id === SEED_IDS.users.daniyar)?.capacityMinutes;

    expect(capacity(pm)).toBe(2_160);
    expect(capacity(portal)).toBe(2_160);
  });

  it("оставляет исторического viewer видимым, но без плановой ёмкости", () => {
    const state = seed();
    state.resourceBookings = [
      booking({
        userId: SEED_IDS.users.olga,
        title: "Историческое бронирование",
        totalMinutes: 180,
        status: "TENTATIVE",
      }),
    ];
    state.resourceAbsences = [];

    const row = buildScopedResourcePlanningModel(
      state,
      { kind: "WORKSPACE", workspaceId: SEED_IDS.workspace },
      "2026-07-13",
      1,
    ).rows.find((candidate) => candidate.user.id === SEED_IDS.users.olga)!;

    expect(row.schedulable).toBe(false);
    expect(row.capacityMinutes).toBeUndefined();
    expect(row.tentativeMinutes).toBe(180);
    expect(row.allocations).toHaveLength(1);
  });

  it.each([
    [1, 5],
    [2, 10],
    [4, 20],
  ] as const)("строит %s-недельный рабочий диапазон", (weeks, days) => {
    const model = buildScopedResourcePlanningModel(
      seed(),
      { kind: "WORKSPACE", workspaceId: SEED_IDS.workspace },
      "2026-07-13",
      weeks,
    );

    expect(model.days).toHaveLength(days);
    expect(model.weekStart).toBe("2026-07-13");
  });
});
