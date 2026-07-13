import { DomainError } from "./errors";
import { assertPermission } from "./permissions";
import {
  getProjectOrThrow,
  getWorkItemOrThrow,
  getWorkflowStatusOrThrow,
} from "./selectors";
import type {
  DomainState,
  EntityId,
  WorkItem,
  Workflow,
  WorkflowStatus,
  WorkflowTransition,
} from "./types";

export function getWorkflowForType(
  state: DomainState,
  projectId: EntityId,
  typeId: EntityId,
): Workflow {
  const project = getProjectOrThrow(state, projectId);
  const scheme = state.workflowSchemes.find(
    (candidate) => candidate.id === project.workflowSchemeId,
  );
  const workflowId = scheme?.typeToWorkflowMap[typeId];
  const workflow = state.workflows.find(
    (candidate) => candidate.id === workflowId,
  );

  if (!scheme || !workflow) {
    throw new DomainError(
      "INVALID_INPUT",
      "Для выбранного типа не настроен workflow.",
      { projectId, typeId },
    );
  }

  return workflow;
}

export function getInitialStatusForType(
  state: DomainState,
  projectId: EntityId,
  typeId: EntityId,
): WorkflowStatus {
  const workflow = getWorkflowForType(state, projectId, typeId);
  const status = state.workflowStatuses
    .filter(
      (candidate) =>
        candidate.workflowId === workflow.id && candidate.category === "TODO",
    )
    .sort((left, right) => left.order - right.order)[0];

  if (!status) {
    throw new DomainError(
      "INVALID_INPUT",
      "В workflow отсутствует начальный статус.",
      { workflowId: workflow.id },
    );
  }

  return status;
}

export function getAvailableTransitionsForItem(
  state: DomainState,
  workItemOrId: WorkItem | EntityId,
  actorId?: EntityId,
): WorkflowTransition[] {
  const workItem =
    typeof workItemOrId === "string"
      ? getWorkItemOrThrow(state, workItemOrId)
      : workItemOrId;
  const project = getProjectOrThrow(state, workItem.projectId);
  if (actorId) {
    assertPermission(
      state,
      actorId,
      "TRANSITION_WORK_ITEMS",
      project.workspaceId,
    );
  }

  const workflow = getWorkflowForType(state, workItem.projectId, workItem.typeId);
  return state.workflowTransitions.filter(
    (transition) =>
      transition.workflowId === workflow.id &&
      (transition.fromStatusId === "ANY" ||
        transition.fromStatusId === workItem.statusId) &&
      transition.toStatusId !== workItem.statusId,
  );
}

export function assertTransitionAvailable(
  state: DomainState,
  workItemId: EntityId,
  transitionId: EntityId,
  actorId: EntityId,
): WorkflowTransition {
  const transition = getAvailableTransitionsForItem(
    state,
    workItemId,
    actorId,
  ).find((candidate) => candidate.id === transitionId);

  if (!transition) {
    throw new DomainError(
      "INVALID_TRANSITION",
      "Этот переход недоступен из текущего статуса.",
      { workItemId, transitionId },
    );
  }

  getWorkflowStatusOrThrow(state, transition.toStatusId);
  return transition;
}

