import AlertTriangle from "lucide-react/dist/esm/icons/triangle-alert.mjs";
import RotateCcw from "lucide-react/dist/esm/icons/rotate-ccw.mjs";
import Trash2 from "lucide-react/dist/esm/icons/trash-2.mjs";
import { useRef, useState, type FormEvent } from "react";

import { Avatar } from "../../components/ui/Avatar";
import { Button } from "../../components/ui/Button";
import { ChoicePicker } from "../../components/ui/ChoicePicker";
import { Modal } from "../../components/ui/Modal";
import { TextField } from "../../components/ui/TextField";
import type { ActionResult } from "../../domain/action-result";
import type { User, UserStatus, WorkspaceRole } from "../../domain/types";
import { ROLE_OPTIONS, STATUS_OPTIONS } from "./user-options";

export interface SettingsUserRecord {
  role: WorkspaceRole;
  user: User;
}

export interface UserDialogValues {
  capacityMinutesPerDay?: number;
  displayName: string;
  email: string;
  jobTitle?: string;
  role: WorkspaceRole;
  status: UserStatus;
}

interface UserDialogProps {
  canChangeStatus?: boolean;
  mode: "ADD" | "EDIT";
  onDismiss: () => void;
  onRequestStatusChange?: (status: UserStatus) => void;
  onSubmit: (values: UserDialogValues) => ActionResult;
  record?: SettingsUserRecord;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

function initialCapacity(record?: SettingsUserRecord): string {
  const minutes = record?.user.capacityMinutesPerDay;
  if (minutes === undefined) return "";
  return new Intl.NumberFormat("ru", { maximumFractionDigits: 2 }).format(minutes / 60);
}

function parseCapacity(value: string): number | undefined {
  const normalized = value.trim().replace(",", ".");
  if (!normalized) return undefined;
  const hours = Number(normalized);
  if (!Number.isFinite(hours)) return Number.NaN;
  return Math.round(hours * 60);
}

export function UserDialog({
  canChangeStatus = true,
  mode,
  onDismiss,
  onRequestStatusChange,
  onSubmit,
  record,
}: UserDialogProps) {
  const nameRef = useRef<HTMLInputElement>(null);
  const submitPendingRef = useRef(false);
  const [displayName, setDisplayName] = useState(record?.user.displayName ?? "");
  const [email, setEmail] = useState(record?.user.email ?? "");
  const [jobTitle, setJobTitle] = useState(record?.user.jobTitle ?? "");
  const [role, setRole] = useState<WorkspaceRole>(record?.role ?? "MEMBER");
  const [status, setStatus] = useState<UserStatus>(record?.user.status ?? "ACTIVE");
  const [capacity, setCapacity] = useState(() => initialCapacity(record));
  const [errors, setErrors] = useState<{
    capacity?: string;
    displayName?: string;
    email?: string;
  }>({});
  const [submitting, setSubmitting] = useState(false);

  const isEdit = mode === "EDIT";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitPendingRef.current) return;
    const normalizedName = displayName.trim();
    const normalizedEmail = email.trim().toLocaleLowerCase();
    const capacityMinutesPerDay = parseCapacity(capacity);
    const nextErrors: typeof errors = {};

    if (!normalizedName) nextErrors.displayName = "Укажите имя пользователя.";
    if (!normalizedEmail) {
      nextErrors.email = "Укажите электронную почту.";
    } else if (!EMAIL_PATTERN.test(normalizedEmail)) {
      nextErrors.email = "Проверьте формат электронной почты.";
    }
    if (
      capacityMinutesPerDay !== undefined &&
      (!Number.isFinite(capacityMinutesPerDay) ||
        capacityMinutesPerDay <= 0 ||
        capacityMinutesPerDay > 24 * 60)
    ) {
      nextErrors.capacity = "Укажите значение больше 0 и не более 24 часов.";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    submitPendingRef.current = true;
    setSubmitting(true);
    try {
      await onSubmit({
        displayName: normalizedName,
        email: normalizedEmail,
        jobTitle: jobTitle.trim() || undefined,
        role,
        status,
        ...(capacityMinutesPerDay === undefined
          ? {}
          : { capacityMinutesPerDay }),
      });
    } finally {
      submitPendingRef.current = false;
      setSubmitting(false);
    }
  }

  const requestedStatus: UserStatus = status === "ACTIVE" ? "INACTIVE" : "ACTIVE";

  return (
    <Modal
      open
      size="lg"
      className="settings-user-dialog"
      title={isEdit ? "Редактировать пользователя" : "Добавить пользователя"}
      description={
        isEdit
          ? "Обновите профиль, роль и рабочую ёмкость пользователя."
          : "Добавьте человека в рабочую область и назначьте ему роль."
      }
      initialFocusRef={nameRef}
      onDismiss={() => {
        if (!submitting) onDismiss();
      }}
      footer={
        <>
          {isEdit && onRequestStatusChange ? (
            <Button
              className="settings-user-dialog__status-action"
              variant={status === "ACTIVE" ? "danger" : "secondary"}
              disabled={!canChangeStatus || submitting}
              onClick={() => onRequestStatusChange(requestedStatus)}
            >
              {status === "ACTIVE" ? (
                <Trash2 size={16} aria-hidden="true" />
              ) : (
                <RotateCcw size={16} aria-hidden="true" />
              )}
              {status === "ACTIVE" ? "Деактивировать" : "Восстановить доступ"}
            </Button>
          ) : null}
          <Button variant="ghost" disabled={submitting} onClick={onDismiss}>
            Отменить
          </Button>
          <Button
            variant="primary"
            type="submit"
            form="settings-user-form"
            loading={submitting}
          >
            {isEdit ? "Сохранить" : "Добавить пользователя"}
          </Button>
        </>
      }
    >
      <form id="settings-user-form" className="settings-user-form" onSubmit={handleSubmit}>
        {isEdit && record ? (
          <div className="settings-user-form__identity">
            <Avatar name={record.user.displayName} size="lg" />
            <div>
              <strong>{record.user.displayName}</strong>
              <span>{record.user.jobTitle || "Должность не указана"}</span>
            </div>
          </div>
        ) : null}

        <div className="settings-user-form__grid">
          <TextField
            ref={nameRef}
            label="Имя"
            value={displayName}
            error={errors.displayName}
            autoComplete="name"
            required
            onChange={(event) => setDisplayName(event.target.value)}
          />
          <TextField
            label="Электронная почта"
            type="email"
            value={email}
            error={errors.email}
            autoComplete="email"
            required
            onChange={(event) => setEmail(event.target.value)}
          />
          <TextField
            label="Должность"
            value={jobTitle}
            placeholder="Например, разработчик"
            autoComplete="organization-title"
            onChange={(event) => setJobTitle(event.target.value)}
          />
          <div className="settings-choice-field">
            <span>Роль</span>
            <ChoicePicker
              ariaLabel="Роль пользователя"
              className="settings-choice-picker settings-choice-picker--rich"
              options={ROLE_OPTIONS}
              value={role}
              onChange={setRole}
            />
          </div>
          <div className="settings-choice-field">
            <span>Статус</span>
            <ChoicePicker
              ariaLabel="Статус пользователя"
              className="settings-choice-picker"
              disabled={!isEdit}
              options={STATUS_OPTIONS}
              value={status}
              onChange={setStatus}
            />
            {!isEdit ? (
              <small>Новый пользователь будет добавлен активным.</small>
            ) : null}
          </div>
          <TextField
            label="Рабочая ёмкость в день"
            value={capacity}
            error={errors.capacity}
            hint="Количество часов, например 7,5. Можно оставить пустым."
            inputMode="decimal"
            placeholder="8"
            onChange={(event) => setCapacity(event.target.value)}
          />
        </div>

        {status === "INACTIVE" ? (
          <div className="settings-user-form__warning" role="note">
            <AlertTriangle size={18} aria-hidden="true" />
            <span>
              Неактивный пользователь потеряет доступ, но останется в истории задач,
              комментариев и учёта времени.
            </span>
          </div>
        ) : null}
      </form>
    </Modal>
  );
}
