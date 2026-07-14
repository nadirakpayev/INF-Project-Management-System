import type {
  DomainState,
  EntityId,
  IsoDate,
  Project,
  ResourceAbsence,
  ResourceBooking,
  User,
  WorkItem,
} from "../../domain/types";
import {
  distributeMinutes,
  getResourceLoadLevel,
  getResourcePeriod,
  getWorkItemEstimate,
  type ResourceDayMetrics,
  type ResourcePlanningMode,
  type ResourceWeekDay,
} from "./capacity-model";

export const RESOURCE_RANGE_WEEKS = [1, 2, 4] as const;
export type ResourceRangeWeeks = (typeof RESOURCE_RANGE_WEEKS)[number];

export type ResourcePlanningScope =
  | { kind: "PROJECT"; projectId: EntityId }
  | {
      kind: "WORKSPACE";
      workspaceId: EntityId;
      projectIds?: EntityId[];
    };

export interface ScopedResourceDayMetrics extends ResourceDayMetrics {
  scopeConfirmedMinutes: number;
  scopeTentativeMinutes: number;
  scopePlannedMinutes: number;
  externalPlannedMinutes: number;
  scopeActualMinutes: number;
}

export interface ScopedResourceTaskAllocation {
  booking: ResourceBooking;
  workItem?: WorkItem;
  project: Project;
  key: string;
  title: string;
  startColumn: number;
  span: number;
  lane: number;
  visiblePlannedMinutes: number;
}

export interface ScopedResourceRow {
  user: User;
  days: ScopedResourceDayMetrics[];
  allocations: ScopedResourceTaskAllocation[];
  absences: ResourceAbsence[];
  projects: Project[];
  laneCount: number;
  baseCapacityMinutes?: number;
  absenceMinutes: number;
  capacityMinutes?: number;
  confirmedMinutes: number;
  tentativeMinutes: number;
  scopeTentativeMinutes: number;
  plannedMinutes: number;
  scopePlannedMinutes: number;
  externalPlannedMinutes: number;
  actualMinutes: number;
  scopeActualMinutes: number;
  availableMinutes?: number;
  utilizationPercent?: number;
  overloaded: boolean;
  schedulable: boolean;
}

export interface ScopedResourcePoolItem {
  workItem: WorkItem;
  project: Project;
  key: string;
  estimateMinutes?: number;
  bookedMinutes: number;
  remainingMinutes?: number;
  missingEstimate: boolean;
}

export interface ScopedResourceTotals {
  baseCapacityMinutes?: number;
  absenceMinutes: number;
  capacityMinutes?: number;
  confirmedMinutes: number;
  tentativeMinutes: number;
  scopeTentativeMinutes: number;
  plannedMinutes: number;
  scopePlannedMinutes: number;
  externalPlannedMinutes: number;
  actualMinutes: number;
  scopeActualMinutes: number;
  availableMinutes?: number;
  configuredPeople: number;
  overloadedPeople: number;
  activeProjects: number;
}

export interface ScopedResourcePlanningModel {
  scope: ResourcePlanningScope;
  project?: Project;
  projects: Project[];
  weekStart: IsoDate;
  weekEnd: IsoDate;
  rangeWeeks: ResourceRangeWeeks;
  days: ResourceWeekDay[];
  rows: ScopedResourceRow[];
  pool: ScopedResourcePoolItem[];
  totals: ScopedResourceTotals;
}

function assignLanes(
  allocations: Omit<ScopedResourceTaskAllocation, "lane">[],
): ScopedResourceTaskAllocation[] {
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

function getWorkspaceId(
  state: DomainState,
  scope: ResourcePlanningScope,
): EntityId | undefined {
  return scope.kind === "WORKSPACE"
    ? scope.workspaceId
    : state.projects.find((project) => project.id === scope.projectId)
        ?.workspaceId;
}

function activeWorkspaceProjects(
  state: DomainState,
  workspaceId: EntityId,
): Project[] {
  return state.projects.filter(
    (project) =>
      project.workspaceId === workspaceId &&
      !project.archivedAt &&
      project.status !== "ARCHIVED" &&
      project.status !== "COMPLETED",
  );
}

function isBookingInPeriod(
  booking: ResourceBooking,
  start: IsoDate,
  end: IsoDate,
): boolean {
  return booking.startDate <= end && booking.endDate >= start;
}

function isAbsenceInPeriod(
  absence: ResourceAbsence,
  start: IsoDate,
  end: IsoDate,
): boolean {
  return absence.startDate <= end && absence.endDate >= start;
}

function mapAllocations(
  bookings: ResourceBooking[],
  userId: EntityId,
  days: ResourceWeekDay[],
  projectById: Map<EntityId, Project>,
  workItemById: Map<EntityId, WorkItem>,
): ScopedResourceTaskAllocation[] {
  const visibleDates = new Set(days.map((day) => day.date));
  return assignLanes(
    bookings.flatMap<Omit<ScopedResourceTaskAllocation, "lane">>((booking) => {
      if (booking.userId !== userId) return [];
      const project = projectById.get(booking.projectId);
      if (!project) return [];
      const covered = days.filter(
        (day) => day.date >= booking.startDate && day.date <= booking.endDate,
      );
      if (covered.length === 0) return [];
      const startColumn = days.findIndex((day) => day.date === covered[0]!.date) + 1;
      const endColumn =
        days.findIndex((day) => day.date === covered.at(-1)!.date) + 1;
      const workItem = booking.workItemId
        ? workItemById.get(booking.workItemId)
        : undefined;
      const visiblePlannedMinutes = distributeMinutes(
        booking.totalMinutes,
        booking.startDate,
        booking.endDate,
      ).reduce(
        (total, allocation) =>
          visibleDates.has(allocation.date) ? total + allocation.minutes : total,
        0,
      );
      return [{
        booking,
        ...(workItem ? { workItem } : {}),
        project,
        key: workItem ? `${project.key}-${workItem.sequence}` : booking.title ?? project.key,
        title: booking.title ?? workItem?.title ?? "Бронирование ресурса",
        startColumn,
        span: endColumn - startColumn + 1,
        visiblePlannedMinutes,
      }];
    }),
  );
}

function addBookingsToMap(
  bookings: ResourceBooking[],
  confirmed: Map<string, number>,
  tentative: Map<string, number>,
): void {
  for (const booking of bookings) {
    const target = booking.status === "CONFIRMED" ? confirmed : tentative;
    for (const allocation of distributeMinutes(
      booking.totalMinutes,
      booking.startDate,
      booking.endDate,
    )) {
      const key = `${booking.userId}:${allocation.date}`;
      target.set(key, (target.get(key) ?? 0) + allocation.minutes);
    }
  }
}

function addWorklogsToMap(
  target: Map<string, number>,
  state: DomainState,
  workItemIds: Set<EntityId>,
  visibleDates: Set<IsoDate>,
): void {
  for (const worklog of state.worklogs) {
    if (
      !workItemIds.has(worklog.workItemId) ||
      !visibleDates.has(worklog.workDate)
    ) {
      continue;
    }
    const key = `${worklog.authorId}:${worklog.workDate}`;
    target.set(key, (target.get(key) ?? 0) + worklog.durationMinutes);
  }
}

function getSchedulableUserIds(
  state: DomainState,
  workspaceId: EntityId,
): Set<EntityId> {
  const active = new Set(
    state.users.filter((user) => user.status === "ACTIVE").map((user) => user.id),
  );
  return new Set(
    state.workspaceMembers
      .filter(
        (member) =>
          member.workspaceId === workspaceId &&
          member.role !== "VIEWER" &&
          active.has(member.userId),
      )
      .map((member) => member.userId),
  );
}

function absenceMinutesForDay(
  absences: ResourceAbsence[],
  date: IsoDate,
  dailyCapacity?: number,
): number {
  if (dailyCapacity === undefined) return 0;
  const unavailable = absences.reduce((total, absence) => {
    if (absence.startDate > date || absence.endDate < date) return total;
    return total + (absence.unavailableMinutesPerDay ?? dailyCapacity);
  }, 0);
  return Math.min(dailyCapacity, unavailable);
}

export function getScopedModeMinutes(
  day: ScopedResourceDayMetrics,
  mode: ResourcePlanningMode,
): number | undefined {
  if (mode === "AVAILABILITY") return day.availableMinutes;
  if (mode === "ACTUAL") return day.actualMinutes;
  return day.plannedMinutes;
}

export function buildScopedResourcePlanningModel(
  state: DomainState,
  scope: ResourcePlanningScope,
  anchorDate: IsoDate,
  rangeWeeks: ResourceRangeWeeks = 1,
): ScopedResourcePlanningModel {
  const days = getResourcePeriod(anchorDate, rangeWeeks);
  const weekStart = days[0]!.date;
  const weekEnd = days.at(-1)!.date;
  const visibleDates = new Set(days.map((day) => day.date));
  const projectById = new Map(state.projects.map((project) => [project.id, project]));
  const workItemById = new Map(state.workItems.map((item) => [item.id, item]));
  const statusById = new Map(state.workflowStatuses.map((status) => [status.id, status]));
  const workspaceId = getWorkspaceId(state, scope);
  const project = scope.kind === "PROJECT" ? projectById.get(scope.projectId) : undefined;
  if (!workspaceId) {
    return {
      scope,
      projects: [],
      weekStart,
      weekEnd,
      rangeWeeks,
      days,
      rows: [],
      pool: [],
      totals: {
        absenceMinutes: 0,
        confirmedMinutes: 0,
        tentativeMinutes: 0,
        scopeTentativeMinutes: 0,
        plannedMinutes: 0,
        scopePlannedMinutes: 0,
        externalPlannedMinutes: 0,
        actualMinutes: 0,
        scopeActualMinutes: 0,
        configuredPeople: 0,
        overloadedPeople: 0,
        activeProjects: 0,
      },
    };
  }

  const allProjects = activeWorkspaceProjects(state, workspaceId);
  const workspaceProjectIds = new Set(allProjects.map((candidate) => candidate.id));
  const requestedProjectIds =
    scope.kind === "PROJECT"
      ? [scope.projectId]
      : scope.projectIds?.length
        ? scope.projectIds
        : allProjects.map((candidate) => candidate.id);
  const visibleProjectIds = new Set(
    requestedProjectIds.filter((projectId) => workspaceProjectIds.has(projectId)),
  );
  const projects = allProjects.filter((candidate) => visibleProjectIds.has(candidate.id));
  const workspaceBookings = state.resourceBookings.filter(
    (booking) =>
      booking.workspaceId === workspaceId &&
      workspaceProjectIds.has(booking.projectId) &&
      isBookingInPeriod(booking, weekStart, weekEnd) &&
      (!booking.workItemId || (() => {
        const linkedItem = workItemById.get(booking.workItemId);
        return Boolean(
          linkedItem &&
          !linkedItem.archivedAt &&
          statusById.get(linkedItem.statusId)?.category !== "DONE",
        );
      })()),
  );
  const scopeBookings = workspaceBookings.filter((booking) =>
    visibleProjectIds.has(booking.projectId),
  );
  const workspaceAbsences = state.resourceAbsences.filter(
    (absence) =>
      absence.workspaceId === workspaceId &&
      isAbsenceInPeriod(absence, weekStart, weekEnd),
  );

  const workspaceConfirmed = new Map<string, number>();
  const workspaceTentative = new Map<string, number>();
  const scopeConfirmed = new Map<string, number>();
  const scopeTentative = new Map<string, number>();
  addBookingsToMap(workspaceBookings, workspaceConfirmed, workspaceTentative);
  addBookingsToMap(scopeBookings, scopeConfirmed, scopeTentative);

  const workspaceItemIds = new Set(
    state.workItems
      .filter((item) => workspaceProjectIds.has(item.projectId))
      .map((item) => item.id),
  );
  const scopeItemIds = new Set(
    state.workItems
      .filter((item) => visibleProjectIds.has(item.projectId))
      .map((item) => item.id),
  );
  const actual = new Map<string, number>();
  const scopeActual = new Map<string, number>();
  addWorklogsToMap(actual, state, workspaceItemIds, visibleDates);
  addWorklogsToMap(scopeActual, state, scopeItemIds, visibleDates);

  const schedulableIds = getSchedulableUserIds(state, workspaceId);
  const visibleUserIds = new Set<EntityId>(schedulableIds);
  for (const booking of workspaceBookings) visibleUserIds.add(booking.userId);
  for (const absence of workspaceAbsences) visibleUserIds.add(absence.userId);
  for (const worklog of state.worklogs) {
    if (workspaceItemIds.has(worklog.workItemId) && visibleDates.has(worklog.workDate)) {
      visibleUserIds.add(worklog.authorId);
    }
  }

  const rows = state.users
    .filter((user) => visibleUserIds.has(user.id))
    .toSorted((left, right) => left.displayName.localeCompare(right.displayName, "ru"))
    .map<ScopedResourceRow>((user) => {
      const schedulable = schedulableIds.has(user.id);
      const dailyCapacity = schedulable ? user.capacityMinutesPerDay : undefined;
      const absences = workspaceAbsences.filter((absence) => absence.userId === user.id);
      const rowDays = days.map<ScopedResourceDayMetrics>((day) => {
        const key = `${user.id}:${day.date}`;
        const confirmedMinutes = workspaceConfirmed.get(key) ?? 0;
        const tentativeMinutes = workspaceTentative.get(key) ?? 0;
        const scopeConfirmedMinutes = scopeConfirmed.get(key) ?? 0;
        const scopeTentativeMinutes = scopeTentative.get(key) ?? 0;
        // Tentative bookings remain visible and reserve task scope, but do not
        // consume confirmed capacity until a manager confirms them.
        const plannedMinutes = confirmedMinutes;
        const scopePlannedMinutes = scopeConfirmedMinutes;
        const absenceMinutes = absenceMinutesForDay(absences, day.date, dailyCapacity);
        const capacityMinutes =
          dailyCapacity === undefined ? undefined : Math.max(0, dailyCapacity - absenceMinutes);
        const actualMinutes = actual.get(key) ?? 0;
        const hasCapacity = capacityMinutes !== undefined && capacityMinutes > 0;
        return {
          date: day.date,
          baseCapacityMinutes: dailyCapacity,
          absenceMinutes,
          capacityMinutes,
          confirmedMinutes,
          tentativeMinutes,
          plannedMinutes,
          scopeConfirmedMinutes,
          scopeTentativeMinutes,
          scopePlannedMinutes,
          externalPlannedMinutes: Math.max(0, plannedMinutes - scopePlannedMinutes),
          actualMinutes,
          scopeActualMinutes: scopeActual.get(key) ?? 0,
          availableMinutes:
            capacityMinutes === undefined ? undefined : capacityMinutes - plannedMinutes,
          plannedUtilizationPercent: hasCapacity
            ? Math.round((plannedMinutes / capacityMinutes) * 100)
            : undefined,
          actualUtilizationPercent: hasCapacity
            ? Math.round((actualMinutes / capacityMinutes) * 100)
            : undefined,
          level: getResourceLoadLevel(plannedMinutes, capacityMinutes),
        };
      });
      const allocations = mapAllocations(
        scopeBookings,
        user.id,
        days,
        projectById,
        workItemById,
      );
      const projectsForUser = [
        ...new Set(
          workspaceBookings
            .filter((booking) => booking.userId === user.id)
            .map((booking) => booking.projectId),
        ),
      ].flatMap((projectId) => {
        const candidate = projectById.get(projectId);
        return candidate ? [candidate] : [];
      });
      const sum = (selector: (day: ScopedResourceDayMetrics) => number) =>
        rowDays.reduce((total, day) => total + selector(day), 0);
      const configured = rowDays.some((day) => day.baseCapacityMinutes !== undefined);
      const baseCapacityMinutes = configured ? sum((day) => day.baseCapacityMinutes ?? 0) : undefined;
      const capacityMinutes = configured ? sum((day) => day.capacityMinutes ?? 0) : undefined;
      const confirmedMinutes = sum((day) => day.confirmedMinutes);
      const tentativeMinutes = sum((day) => day.tentativeMinutes);
      const scopeTentativeMinutes = sum((day) => day.scopeTentativeMinutes);
      const plannedMinutes = confirmedMinutes;
      const scopePlannedMinutes = sum((day) => day.scopePlannedMinutes);
      const actualMinutes = sum((day) => day.actualMinutes);
      return {
        user,
        days: rowDays,
        allocations,
        absences,
        projects: projectsForUser,
        laneCount: Math.max(allocations.reduce((max, item) => Math.max(max, item.lane + 1), 0), 1),
        baseCapacityMinutes,
        absenceMinutes: sum((day) => day.absenceMinutes),
        capacityMinutes,
        confirmedMinutes,
        tentativeMinutes,
        scopeTentativeMinutes,
        plannedMinutes,
        scopePlannedMinutes,
        externalPlannedMinutes: Math.max(0, plannedMinutes - scopePlannedMinutes),
        actualMinutes,
        scopeActualMinutes: sum((day) => day.scopeActualMinutes),
        availableMinutes: capacityMinutes === undefined ? undefined : capacityMinutes - plannedMinutes,
        utilizationPercent:
          capacityMinutes !== undefined && capacityMinutes > 0
            ? Math.round((plannedMinutes / capacityMinutes) * 100)
            : undefined,
        overloaded: rowDays.some((day) => day.level === "OVERLOADED"),
        schedulable,
      };
    });

  const allBookingsByWorkItem = new Map<EntityId, number>();
  for (const booking of state.resourceBookings) {
    if (!booking.workItemId) continue;
    allBookingsByWorkItem.set(
      booking.workItemId,
      (allBookingsByWorkItem.get(booking.workItemId) ?? 0) + booking.totalMinutes,
    );
  }
  const pool = state.workItems
    .filter(
      (item) =>
        visibleProjectIds.has(item.projectId) &&
        !item.archivedAt &&
        statusById.get(item.statusId)?.category !== "DONE",
    )
    .flatMap<ScopedResourcePoolItem>((workItem) => {
      const itemProject = projectById.get(workItem.projectId);
      if (!itemProject) return [];
      const estimateMinutes = getWorkItemEstimate(workItem);
      const bookedMinutes = allBookingsByWorkItem.get(workItem.id) ?? 0;
      const remainingMinutes =
        estimateMinutes === undefined ? undefined : Math.max(0, estimateMinutes - bookedMinutes);
      if (remainingMinutes === 0) return [];
      return [{
        workItem,
        project: itemProject,
        key: `${itemProject.key}-${workItem.sequence}`,
        estimateMinutes,
        bookedMinutes,
        remainingMinutes,
        missingEstimate: estimateMinutes === undefined,
      }];
    })
    .toSorted(
      (left, right) =>
        Number(right.missingEstimate) - Number(left.missingEstimate) ||
        (right.remainingMinutes ?? 0) - (left.remainingMinutes ?? 0) ||
        left.key.localeCompare(right.key),
    );

  const configuredRows = rows.filter((row) => row.capacityMinutes !== undefined);
  const sumRows = (selector: (row: ScopedResourceRow) => number) =>
    rows.reduce((total, row) => total + selector(row), 0);
  const capacityMinutes = configuredRows.length
    ? configuredRows.reduce((total, row) => total + (row.capacityMinutes ?? 0), 0)
    : undefined;
  return {
    scope,
    ...(project ? { project } : {}),
    projects,
    weekStart,
    weekEnd,
    rangeWeeks,
    days,
    rows,
    pool,
    totals: {
      baseCapacityMinutes: configuredRows.length
        ? configuredRows.reduce((total, row) => total + (row.baseCapacityMinutes ?? 0), 0)
        : undefined,
      absenceMinutes: sumRows((row) => row.absenceMinutes),
      capacityMinutes,
      confirmedMinutes: sumRows((row) => row.confirmedMinutes),
      tentativeMinutes: sumRows((row) => row.tentativeMinutes),
      scopeTentativeMinutes: sumRows((row) => row.scopeTentativeMinutes),
      plannedMinutes: sumRows((row) => row.plannedMinutes),
      scopePlannedMinutes: sumRows((row) => row.scopePlannedMinutes),
      externalPlannedMinutes: sumRows((row) => row.externalPlannedMinutes),
      actualMinutes: sumRows((row) => row.actualMinutes),
      scopeActualMinutes: sumRows((row) => row.scopeActualMinutes),
      availableMinutes:
        capacityMinutes === undefined
          ? undefined
          : capacityMinutes - sumRows((row) => row.plannedMinutes),
      configuredPeople: configuredRows.length,
      overloadedPeople: rows.filter((row) => row.overloaded).length,
      activeProjects: projects.length,
    },
  };
}
