import { DomainError } from "./errors";
import type {
  ActivityEvent,
  DomainState,
  ActiveTimer,
  EntityId,
  Project,
  ProjectStage,
  WorkItem,
  WorkItemType,
  Worklog,
  WorkflowStatus,
} from "./types";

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

export function getWorkItemChildren(
  state: DomainState,
  workItemId: EntityId,
): WorkItem[] {
  return state.workItems.filter((item) => item.parentId === workItemId);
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
