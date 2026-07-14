import ArrowDownUp from "lucide-react/dist/esm/icons/arrow-down-up.mjs";
import ArrowLeftRight from "lucide-react/dist/esm/icons/arrow-left-right.mjs";
import CalendarDays from "lucide-react/dist/esm/icons/calendar-days.mjs";
import CornerDownRight from "lucide-react/dist/esm/icons/corner-down-right.mjs";
import ListTree from "lucide-react/dist/esm/icons/list-tree.mjs";
import LockKeyhole from "lucide-react/dist/esm/icons/lock-keyhole.mjs";
import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, MouseEvent } from "react";

import {
  shouldHandleClientNavigation,
  workItemRoutePath,
} from "../../app/routes";
import { Avatar } from "../../components/ui/Avatar";
import { Badge } from "../../components/ui/Badge";
import { IconButton } from "../../components/ui/IconButton";
import type { EntityId } from "../../domain/types";
import type { WorkItemView } from "./view-model";
import { formatShortDate, PRIORITY_COPY } from "./work-item-copy";
import { PriorityIcon, WorkItemTypeIcon } from "./work-item-visuals";
import "./release-0.12.css";

type SortDirection = "ASC" | "DESC";

export interface WorkItemSelectionProps {
  disabled?: boolean;
  onToggle: (workItemId: EntityId, selected: boolean) => void;
  onToggleAll?: (workItemIds: EntityId[], selected: boolean) => void;
  selectedIds: ReadonlySet<EntityId>;
}

export interface WorkItemListProps {
  canEdit: boolean;
  emptyTitle?: string;
  onOpenItem: (workItemId: EntityId) => void;
  onToggleBucket: (workItemId: EntityId) => void;
  preserveOrder?: boolean;
  selection?: WorkItemSelectionProps;
  selectedItemId?: EntityId;
  views: WorkItemView[];
}

interface SelectionCheckboxProps {
  checked: boolean;
  disabled?: boolean;
  indeterminate?: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}

function SelectionCheckbox({
  checked,
  disabled,
  indeterminate = false,
  label,
  onChange,
}: SelectionCheckboxProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (inputRef.current) inputRef.current.indeterminate = indeterminate;
  }, [indeterminate]);

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    onChange(event.currentTarget.checked);
  }

  return (
    <input
      ref={inputRef}
      className="work-list__selection-checkbox"
      type="checkbox"
      aria-label={label}
      checked={checked}
      disabled={disabled}
      onChange={handleChange}
    />
  );
}

function dueSortValue(view: WorkItemView): string {
  return view.item.dueDate ?? "9999-12-31";
}

function handleWorkItemClick(
  event: MouseEvent<HTMLAnchorElement>,
  onOpen: () => void,
) {
  if (!shouldHandleClientNavigation(event)) return;
  event.preventDefault();
  onOpen();
}

export function WorkItemList({
  canEdit,
  emptyTitle = "По этим условиям задач нет",
  onOpenItem,
  onToggleBucket,
  preserveOrder = false,
  selection,
  selectedItemId,
  views,
}: WorkItemListProps) {
  const [sortDirection, setSortDirection] = useState<SortDirection>("ASC");
  const sorted = preserveOrder
    ? views
    : views.toSorted((left, right) => {
        const value = dueSortValue(left).localeCompare(dueSortValue(right));
        return sortDirection === "ASC" ? value : -value;
      });
  const selectableIds = sorted.map((view) => view.item.id);
  const selectedVisibleCount = selection
    ? selectableIds.filter((id) => selection.selectedIds.has(id)).length
    : 0;
  const allVisibleSelected =
    selectableIds.length > 0 && selectedVisibleCount === selectableIds.length;

  function toggleAll(selected: boolean) {
    if (!selection) return;
    if (selection.onToggleAll) {
      selection.onToggleAll(selectableIds, selected);
      return;
    }
    selectableIds.forEach((id) => selection.onToggle(id, selected));
  }

  if (views.length === 0) {
    return (
      <div className="work-list-empty">
        <CalendarDays size={24} strokeWidth={1.6} />
        <h2>{emptyTitle}</h2>
        <p>Сбросьте фильтры или создайте новый рабочий элемент.</p>
      </div>
    );
  }

  return (
    <div className="work-list-wrap">
      <table className="work-list">
        <thead>
          <tr>
            {selection ? (
              <th className="work-list__selection-cell">
                <SelectionCheckbox
                  checked={allVisibleSelected}
                  disabled={selection.disabled}
                  indeterminate={selectedVisibleCount > 0 && !allVisibleSelected}
                  label="Выбрать все задачи в списке"
                  onChange={toggleAll}
                />
              </th>
            ) : null}
            <th>Задача</th>
            <th>Статус</th>
            <th>Приоритет</th>
            <th>Исполнитель</th>
            <th>Этап</th>
            <th>
              {preserveOrder ? (
                <span title="Порядок задан текущим представлением">Срок</span>
              ) : (
                <button
                  className="work-list__sort"
                  type="button"
                  onClick={() =>
                    setSortDirection((current) =>
                      current === "ASC" ? "DESC" : "ASC",
                    )
                  }
                >
                  Срок
                  <ArrowDownUp size={13} />
                </button>
              )}
            </th>
            <th>
              <span className="sr-only">Действия</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((view) => {
            const priority = PRIORITY_COPY[view.item.priority];
            return (
              <tr
                key={view.item.id}
                data-selected={view.item.id === selectedItemId}
                data-bulk-selected={selection?.selectedIds.has(view.item.id) || undefined}
              >
                {selection ? (
                  <td className="work-list__selection-cell">
                    <SelectionCheckbox
                      checked={selection.selectedIds.has(view.item.id)}
                      disabled={selection.disabled}
                      label={`Выбрать задачу ${view.key}`}
                      onChange={(selected) => selection.onToggle(view.item.id, selected)}
                    />
                  </td>
                ) : null}
                <td>
                  <a
                    className="work-list__item"
                    href={workItemRoutePath(view.key)}
                    data-work-item-id={view.item.id}
                    onClick={(event) =>
                      handleWorkItemClick(event, () => onOpenItem(view.item.id))
                    }
                  >
                    <span className="work-list__item-key">
                      <WorkItemTypeIcon type={view.type} size={14} />
                      <span className="work-item-key">{view.key}</span>
                    </span>
                    <span>{view.item.title}</span>
                    <small className="work-list__hierarchy-meta">
                      <span>{view.type.key === "EPIC" ? "Эпик" : view.type.name}</span>
                      {view.parent ? (
                        <span>
                          <CornerDownRight size={11} aria-hidden="true" />
                          Родитель {view.project.key}-{view.parent.sequence}
                        </span>
                      ) : null}
                      {view.childCount > 0 ? (
                        <span>
                          <ListTree size={11} aria-hidden="true" />
                          {view.completedChildCount}/{view.childCount} выполнено
                        </span>
                      ) : null}
                    </small>
                  </a>
                </td>
                <td>
                  <Badge withDot tone={view.status.category === "DONE" ? "success" : view.status.category === "IN_PROGRESS" ? "accent" : "neutral"}>
                    {view.status.name}
                  </Badge>
                </td>
                <td>
                  <span className="priority" data-tone={priority.tone}>
                    <PriorityIcon priority={view.item.priority} size={14} />
                    {priority.label}
                  </span>
                </td>
                <td>
                  {view.assignee ? (
                    <span className="work-list__assignee">
                      <Avatar name={view.assignee.displayName} size="sm" />
                      {view.assignee.displayName}
                    </span>
                  ) : (
                    <span className="muted">Не назначен</span>
                  )}
                </td>
                <td>
                  <span className="work-list__stage">
                    {view.item.parentId ? <LockKeyhole size={12} /> : null}
                    {view.effectiveStage?.title ?? "Без этапа"}
                  </span>
                </td>
                <td>{formatShortDate(view.item.dueDate)}</td>
                <td>
                  <IconButton
                    label={
                      view.item.planningBucket === "BACKLOG"
                        ? "Перенести в активную работу"
                        : "Вернуть в backlog"
                    }
                    size="sm"
                    disabled={!canEdit}
                    onClick={() => onToggleBucket(view.item.id)}
                  >
                    <ArrowLeftRight size={15} />
                  </IconButton>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div className="work-list-mobile">
        {sorted.map((view) => {
          const priority = PRIORITY_COPY[view.item.priority];
          return (
            <article
              className="work-row-card"
              key={view.item.id}
              data-selected={view.item.id === selectedItemId}
              data-bulk-selected={selection?.selectedIds.has(view.item.id) || undefined}
            >
              {selection ? (
                <span className="work-row-card__selection">
                  <SelectionCheckbox
                    checked={selection.selectedIds.has(view.item.id)}
                    disabled={selection.disabled}
                    label={`Выбрать задачу ${view.key}`}
                    onChange={(selected) => selection.onToggle(view.item.id, selected)}
                  />
                </span>
              ) : null}
              <a
                href={workItemRoutePath(view.key)}
                data-work-item-id={view.item.id}
                onClick={(event) =>
                  handleWorkItemClick(event, () => onOpenItem(view.item.id))
                }
              >
                <span className="work-list__item-key">
                  <WorkItemTypeIcon type={view.type} size={14} />
                  <span className="work-item-key">{view.key}</span>
                </span>
                <strong>{view.item.title}</strong>
                {view.parent || view.childCount > 0 ? (
                  <span className="work-row-card__hierarchy">
                    {view.parent ? (
                      <span>
                        <CornerDownRight size={11} aria-hidden="true" />
                        {view.project.key}-{view.parent.sequence}
                      </span>
                    ) : null}
                    {view.childCount > 0 ? (
                      <span>
                        <ListTree size={11} aria-hidden="true" />
                        {view.completedChildCount}/{view.childCount}
                      </span>
                    ) : null}
                  </span>
                ) : null}
                <span className="work-row-card__meta">
                  <span className="priority" data-tone={priority.tone}>
                    <PriorityIcon priority={view.item.priority} size={14} />
                    {priority.label}
                  </span>
                  {view.assignee ? (
                    <span>
                      <Avatar name={view.assignee.displayName} size="sm" />
                      {view.assignee.displayName}
                    </span>
                  ) : null}
                  <span>{formatShortDate(view.item.dueDate)}</span>
                </span>
              </a>
            </article>
          );
        })}
      </div>
    </div>
  );
}
