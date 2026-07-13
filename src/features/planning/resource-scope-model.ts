import type {
  DomainState,
  EntityId,
  IsoDate,
  Project,
  User,
  WorkItem,
} from "../../domain/types";
import {
  distributeRemainingEstimate,
  getResourceWeek,
  shiftResourceWeek,
  type ResourceDayMetrics,
  type ResourceLoadLevel,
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
  scopePlannedMinutes: number;
  externalPlannedMinutes: number;
  scopeActualMinutes: number;
}

export interface ScopedResourceTaskAllocation {
  workItem: WorkItem;
  project: Project;
  key: string;
  startColumn: number;
  span: number;
  lane: number;
  visiblePlannedMinutes: number;
}

export interface ScopedResourceRow {
  user: User;
  days: ScopedResourceDayMetrics[];
  allocations: ScopedResourceTaskAllocation[];
  projects: Project[];
  laneCount: number;
  capacityMinutes?: number;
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
  isBacklog: boolean;
  missingAssignee: boolean;
  missingDates: boolean;
  missingEstimate: boolean;
}

export interface ScopedResourceTotals {
  capacityMinutes?: number;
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

function hasMissingEstimate(workItem: WorkItem): boolean {
  return (
    workItem.remainingEstimateMinutes === undefined &&
    workItem.originalEstimateMinutes === undefined
  );
}

function loadLevel(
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

function getResourcePeriod(
  anchorDate: IsoDate,
  rangeWeeks: ResourceRangeWeeks,
): ResourceWeekDay[] {
  return Array.from({ length: rangeWeeks }, (_, weekIndex) =>
    getResourceWeek(shiftResourceWeek(anchorDate, weekIndex)),
  ).flat();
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

function mapAllocations(
  workItems: WorkItem[],
  userId: EntityId,
  days: ResourceWeekDay[],
  projectById: Map<EntityId, Project>,
): ScopedResourceTaskAllocation[] {
  const visibleDates = new Set(days.map((day) => day.date));
  const allocations = workItems.flatMap<
    Omit<ScopedResourceTaskAllocation, "lane">
  >((workItem) => {
    if (
      workItem.assigneeId !== userId ||
      !workItem.startDate ||
      !workItem.dueDate
    ) {
      return [];
    }

    const project = projectById.get(workItem.projectId);
    if (!project) return [];
    const covered = days.filter(
      (day) => day.date >= workItem.startDate! && day.date <= workItem.dueDate!,
    );
    if (covered.length === 0) return [];

    const startColumn = days.findIndex((day) => day.date === covered[0].date) + 1;
    const endColumn =
      days.findIndex((day) => day.date === covered[covered.length - 1].date) + 1;
    const visiblePlannedMinutes = distributeRemainingEstimate(workItem).reduce(
      (total, allocation) =>
        visibleDates.has(allocation.date) ? total + allocation.minutes : total,
      0,
    );

    return [
      {
        workItem,
        project,
        key: `${project.key}-${workItem.sequence}`,
        startColumn,
        span: endColumn - startColumn + 1,
        visiblePlannedMinutes,
      },
    ];
  });

  return assignLanes(allocations);
}

function getSchedulableUserIds(
  state: DomainState,
  workspaceId: EntityId,
): Set<EntityId> {
  const activeUserIds = new Set(
    state.users
      .filter((user) => user.status === "ACTIVE")
      .map((user) => user.id),
  );
  return new Set(
    state.workspaceMembers
      .filter(
        (membership) =>
          membership.workspaceId === workspaceId &&
          membership.role !== "VIEWER" &&
          activeUserIds.has(membership.userId),
      )
      .map((membership) => membership.userId),
  );
}

function getScopeUsers(
  state: DomainState,
  scope: ResourcePlanningScope,
  project: Project | undefined,
  peopleItems: WorkItem[],
  peopleItemIds: Set<EntityId>,
  visibleDates: Set<IsoDate>,
): User[] {
  const workspaceId =
    scope.kind === "PROJECT" ? project?.workspaceId : scope.workspaceId;
  if (!workspaceId) return [];

  const schedulableUserIds = getSchedulableUserIds(state, workspaceId);
  const scopeUserIds = new Set<EntityId>();
  if (scope.kind === "WORKSPACE") {
    for (const userId of schedulableUserIds) scopeUserIds.add(userId);
  } else if (project) {
    for (const membership of state.teamMembers) {
      if (
        membership.teamId === project.teamId &&
        schedulableUserIds.has(membership.userId)
      ) {
        scopeUserIds.add(membership.userId);
      }
    }
  }
  for (const item of peopleItems) {
    if (
      item.assigneeId &&
      distributeRemainingEstimate(item).some((allocation) =>
        visibleDates.has(allocation.date),
      )
    ) {
      scopeUserIds.add(item.assigneeId);
    }
  }
  for (const worklog of state.worklogs) {
    if (
      peopleItemIds.has(worklog.workItemId) &&
      visibleDates.has(worklog.workDate)
    ) {
      scopeUserIds.add(worklog.authorId);
    }
  }

  return state.users
    .filter((user) => scopeUserIds.has(user.id))
    .toSorted((left, right) =>
      left.displayName.localeCompare(right.displayName, "ru"),
    );
}

function addAllocationsToMap(
  target: Map<string, number>,
  workItems: WorkItem[],
): void {
  for (const workItem of workItems) {
    if (!workItem.assigneeId) continue;
    for (const allocation of distributeRemainingEstimate(workItem)) {
      const key = `${workItem.assigneeId}:${allocation.date}`;
      target.set(key, (target.get(key) ?? 0) + allocation.minutes);
    }
  }
}

function addWorklogsToMap(
  target: Map<string, number>,
  state: DomainState,
  itemIds: Set<EntityId>,
  visibleDates: Set<IsoDate>,
): void {
  for (const worklog of state.worklogs) {
    if (!itemIds.has(worklog.workItemId) || !visibleDates.has(worklog.workDate)) {
      continue;
    }
    const key = `${worklog.authorId}:${worklog.workDate}`;
    target.set(key, (target.get(key) ?? 0) + worklog.durationMinutes);
  }
}

function rowProjects(
  workItems: WorkItem[],
  userId: EntityId,
  visibleDates: Set<IsoDate>,
  projectById: Map<EntityId, Project>,
): Project[] {
  const projectIds = new Set<EntityId>();
  for (const item of workItems) {
    if (item.assigneeId !== userId) continue;
    if (
      distributeRemainingEstimate(item).some((allocation) =>
        visibleDates.has(allocation.date),
      )
    ) {
      projectIds.add(item.projectId);
    }
  }
  return [...projectIds]
    .flatMap((projectId) => {
      const project = projectById.get(projectId);
      return project ? [project] : [];
    })
    .toSorted((left, right) => left.name.localeCompare(right.name, "ru"));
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
  const visibleDates = new Set(days.map((day) => day.date));
  const projectById = new Map(
    state.projects.map((project) => [project.id, project]),
  );
  const project =
    scope.kind === "PROJECT" ? projectById.get(scope.projectId) : undefined;
  const workspaceId =
    scope.kind === "PROJECT" ? project?.workspaceId : scope.workspaceId;
  const activeProjects = state.projects.filter(
    (candidate) =>
      !candidate.archivedAt &&
      candidate.status !== "ARCHIVED" &&
      candidate.status !== "COMPLETED" &&
      candidate.workspaceId === workspaceId,
  );
  const selectedProjectIds =
    scope.kind === "PROJECT"
      ? new Set([scope.projectId])
      : scope.projectIds && scope.projectIds.length > 0
        ? new Set(scope.projectIds)
        : new Set(activeProjects.map((candidate) => candidate.id));
  const projects =
    scope.kind === "PROJECT"
      ? project && !project.archivedAt
        ? [project]
        : []
      : activeProjects.filter((candidate) =>
          selectedProjectIds.has(candidate.id),
        );
  const visibleProjectIds = new Set(projects.map((candidate) => candidate.id));
  const committedProjectIds = new Set(
    activeProjects.map((candidate) => candidate.id),
  );
  if (scope.kind === "PROJECT" && project && !project.archivedAt) {
    committedProjectIds.add(project.id);
  }
  const statusById = new Map(
    state.workflowStatuses.map((status) => [status.id, status]),
  );
  const isOpen = (workItem: WorkItem) =>
    !workItem.archivedAt &&
    statusById.get(workItem.statusId)?.category !== "DONE";
  const scopeItems = state.workItems.filter((workItem) =>
    visibleProjectIds.has(workItem.projectId),
  );
  const committedItems = state.workItems.filter((workItem) =>
    committedProjectIds.has(workItem.projectId),
  );
  const visibleItems = scopeItems.filter(isOpen);
  const openCommittedItems = committedItems.filter(isOpen);
  const scopePlannedItems = visibleItems.filter(
    (workItem) => workItem.planningBucket !== "BACKLOG",
  );
  const committedPlannedItems = openCommittedItems.filter(
    (workItem) => workItem.planningBucket !== "BACKLOG",
  );
  const visibleItemIds = new Set(scopeItems.map((workItem) => workItem.id));
  const committedItemIds = new Set(
    committedItems.map((workItem) => workItem.id),
  );
  const schedulableUserIds = workspaceId
    ? getSchedulableUserIds(state, workspaceId)
    : new Set<EntityId>();
  const plannedByUserAndDate = new Map<string, number>();
  const scopePlannedByUserAndDate = new Map<string, number>();
  const actualByUserAndDate = new Map<string, number>();
  const scopeActualByUserAndDate = new Map<string, number>();
  addAllocationsToMap(plannedByUserAndDate, committedPlannedItems);
  addAllocationsToMap(scopePlannedByUserAndDate, scopePlannedItems);
  addWorklogsToMap(
    actualByUserAndDate,
    state,
    committedItemIds,
    visibleDates,
  );
  addWorklogsToMap(
    scopeActualByUserAndDate,
    state,
    visibleItemIds,
    visibleDates,
  );

  const rows = getScopeUsers(
    state,
    scope,
    project,
    scope.kind === "WORKSPACE"
      ? committedPlannedItems
      : scopePlannedItems,
    scope.kind === "WORKSPACE" ? committedItemIds : visibleItemIds,
    visibleDates,
  ).map<ScopedResourceRow>((user) => {
    const schedulable = schedulableUserIds.has(user.id);
    const dailyCapacity = schedulable
      ? user.capacityMinutesPerDay
      : undefined;
    const rowDays = days.map<ScopedResourceDayMetrics>((day) => {
      const plannedMinutes =
        plannedByUserAndDate.get(`${user.id}:${day.date}`) ?? 0;
      const scopePlannedMinutes =
        scopePlannedByUserAndDate.get(`${user.id}:${day.date}`) ?? 0;
      const actualMinutes =
        actualByUserAndDate.get(`${user.id}:${day.date}`) ?? 0;
      const scopeActualMinutes =
        scopeActualByUserAndDate.get(`${user.id}:${day.date}`) ?? 0;
      const hasPositiveCapacity =
        dailyCapacity !== undefined && dailyCapacity > 0;

      return {
        date: day.date,
        capacityMinutes: dailyCapacity,
        plannedMinutes,
        scopePlannedMinutes,
        externalPlannedMinutes: Math.max(0, plannedMinutes - scopePlannedMinutes),
        actualMinutes,
        scopeActualMinutes,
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
      scopePlannedItems,
      user.id,
      days,
      projectById,
    );
    const capacityMinutes =
      dailyCapacity === undefined ? undefined : dailyCapacity * days.length;
    const plannedMinutes = rowDays.reduce(
      (total, day) => total + day.plannedMinutes,
      0,
    );
    const scopePlannedMinutes = rowDays.reduce(
      (total, day) => total + day.scopePlannedMinutes,
      0,
    );
    const actualMinutes = rowDays.reduce(
      (total, day) => total + day.actualMinutes,
      0,
    );
    const scopeActualMinutes = rowDays.reduce(
      (total, day) => total + day.scopeActualMinutes,
      0,
    );
    const overloaded = rowDays.some((day) => day.level === "OVERLOADED");

    return {
      user,
      days: rowDays,
      allocations,
      projects: rowProjects(
        committedPlannedItems,
        user.id,
        visibleDates,
        projectById,
      ),
      laneCount: Math.max(
        allocations.reduce(
          (maximum, allocation) => Math.max(maximum, allocation.lane + 1),
          0,
        ),
        1,
      ),
      capacityMinutes,
      plannedMinutes,
      scopePlannedMinutes,
      externalPlannedMinutes: Math.max(0, plannedMinutes - scopePlannedMinutes),
      actualMinutes,
      scopeActualMinutes,
      availableMinutes:
        capacityMinutes === undefined
          ? undefined
          : capacityMinutes - plannedMinutes,
      utilizationPercent:
        capacityMinutes !== undefined && capacityMinutes > 0
          ? Math.round((plannedMinutes / capacityMinutes) * 100)
          : undefined,
      overloaded,
      schedulable,
    };
  });

  const pool = visibleItems
    .filter(
      (workItem) =>
        workItem.planningBucket === "BACKLOG" ||
        !workItem.assigneeId ||
        !workItem.startDate ||
        !workItem.dueDate ||
        hasMissingEstimate(workItem),
    )
    .flatMap<ScopedResourcePoolItem>((workItem) => {
      const itemProject = projectById.get(workItem.projectId);
      return itemProject
        ? [
            {
              workItem,
              project: itemProject,
              key: `${itemProject.key}-${workItem.sequence}`,
              isBacklog: workItem.planningBucket === "BACKLOG",
              missingAssignee: !workItem.assigneeId,
              missingDates: !workItem.startDate || !workItem.dueDate,
              missingEstimate: hasMissingEstimate(workItem),
            },
          ]
        : [];
    })
    .toSorted((left, right) => {
      const incompleteDelta =
        Number(
          right.missingAssignee || right.missingDates || right.missingEstimate,
        ) -
        Number(
          left.missingAssignee || left.missingDates || left.missingEstimate,
        );
      return (
        incompleteDelta ||
        (left.workItem.dueDate ?? "9999-12-31").localeCompare(
          right.workItem.dueDate ?? "9999-12-31",
        ) ||
        left.key.localeCompare(right.key)
      );
    });

  const capacityRows = rows.filter(
    (row): row is ScopedResourceRow & {
      capacityMinutes: number;
      availableMinutes: number;
    } =>
      row.capacityMinutes !== undefined && row.availableMinutes !== undefined,
  );
  const capacityMinutes =
    capacityRows.length === 0
      ? undefined
      : capacityRows.reduce((total, row) => total + row.capacityMinutes, 0);
  const availableMinutes =
    capacityRows.length === 0
      ? undefined
      : capacityRows.reduce((total, row) => total + row.availableMinutes, 0);
  const plannedMinutes = rows.reduce(
    (total, row) => total + row.plannedMinutes,
    0,
  );
  const scopePlannedMinutes = rows.reduce(
    (total, row) => total + row.scopePlannedMinutes,
    0,
  );
  const actualMinutes = rows.reduce(
    (total, row) => total + row.actualMinutes,
    0,
  );
  const scopeActualMinutes = rows.reduce(
    (total, row) => total + row.scopeActualMinutes,
    0,
  );

  return {
    scope,
    ...(project ? { project } : {}),
    projects,
    weekStart: days[0].date,
    weekEnd: days[days.length - 1].date,
    rangeWeeks,
    days,
    rows,
    pool,
    totals: {
      capacityMinutes,
      plannedMinutes,
      scopePlannedMinutes,
      externalPlannedMinutes: Math.max(0, plannedMinutes - scopePlannedMinutes),
      actualMinutes,
      scopeActualMinutes,
      availableMinutes,
      configuredPeople: capacityRows.length,
      overloadedPeople: capacityRows.reduce(
        (total, row) => total + Number(row.overloaded),
        0,
      ),
      activeProjects: projects.length,
    },
  };
}
