import ArrowRight from "lucide-react/dist/esm/icons/arrow-right.mjs";
import FolderInput from "lucide-react/dist/esm/icons/folder-input.mjs";
import GitBranch from "lucide-react/dist/esm/icons/git-branch.mjs";
import MessageCircle from "lucide-react/dist/esm/icons/message-circle.mjs";
import Timer from "lucide-react/dist/esm/icons/timer.mjs";
import { useMemo, useRef, useState } from "react";

import { Button } from "../../components/ui/Button";
import { Modal } from "../../components/ui/Modal";
import { VisualSelect } from "../../components/ui/VisualSelect";
import type { ActionResult } from "../../domain/action-result";
import type { MoveWorkItemInput } from "../../domain/commands";
import {
  getWorkItemChildren,
  getWorkItemDescendants,
  getWorkItemKey,
  getWorkItemOrThrow,
} from "../../domain/selectors";
import type {
  DomainState,
  EntityId,
  Project,
  WorkItemType,
  WorkflowStatus,
} from "../../domain/types";
import { getWorkflowForType } from "../../domain/workflow";
import { WorkItemTypeIcon } from "./work-item-visuals";

interface MoveWorkItemDialogProps {
  onDismiss: () => void;
  onMove: (input: MoveWorkItemInput) => ActionResult;
  state: DomainState;
  workItemId: EntityId;
}

function getProjectNextSequence(state: DomainState, project: Project): number {
  return (
    project.nextWorkItemSequence ??
    state.workItems
      .filter((item) => item.projectId === project.id)
      .reduce((maximum, item) => Math.max(maximum, item.sequence), 0) +
      1
  );
}

function getTypeSchemeIds(state: DomainState, project: Project): Set<EntityId> {
  return new Set(
    state.workItemTypeSchemes.find(
      (scheme) => scheme.id === project.typeSchemeId,
    )?.workItemTypeIds ?? [],
  );
}

function getCompatibleRootTypes(
  state: DomainState,
  project: Project,
  workItemId: EntityId,
): WorkItemType[] {
  const schemeIds = getTypeSchemeIds(state, project);
  const directChildren = getWorkItemChildren(state, workItemId);
  return state.workItemTypes.filter(
    (type) =>
      schemeIds.has(type.id) &&
      type.canBeStandalone &&
      directChildren.every((child) => {
        const childType = state.workItemTypes.find(
          (candidate) => candidate.id === child.typeId,
        );
        return Boolean(
          childType &&
            childType.allowedParentTypeIds.includes(type.id) &&
            type.hierarchyLevel < childType.hierarchyLevel,
        );
      }),
  );
}

function getTargetStatuses(
  state: DomainState,
  projectId: EntityId,
  typeId: EntityId,
): WorkflowStatus[] {
  if (!typeId) return [];
  const workflow = getWorkflowForType(state, projectId, typeId);
  return state.workflowStatuses
    .filter((status) => status.workflowId === workflow.id)
    .toSorted((left, right) => left.order - right.order);
}

function selectDefaultStatus(
  state: DomainState,
  currentStatusId: EntityId,
  statuses: WorkflowStatus[],
): WorkflowStatus | undefined {
  const current = state.workflowStatuses.find(
    (status) => status.id === currentStatusId,
  );
  return (
    statuses.find((status) => status.id === currentStatusId) ??
    statuses.find((status) => status.key === current?.key) ??
    statuses.find((status) => status.category === current?.category) ??
    statuses[0]
  );
}

function canMapDescendantStatuses(
  state: DomainState,
  project: Project,
  descendants: readonly { statusId: EntityId; typeId: EntityId }[],
): boolean {
  return descendants.every((descendant) => {
    const currentStatus = state.workflowStatuses.find(
      (status) => status.id === descendant.statusId,
    );
    if (!currentStatus) return false;
    return getTargetStatuses(state, project.id, descendant.typeId).some(
      (status) =>
        status.key === currentStatus.key ||
        status.category === currentStatus.category,
    );
  });
}

export function MoveWorkItemDialog({
  onDismiss,
  onMove,
  state,
  workItemId,
}: MoveWorkItemDialogProps) {
  const item = getWorkItemOrThrow(state, workItemId);
  const sourceProject = state.projects.find(
    (project) => project.id === item.projectId,
  )!;
  const descendants = useMemo(
    () => getWorkItemDescendants(state, item.id),
    [item.id, state],
  );
  const movedItems = useMemo(() => [item, ...descendants], [descendants, item]);
  const descendantTypeIds = useMemo(
    () => new Set(descendants.map((descendant) => descendant.typeId)),
    [descendants],
  );
  const projectOptions = useMemo(
    () =>
      state.projects
        .filter(
          (project) =>
            project.id !== sourceProject.id &&
            project.workspaceId === sourceProject.workspaceId &&
            !project.archivedAt &&
            project.status !== "ARCHIVED" &&
            project.status !== "COMPLETED",
        )
        .map((project) => {
          const schemeIds = getTypeSchemeIds(state, project);
          const compatible =
            [...descendantTypeIds].every((typeId) => schemeIds.has(typeId)) &&
            canMapDescendantStatuses(state, project, descendants) &&
            getCompatibleRootTypes(state, project, item.id).length > 0;
          return { project, compatible };
        }),
    [
      descendantTypeIds,
      descendants,
      item.id,
      sourceProject.id,
      sourceProject.workspaceId,
      state,
    ],
  );
  const firstCompatibleProject = projectOptions.find(
    ({ compatible }) => compatible,
  )?.project;
  const [requestedProjectId, setRequestedProjectId] = useState<EntityId>(
    firstCompatibleProject?.id ?? "",
  );
  const targetProject =
    projectOptions.find(
      ({ compatible, project }) =>
        compatible && project.id === requestedProjectId,
    )?.project ?? firstCompatibleProject;
  const compatibleTypes = targetProject
    ? getCompatibleRootTypes(state, targetProject, item.id)
    : [];
  const [requestedTypeId, setRequestedTypeId] = useState<EntityId>(item.typeId);
  const targetType =
    compatibleTypes.find((type) => type.id === requestedTypeId) ??
    compatibleTypes.find((type) => type.key === "TASK") ??
    compatibleTypes[0];
  const statuses = targetProject && targetType
    ? getTargetStatuses(state, targetProject.id, targetType.id)
    : [];
  const defaultStatus = selectDefaultStatus(state, item.statusId, statuses);
  const [requestedStatusId, setRequestedStatusId] = useState<EntityId>(
    defaultStatus?.id ?? "",
  );
  const targetStatus =
    statuses.find((status) => status.id === requestedStatusId) ?? defaultStatus;
  const targetStages = targetProject
    ? state.stages
        .filter((stage) => stage.projectId === targetProject.id)
        .toSorted((left, right) => left.sequence - right.sequence)
    : [];
  const [requestedStageId, setRequestedStageId] = useState<EntityId>("");
  const targetStage =
    targetStages.find((stage) => stage.id === requestedStageId) ??
    (targetType?.hierarchyLevel === 1 ? targetStages[0] : undefined);
  const [error, setError] = useState<string>();
  const pendingRef = useRef(false);
  const [pending, setPending] = useState(false);
  const oldKey = getWorkItemKey(state, item);
  const newKey = targetProject
    ? `${targetProject.key}-${getProjectNextSequence(state, targetProject)}`
    : undefined;
  const archivedDescendantCount = descendants.filter(
    (descendant) => descendant.archivedAt,
  ).length;
  const relatedComments = state.comments.filter((comment) =>
    movedItems.some((movedItem) => movedItem.id === comment.workItemId),
  ).length;
  const relatedWorklogs = state.worklogs.filter((worklog) =>
    movedItems.some((movedItem) => movedItem.id === worklog.workItemId),
  ).length;

  async function handleMove() {
    if (pendingRef.current) return;
    if (!targetProject || !targetType || !targetStatus) {
      setError("Для переноса нет совместимого проекта, типа или статуса.");
      return;
    }
    if (targetType.hierarchyLevel === 1 && !targetStage) {
      setError("Для эпика выберите этап целевого проекта.");
      return;
    }

    pendingRef.current = true;
    setPending(true);
    setError(undefined);
    try {
      const moved = await onMove({
        projectId: targetProject.id,
        typeId: targetType.id,
        statusId: targetStatus.id,
        ...(targetStage ? { directStageId: targetStage.id } : {}),
      });
      if (moved !== false) onDismiss();
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }

  return (
    <Modal
      open
      size="lg"
      className="move-work-item-dialog"
      title="Переместить задачу"
      description={`${oldKey} · ${item.title}`}
      onDismiss={() => {
        if (!pending) onDismiss();
      }}
      footer={
        <>
          <Button variant="ghost" disabled={pending} onClick={onDismiss}>
            Отмена
          </Button>
          <Button
            variant="primary"
            loading={pending}
            disabled={!targetProject}
            onClick={() => void handleMove()}
          >
            <FolderInput size={16} aria-hidden="true" />
            Переместить
          </Button>
        </>
      }
    >
      <div className="move-work-item-form">
        <div className="move-work-item-summary">
          <span>
            <GitBranch size={16} aria-hidden="true" />
            <strong>{movedItems.length}</strong>
            {movedItems.length === 1 ? " задача" : " задач вместе с иерархией"}
          </span>
          <span>
            <MessageCircle size={16} aria-hidden="true" />
            <strong>{relatedComments}</strong> комментариев
          </span>
          <span>
            <Timer size={16} aria-hidden="true" />
            <strong>{relatedWorklogs}</strong> записей времени
          </span>
        </div>

        <VisualSelect
          ariaLabel="Целевой проект"
          label="Целевой проект"
          menuLabel="Выберите целевой проект"
          onChange={(projectId) => {
            setRequestedProjectId(projectId);
            setRequestedTypeId(item.typeId);
            setRequestedStatusId("");
            setRequestedStageId("");
            setError(undefined);
          }}
          options={projectOptions.map(({ compatible, project }) => ({
            disabled: !compatible,
            description: compatible
              ? project.summary
              : "Схемы типов или статусов не поддерживают всю иерархию задачи",
            label: project.name,
            meta: project.key,
            value: project.id,
          }))}
          searchable={projectOptions.length > 5}
          value={targetProject?.id ?? ""}
        />

        {targetProject && targetType && targetStatus ? (
          <div className="move-work-item-mapping">
            <VisualSelect
              ariaLabel="Тип задачи после переноса"
              label="Тип задачи"
              menuLabel="Выберите тип задачи"
              onChange={(typeId) => {
                setRequestedTypeId(typeId);
                setRequestedStatusId("");
                setRequestedStageId("");
                setError(undefined);
              }}
              options={compatibleTypes.map((type) => ({
                icon: <WorkItemTypeIcon type={type} />,
                label: type.key === "EPIC" ? "Эпик" : type.name,
                value: type.id,
              }))}
              value={targetType.id}
            />
            <VisualSelect
              ariaLabel="Статус после переноса"
              label="Статус"
              menuLabel="Выберите статус"
              onChange={(statusId) => {
                setRequestedStatusId(statusId);
                setError(undefined);
              }}
              options={statuses.map((status) => ({
                icon: (
                  <span
                    className="select-status-dot"
                    style={{ backgroundColor: status.color }}
                  />
                ),
                label: status.name,
                value: status.id,
              }))}
              value={targetStatus.id}
            />
            <VisualSelect
              ariaLabel="Этап после переноса"
              label={targetType.hierarchyLevel === 1 ? "Этап *" : "Этап"}
              menuLabel="Выберите этап"
              onChange={(stageId) => {
                setRequestedStageId(stageId);
                setError(undefined);
              }}
              options={[
                ...(targetType.hierarchyLevel === 1
                  ? []
                  : [{ label: "Без этапа", value: "" }]),
                ...targetStages.map((stage) => ({
                  label: stage.title,
                  meta: `Этап ${stage.sequence}`,
                  value: stage.id,
                })),
              ]}
              value={targetStage?.id ?? ""}
            />
          </div>
        ) : null}

        {oldKey && newKey ? (
          <div className="move-work-item-key-preview" role="status">
            <span>{oldKey}</span>
            <ArrowRight size={16} aria-hidden="true" />
            <strong>{newKey}</strong>
          </div>
        ) : null}

        <p className="move-work-item-note">
          Комментарии, учёт времени, исполнители и связи внутри иерархии сохранятся.
          {archivedDescendantCount > 0
            ? ` Вместе с задачей будет перенесено архивных потомков: ${archivedDescendantCount}.`
            : ""}
        </p>
        {error ? <p className="ui-field__error" role="alert">{error}</p> : null}
        {!firstCompatibleProject ? (
          <p className="ui-field__error" role="alert">
            Нет другого проекта с совместимой схемой типов задач.
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
