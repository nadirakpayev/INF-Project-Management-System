import { describe, expect, it } from "vitest";

import { createSeedState, SEED_IDS } from "../../data/seed";
import type { WorkItem } from "../../domain/types";
import {
  buildResourcePlanningModel,
  distributeRemainingEstimate,
  getDroppedSchedule,
  getModeLevel,
  getModeMinutes,
  getResourceWeek,
  shiftResourceWeek,
  startOfResourceWeek,
} from "./capacity-model";

const FIRST_LAUNCH = new Date("2026-07-13T09:00:00.000Z");

function seed() {
  return createSeedState(FIRST_LAUNCH);
}

describe("resource planning date calculations", () => {
  it("строит рабочую неделю с понедельника по пятницу и перелистывает ее", () => {
    expect(startOfResourceWeek("2026-07-19")).toBe("2026-07-13");
    expect(getResourceWeek("2026-07-15").map((day) => day.date)).toEqual([
      "2026-07-13",
      "2026-07-14",
      "2026-07-15",
      "2026-07-16",
      "2026-07-17",
    ]);
    expect(shiftResourceWeek("2026-07-15", 1)).toBe("2026-07-20");
    expect(shiftResourceWeek("2026-07-15", -1)).toBe("2026-07-06");
  });

  it("распределяет remaining estimate целыми минутами только по рабочим дням", () => {
    const workItem: WorkItem = {
      ...seed().workItems[1],
      startDate: "2026-07-17",
      dueDate: "2026-07-21",
      remainingEstimateMinutes: 601,
    };

    expect(distributeRemainingEstimate(workItem)).toEqual([
      { date: "2026-07-17", minutes: 201 },
      { date: "2026-07-20", minutes: 200 },
      { date: "2026-07-21", minutes: 200 },
    ]);
  });

  it("сохраняет длительность в рабочих днях при переносе на новую дату", () => {
    const workItem: WorkItem = {
      ...seed().workItems[1],
      startDate: "2026-07-13",
      dueDate: "2026-07-15",
    };

    expect(getDroppedSchedule(workItem, "2026-07-17")).toEqual({
      startDate: "2026-07-17",
      dueDate: "2026-07-21",
    });
  });
});

describe("resource planning model", () => {
  it("считает capacity, план по assignee и факт по автору worklog", () => {
    const state = seed();
    const project = state.projects.find(
      (candidate) => candidate.id === SEED_IDS.projects.pmSystem,
    )!;
    const source = state.workItems.find((item) => item.id === "work-item-pm-2")!;
    const workItem: WorkItem = {
      ...source,
      planningBucket: "ACTIVE",
      assigneeId: SEED_IDS.users.daniyar,
      startDate: "2026-07-13",
      dueDate: "2026-07-17",
      remainingEstimateMinutes: 603,
    };
    state.workItems = [workItem];
    state.worklogs = [
      {
        ...state.worklogs[0],
        workItemId: workItem.id,
        authorId: SEED_IDS.users.maria,
        workDate: "2026-07-13",
        durationMinutes: 150,
      },
    ];

    const model = buildResourcePlanningModel(state, project, "2026-07-15");
    const daniyar = model.rows.find(
      (row) => row.user.id === SEED_IDS.users.daniyar,
    )!;
    const maria = model.rows.find(
      (row) => row.user.id === SEED_IDS.users.maria,
    )!;

    expect(daniyar.days.map((day) => day.plannedMinutes)).toEqual([
      121, 121, 121, 120, 120,
    ]);
    expect(daniyar.capacityMinutes).toBe(2_400);
    expect(daniyar.plannedMinutes).toBe(603);
    expect(daniyar.allocations[0]).toMatchObject({
      key: "PM-2",
      startColumn: 1,
      span: 5,
      visiblePlannedMinutes: 603,
    });
    expect(maria.days[0].actualMinutes).toBe(150);
    expect(daniyar.days[0].actualMinutes).toBe(0);
    expect(model.totals.actualMinutes).toBe(150);

    expect(getModeMinutes(daniyar.days[0], "WORKLOAD")).toBe(121);
    expect(getModeMinutes(daniyar.days[0], "AVAILABILITY")).toBe(359);
    expect(getModeMinutes(maria.days[0], "ACTUAL")).toBe(150);
    expect(getModeLevel(daniyar.days[0], "WORKLOAD")).toBe("AVAILABLE");
  });

  it("собирает backlog и неполные задачи, исключая завершенные", () => {
    const state = seed();
    const project = state.projects.find(
      (candidate) => candidate.id === SEED_IDS.projects.pmSystem,
    )!;
    const template = state.workItems.find((item) => item.id === "work-item-pm-2")!;
    state.workItems = [
      {
        ...template,
        id: "scheduled",
        sequence: 100,
        planningBucket: "ACTIVE",
        startDate: "2026-07-13",
        dueDate: "2026-07-14",
        remainingEstimateMinutes: 120,
      },
      {
        ...template,
        id: "backlog",
        sequence: 101,
        planningBucket: "BACKLOG",
        startDate: "2026-07-13",
        dueDate: "2026-07-14",
        remainingEstimateMinutes: 120,
      },
      {
        ...template,
        id: "unscheduled",
        sequence: 102,
        planningBucket: "ACTIVE",
        assigneeId: undefined,
        startDate: undefined,
        dueDate: undefined,
        remainingEstimateMinutes: 120,
      },
      {
        ...template,
        id: "done",
        sequence: 103,
        statusId: SEED_IDS.statuses.done,
        planningBucket: "BACKLOG",
      },
      {
        ...template,
        id: "explicit-zero",
        sequence: 104,
        planningBucket: "ACTIVE",
        startDate: "2026-07-13",
        dueDate: "2026-07-14",
        originalEstimateMinutes: 120,
        remainingEstimateMinutes: 0,
      },
    ];
    state.worklogs = [];

    const model = buildResourcePlanningModel(state, project, "2026-07-15");

    expect(model.pool.map((item) => item.workItem.id)).toEqual([
      "unscheduled",
      "backlog",
    ]);
    expect(model.pool[0]).toMatchObject({
      missingAssignee: true,
      missingDates: true,
    });
    expect(model.pool.some((item) => item.workItem.id === "done")).toBe(false);
    expect(
      model.pool.some((item) => item.workItem.id === "explicit-zero"),
    ).toBe(false);

    const assigneeRow = model.rows.find(
      (row) => row.user.id === template.assigneeId,
    )!;
    expect(assigneeRow.plannedMinutes).toBe(120);
    expect(assigneeRow.allocations.map((item) => item.workItem.id)).toEqual([
      "scheduled",
      "explicit-zero",
    ]);
    expect(
      assigneeRow.allocations.some((item) => item.workItem.id === "backlog"),
    ).toBe(false);
  });

  it("keeps missing capacity unset and excludes it from utilization", () => {
    const state = seed();
    const project = state.projects.find(
      (candidate) => candidate.id === SEED_IDS.projects.pmSystem,
    )!;
    const template = state.workItems.find((item) => item.id === "work-item-pm-2")!;
    state.users = state.users.map((user) =>
      user.id === SEED_IDS.users.daniyar
        ? { ...user, capacityMinutesPerDay: undefined }
        : user,
    );
    state.workItems = [
      {
        ...template,
        planningBucket: "ACTIVE",
        assigneeId: SEED_IDS.users.daniyar,
        startDate: "2026-07-13",
        dueDate: "2026-07-13",
        remainingEstimateMinutes: 120,
      },
    ];
    state.worklogs = [];

    const model = buildResourcePlanningModel(state, project, "2026-07-15");
    const row = model.rows.find(
      (candidate) => candidate.user.id === SEED_IDS.users.daniyar,
    )!;

    expect(row.capacityMinutes).toBeUndefined();
    expect(row.availableMinutes).toBeUndefined();
    expect(row.utilizationPercent).toBeUndefined();
    expect(row.days[0]).toMatchObject({
      plannedMinutes: 120,
      level: "UNSET",
    });
    expect(row.days[0].capacityMinutes).toBeUndefined();
    expect(row.days[0].availableMinutes).toBeUndefined();
    expect(row.days[0].plannedUtilizationPercent).toBeUndefined();
    expect(getModeMinutes(row.days[0], "AVAILABILITY")).toBeUndefined();
    expect(getModeLevel(row.days[0], "ACTUAL")).toBe("UNSET");
    expect(model.totals.configuredPeople).toBe(
      model.rows.filter((candidate) => candidate.capacityMinutes !== undefined)
        .length,
    );
  });

  it("does not divide by zero when capacity is explicitly zero", () => {
    const state = seed();
    const project = state.projects.find(
      (candidate) => candidate.id === SEED_IDS.projects.pmSystem,
    )!;
    const template = state.workItems.find((item) => item.id === "work-item-pm-2")!;
    state.users = state.users.map((user) =>
      user.id === SEED_IDS.users.daniyar
        ? { ...user, capacityMinutesPerDay: 0 }
        : user,
    );
    state.workItems = [
      {
        ...template,
        planningBucket: "ACTIVE",
        assigneeId: SEED_IDS.users.daniyar,
        startDate: "2026-07-13",
        dueDate: "2026-07-13",
        remainingEstimateMinutes: 60,
      },
    ];
    state.worklogs = [];

    const row = buildResourcePlanningModel(
      state,
      project,
      "2026-07-15",
    ).rows.find((candidate) => candidate.user.id === SEED_IDS.users.daniyar)!;

    expect(row.capacityMinutes).toBe(0);
    expect(row.utilizationPercent).toBeUndefined();
    expect(row.days[0].plannedUtilizationPercent).toBeUndefined();
    expect(row.days[0].level).toBe("OVERLOADED");
  });
});
