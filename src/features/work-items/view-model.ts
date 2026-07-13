import {
  getEffectiveStageId,
  getProjectOrThrow,
  getWorkItemKey,
  getWorkItemOrThrow,
  getWorkItemTypeOrThrow,
  getWorkflowStatusOrThrow,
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
  commentCount: number;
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
  const reporter = state.users.find((user) => user.id === item.reporterId);
  if (!reporter) {
    throw new Error("У рабочего элемента отсутствует автор.");
  }

  return {
    assignee: item.assigneeId
      ? state.users.find((user) => user.id === item.assigneeId)
      : undefined,
    commentCount: state.comments.filter((comment) => comment.workItemId === item.id)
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
