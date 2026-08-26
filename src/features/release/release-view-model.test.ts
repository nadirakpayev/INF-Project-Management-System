import { describe, expect, it } from "vitest";

import { createSeedState, SEED_IDS } from "../../data/seed";
import {
  buildProjectTimelineModel,
  buildReleaseDashboardModel,
  buildTeamWorkloadModel,
} from "./release-view-model";

const TODAY = "2026-07-11";

function seed() {
  return createSeedState(new Date("2026-07-11T09:00:00.000Z"));
}

describe("release dashboard view model", () => {
  it("собирает портфельные KPI и ставит срочную просрочку первой", () => {
    const model = buildReleaseDashboardModel(seed(), SEED_IDS.users.alina, TODAY);

    expect(model.kpis.map((kpi) => [kpi.id, kpi.value])).toEqual([
      ["ACTIVE_PROJECTS", 3],
      ["PORTFOLIO_PROGRESS", 20],
      ["AT_RISK", 1],
      ["OVERDUE", 4],
    ]);
    expect(model.myOpenCount).toBe(2);
    expect(model.attention[0]).toMatchObject({
      kind: "OVERDUE_WORK_ITEM",
      workItemId: "work-item-pm-2",
      severity: "danger",
    });
    expect(model.focus).toHaveLength(3);
    expect(model.focus[0]).toMatchObject({
      kind: "OVERDUE_WORK_ITEM",
      workItemId: "work-item-pm-2",
      severity: "danger",
      actionLabel: "Открыть",
    });
    expect(model.focus[0]?.reason).toBe("Просрочено на 1 дн.");
    expect(model.projects[0]?.project.id).toBe(SEED_IDS.projects.mobile);
  });

  it("исключает архивный проект и его задачи из активных KPI", () => {
    const state = seed();
    const project = state.projects.find(
      (candidate) => candidate.id === SEED_IDS.projects.pmSystem,
    );
    expect(project).toBeDefined();
    project!.status = "ARCHIVED";
    project!.archivedAt = "2026-07-11T10:00:00.000Z";

    const model = buildReleaseDashboardModel(state, SEED_IDS.users.alina, TODAY);

    expect(model.projects.some((item) => item.project.id === project!.id)).toBe(false);
    expect(model.attention.some((item) => item.projectId === project!.id)).toBe(false);
    expect(model.focus.some((item) => item.projectId === project!.id)).toBe(false);
    expect(model.kpis.find((kpi) => kpi.id === "OVERDUE")?.value).toBe(3);
  });
});

describe("project timeline view model", () => {
  it("раскладывает задачи по унаследованным этапам и строит недельную ось", () => {
    const state = seed();
    const project = state.projects.find(
      (candidate) => candidate.id === SEED_IDS.projects.pmSystem,
    );
    expect(project).toBeDefined();

    const model = buildProjectTimelineModel(
      state,
      project!,
      SEED_IDS.users.alina,
      TODAY,
    );
    const releaseStage = model.rows.find((row) => row.id === "stage-pm-r0");

    expect(model.rows).toHaveLength(3);
    expect(model.scheduledCount).toBe(6);
    expect(model.unscheduledCount).toBe(0);
    expect(model.weeks.length).toBeGreaterThanOrEqual(10);
    expect(releaseStage?.items).toHaveLength(4);
    expect(
      releaseStage?.items.find((item) => item.workItem.id === "work-item-pm-1")
        ?.isCurrentUser,
    ).toBe(true);
    expect(
      releaseStage?.items.find((item) => item.workItem.id === "work-item-pm-2")
        ?.isOverdue,
    ).toBe(true);
  });
});

describe("team workload view model", () => {
  it("считает только активное планирование и явно показывает перегруз", () => {
    const state = seed();
    const project = state.projects.find(
      (candidate) => candidate.id === SEED_IDS.projects.pmSystem,
    );
    expect(project).toBeDefined();

    const model = buildTeamWorkloadModel(
      state,
      project!,
      SEED_IDS.users.alina,
      TODAY,
      2,
    );
    const daniyar = model.members.find(
      (member) => member.user.id === SEED_IDS.users.daniyar,
    );

    expect(model.totalOpen).toBe(4);
    expect(model.overloadedCount).toBe(1);
    expect(model.availableCapacity).toBe(5);
    expect(daniyar).toMatchObject({
      openCount: 3,
      utilizationPercent: 150,
      level: "OVERLOADED",
    });
    expect(model.riskQueue.map((item) => item.workItem.id)).toEqual([
      "work-item-pm-2",
    ]);
  });
});
