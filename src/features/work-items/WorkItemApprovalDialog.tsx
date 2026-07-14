import { useId, useMemo, useState } from "react";
import type { FormEvent } from "react";
import Search from "lucide-react/dist/esm/icons/search.mjs";

import { Avatar } from "../../components/ui/Avatar";
import { Button } from "../../components/ui/Button";
import { Modal } from "../../components/ui/Modal";
import { TextField } from "../../components/ui/TextField";
import type { EntityId, User } from "../../domain/types";

export interface ApprovalRequestDialogProps {
  currentUserId: EntityId;
  onDismiss: () => void;
  onSubmit: (approverIds: EntityId[]) => void | Promise<unknown>;
  open: boolean;
  users: readonly User[];
}

export function ApprovalRequestDialog({
  currentUserId,
  onDismiss,
  onSubmit,
  open,
  users,
}: ApprovalRequestDialogProps) {
  const formId = useId();
  const [query, setQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<EntityId[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const candidates = useMemo(
    () =>
      users
        .filter(
          (user) =>
            user.status === "ACTIVE" &&
            user.id !== currentUserId &&
            (!normalizedQuery ||
              `${user.displayName} ${user.email}`
                .toLocaleLowerCase()
                .includes(normalizedQuery)),
        )
        .toSorted((left, right) =>
          left.displayName.localeCompare(right.displayName, "ru"),
        ),
    [currentUserId, normalizedQuery, users],
  );

  function dismiss() {
    setQuery("");
    setSelectedIds([]);
    onDismiss();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (selectedIds.length === 0 || selectedIds.length > 10) return;
    setSubmitting(true);
    try {
      const result = await onSubmit(selectedIds);
      if (result === false) return;
      dismiss();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      title="Запросить согласование"
      description="Задача будет согласована, когда каждый выбранный участник ответит «Согласовать»."
      onDismiss={dismiss}
      footer={
        <>
          <Button variant="ghost" onClick={dismiss}>
            Отмена
          </Button>
          <Button
            variant="primary"
            form={formId}
            type="submit"
            loading={submitting}
            disabled={selectedIds.length === 0 || submitting}
          >
            Отправить запрос
          </Button>
        </>
      }
    >
      <form id={formId} className="approval-dialog" onSubmit={submit}>
        <TextField
          label="Найти согласующего"
          hideLabel
          placeholder="Имя или почта"
          leadingIcon={<Search size={15} />}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <div className="approval-dialog__selection-copy" aria-live="polite">
          Выбрано: {selectedIds.length} из 10
        </div>
        <fieldset className="approval-dialog__users">
          <legend className="sr-only">Согласующие</legend>
          {candidates.map((user) => {
            const selected = selectedIds.includes(user.id);
            return (
              <label key={user.id} className="approval-dialog__user">
                <input
                  type="checkbox"
                  checked={selected}
                  disabled={!selected && selectedIds.length >= 10}
                  onChange={() =>
                    setSelectedIds((current) =>
                      selected
                        ? current.filter((id) => id !== user.id)
                        : [...current, user.id],
                    )
                  }
                />
                <Avatar name={user.displayName} size="sm" />
                <span>
                  <strong>{user.displayName}</strong>
                  <small>{user.email}</small>
                </span>
              </label>
            );
          })}
          {candidates.length === 0 ? (
            <p className="approval-dialog__empty">Подходящих пользователей нет.</p>
          ) : null}
        </fieldset>
      </form>
    </Modal>
  );
}

export interface ApprovalResponseDialogProps {
  decision: "APPROVED" | "REJECTED";
  onDismiss: () => void;
  onSubmit: (comment?: string) => void | Promise<unknown>;
  open: boolean;
}

export function ApprovalResponseDialog({
  decision,
  onDismiss,
  onSubmit,
  open,
}: ApprovalResponseDialogProps) {
  const formId = useId();
  const commentId = useId();
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const rejecting = decision === "REJECTED";

  function dismiss() {
    setComment("");
    onDismiss();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    try {
      const result = await onSubmit(comment.trim() || undefined);
      if (result === false) return;
      dismiss();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      title={rejecting ? "Отклонить задачу" : "Согласовать задачу"}
      description={
        rejecting
          ? "Решение завершит текущий запрос. Комментарий поможет автору понять причину."
          : "Ваше решение будет видно всем участникам задачи."
      }
      onDismiss={dismiss}
      footer={
        <>
          <Button variant="ghost" onClick={dismiss}>
            Отмена
          </Button>
          <Button
            variant={rejecting ? "danger" : "primary"}
            form={formId}
            type="submit"
            loading={submitting}
            disabled={submitting}
          >
            {rejecting ? "Отклонить" : "Согласовать"}
          </Button>
        </>
      }
    >
      <form id={formId} className="approval-response" onSubmit={submit}>
        <label htmlFor={commentId}>Комментарий</label>
        <textarea
          id={commentId}
          className="ui-field__input approval-response__comment"
          placeholder={rejecting ? "Что нужно исправить?" : "Необязательный комментарий"}
          maxLength={2_000}
          value={comment}
          onChange={(event) => setComment(event.target.value)}
        />
      </form>
    </Modal>
  );
}
