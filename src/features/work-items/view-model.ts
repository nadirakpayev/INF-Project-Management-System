import {
  getEffectiveStageId,
  getProjectOrThrow,
  getWorkItemChildren,
  getWorkItemKey,
  getWorkItemOrThrow,
  getWorkItemTypeOrThrow,
  getWorkflowStatusOrThrow,
  isWorkItemDone,
} from "../../domain/selectors";
import type {
  DomainState,
  Project,
  ProjectStage,
  User,
  WorkItem,
  WorkItemType,
  WorkflowStatus,
} from "../../domain/types";

export interface WorkItemView {
  assignee?: User;
  childCount: number;
  commentCount: number;
  completedChildCount: number;
  effectiveStage?: ProjectStage;
  item: WorkItem;
  key: string;
  parent?: WorkItem;
  project: Project;
  reporter: User;
  status: WorkflowStatus;
  type: WorkItemType;
}

export function buildWorkItemView(
  state: DomainState,
  item: WorkItem,
): WorkItemView {
  const effectiveStageId = getEffectiveStageId(state, item);
  const children = getWorkItemChildren(state, item.id, { includeArchived: false });
  const reporter = state.users.find((user) => user.id === item.reporterId);
  if (!reporter) {
    throw new Error("У рабочего элемента отсутствует автор.");
  }

  return {
    assignee: item.assigneeId
      ? state.users.find((user) => user.id === item.assigneeId)
      : undefined,
    childCount: children.length,
    commentCount: state.comments.filter((comment) => comment.workItemId === item.id)
      .length,
    completedChildCount: children.filter((child) => isWorkItemDone(state, child))
      .length,
    effectiveStage: effectiveStageId
      ? state.stages.find((stage) => stage.id === effectiveStageId)
      : undefined,
    item,
    key: getWorkItemKey(state, item),
    parent: item.parentId
      ? getWorkItemOrThrow(state, item.parentId)
      : undefined,
    project: getProjectOrThrow(state, item.projectId),
    reporter,
    status: getWorkflowStatusOrThrow(state, item.statusId),
    type: getWorkItemTypeOrThrow(state, item.typeId),
  };
}

export function buildWorkItemViews(
  state: DomainState,
  items: WorkItem[],
): WorkItemView[] {
  return items.map((item) => buildWorkItemView(state, item));
}
