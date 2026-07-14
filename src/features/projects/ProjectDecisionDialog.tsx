import { useId, useState } from "react";
import type { FormEvent } from "react";
import CheckCircle2 from "lucide-react/dist/esm/icons/check-circle-2.mjs";
import FileCheck2 from "lucide-react/dist/esm/icons/file-check-2.mjs";
import ListTodo from "lucide-react/dist/esm/icons/list-todo.mjs";

import { Button } from "../../components/ui/Button";
import { Modal } from "../../components/ui/Modal";
import { TextField } from "../../components/ui/TextField";
import {
  VisualSelect,
  type VisualSelectOption,
} from "../../components/ui/VisualSelect";
import type {
  EntityId,
  Project,
  ProjectDecision,
  User,
  WorkItem,
  WorkItemApprovalRequest,
} from "../../domain/types";
import { getCompatibleDecisionApprovals } from "./project-decision-model";

const NONE = "__NONE__";

export interface ProjectDecisionInput {
  approvalRequestId?: EntityId;
  description?: string;
  linkedWorkItemId?: EntityId;
  title: string;
}

export interface ProjectDecisionDialogProps {
  approvalRequests: readonly WorkItemApprovalRequest[];
  initialDecision?: ProjectDecision;
  onDismiss: () => void;
  onSubmit: (input: ProjectDecisionInput) => void | Promise<unknown>;
  open: boolean;
  project: Project;
  users: readonly User[];
  workItems: readonly WorkItem[];
}

export function ProjectDecisionDialog({
  approvalRequests,
  initialDecision,
  onDismiss,
  onSubmit,
  open,
  project,
  users,
  workItems,
}: ProjectDecisionDialogProps) {
  const formId = useId();
  const descriptionId = useId();
  const [title, setTitle] = useState(initialDecision?.title ?? "");
  const [description, setDescription] = useState(
    initialDecision?.description ?? "",
  );
  const [linkedWorkItemId, setLinkedWorkItemId] = useState(
    initialDecision?.linkedWorkItemId ?? NONE,
  );
  const [approvalRequestId, setApprovalRequestId] = useState(
    initialDecision?.approvalRequestId ?? NONE,
  );
  const [submitting, setSubmitting] = useState(false);
  const usersById = new Map(users.map((user) => [user.id, user]));
  const projectItems = workItems
    .filter((item) => item.projectId === project.id && !item.archivedAt)
    .toSorted((left, right) => left.sequence - right.sequence);
  const itemOptions: VisualSelectOption<string>[] = [
    {
      value: NONE,
      label: "Без связанной задачи",
      description: "Решение относится ко всему проекту",
      icon: <ListTodo size={15} />,
    },
    ...projectItems.map((item) => ({
      value: item.id,
      label: `${project.key}-${item.sequence} · ${item.title}`,
      description: "Связанная задача",
      icon: <ListTodo size={15} />,
    })),
  ];
  const terminalApprovals = getCompatibleDecisionApprovals(
    approvalRequests,
    workItems,
    project.id,
    linkedWorkItemId === NONE ? undefined : linkedWorkItemId,
  );
  const approvalOptions: VisualSelectOption<string>[] = [
    {
      value: NONE,
      label: "Без связанного согласования",
      description: "Решение принято вне запроса",
      icon: <FileCheck2 size={15} />,
    },
    ...terminalApprovals.map((request) => {
      const requester = usersById.get(request.requesterId);
      const linkedItem = workItems.find((item) => item.id === request.workItemId);
      return {
        value: request.id,
        label: request.status === "APPROVED" ? "Согласовано" : "Отклонено",
        description: [
          linkedItem ? `${project.key}-${linkedItem.sequence}` : "Запрос",
          requester?.displayName,
        ]
          .filter(Boolean)
          .join(" · "),
        icon: <CheckCircle2 size={15} />,
      };
    }),
  ];

  function resetAndDismiss() {
    setTitle(initialDecision?.title ?? "");
    setDescription(initialDecision?.description ?? "");
    setLinkedWorkItemId(initialDecision?.linkedWorkItemId ?? NONE);
    setApprovalRequestId(initialDecision?.approvalRequestId ?? NONE);
    onDismiss();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const normalizedTitle = title.trim();
    if (!normalizedTitle) return;
    setSubmitting(true);
    try {
      const result = await onSubmit({
        title: normalizedTitle,
        description: description.trim() || undefined,
        linkedWorkItemId:
          linkedWorkItemId === NONE ? undefined : linkedWorkItemId,
        approvalRequestId:
          approvalRequestId === NONE ? undefined : approvalRequestId,
      });
      if (result === false) return;
      resetAndDismiss();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      size="lg"
      title={initialDecision ? "Заменить решение" : "Зафиксировать решение"}
      description={
        initialDecision
          ? "Исходная запись останется в истории, а новое решение станет актуальным."
          : "Запишите принятое решение и контекст, чтобы команда могла вернуться к нему позже."
      }
      onDismiss={resetAndDismiss}
      footer={
        <>
          <Button variant="ghost" onClick={resetAndDismiss}>
            Отмена
          </Button>
          <Button
            variant="primary"
            form={formId}
            type="submit"
            loading={submitting}
            disabled={!title.trim() || submitting}
          >
            {initialDecision ? "Заменить решение" : "Зафиксировать"}
          </Button>
        </>
      }
    >
      <form id={formId} className="decision-dialog" onSubmit={submit}>
        <TextField
          autoFocus
          label="Решение"
          placeholder="Например, выпускать мобильную версию первым этапом"
          maxLength={200}
          required
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
        <label className="decision-dialog__description" htmlFor={descriptionId}>
          <span>Контекст и обоснование</span>
          <textarea
            id={descriptionId}
            className="ui-field__input"
            placeholder="Что решили, почему и какие варианты рассматривали"
            maxLength={10_000}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </label>
        <div className="decision-dialog__links">
          <VisualSelect
            ariaLabel="Связанная задача"
            label="Связанная задача"
            searchable
            options={itemOptions}
            value={linkedWorkItemId}
            onChange={(nextWorkItemId) => {
              setLinkedWorkItemId(nextWorkItemId);
              if (approvalRequestId === NONE) return;
              const selectedApproval = approvalRequests.find(
                (request) => request.id === approvalRequestId,
              );
              if (
                nextWorkItemId === NONE ||
                selectedApproval?.workItemId !== nextWorkItemId
              ) {
                setApprovalRequestId(NONE);
              }
            }}
          />
          <VisualSelect
            ariaLabel="Связанное согласование"
            label="Связанное согласование"
            options={approvalOptions}
            value={approvalRequestId}
            onChange={(nextApprovalRequestId) => {
              setApprovalRequestId(nextApprovalRequestId);
              if (nextApprovalRequestId === NONE) return;
              const selectedApproval = approvalRequests.find(
                (request) => request.id === nextApprovalRequestId,
              );
              if (selectedApproval) {
                setLinkedWorkItemId(selectedApproval.workItemId);
              }
            }}
          />
        </div>
      </form>
    </Modal>
  );
}
