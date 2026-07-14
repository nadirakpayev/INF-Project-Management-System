import AlertTriangle from "lucide-react/dist/esm/icons/alert-triangle.mjs";
import UserRound from "lucide-react/dist/esm/icons/user-round.mjs";
import Users from "lucide-react/dist/esm/icons/users.mjs";
import { useRef, useState } from "react";

import { Button } from "../../components/ui/Button";
import { Modal } from "../../components/ui/Modal";
import { TextField } from "../../components/ui/TextField";
import { VisualSelect } from "../../components/ui/VisualSelect";
import type { SavedViewVisibility } from "../../domain/types";
import "./release-0.12.css";

export type SavedViewDialogMode = "CREATE" | "COPY" | "EDIT";

export interface SavedViewDialogValue {
  name: string;
  visibility: SavedViewVisibility;
}

export interface SavedViewDialogProps {
  error?: string;
  initialName?: string;
  initialVisibility?: SavedViewVisibility;
  mode: SavedViewDialogMode;
  onDismiss: () => void;
  onSubmit: (
    value: SavedViewDialogValue,
  ) => boolean | void | Promise<boolean | void>;
  open: boolean;
}

const VISIBILITY_OPTIONS = [
  {
    description: "Доступно только вам",
    icon: <UserRound size={16} />,
    label: "Личное",
    value: "PERSONAL",
  },
  {
    description: "Доступно всем участникам рабочей области",
    icon: <Users size={16} />,
    label: "Общее",
    value: "SHARED",
  },
] as const;

const MODE_COPY: Record<
  SavedViewDialogMode,
  { description: string; submit: string; title: string }
> = {
  CREATE: {
    title: "Новое представление",
    description: "Сохраните текущие фильтры и сортировку, чтобы быстро вернуться к ним.",
    submit: "Создать представление",
  },
  COPY: {
    title: "Сохранить как новое",
    description: "Создайте отдельную копию текущего представления с вашими изменениями.",
    submit: "Сохранить копию",
  },
  EDIT: {
    title: "Настройки представления",
    description: "Измените название и доступность сохранённого представления.",
    submit: "Сохранить",
  },
};

type SavedViewDialogContentProps = Omit<SavedViewDialogProps, "open">;

function SavedViewDialogContent({
  error,
  initialName = "",
  initialVisibility = "PERSONAL",
  mode,
  onDismiss,
  onSubmit,
}: SavedViewDialogContentProps) {
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(initialName);
  const [visibility, setVisibility] =
    useState<SavedViewVisibility>(initialVisibility);
  const [submitting, setSubmitting] = useState(false);
  const [touched, setTouched] = useState(false);
  const copy = MODE_COPY[mode];
  const trimmedName = name.trim();
  const nameError = touched && !trimmedName ? "Введите название представления." : undefined;

  async function submit() {
    setTouched(true);
    if (!trimmedName || submitting) return;
    setSubmitting(true);
    try {
      const result = await onSubmit({ name: trimmedName, visibility });
      if (result !== false) onDismiss();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      className="saved-view-dialog"
      title={copy.title}
      description={copy.description}
      initialFocusRef={nameRef}
      open
      size="sm"
      onDismiss={submitting ? () => undefined : onDismiss}
      footer={
        <>
          <Button variant="ghost" disabled={submitting} onClick={onDismiss}>
            Отмена
          </Button>
          <Button
            variant="primary"
            loading={submitting}
            disabled={!trimmedName}
            onClick={submit}
          >
            {copy.submit}
          </Button>
        </>
      }
    >
      <div className="saved-view-dialog__form">
        <TextField
          ref={nameRef}
          autoComplete="off"
          label="Название"
          maxLength={80}
          placeholder="Например, Задачи команды на этой неделе"
          required
          error={nameError}
          value={name}
          onBlur={() => setTouched(true)}
          onChange={(event) => setName(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              void submit();
            }
          }}
        />
        <VisualSelect
          ariaLabel="Доступность представления"
          label="Доступность"
          options={VISIBILITY_OPTIONS}
          value={visibility}
          variant="identity"
          onChange={setVisibility}
        />
        {visibility === "SHARED" ? (
          <p className="saved-view-dialog__sharing-note">
            Общее представление смогут открывать и добавлять в избранное все участники.
          </p>
        ) : null}
        {error ? (
          <div className="saved-view-dialog__error" role="alert">
            <AlertTriangle size={16} aria-hidden="true" />
            {error}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}

export function SavedViewDialog({
  open,
  ...contentProps
}: SavedViewDialogProps) {
  if (!open) return null;
  const resetKey = `${contentProps.mode}:${contentProps.initialName ?? ""}:${contentProps.initialVisibility ?? "PERSONAL"}`;
  return <SavedViewDialogContent key={resetKey} {...contentProps} />;
}
