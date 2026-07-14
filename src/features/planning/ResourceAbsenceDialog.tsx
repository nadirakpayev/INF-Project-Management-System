import { useRef, useState } from "react";

import { Button } from "../../components/ui/Button";
import { Modal } from "../../components/ui/Modal";
import { TextField } from "../../components/ui/TextField";
import { VisualSelect } from "../../components/ui/VisualSelect";
import type { ActionResult } from "../../domain/action-result";
import type {
  CreateResourceAbsenceInput,
  UpdateResourceAbsenceInput,
} from "../../domain/commands";
import {
  MAX_CAPACITY_MINUTES_PER_DAY,
  MAX_RESOURCE_NOTES_LENGTH,
  type DomainState,
  type EntityId,
  type ResourceAbsence,
  type ResourceAbsenceKind,
} from "../../domain/types";
import { formatDuration, parseDuration } from "../time/time-format";

const KIND_OPTIONS = [
  { value: "VACATION", label: "Отпуск" },
  { value: "SICK_LEAVE", label: "Больничный" },
  { value: "DAY_OFF", label: "Выходной" },
  { value: "OTHER", label: "Другое" },
] as const;

export function ResourceAbsenceDialog({
  absence,
  defaultStartDate,
  defaultUserId,
  onCreate,
  onDelete,
  onDismiss,
  onUpdate,
  state,
  workspaceId,
}: {
  absence?: ResourceAbsence;
  defaultStartDate?: string;
  defaultUserId?: EntityId;
  onCreate: (input: CreateResourceAbsenceInput) => ActionResult;
  onDelete?: (absenceId: EntityId) => ActionResult;
  onDismiss: () => void;
  onUpdate: (absenceId: EntityId, input: UpdateResourceAbsenceInput) => ActionResult;
  state: DomainState;
  workspaceId: EntityId;
}) {
  const [userId, setUserId] = useState(absence?.userId ?? defaultUserId ?? "");
  const [kind, setKind] = useState<ResourceAbsenceKind>(absence?.kind ?? "VACATION");
  const [startDate, setStartDate] = useState(absence?.startDate ?? defaultStartDate ?? "");
  const [endDate, setEndDate] = useState(absence?.endDate ?? defaultStartDate ?? "");
  const [unavailable, setUnavailable] = useState(
    absence?.unavailableMinutesPerDay === undefined
      ? ""
      : formatDuration(absence.unavailableMinutesPerDay),
  );
  const [notes, setNotes] = useState(absence?.notes ?? "");
  const [error, setError] = useState<string>();
  const pendingRef = useRef(false);
  const [pending, setPending] = useState(false);
  const schedulableMemberIds = new Set(
    state.workspaceMembers
      .filter(
        (member) =>
          member.workspaceId === workspaceId && member.role !== "VIEWER",
      )
      .map((member) => member.userId),
  );
  const users = state.users.filter(
    (user) =>
      (schedulableMemberIds.has(user.id) && user.status === "ACTIVE") ||
      user.id === absence?.userId,
  );

  async function save() {
    if (pendingRef.current) return;
    const minutes = unavailable.trim() ? parseDuration(unavailable) : undefined;
    if (!userId || !startDate || !endDate) {
      setError("Укажите участника и период отсутствия.");
      return;
    }
    if (startDate > endDate) {
      setError("Дата начала не может быть позже окончания.");
      return;
    }
    if (unavailable.trim() && (!minutes || minutes <= 0)) {
      setError("Укажите корректное недоступное время, например 4ч.");
      return;
    }
    if (minutes !== undefined && minutes > MAX_CAPACITY_MINUTES_PER_DAY) {
      setError("Недоступное время не может превышать 24 часа в день.");
      return;
    }
    pendingRef.current = true;
    setPending(true);
    try {
      const success = absence
        ? await onUpdate(absence.id, {
            userId,
            kind,
            startDate,
            endDate,
            unavailableMinutesPerDay: minutes ?? null,
            notes: notes.trim() || null,
          })
        : await onCreate({
            workspaceId,
            userId,
            kind,
            startDate,
            endDate,
            ...(minutes ? { unavailableMinutesPerDay: minutes } : {}),
            ...(notes.trim() ? { notes: notes.trim() } : {}),
          });
      if (success) onDismiss();
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }

  async function remove() {
    if (!absence || !onDelete || pendingRef.current) return;
    if (!window.confirm("Удалить отсутствие из плана?")) return;
    pendingRef.current = true;
    setPending(true);
    try {
      if (await onDelete(absence.id)) onDismiss();
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }

  return (
    <Modal
      open
      title={absence ? "Изменить отсутствие" : "Добавить отсутствие"}
      description="Отсутствие уменьшает доступную ёмкость во всех проектах."
      onDismiss={() => { if (!pending) onDismiss(); }}
      footer={
        <>
          {absence && onDelete ? <Button variant="danger" disabled={pending} onClick={() => void remove()}>Удалить</Button> : null}
          <span className="resource-dialog__footer-spacer" />
          <Button variant="ghost" disabled={pending} onClick={onDismiss}>Отмена</Button>
          <Button variant="primary" loading={pending} onClick={() => void save()}>{absence ? "Сохранить" : "Добавить"}</Button>
        </>
      }
    >
      <div className="resource-dialog-form">
        <VisualSelect ariaLabel="Участник" label="Участник" name="resource-absence-user" value={userId} onChange={setUserId} options={users.map((user) => ({ label: user.displayName, description: user.jobTitle, value: user.id }))} searchable={users.length > 5} />
        <VisualSelect ariaLabel="Причина отсутствия" label="Причина" name="resource-absence-kind" value={kind} onChange={(value) => setKind(value as ResourceAbsenceKind)} options={[...KIND_OPTIONS]} />
        <div className="resource-dialog-form__dates">
          <TextField required label="Начало" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
          <TextField required label="Окончание" type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
        </div>
        <TextField label="Недоступно в день" value={unavailable} placeholder="Весь день" onChange={(event) => setUnavailable(event.target.value)} />
        <label className="ui-field"><span className="ui-field__label">Заметка</span><textarea className="form-textarea" rows={3} maxLength={MAX_RESOURCE_NOTES_LENGTH} value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
      </div>
    </Modal>
  );
}
