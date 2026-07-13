import { useRef, useState } from "react";

import { Button } from "../../components/ui/Button";
import { Avatar } from "../../components/ui/Avatar";
import { Modal } from "../../components/ui/Modal";
import { TextField } from "../../components/ui/TextField";
import { VisualSelect } from "../../components/ui/VisualSelect";
import type { ActionResult } from "../../domain/action-result";
import { normalizeProjectKey } from "../../domain/invariants";
import type {
  EntityId,
  Project,
  ProjectHealth,
  ProjectStatus,
  User,
} from "../../domain/types";

export interface ProjectFormInput {
  description?: string;
  health: ProjectHealth;
  key: string;
  name: string;
  ownerId: EntityId;
  startDate?: string;
  status: Exclude<ProjectStatus, "ARCHIVED">;
  summary?: string;
  targetDate?: string;
}

interface ProjectDialogProps {
  defaultOwnerId?: EntityId;
  onDismiss: () => void;
  onSave: (input: ProjectFormInput) => ActionResult;
  project?: Project;
  users: User[];
}

export function ProjectDialog({
  defaultOwnerId,
  onDismiss,
  onSave,
  project,
  users,
}: ProjectDialogProps) {
  const [name, setName] = useState(project?.name ?? "");
  const [key, setKey] = useState(project?.key ?? "");
  const [summary, setSummary] = useState(project?.summary ?? "");
  const [description, setDescription] = useState(project?.description ?? "");
  const [ownerId, setOwnerId] = useState(
    project?.ownerId ?? defaultOwnerId ?? users[0]?.id ?? "",
  );
  const [status, setStatus] = useState<Exclude<ProjectStatus, "ARCHIVED">>(
    project?.status === "ARCHIVED" ? "ACTIVE" : project?.status ?? "PLANNED",
  );
  const [health, setHealth] = useState<ProjectHealth>(project?.health ?? "ON_TRACK");
  const [startDate, setStartDate] = useState(project?.startDate ?? "");
  const [targetDate, setTargetDate] = useState(project?.targetDate ?? "");
  const [error, setError] = useState<string>();
  const savePendingRef = useRef(false);
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    if (savePendingRef.current) return;
    const normalizedKey = normalizeProjectKey(key || name);
    if (!name.trim()) {
      setError("Введите название проекта.");
      return;
    }
    if (normalizedKey.length < 2) {
      setError("Ключ должен содержать не менее двух символов.");
      return;
    }
    if (startDate && targetDate && startDate > targetDate) {
      setError("Дата начала не может быть позже целевой даты.");
      return;
    }
    savePendingRef.current = true;
    setSaving(true);
    try {
      const saved = await onSave({
        description: description.trim() || undefined,
        health,
        key: normalizedKey,
        name: name.trim(),
        ownerId,
        startDate: startDate || undefined,
        status,
        summary: summary.trim() || undefined,
        targetDate: targetDate || undefined,
      });
      if (saved) {
        onDismiss();
      }
    } finally {
      savePendingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      size="lg"
      title={project ? "Изменить проект" : "Новый проект"}
      description="Daily-поверхность использует готовые типы и workflow; настройки схем появятся позже."
      onDismiss={() => {
        if (!saving) onDismiss();
      }}
      footer={
        <>
          <Button variant="ghost" disabled={saving} onClick={onDismiss}>
            Отмена
          </Button>
          <Button
            variant="primary"
            loading={saving}
            onClick={() => void handleSave()}
          >
            {project ? "Сохранить" : "Создать проект"}
          </Button>
        </>
      }
    >
      <div className="project-form">
        <TextField
          autoFocus
          required
          label="Название"
          value={name}
          error={error}
          onChange={(event) => {
            setName(event.target.value);
            if (!project && !key) {
              setKey(normalizeProjectKey(event.target.value));
            }
            setError(undefined);
          }}
        />
        <TextField
          required
          label="Ключ"
          value={key}
          disabled={Boolean(project)}
          hint={project ? "Ключ нельзя менять после создания задач." : "2–12 латинских символов и цифр."}
          onChange={(event) => setKey(normalizeProjectKey(event.target.value))}
        />
        <TextField
          className="project-form__wide"
          label="Краткая цель"
          value={summary}
          placeholder="Какой результат должен дать проект?"
          onChange={(event) => setSummary(event.target.value)}
        />
        <div className="project-form__wide ui-field">
          <label className="ui-field__label" htmlFor="project-description">
            Описание
          </label>
          <textarea
            className="form-textarea"
            id="project-description"
            rows={4}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>
        <VisualSelect
          ariaLabel="Владелец проекта"
          label="Владелец"
          onChange={setOwnerId}
          options={users.map((user) => ({
            description: user.jobTitle,
            disabled: user.status === "INACTIVE" && user.id !== ownerId,
            icon: <Avatar name={user.displayName} size="sm" />,
            keywords: [user.email, user.jobTitle ?? ""],
            label: user.displayName,
            meta: user.status === "INACTIVE" ? "Неактивен" : undefined,
            value: user.id,
          }))}
          searchable={users.length > 5}
          value={ownerId}
        />
        <VisualSelect
          ariaLabel="Статус проекта"
          label="Статус"
          onChange={(value) => setStatus(value as Exclude<ProjectStatus, "ARCHIVED">)}
          options={[
            { description: "Проект еще не запущен", label: "Подготовка", value: "PLANNED" },
            { description: "Команда работает над проектом", label: "Выполняется", value: "ACTIVE" },
            { description: "Работы временно остановлены", label: "На паузе", value: "PAUSED" },
            { description: "Цели проекта достигнуты", label: "Завершен", value: "COMPLETED" },
          ]}
          value={status}
        />
        <VisualSelect
          ariaLabel="Состояние проекта"
          label="Состояние"
          onChange={(value) => setHealth(value as ProjectHealth)}
          options={[
            { icon: <span className="select-status-dot" data-tone="success" />, label: "По плану", value: "ON_TRACK" },
            { icon: <span className="select-status-dot" data-tone="warning" />, label: "Есть риск", value: "AT_RISK" },
            { icon: <span className="select-status-dot" data-tone="danger" />, label: "Вне плана", value: "OFF_TRACK" },
            { icon: <span className="select-status-dot" data-tone="neutral" />, label: "На паузе", value: "PAUSED" },
            { icon: <span className="select-status-dot" data-tone="success" />, label: "Завершен", value: "DONE" },
          ]}
          value={health}
        />
        <TextField label="Начало" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
        <TextField label="Целевая дата" type="date" value={targetDate} onChange={(event) => setTargetDate(event.target.value)} />
      </div>
    </Modal>
  );
}
