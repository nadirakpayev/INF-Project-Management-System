import { describe, expect, it } from "vitest";

import type { ResourceDayMetrics } from "./capacity-model";
import {
  addWorkingDays,
  distributeMinutes,
  getModeLevel,
  getModeMinutes,
  getResourceLoadLevel,
  getResourcePeriod,
  getResourceWeek,
  getWorkingDates,
  shiftResourceWeek,
  startOfResourceWeek,
} from "./capacity-model";

describe("resource planning calendar", () => {
  it("нормализует дату к понедельнику и листает рабочие недели", () => {
    expect(startOfResourceWeek("2026-07-19")).toBe("2026-07-13");
    expect(getResourceWeek("2026-07-15").map((day) => day.date)).toEqual([
      "2026-07-13",
      "2026-07-14",
      "2026-07-15",
      "2026-07-16",
      "2026-07-17",
    ]);
    expect(shiftResourceWeek("2026-07-15", 1)).toBe("2026-07-20");
    expect(getResourcePeriod("2026-07-15", 2)).toHaveLength(10);
  });

  it("учитывает только рабочие дни и сохраняет целое число минут", () => {
    expect(getWorkingDates("2026-07-17", "2026-07-21")).toEqual([
      "2026-07-17",
      "2026-07-20",
      "2026-07-21",
    ]);
    expect(distributeMinutes(601, "2026-07-17", "2026-07-21")).toEqual([
      { date: "2026-07-17", minutes: 201 },
      { date: "2026-07-20", minutes: 200 },
      { date: "2026-07-21", minutes: 200 },
    ]);
    expect(addWorkingDays("2026-07-17", 2)).toBe("2026-07-21");
  });

  it("не распределяет нулевой план и обратный диапазон", () => {
    expect(distributeMinutes(0, "2026-07-13", "2026-07-14")).toEqual([]);
    expect(distributeMinutes(120, "2026-07-14", "2026-07-13")).toEqual([]);
    expect(getWorkingDates("2026-01-01", "9999-12-31")).toEqual([]);
    expect(getWorkingDates("9999-12-31", "9999-12-31")).toEqual([
      "9999-12-31",
    ]);
    expect(shiftResourceWeek("9999-12-31", 1)).toBe("9999-12-31");
  });
});

describe("resource load metrics", () => {
  const day: ResourceDayMetrics = {
    date: "2026-07-13",
    baseCapacityMinutes: 480,
    absenceMinutes: 120,
    capacityMinutes: 360,
    confirmedMinutes: 300,
    tentativeMinutes: 90,
    plannedMinutes: 300,
    actualMinutes: 240,
    availableMinutes: 60,
    plannedUtilizationPercent: 83,
    actualUtilizationPercent: 67,
    level: "BALANCED",
  };

  it("различает свободную, сбалансированную и перегруженную ёмкость", () => {
    expect(getResourceLoadLevel(0, 480)).toBe("EMPTY");
    expect(getResourceLoadLevel(120, 480)).toBe("AVAILABLE");
    expect(getResourceLoadLevel(400, 480)).toBe("BALANCED");
    expect(getResourceLoadLevel(481, 480)).toBe("OVERLOADED");
    expect(getResourceLoadLevel(120, undefined)).toBe("UNSET");
  });

  it("возвращает показатель выбранного режима без учёта предварительного плана", () => {
    expect(getModeMinutes(day, "WORKLOAD")).toBe(300);
    expect(getModeMinutes(day, "AVAILABILITY")).toBe(60);
    expect(getModeMinutes(day, "ACTUAL")).toBe(240);
    expect(getModeLevel(day, "WORKLOAD")).toBe("BALANCED");
    expect(getModeLevel(day, "AVAILABILITY")).toBe("AVAILABLE");
  });
});
