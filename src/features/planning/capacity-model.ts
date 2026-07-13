import type {
  DomainState,
  EntityId,
  IsoDate,
  Project,
  User,
  WorkItem,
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
  capacityMinutes?: number;
  plannedMinutes: number;
  actualMinutes: number;
  availableMinutes?: number;
  plannedUtilizationPercent?: number;
  actualUtilizationPercent?: number;
  level: ResourceLoadLevel;
}

export interface ResourceTaskAllocation {
  workItem: WorkItem;
  key: string;
  startColumn: number;
  span: number;
  lane: number;
  visiblePlannedMinutes: number;
}

export interface ResourceRow {
  user: User;
  days: ResourceDayMetrics[];
  allocations: ResourceTaskAllocation[];
  laneCount: number;
  capacityMinutes?: number;
  plannedMinutes: number;
  actualMinutes: number;
  availableMinutes?: number;
  utilizationPercent?: number;
}

export interface ResourcePoolItem {
  workItem: WorkItem;
  key: string;
  isBacklog: boolean;
  missingAssignee: boolean;
  missingDates: boolean;
  missingEstimate: boolean;
}

export interface ResourcePlanningTotals {
  capacityMinutes?: number;
  plannedMinutes: number;
  actualMinutes: number;
  availableMinutes?: number;
  configuredPeople: number;
  overloadedPeople: number;
}

export interface ResourcePlanningModel {
  project: Project;
  weekStart: IsoDate;
  weekEnd: IsoDate;
  days: ResourceWeekDay[];
  rows: ResourceRow[];
  pool: ResourcePoolItem[];
  totals: ResourcePlanningTotals;
}

function parseIsoDate(value: IsoDate): number {
  const [year, month, day] = value.split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

function toIsoDate(value: number): IsoDate {
  return new Date(value).toISOString().slice(0, 10);
}

function addDays(value: IsoDate, days: number): IsoDate {
  return toIsoDate(parseIsoDate(value) + days * DAY_MS);
}

function isWorkingDay(value: IsoDate): boolean {
  const day = new Date(parseIsoDate(value)).getUTCDay();
  return day >= 1 && day <= 5;
}

export function startOfResourceWeek(value: IsoDate): IsoDate {
  const day = new Date(parseIsoDate(value)).getUTCDay();
  const offset = day === 0 ? -6 : 1 - day;
  return addDays(value, offset);
}

export function shiftResourceWeek(value: IsoDate, offset: number): IsoDate {
  return addDays(startOfResourceWeek(value), offset * 7);
}

export function getResourceWeek(value: IsoDate): ResourceWeekDay[] {
  const start = startOfResourceWeek(value);
  return Array.from({ length: 5 }, (_, index) => {
    const date = addDays(start, index);
    return {
      date,
      dayNumber: Number(date.slice(8, 10)),
      shortLabel: ["Пн", "Вт", "Ср", "Чт", "Пт"][index],
    };
  });
}

function getWorkingDates(startDate: IsoDate, dueDate: IsoDate): IsoDate[] {
  if (startDate > dueDate) return [];

  const result: IsoDate[] = [];
  for (
    let cursor = startDate;
    cursor <= dueDate;
    cursor = addDays(cursor, 1)
  ) {
    if (isWorkingDay(cursor)) result.push(cursor);
  }
  return result;
}

function remainingEstimate(workItem: WorkItem): number {
  return Math.max(
    0,
    workItem.remainingEstimateMinutes ?? workItem.originalEstimateMinutes ?? 0,
  );
}

function hasMissingEstimate(workItem: WorkItem): boolean {
  return (
    workItem.remainingEstimateMinutes === undefined &&
    workItem.originalEstimateMinutes === undefined
  );
}

export function distributeRemainingEstimate(
  workItem: WorkItem,
): PlannedDayAllocation[] {
  if (!workItem.startDate || !workItem.dueDate) return [];

  const dates = getWorkingDates(workItem.startDate, workItem.dueDate);
  const estimate = remainingEstimate(workItem);
  if (dates.length === 0 || estimate === 0) return [];

  const base = Math.floor(estimate / dates.length);
  const remainder = estimate % dates.length;
  return dates.map((date, index) => ({
    date,
    minutes: base + (index < remainder ? 1 : 0),
  }));
}

function getWorkingDayDuration(workItem: WorkItem): number {
  if (!workItem.startDate || !workItem.dueDate) return 1;
  return Math.max(getWorkingDates(workItem.startDate, workItem.dueDate).length, 1);
}

function addWorkingDays(value: IsoDate, count: number): IsoDate {
  let cursor = value;
  let remaining = count;
  while (remaining > 0) {
    cursor = addDays(cursor, 1);
    if (isWorkingDay(cursor)) remaining -= 1;
  }
  return cursor;
}

export function getDroppedSchedule(
  workItem: WorkItem,
  startDate: IsoDate,
): { startDate: IsoDate; dueDate: IsoDate } {
  const duration = getWorkingDayDuration(workItem);
  return {
    startDate,
    dueDate: addWorkingDays(startDate, duration - 1),
  };
}

function loadLevel(
  plannedMinutes: number,
  capacityMinutes?: number,
): ResourceLoadLevel {
  if (capacityMinutes === undefined) return "UNSET";
  if (plannedMinutes === 0) return "EMPTY";
  if (capacityMinutes <= 0) return "OVERLOADED";
  if (plannedMinutes > capacityMinutes) return "OVERLOADED";
  if (plannedMinutes >= capacityMinutes * 0.75) return "BALANCED";
  return "AVAILABLE";
}

function getProjectUsers(state: DomainState, project: Project): User[] {
  const teamUserIds = new Set(
    state.teamMembers
      .filter((membership) => membership.teamId === project.teamId)
      .map((membership) => membership.userId),
  );
  const workingUserIds = new Set(
    state.workspaceMembers
      .filter(
        (membership) =>
          membership.workspaceId === project.workspaceId &&
          membership.role !== "VIEWER",
      )
      .map((membership) => membership.userId),
  );

  return state.users
    .filter(
      (user) =>
        user.status === "ACTIVE" &&
        teamUserIds.has(user.id) &&
        workingUserIds.has(user.id),
    )
    .toSorted((left, right) =>
      left.displayName.localeCompare(right.displayName, "ru"),
    );
}

function assignLanes(
  allocations: Omit<ResourceTaskAllocation, "lane">[],
): ResourceTaskAllocation[] {
  const laneEnds: number[] = [];
  return allocations
    .toSorted(
      (left, right) =>
        left.startColumn - right.startColumn ||
        right.span - left.span ||
        left.key.localeCompare(right.key),
    )
    .map((allocation) => {
      const endColumn = allocation.startColumn + allocation.span - 1;
      let lane = laneEnds.findIndex(
        (previousEnd) => previousEnd < allocation.startColumn,
      );
      if (lane === -1) lane = laneEnds.length;
      laneEnds[lane] = endColumn;
      return { ...allocation, lane };
    });
}

function workItemKey(project: Project, workItem: WorkItem): string {
  return `${project.key}-${workItem.sequence}`;
}

function mapAllocations(
  project: Project,
  workItems: WorkItem[],
  userId: EntityId,
  days: ResourceWeekDay[],
): ResourceTaskAllocation[] {
  const visibleDates = new Set(days.map((day) => day.date));
  const allocations = workItems.flatMap<
    Omit<ResourceTaskAllocation, "lane">
  >((workItem) => {
    if (
      workItem.assigneeId !== userId ||
      !workItem.startDate ||
      !workItem.dueDate
    ) {
      return [];
    }

    const covered = days.filter(
      (day) => day.date >= workItem.startDate! && day.date <= workItem.dueDate!,
    );
    if (covered.length === 0) return [];

    const firstDate = covered[0].date;
    const lastDate = covered[covered.length - 1].date;
    const startColumn = days.findIndex((day) => day.date === firstDate) + 1;
    const endColumn = days.findIndex((day) => day.date === lastDate) + 1;
    const visiblePlannedMinutes = distributeRemainingEstimate(workItem).reduce(
      (total, allocation) =>
        visibleDates.has(allocation.date) ? total + allocation.minutes : total,
      0,
    );

    return [
      {
        workItem,
        key: workItemKey(project, workItem),
        startColumn,
        span: endColumn - startColumn + 1,
        visiblePlannedMinutes,
      },
    ];
  });

  return assignLanes(allocations);
}

export function buildResourcePlanningModel(
  state: DomainState,
  project: Project,
  anchorDate: IsoDate,
): ResourcePlanningModel {
  const days = getResourceWeek(anchorDate);
  const visibleDates = new Set(days.map((day) => day.date));
  const statusById = new Map(
    state.workflowStatuses.map((status) => [status.id, status]),
  );
  const projectItems = state.workItems.filter(
    (workItem) => workItem.projectId === project.id,
  );
  const openItems = projectItems.filter(
    (workItem) =>
      !workItem.archivedAt &&
      statusById.get(workItem.statusId)?.category !== "DONE",
  );
  const plannedItems = openItems.filter(
    (workItem) => workItem.planningBucket !== "BACKLOG",
  );
  const projectItemIds = new Set(projectItems.map((workItem) => workItem.id));

  const plannedByUserAndDate = new Map<string, number>();
  for (const workItem of plannedItems) {
    if (!workItem.assigneeId) continue;
    for (const allocation of distributeRemainingEstimate(workItem)) {
      const key = `${workItem.assigneeId}:${allocation.date}`;
      plannedByUserAndDate.set(
        key,
        (plannedByUserAndDate.get(key) ?? 0) + allocation.minutes,
      );
    }
  }

  const actualByUserAndDate = new Map<string, number>();
  for (const worklog of state.worklogs) {
    if (!projectItemIds.has(worklog.workItemId) || !visibleDates.has(worklog.workDate)) {
      continue;
    }
    const key = `${worklog.authorId}:${worklog.workDate}`;
    actualByUserAndDate.set(
      key,
      (actualByUserAndDate.get(key) ?? 0) + worklog.durationMinutes,
    );
  }

  const rows = getProjectUsers(state, project).map<ResourceRow>((user) => {
    const dailyCapacity = user.capacityMinutesPerDay;
    const rowDays = days.map<ResourceDayMetrics>((day) => {
      const plannedMinutes =
        plannedByUserAndDate.get(`${user.id}:${day.date}`) ?? 0;
      const actualMinutes =
        actualByUserAndDate.get(`${user.id}:${day.date}`) ?? 0;
      const hasPositiveCapacity =
        dailyCapacity !== undefined && dailyCapacity > 0;
      return {
        date: day.date,
        capacityMinutes: dailyCapacity,
        plannedMinutes,
        actualMinutes,
        availableMinutes:
          dailyCapacity === undefined
            ? undefined
            : dailyCapacity - plannedMinutes,
        plannedUtilizationPercent: hasPositiveCapacity
          ? Math.round((plannedMinutes / dailyCapacity) * 100)
          : undefined,
        actualUtilizationPercent: hasPositiveCapacity
          ? Math.round((actualMinutes / dailyCapacity) * 100)
          : undefined,
        level: loadLevel(plannedMinutes, dailyCapacity),
      };
    });
    const allocations = mapAllocations(
      project,
      plannedItems,
      user.id,
      days,
    );
    const capacityMinutes =
      dailyCapacity === undefined ? undefined : dailyCapacity * days.length;
    const plannedMinutes = rowDays.reduce(
      (total, day) => total + day.plannedMinutes,
      0,
    );
    const actualMinutes = rowDays.reduce(
      (total, day) => total + day.actualMinutes,
      0,
    );

    return {
      user,
      days: rowDays,
      allocations,
      laneCount: Math.max(
        allocations.reduce(
          (maximum, allocation) => Math.max(maximum, allocation.lane + 1),
          0,
        ),
        1,
      ),
      capacityMinutes,
      plannedMinutes,
      actualMinutes,
      availableMinutes:
        capacityMinutes === undefined
          ? undefined
          : capacityMinutes - plannedMinutes,
      utilizationPercent:
        capacityMinutes !== undefined && capacityMinutes > 0
          ? Math.round((plannedMinutes / capacityMinutes) * 100)
          : undefined,
    };
  });

  const pool = openItems
    .filter((workItem) => {
      const missingEstimate = hasMissingEstimate(workItem);
      return (
        workItem.planningBucket === "BACKLOG" ||
        !workItem.assigneeId ||
        !workItem.startDate ||
        !workItem.dueDate ||
        missingEstimate
      );
    })
    .map<ResourcePoolItem>((workItem) => ({
      workItem,
      key: workItemKey(project, workItem),
      isBacklog: workItem.planningBucket === "BACKLOG",
      missingAssignee: !workItem.assigneeId,
      missingDates: !workItem.startDate || !workItem.dueDate,
      missingEstimate: hasMissingEstimate(workItem),
    }))
    .toSorted((left, right) => {
      const incompleteDelta =
        Number(right.missingAssignee || right.missingDates || right.missingEstimate) -
        Number(left.missingAssignee || left.missingDates || left.missingEstimate);
      return (
        incompleteDelta ||
        (left.workItem.dueDate ?? "9999-12-31").localeCompare(
          right.workItem.dueDate ?? "9999-12-31",
        ) ||
        left.key.localeCompare(right.key)
      );
    });

  const capacityRows = rows.filter(
    (row): row is ResourceRow & {
      capacityMinutes: number;
      availableMinutes: number;
    } =>
      row.capacityMinutes !== undefined && row.availableMinutes !== undefined,
  );
  const totals: ResourcePlanningTotals = {
    capacityMinutes:
      capacityRows.length === 0
        ? undefined
        : capacityRows.reduce(
            (total, row) => total + row.capacityMinutes,
            0,
          ),
    plannedMinutes: rows.reduce(
      (total, row) => total + row.plannedMinutes,
      0,
    ),
    actualMinutes: rows.reduce(
      (total, row) => total + row.actualMinutes,
      0,
    ),
    availableMinutes:
      capacityRows.length === 0
        ? undefined
        : capacityRows.reduce(
            (total, row) => total + row.availableMinutes,
            0,
          ),
    configuredPeople: capacityRows.length,
    overloadedPeople: capacityRows.reduce(
      (total, row) =>
        total + Number(row.plannedMinutes > row.capacityMinutes),
      0,
    ),
  };

  return {
    project,
    weekStart: days[0].date,
    weekEnd: days[days.length - 1].date,
    days,
    rows,
    pool,
    totals,
  };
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
  if (mode === "WORKLOAD") return day.level;
  if (mode === "AVAILABILITY") {
    if (
      day.availableMinutes === undefined ||
      day.capacityMinutes === undefined
    ) {
      return "UNSET";
    }
    if (day.availableMinutes < 0) return "OVERLOADED";
    if (day.availableMinutes === day.capacityMinutes) return "EMPTY";
    if (day.availableMinutes <= day.capacityMinutes * 0.25) return "BALANCED";
    return "AVAILABLE";
  }
  return loadLevel(day.actualMinutes, day.capacityMinutes);
}

export function isProjectItemScheduled(
  workItem: WorkItem,
): workItem is WorkItem & {
  assigneeId: EntityId;
  startDate: IsoDate;
  dueDate: IsoDate;
} {
  return Boolean(workItem.assigneeId && workItem.startDate && workItem.dueDate);
}
