import AlertTriangle from "lucide-react/dist/esm/icons/alert-triangle.mjs";
import CheckCircle2 from "lucide-react/dist/esm/icons/check-circle-2.mjs";
import { useState } from "react";

import { Button } from "../../components/ui/Button";
import { Modal } from "../../components/ui/Modal";
import {
  VisualSelect,
  type VisualSelectOption,
} from "../../components/ui/VisualSelect";
import type { BulkUpdateWorkItemsInput } from "../../domain/commands";
import type { PlanningBucket, WorkItemPriority } from "../../domain/types";
import "./release-0.12.css";

export const BULK_KEEP_VALUE = "__KEEP_CURRENT_VALUE__";
export const BULK_UNASSIGNED_VALUE = "__UNASSIGNED__";
export const BULK_NO_STAGE_VALUE = "__NO_STAGE__";

export interface BulkEditDialogProps {
  assigneeOptions: readonly VisualSelectOption<string>[];
  draft: BulkUpdateWorkItemsInput;
  error?: string;
  onChange: (draft: BulkUpdateWorkItemsInput) => void;
  onConfirm: (
    draft: BulkUpdateWorkItemsInput,
  ) => boolean | void | Promise<boolean | void>;
  onDismiss: () => void;
  open: boolean;
  planningOptions: readonly VisualSelectOption<PlanningBucket>[];
  priorityOptions: readonly VisualSelectOption<WorkItemPriority>[];
  selectedCount: number;
  stageDisabledReason?: string;
  stageOptions?: readonly VisualSelectOption<string>[];
  statusOptions: readonly VisualSelectOption<string>[];
}

function taskCountLabel(count: number) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return `${count} задачу`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} задачи`;
  }
  return `${count} задач`;
}

function taskDativeCountLabel(count: number) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  return mod10 === 1 && mod100 !== 11
    ? `${count} задаче`
    : `${count} задачам`;
}

function hasOwnKey<Key extends keyof BulkUpdateWorkItemsInput>(
  draft: BulkUpdateWorkItemsInput,
  key: Key,
) {
  return Object.prototype.hasOwnProperty.call(draft, key);
}

function omitBulkDraftKey<Key extends keyof BulkUpdateWorkItemsInput>(
  draft: BulkUpdateWorkItemsInput,
  key: Key,
) {
  const next = { ...draft };
  delete next[key];
  return next;
}

function withKeepOption<T extends string>(
  options: readonly VisualSelectOption<T>[],
): readonly VisualSelectOption<T | typeof BULK_KEEP_VALUE>[] {
  return [
    {
      description: "Оставить текущее значение у каждой задачи",
      label: "Не менять",
      value: BULK_KEEP_VALUE,
    },
    ...options,
  ];
}

function optionLabel(
  options: readonly VisualSelectOption<string>[],
  value: string | undefined,
) {
  return options.find((option) => option.value === value)?.label ?? value ?? "";
}

export function BulkEditDialog({
  assigneeOptions,
  draft,
  error,
  onChange,
  onConfirm,
  onDismiss,
  open,
  planningOptions,
  priorityOptions,
  selectedCount,
  stageDisabledReason,
  stageOptions = [],
  statusOptions,
}: BulkEditDialogProps) {
  const [submitting, setSubmitting] = useState(false);
  const changedFields = [
    hasOwnKey(draft, "statusId")
      ? ["Статус", optionLabel(statusOptions, draft.statusId)]
      : undefined,
    hasOwnKey(draft, "assigneeId")
      ? [
          "Исполнитель",
          draft.assigneeId === null
            ? "Не назначен"
            : optionLabel(assigneeOptions, draft.assigneeId),
        ]
      : undefined,
    hasOwnKey(draft, "priority")
      ? [
          "Приоритет",
          optionLabel(priorityOptions, draft.priority),
        ]
      : undefined,
    hasOwnKey(draft, "planningBucket")
      ? [
          "Планирование",
          optionLabel(planningOptions, draft.planningBucket),
        ]
      : undefined,
    hasOwnKey(draft, "stageId")
      ? [
          "Этап",
          draft.stageId === null
            ? "Без этапа"
            : optionLabel(stageOptions, draft.stageId),
        ]
      : undefined,
  ].filter((item): item is string[] => Boolean(item));

  async function confirm() {
    if (submitting || changedFields.length === 0 || selectedCount === 0) return;
    setSubmitting(true);
    try {
      const result = await onConfirm(draft);
      if (result !== false) onDismiss();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      className="bulk-edit-dialog"
      title={`Изменить ${taskCountLabel(selectedCount)}`}
      description="Изменения применятся ко всем выбранным задачам одной операцией."
      open={open}
      size="md"
      onDismiss={submitting ? () => undefined : onDismiss}
      footer={
        <>
          <Button variant="ghost" disabled={submitting} onClick={onDismiss}>
            Отмена
          </Button>
          <Button
            variant="primary"
            loading={submitting}
            disabled={changedFields.length === 0 || selectedCount === 0}
            onClick={confirm}
          >
            Применить к {taskDativeCountLabel(selectedCount)}
          </Button>
        </>
      }
    >
      <div className="bulk-edit-dialog__fields">
        <VisualSelect
          ariaLabel="Новый статус"
          label="Статус"
          options={withKeepOption(statusOptions)}
          searchable={statusOptions.length > 6}
          value={hasOwnKey(draft, "statusId") ? draft.statusId ?? BULK_KEEP_VALUE : BULK_KEEP_VALUE}
          onChange={(value) =>
            onChange(
              value === BULK_KEEP_VALUE
                ? omitBulkDraftKey(draft, "statusId")
                : { ...draft, statusId: value },
            )
          }
        />

        <VisualSelect
          ariaLabel="Новый исполнитель"
          label="Исполнитель"
          options={withKeepOption([
            {
              label: "Не назначен",
              value: BULK_UNASSIGNED_VALUE,
            },
            ...assigneeOptions,
          ])}
          searchable={assigneeOptions.length > 6}
          value={
            !hasOwnKey(draft, "assigneeId")
              ? BULK_KEEP_VALUE
              : draft.assigneeId === null
                ? BULK_UNASSIGNED_VALUE
                : draft.assigneeId ?? BULK_KEEP_VALUE
          }
          onChange={(value) =>
            onChange(
              value === BULK_KEEP_VALUE
                ? omitBulkDraftKey(draft, "assigneeId")
                : {
                    ...draft,
                    assigneeId: value === BULK_UNASSIGNED_VALUE ? null : value,
                  },
            )
          }
        />

        <VisualSelect
          ariaLabel="Новый приоритет"
          label="Приоритет"
          options={withKeepOption(priorityOptions)}
          value={hasOwnKey(draft, "priority") ? draft.priority ?? BULK_KEEP_VALUE : BULK_KEEP_VALUE}
          onChange={(value) =>
            onChange(
              value === BULK_KEEP_VALUE
                ? omitBulkDraftKey(draft, "priority")
                : { ...draft, priority: value },
            )
          }
        />

        <VisualSelect
          ariaLabel="Новое состояние планирования"
          label="Планирование"
          options={withKeepOption(planningOptions)}
          value={
            hasOwnKey(draft, "planningBucket")
              ? draft.planningBucket ?? BULK_KEEP_VALUE
              : BULK_KEEP_VALUE
          }
          onChange={(value) =>
            onChange(
              value === BULK_KEEP_VALUE
                ? omitBulkDraftKey(draft, "planningBucket")
                : { ...draft, planningBucket: value },
            )
          }
        />

        <VisualSelect
          ariaLabel="Новый этап"
          label="Этап"
          hint={stageDisabledReason}
          disabled={Boolean(stageDisabledReason)}
          options={withKeepOption([
            { label: "Без этапа", value: BULK_NO_STAGE_VALUE },
            ...stageOptions,
          ])}
          value={
            !hasOwnKey(draft, "stageId")
              ? BULK_KEEP_VALUE
              : draft.stageId === null
                ? BULK_NO_STAGE_VALUE
                : draft.stageId ?? BULK_KEEP_VALUE
          }
          onChange={(value) =>
            onChange(
              value === BULK_KEEP_VALUE
                ? omitBulkDraftKey(draft, "stageId")
                : {
                    ...draft,
                    stageId: value === BULK_NO_STAGE_VALUE ? null : value,
                  },
            )
          }
        />
      </div>

      {changedFields.length > 0 ? (
        <div className="bulk-edit-dialog__summary" role="status">
          <CheckCircle2 size={17} aria-hidden="true" />
          <div>
            <strong>Будут изменены поля</strong>
            <dl>
              {changedFields.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      ) : (
        <p className="bulk-edit-dialog__empty">Выберите хотя бы одно поле для изменения.</p>
      )}

      {error ? (
        <div className="bulk-edit-dialog__error" role="alert">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}
    </Modal>
  );
}
