import { DomainError } from "./errors";
import type {
  ActivityEvent,
  DomainState,
  ActiveTimer,
  EntityId,
  Project,
  ProjectStage,
  ResourceAbsence,
  ResourceBooking,
  WorkItem,
  WorkItemType,
  Worklog,
  WorkflowStatus,
} from "./types";

export interface WorkItemHierarchyOptions {
  /**
   * Existing hierarchy selectors historically returned archived work items.
   * Keep that behavior by default and let UI callers explicitly hide them.
   */
  includeArchived?: boolean;
}

export interface WorkItemHierarchyProgress {
  totalCount: number;
  completedCount: number;
  remainingCount: number;
  percent: number;
}

function activityEntityId(
  record: Record<string, unknown> | undefined,
  key: string,
): EntityId | undefined {
  const value = record?.[key];
  return typeof value === "string" && value ? value : undefined;
}

export function getActivityWorkItemId(
  state: DomainState,
  event: ActivityEvent,
): EntityId | undefined {
  if (event.entityType === "WORK_ITEM") return event.entityId;
  if (event.entityType === "COMMENT") {
    return state.comments.find((comment) => comment.id === event.entityId)?.workItemId;
  }
  if (event.entityType === "WORKLOG") {
    return (
      state.worklogs.find((worklog) => worklog.id === event.entityId)?.workItemId ??
      activityEntityId(event.metadata, "workItemId") ??
      activityEntityId(event.after, "workItemId") ??
      activityEntityId(event.before, "workItemId")
    );
  }
  if (event.entityType === "RESOURCE_BOOKING") {
    return (
      state.resourceBookings.find((booking) => booking.id === event.entityId)
        ?.workItemId ??
      activityEntityId(event.metadata, "workItemId") ??
      activityEntityId(event.after, "workItemId") ??
      activityEntityId(event.before, "workItemId")
    );
  }
  return undefined;
}

export function getProjectOrThrow(
  state: DomainState,
  projectId: EntityId,
): Project {
  const project = state.projects.find((candidate) => candidate.id === projectId);
  if (!project) {
    throw new DomainError("NOT_FOUND", "Проект не найден.", { projectId });
  }
  return project;
}

export function getStageOrThrow(
  state: DomainState,
  stageId: EntityId,
): ProjectStage {
  const stage = state.stages.find((candidate) => candidate.id === stageId);
  if (!stage) {
    throw new DomainError("NOT_FOUND", "Этап не найден.", { stageId });
  }
  return stage;
}

export function getWorkItemOrThrow(
  state: DomainState,
  workItemId: EntityId,
): WorkItem {
  const workItem = state.workItems.find(
    (candidate) => candidate.id === workItemId,
  );
  if (!workItem) {
    throw new DomainError("NOT_FOUND", "Рабочий элемент не найден.", {
      workItemId,
    });
  }
  return workItem;
}

export function getWorklogOrThrow(
  state: DomainState,
  worklogId: EntityId,
): Worklog {
  const worklog = state.worklogs.find((candidate) => candidate.id === worklogId);
  if (!worklog) {
    throw new DomainError("NOT_FOUND", "Запись времени не найдена.", {
      worklogId,
    });
  }
  return worklog;
}

export function getResourceBookingOrThrow(
  state: DomainState,
  bookingId: EntityId,
): ResourceBooking {
  const booking = state.resourceBookings.find(
    (candidate) => candidate.id === bookingId,
  );
  if (!booking) {
    throw new DomainError("NOT_FOUND", "Бронирование ресурса не найдено.", {
      bookingId,
    });
  }
  return booking;
}

export function getResourceAbsenceOrThrow(
  state: DomainState,
  absenceId: EntityId,
): ResourceAbsence {
  const absence = state.resourceAbsences.find(
    (candidate) => candidate.id === absenceId,
  );
  if (!absence) {
    throw new DomainError("NOT_FOUND", "Отсутствие ресурса не найдено.", {
      absenceId,
    });
  }
  return absence;
}

/** Tentative reservations stay visible but never consume confirmed capacity. */
export function getCapacityResourceBookings(
  state: DomainState,
  workspaceId: EntityId,
  userId?: EntityId,
): ResourceBooking[] {
  return state.resourceBookings.filter(
    (booking) =>
      booking.workspaceId === workspaceId &&
      booking.status === "CONFIRMED" &&
      (userId === undefined || booking.userId === userId),
  );
}

export function getActiveTimerForUser(
  state: DomainState,
  userId: EntityId,
): ActiveTimer | undefined {
  return state.activeTimers.find((timer) => timer.userId === userId);
}

export function getWorkItemTimeSpentMinutes(
  state: DomainState,
  workItemId: EntityId,
): number {
  getWorkItemOrThrow(state, workItemId);
  return state.worklogs
    .filter((worklog) => worklog.workItemId === workItemId)
    .reduce((total, worklog) => total + worklog.durationMinutes, 0);
}

export function getWorkItemTypeOrThrow(
  state: DomainState,
  typeId: EntityId,
): WorkItemType {
  const workItemType = state.workItemTypes.find(
    (candidate) => candidate.id === typeId,
  );
  if (!workItemType) {
    throw new DomainError("NOT_FOUND", "Тип рабочего элемента не найден.", {
      typeId,
    });
  }
  return workItemType;
}

export function getWorkflowStatusOrThrow(
  state: DomainState,
  statusId: EntityId,
): WorkflowStatus {
  const status = state.workflowStatuses.find(
    (candidate) => candidate.id === statusId,
  );
  if (!status) {
    throw new DomainError("NOT_FOUND", "Статус workflow не найден.", {
      statusId,
    });
  }
  return status;
}

export function getWorkItemKey(
  state: DomainState,
  workItemOrId: WorkItem | EntityId,
): string {
  const workItem =
    typeof workItemOrId === "string"
      ? getWorkItemOrThrow(state, workItemOrId)
      : workItemOrId;
  const project = getProjectOrThrow(state, workItem.projectId);
  return `${project.key}-${workItem.sequence}`;
}

export function getEffectiveStageId(
  state: DomainState,
  workItemOrId: WorkItem | EntityId,
): EntityId | undefined {
  let current =
    typeof workItemOrId === "string"
      ? getWorkItemOrThrow(state, workItemOrId)
      : workItemOrId;
  const visited = new Set<EntityId>();

  while (current.parentId) {
    if (visited.has(current.id)) {
      throw new DomainError(
        "PARENT_CYCLE",
        "Обнаружен цикл в иерархии рабочих элементов.",
        { workItemId: current.id },
      );
    }
    visited.add(current.id);
    current = getWorkItemOrThrow(state, current.parentId);
  }

  return current.directStageId;
}

function shouldIncludeHierarchyItem(
  item: WorkItem,
  options: WorkItemHierarchyOptions,
): boolean {
  return (options.includeArchived ?? true) || item.archivedAt === undefined;
}

function parentCycleError(workItemId: EntityId): DomainError {
  return new DomainError(
    "PARENT_CYCLE",
    "Обнаружен цикл в иерархии рабочих элементов.",
    { workItemId },
  );
}

/** Returns the direct parent, if one exists. */
export function getWorkItemParent(
  state: DomainState,
  workItemOrId: WorkItem | EntityId,
): WorkItem | undefined {
  const workItem =
    typeof workItemOrId === "string"
      ? getWorkItemOrThrow(state, workItemOrId)
      : workItemOrId;
  if (!workItem.parentId) return undefined;
  if (workItem.parentId === workItem.id) throw parentCycleError(workItem.id);
  return getWorkItemOrThrow(state, workItem.parentId);
}

/**
 * Returns ancestors in breadcrumb order: root first, direct parent last.
 * Traversal is cycle-safe even when the state was restored from corrupted data.
 */
export function getWorkItemAncestors(
  state: DomainState,
  workItemOrId: WorkItem | EntityId,
  options: WorkItemHierarchyOptions = {},
): WorkItem[] {
  const workItem =
    typeof workItemOrId === "string"
      ? getWorkItemOrThrow(state, workItemOrId)
      : workItemOrId;
  const visited = new Set<EntityId>([workItem.id]);
  const ancestors: WorkItem[] = [];
  let current = workItem;

  while (current.parentId) {
    if (visited.has(current.parentId)) throw parentCycleError(workItem.id);
    visited.add(current.parentId);
    const parent = getWorkItemOrThrow(state, current.parentId);
    if (shouldIncludeHierarchyItem(parent, options)) ancestors.push(parent);
    current = parent;
  }

  return ancestors.reverse();
}

/** Returns the complete breadcrumb path, including the selected work item. */
export function getWorkItemPath(
  state: DomainState,
  workItemOrId: WorkItem | EntityId,
  options: WorkItemHierarchyOptions = {},
): WorkItem[] {
  const workItem =
    typeof workItemOrId === "string"
      ? getWorkItemOrThrow(state, workItemOrId)
      : workItemOrId;
  return [
    ...getWorkItemAncestors(state, workItem, options),
    // The selected item always remains the final breadcrumb, even when an
    // archived-ancestor filter is active.
    workItem,
  ];
}

export function getWorkItemChildren(
  state: DomainState,
  workItemId: EntityId,
  options: WorkItemHierarchyOptions = {},
): WorkItem[] {
  getWorkItemOrThrow(state, workItemId);
  return state.workItems.filter(
    (item) =>
      item.parentId === workItemId && shouldIncludeHierarchyItem(item, options),
  );
}

/**
 * Returns all descendants in stable pre-order. Direct children retain the order
 * from state.workItems and each child's subtree follows immediately after it.
 */
export function getWorkItemDescendants(
  state: DomainState,
  workItemId: EntityId,
  options: WorkItemHierarchyOptions = {},
): WorkItem[] {
  getWorkItemOrThrow(state, workItemId);
  const childrenByParent = new Map<EntityId, WorkItem[]>();
  for (const item of state.workItems) {
    if (!item.parentId) continue;
    const siblings = childrenByParent.get(item.parentId) ?? [];
    siblings.push(item);
    childrenByParent.set(item.parentId, siblings);
  }

  const visited = new Set<EntityId>([workItemId]);
  const descendants: WorkItem[] = [];

  const visit = (parentId: EntityId): void => {
    for (const child of childrenByParent.get(parentId) ?? []) {
      if (visited.has(child.id)) throw parentCycleError(workItemId);
      visited.add(child.id);
      if (shouldIncludeHierarchyItem(child, options)) descendants.push(child);
      // Archived nodes are still traversed so filtering cannot hide a cycle.
      visit(child.id);
    }
  };

  visit(workItemId);
  return descendants;
}

/** Strict relationship check: an item is not considered its own descendant. */
export function isWorkItemDescendantOf(
  state: DomainState,
  workItemId: EntityId,
  ancestorId: EntityId,
): boolean {
  getWorkItemOrThrow(state, workItemId);
  if (workItemId === ancestorId) {
    getWorkItemOrThrow(state, ancestorId);
    return false;
  }
  return getWorkItemDescendants(state, ancestorId).some(
    (item) => item.id === workItemId,
  );
}

/** Progress of all descendants; archived descendants are ignored by default. */
export function getWorkItemHierarchyProgress(
  state: DomainState,
  workItemId: EntityId,
  options: WorkItemHierarchyOptions = {},
): WorkItemHierarchyProgress {
  const descendants = getWorkItemDescendants(state, workItemId, {
    includeArchived: options.includeArchived ?? false,
  });
  const completedCount = descendants.filter((item) =>
    isWorkItemDone(state, item),
  ).length;
  const totalCount = descendants.length;
  return {
    totalCount,
    completedCount,
    remainingCount: totalCount - completedCount,
    percent: totalCount === 0 ? 0 : Math.round((completedCount / totalCount) * 100),
  };
}

export function getProjectWorkItems(
  state: DomainState,
  projectId: EntityId,
  includeArchived = false,
): WorkItem[] {
  return state.workItems.filter(
    (item) =>
      item.projectId === projectId &&
      (includeArchived || item.archivedAt === undefined),
  );
}

export function isWorkItemDone(
  state: DomainState,
  workItem: WorkItem,
): boolean {
  return getWorkflowStatusOrThrow(state, workItem.statusId).category === "DONE";
}

function calculateProgress(items: WorkItem[], state: DomainState): number {
  const counted = items.filter((item) => {
    const type = getWorkItemTypeOrThrow(state, item.typeId);
    return !item.archivedAt && type.hierarchyLevel >= 2;
  });
  if (counted.length === 0) {
    return 0;
  }
  const completed = counted.filter((item) => isWorkItemDone(state, item)).length;
  return Math.round((completed / counted.length) * 100);
}

export function getStageProgress(
  state: DomainState,
  stageId: EntityId,
): number {
  const stage = getStageOrThrow(state, stageId);
  const items = getProjectWorkItems(state, stage.projectId).filter(
    (item) => getEffectiveStageId(state, item) === stageId,
  );
  return calculateProgress(items, state);
}

export function getProjectProgress(
  state: DomainState,
  projectId: EntityId,
): number {
  getProjectOrThrow(state, projectId);
  return calculateProgress(getProjectWorkItems(state, projectId), state);
}

export function isOverdue(
  state: DomainState,
  workItem: WorkItem,
  today: string,
): boolean {
  return Boolean(
    workItem.dueDate && workItem.dueDate < today && !isWorkItemDone(state, workItem),
  );
}

export function isDueToday(
  state: DomainState,
  workItem: WorkItem,
  today: string,
): boolean {
  return workItem.dueDate === today && !isWorkItemDone(state, workItem);
}
