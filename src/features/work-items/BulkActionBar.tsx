import CheckSquare2 from "lucide-react/dist/esm/icons/check-square-2.mjs";
import SlidersHorizontal from "lucide-react/dist/esm/icons/sliders-horizontal.mjs";

import { Button } from "../../components/ui/Button";
import {
  VisualSelect,
  type VisualSelectOption,
} from "../../components/ui/VisualSelect";
import type { BulkUpdateWorkItemsInput } from "../../domain/commands";
import type { PlanningBucket, WorkItemPriority } from "../../domain/types";
import {
  BULK_KEEP_VALUE,
  BULK_NO_STAGE_VALUE,
  BULK_UNASSIGNED_VALUE,
} from "./BulkEditDialog";
import "./release-0.12.css";

export interface BulkActionBarProps {
  assigneeOptions: readonly VisualSelectOption<string>[];
  disabled?: boolean;
  draft: BulkUpdateWorkItemsInput;
  onChange: (draft: BulkUpdateWorkItemsInput) => void;
  onClearSelection: () => void;
  onReview: () => void;
  onSelectAllVisible?: () => void;
  planningOptions: readonly VisualSelectOption<PlanningBucket>[];
  priorityOptions: readonly VisualSelectOption<WorkItemPriority>[];
  selectedCount: number;
  selectionLimit?: number;
  stageDisabledReason?: string;
  stageOptions?: readonly VisualSelectOption<string>[];
  statusOptions: readonly VisualSelectOption<string>[];
  visibleCount?: number;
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

function withPlaceholder<T extends string>(
  label: string,
  options: readonly VisualSelectOption<T>[],
): readonly VisualSelectOption<T | typeof BULK_KEEP_VALUE>[] {
  return [{ label, value: BULK_KEEP_VALUE }, ...options];
}

export function BulkActionBar({
  assigneeOptions,
  disabled = false,
  draft,
  onChange,
  onClearSelection,
  onReview,
  onSelectAllVisible,
  planningOptions,
  priorityOptions,
  selectedCount,
  selectionLimit = 100,
  stageDisabledReason,
  stageOptions = [],
  statusOptions,
  visibleCount,
}: BulkActionBarProps) {
  if (selectedCount === 0) return null;

  const overLimit = selectedCount > selectionLimit;
  const canSelectAll =
    onSelectAllVisible && visibleCount !== undefined && selectedCount < visibleCount;

  return (
    <aside
      className="bulk-action-bar"
      aria-label="Массовые действия"
      aria-live="polite"
      data-over-limit={overLimit || undefined}
    >
      <div className="bulk-action-bar__selection">
        <CheckSquare2 size={17} aria-hidden="true" />
        <strong>Выбрано: {selectedCount}</strong>
        {canSelectAll ? (
          <button type="button" onClick={onSelectAllVisible}>
            Выбрать все {visibleCount}
          </button>
        ) : null}
      </div>

      <div className="bulk-action-bar__fields">
        <VisualSelect
          ariaLabel="Массово изменить статус"
          disabled={disabled}
          options={withPlaceholder("Статус", statusOptions)}
          searchable={statusOptions.length > 6}
          value={hasOwnKey(draft, "statusId") ? draft.statusId ?? BULK_KEEP_VALUE : BULK_KEEP_VALUE}
          variant="compact"
          onChange={(value) =>
            onChange(
              value === BULK_KEEP_VALUE
                ? omitBulkDraftKey(draft, "statusId")
                : { ...draft, statusId: value },
            )
          }
        />

        <VisualSelect
          ariaLabel="Массово изменить исполнителя"
          disabled={disabled}
          options={withPlaceholder("Исполнитель", [
            { label: "Не назначен", value: BULK_UNASSIGNED_VALUE },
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
          variant="compact"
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
          ariaLabel="Массово изменить приоритет"
          disabled={disabled}
          options={withPlaceholder("Приоритет", priorityOptions)}
          value={hasOwnKey(draft, "priority") ? draft.priority ?? BULK_KEEP_VALUE : BULK_KEEP_VALUE}
          variant="compact"
          onChange={(value) =>
            onChange(
              value === BULK_KEEP_VALUE
                ? omitBulkDraftKey(draft, "priority")
                : { ...draft, priority: value },
            )
          }
        />

        <VisualSelect
          ariaLabel="Массово изменить планирование"
          disabled={disabled}
          options={withPlaceholder("Планирование", planningOptions)}
          value={
            hasOwnKey(draft, "planningBucket")
              ? draft.planningBucket ?? BULK_KEEP_VALUE
              : BULK_KEEP_VALUE
          }
          variant="compact"
          onChange={(value) =>
            onChange(
              value === BULK_KEEP_VALUE
                ? omitBulkDraftKey(draft, "planningBucket")
                : { ...draft, planningBucket: value },
            )
          }
        />

        <VisualSelect
          ariaLabel={
            stageDisabledReason
              ? `Массово изменить этап: ${stageDisabledReason}`
              : "Массово изменить этап"
          }
          disabled={disabled || Boolean(stageDisabledReason)}
          options={withPlaceholder("Этап", [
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
          variant="compact"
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

      {stageDisabledReason ? (
        <span className="bulk-action-bar__stage-note">{stageDisabledReason}</span>
      ) : null}

      {overLimit ? (
        <span className="bulk-action-bar__limit" role="alert">
          За одну операцию можно изменить не более {selectionLimit} задач.
        </span>
      ) : null}

      <div className="bulk-action-bar__actions">
        <Button size="sm" variant="ghost" disabled={disabled} onClick={onClearSelection}>
          Снять выбор
        </Button>
        <Button
          size="sm"
          variant="primary"
          disabled={disabled || overLimit}
          onClick={onReview}
        >
          <SlidersHorizontal size={15} aria-hidden="true" />
          Проверить изменения
        </Button>
      </div>
    </aside>
  );
}
