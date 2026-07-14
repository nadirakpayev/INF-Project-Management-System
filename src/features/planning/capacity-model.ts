import { getInclusiveIsoDateSpanDays } from "../../domain/resource-calendar";
import {
  MAX_RESOURCE_BOOKING_SPAN_DAYS,
  type IsoDate,
  type WorkItem,
} from "../../domain/types";

const DAY_MS = 86_400_000;

export type ResourcePlanningMode = "WORKLOAD" | "AVAILABILITY" | "ACTUAL";
export type ResourcePlanningTab = "PLANNER" | "TIMESHEET" | "REPORTS";
export type ResourceLoadLevel =
  | "UNSET"
  | "EMPTY"
  | "AVAILABLE"
  | "BALANCED"
  | "OVERLOADED";

export interface ResourceWeekDay {
  date: IsoDate;
  dayNumber: number;
  shortLabel: string;
}

export interface PlannedDayAllocation {
  date: IsoDate;
  minutes: number;
}

export interface ResourceDayMetrics {
  date: IsoDate;
  baseCapacityMinutes?: number;
  absenceMinutes: number;
  capacityMinutes?: number;
  confirmedMinutes: number;
  tentativeMinutes: number;
  plannedMinutes: number;
  actualMinutes: number;
  availableMinutes?: number;
  plannedUtilizationPercent?: number;
  actualUtilizationPercent?: number;
  level: ResourceLoadLevel;
}

export function parseIsoDate(value: IsoDate): number {
  const [year, month, day] = value.split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

export function toIsoDate(value: number): IsoDate {
  const iso = new Date(value).toISOString();
  if (iso.startsWith("+")) return "9999-12-31";
  if (iso.startsWith("-")) return "0000-01-01";
  return iso.slice(0, 10);
}

export function addCalendarDays(value: IsoDate, days: number): IsoDate {
  return toIsoDate(parseIsoDate(value) + days * DAY_MS);
}

export function isResourceWorkingDay(value: IsoDate): boolean {
  const day = new Date(parseIsoDate(value)).getUTCDay();
  return day >= 1 && day <= 5;
}

export function startOfResourceWeek(value: IsoDate): IsoDate {
  const day = new Date(parseIsoDate(value)).getUTCDay();
  const offset = day === 0 ? -6 : 1 - day;
  return addCalendarDays(value, offset);
}

export function shiftResourceWeek(value: IsoDate, offset: number): IsoDate {
  return addCalendarDays(startOfResourceWeek(value), offset * 7);
}

export function getResourceWeek(value: IsoDate): ResourceWeekDay[] {
  const start = startOfResourceWeek(value);
  return Array.from({ length: 5 }, (_, index) => {
    const date = addCalendarDays(start, index);
    return {
      date,
      dayNumber: Number(date.slice(8, 10)),
      shortLabel: ["Пн", "Вт", "Ср", "Чт", "Пт"][index]!,
    };
  });
}

export function getResourcePeriod(
  anchorDate: IsoDate,
  rangeWeeks: number,
): ResourceWeekDay[] {
  return Array.from({ length: rangeWeeks }, (_, weekIndex) =>
    getResourceWeek(shiftResourceWeek(anchorDate, weekIndex)),
  ).flat();
}

export function getWorkingDates(
  startDate: IsoDate,
  endDate: IsoDate,
): IsoDate[] {
  const spanDays = getInclusiveIsoDateSpanDays(startDate, endDate);
  if (
    spanDays === undefined ||
    spanDays > MAX_RESOURCE_BOOKING_SPAN_DAYS
  ) {
    return [];
  }
  const dates: IsoDate[] = [];
  for (let offset = 0; offset < spanDays; offset += 1) {
    const cursor = addCalendarDays(startDate, offset);
    if (isResourceWorkingDay(cursor)) dates.push(cursor);
  }
  return dates;
}

export function addWorkingDays(value: IsoDate, count: number): IsoDate {
  let cursor = value;
  let remaining = Math.max(0, count);
  while (remaining > 0) {
    cursor = addCalendarDays(cursor, 1);
    if (isResourceWorkingDay(cursor)) remaining -= 1;
  }
  return cursor;
}

export function distributeMinutes(
  totalMinutes: number,
  startDate: IsoDate,
  endDate: IsoDate,
): PlannedDayAllocation[] {
  const dates = getWorkingDates(startDate, endDate);
  if (dates.length === 0 || totalMinutes <= 0) return [];
  const base = Math.floor(totalMinutes / dates.length);
  const remainder = totalMinutes % dates.length;
  return dates.map((date, index) => ({
    date,
    minutes: base + (index < remainder ? 1 : 0),
  }));
}

export function getWorkItemEstimate(workItem: WorkItem): number | undefined {
  const estimate =
    workItem.remainingEstimateMinutes ?? workItem.originalEstimateMinutes;
  return estimate === undefined ? undefined : Math.max(0, estimate);
}

export function distributeRemainingEstimate(
  workItem: WorkItem,
): PlannedDayAllocation[] {
  const estimate = getWorkItemEstimate(workItem);
  if (!workItem.startDate || !workItem.dueDate || estimate === undefined) {
    return [];
  }
  return distributeMinutes(estimate, workItem.startDate, workItem.dueDate);
}

export function getDroppedSchedule(
  workItem: WorkItem,
  startDate: IsoDate,
): { startDate: IsoDate; dueDate: IsoDate } {
  const duration = workItem.startDate && workItem.dueDate
    ? Math.max(getWorkingDates(workItem.startDate, workItem.dueDate).length, 1)
    : 1;
  return {
    startDate,
    dueDate: addWorkingDays(startDate, duration - 1),
  };
}

export function getResourceLoadLevel(
  plannedMinutes: number,
  capacityMinutes?: number,
): ResourceLoadLevel {
  if (capacityMinutes === undefined) return "UNSET";
  if (plannedMinutes === 0) return "EMPTY";
  if (capacityMinutes <= 0 || plannedMinutes > capacityMinutes) {
    return "OVERLOADED";
  }
  if (plannedMinutes >= capacityMinutes * 0.75) return "BALANCED";
  return "AVAILABLE";
}

export function getModeMinutes(
  day: ResourceDayMetrics,
  mode: ResourcePlanningMode,
): number | undefined {
  if (mode === "AVAILABILITY") return day.availableMinutes;
  if (mode === "ACTUAL") return day.actualMinutes;
  return day.plannedMinutes;
}

export function getModeLevel(
  day: ResourceDayMetrics,
  mode: ResourcePlanningMode,
): ResourceLoadLevel {
  if (day.capacityMinutes === undefined) return "UNSET";
  const minutes = getModeMinutes(day, mode);
  if (minutes === undefined) return "UNSET";
  if (mode === "AVAILABILITY") {
    if (minutes < 0) return "OVERLOADED";
    if (minutes === 0) return "BALANCED";
    return "AVAILABLE";
  }
  return getResourceLoadLevel(minutes, day.capacityMinutes);
}
