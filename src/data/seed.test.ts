import { describe, expect, it } from "vitest";
import { assertDomainStateIntegrity } from "../domain/invariants";
import {
  getEffectiveStageId,
  getWorkItemTimeSpentMinutes,
} from "../domain/selectors";
import { createSeedState, SEED_IDS } from "./seed";

describe("R0 seed", () => {
  it("создает основной проект и несколько демонстрационных проектов", () => {
    const state = createSeedState(new Date("2026-07-11T09:00:00.000Z"));
    expect(state.projects).toHaveLength(5);
    expect(state.projects.find((project) => project.id === SEED_IDS.projects.pmSystem)).toMatchObject(
      {
        key: "PM",
        name: "Запуск PM-системы",
        status: "ACTIVE",
      },
    );
    expect(state.currentUserId).toBe(SEED_IDS.users.alina);
    expect(() => assertDomainStateIntegrity(state)).not.toThrow();
  });

  it("задает даты относительно первого запуска и корректное наследование stage", () => {
    const state = createSeedState(new Date("2026-07-11T09:00:00.000Z"));
    const project = state.projects.find((candidate) => candidate.id === SEED_IDS.projects.pmSystem);
    expect(project?.startDate).toBe("2026-06-27");
    expect(getEffectiveStageId(state, "work-item-pm-4")).toBe("stage-pm-r0");
  });

  it("содержит реалистичные capacity, расписание, оценки и историю времени", () => {
    const state = createSeedState(new Date("2026-07-11T09:00:00.000Z"));
    expect(state.schemaVersion).toBe(6);
    expect(state.users.every((user) => (user.capacityMinutesPerDay ?? 0) > 0)).toBe(
      true,
    );
    expect(state.worklogs.length).toBeGreaterThanOrEqual(6);
    expect(getWorkItemTimeSpentMinutes(state, "work-item-pm-2")).toBe(780);
    expect(
      state.workItems.find((item) => item.id === "work-item-pm-2"),
    ).toMatchObject({
      startDate: "2026-07-04",
      originalEstimateMinutes: 1_200,
      remainingEstimateMinutes: 420,
    });
    expect(state.activeTimers).toEqual([]);
    expect(state.savedWorkItemViews).toEqual([]);
    expect(state.savedViewFavorites).toEqual([]);
    expect(state.resourceBookings.length).toBeGreaterThan(1);
    expect(
      state.resourceBookings.find(
        (booking) => booking.id === "resource-booking-migrated-work-item-pm-3",
      ),
    ).toMatchObject({
      workItemId: "work-item-pm-3",
      totalMinutes: 420,
      status: "CONFIRMED",
    });
    expect(
      state.resourceBookings.find(
        (booking) => booking.id === "resource-booking-product-demo",
      )?.status,
    ).toBe("TENTATIVE");
    expect(state.resourceAbsences).toHaveLength(2);
  });
});
