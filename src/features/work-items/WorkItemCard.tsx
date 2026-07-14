import { useDraggable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import CalendarDays from "lucide-react/dist/esm/icons/calendar-days.mjs";
import CornerDownRight from "lucide-react/dist/esm/icons/corner-down-right.mjs";
import GripVertical from "lucide-react/dist/esm/icons/grip-vertical.mjs";
import ListTree from "lucide-react/dist/esm/icons/list-tree.mjs";
import MessageCircle from "lucide-react/dist/esm/icons/message-circle.mjs";
import type { MouseEvent } from "react";

import {
  shouldHandleClientNavigation,
  workItemRoutePath,
} from "../../app/routes";
import { Avatar } from "../../components/ui/Avatar";
import type { WorkItemView } from "./view-model";
import { formatShortDate, PRIORITY_COPY } from "./work-item-copy";
import { PriorityIcon, WorkItemTypeIcon } from "./work-item-visuals";

interface WorkItemCardProps {
  disabled?: boolean;
  onOpen: (id: string) => void;
  selected?: boolean;
  view: WorkItemView;
}

export function WorkItemCard({
  disabled = false,
  onOpen,
  selected = false,
  view,
}: WorkItemCardProps) {
  const {
    attributes,
    isDragging,
    listeners,
    setActivatorNodeRef,
    setNodeRef,
    transform,
  } = useDraggable({
    id: view.item.id,
    disabled,
  });
  const priority = PRIORITY_COPY[view.item.priority];

  return (
    <article
      ref={setNodeRef}
      className="work-item-card-shell"
      data-draggable={!disabled}
      data-dragging={isDragging}
      style={{ transform: CSS.Translate.toString(transform) }}
    >
      <a
        href={workItemRoutePath(view.key)}
        className="work-item-card"
        data-work-item-id={view.item.id}
        data-selected={selected}
        onClick={(event: MouseEvent<HTMLAnchorElement>) => {
          if (!shouldHandleClientNavigation(event)) return;
          event.preventDefault();
          onOpen(view.item.id);
        }}
      >
        <span className="work-item-card__topline">
          <span className="work-item-card__identity">
            <WorkItemTypeIcon type={view.type} size={14} />
            <span className="work-item-key">{view.key}</span>
          </span>
          {view.commentCount > 0 ? (
            <span className="work-item-comments" aria-label={`${view.commentCount} комментариев`}>
              <MessageCircle size={12} strokeWidth={1.8} />
              {view.commentCount}
            </span>
          ) : null}
        </span>
        {view.parent || view.childCount > 0 ? (
          <span className="work-item-card__hierarchy">
            {view.parent ? (
              <span
                aria-label={`Родитель ${view.project.key}-${view.parent.sequence}`}
                title={`Родитель: ${view.project.key}-${view.parent.sequence}`}
              >
                <CornerDownRight size={12} aria-hidden="true" />
                {view.project.key}-{view.parent.sequence}
              </span>
            ) : null}
            {view.childCount > 0 ? (
              <span
                aria-label={`${view.completedChildCount} из ${view.childCount} дочерних задач выполнено`}
                title="Прогресс дочерних задач"
              >
                <ListTree size={12} aria-hidden="true" />
                {view.completedChildCount}/{view.childCount}
              </span>
            ) : null}
          </span>
        ) : null}
        <span className="work-item-card__title">{view.item.title}</span>
        <span className="work-item-card__meta">
          <span className="priority" data-tone={priority.tone}>
            <PriorityIcon priority={view.item.priority} size={14} />
            {priority.label}
          </span>
          {view.assignee ? <Avatar name={view.assignee.displayName} size="sm" /> : null}
        </span>
        <span className="work-item-card__footer">
          <span className="work-item-stage">
            {view.effectiveStage ? `Этап ${view.effectiveStage.sequence}` : "Без этапа"}
          </span>
          {view.item.dueDate ? (
            <span className="work-item-due">
              <CalendarDays size={12} strokeWidth={1.8} aria-hidden="true" />
              {formatShortDate(view.item.dueDate)}
            </span>
          ) : null}
        </span>
      </a>

      {!disabled ? (
        <button
          {...attributes}
          {...listeners}
          ref={setActivatorNodeRef}
          aria-label={`Перетащить задачу ${view.key}`}
          className="work-item-card__drag-handle"
          title="Перетащить задачу"
          type="button"
        >
          <GripVertical size={16} aria-hidden="true" />
        </button>
      ) : null}
    </article>
  );
}
