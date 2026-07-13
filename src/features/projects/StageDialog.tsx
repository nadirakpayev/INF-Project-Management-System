import { useRef, useState } from "react";

import { Button } from "../../components/ui/Button";
import { Modal } from "../../components/ui/Modal";
import { TextField } from "../../components/ui/TextField";
import type { ActionResult } from "../../domain/action-result";
import type { Project, ProjectStage } from "../../domain/types";

export interface StageFormInput {
  description?: string;
  endDate: string;
  startDate: string;
  title: string;
}

interface StageDialogProps {
  onDismiss: () => void;
  onSave: (input: StageFormInput) => ActionResult;
  project: Project;
  stage?: ProjectStage;
}

export function StageDialog({
  onDismiss,
  onSave,
  project,
  stage,
}: StageDialogProps) {
  const [title, setTitle] = useState(stage?.title ?? "");
  const [description, setDescription] = useState(stage?.description ?? "");
  const [startDate, setStartDate] = useState(stage?.startDate ?? project.startDate ?? "");
  const [endDate, setEndDate] = useState(stage?.endDate ?? project.targetDate ?? "");
  const [error, setError] = useState<string>();
  const savePendingRef = useRef(false);
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    if (savePendingRef.current) return;
    if (!title.trim()) {
      setError("Введите название этапа.");
      return;
    }
    if (!startDate || !endDate) {
      setError("Укажите начало и окончание этапа.");
      return;
    }
    if (startDate > endDate) {
      setError("Дата начала не может быть позже даты окончания.");
      return;
    }
    savePendingRef.current = true;
    setSaving(true);
    try {
      if (await onSave({ description: description.trim() || undefined, endDate, startDate, title: title.trim() })) {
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
      title={stage ? "Изменить этап" : "Новый этап"}
      description={`Проект: ${project.name}`}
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
            {stage ? "Сохранить" : "Добавить этап"}
          </Button>
        </>
      }
    >
      <div className="stage-form">
        <TextField
          autoFocus
          required
          label="Название этапа"
          value={title}
          error={error}
          onChange={(event) => {
            setTitle(event.target.value);
            setError(undefined);
          }}
        />
        <div className="stage-form__dates">
          <TextField required label="Начало" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
          <TextField required label="Окончание" type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
        </div>
        <div className="ui-field">
          <label className="ui-field__label" htmlFor="stage-description">
            Описание
          </label>
          <textarea
            className="form-textarea"
            id="stage-description"
            rows={4}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>
      </div>
    </Modal>
  );
}
