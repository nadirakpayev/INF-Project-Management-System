import { useId } from "react";
import type { CSSProperties, MouseEvent } from "react";
import ChevronRight from "lucide-react/dist/esm/icons/chevron-right.mjs";
import CornerDownRight from "lucide-react/dist/esm/icons/corner-down-right.mjs";
import GitBranch from "lucide-react/dist/esm/icons/git-branch.mjs";
import ListTree from "lucide-react/dist/esm/icons/list-tree.mjs";
import Plus from "lucide-react/dist/esm/icons/plus.mjs";

import {
  shouldHandleClientNavigation,
  workItemRoutePath,
} from "../../app/routes";
import { Button } from "../../components/ui/Button";
import type {
  EntityId,
  WorkflowStatus,
  WorkItemType,
} from "../../domain/types";
import { WorkItemTypeIcon } from "./work-item-visuals";
import "./work-item-hierarchy.css";

export interface WorkItemHierarchyItem {
  childCount?: number;
  id: EntityId;
  key: string;
  status: Pick<WorkflowStatus, "category" | "color" | "name">;
  title: string;
  type: Pick<WorkItemType, "color" | "icon" | "key" | "name">;
}

export interface WorkItemHierarchySectionProps {
  addActionLabel?: string;
  /** Ancestors ordered from the hierarchy root to the direct parent. */
  ancestors?: readonly WorkItemHierarchyItem[];
  childItems: readonly WorkItemHierarchyItem[];
  childrenLabel?: string;
  hideChildren?: boolean;
  onAddChild?: () => void;
  onOpenItem: (itemId: EntityId) => void;
}

function getChildCountCopy(count: number, label: string) {
  const mod10 = count % 10;
  const mod100 = count % 100;

  if (label === "Подзадачи") {
    if (mod10 === 1 && mod100 !== 11) return `${count} подзадача`;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
      return `${count} подзадачи`;
    }
    return `${count} подзадач`;
  }

  if (mod10 === 1 && mod100 !== 11) return `${count} дочерняя`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} дочерние`;
  }
  return `${count} дочерних`;
}

function handleWorkItemClick(
  event: MouseEvent<HTMLAnchorElement>,
  onOpen: () => void,
) {
  if (!shouldHandleClientNavigation(event)) return;
  event.preventDefault();
  onOpen();
}

export function WorkItemHierarchySection({
  addActionLabel = "Добавить дочернюю",
  ancestors = [],
  childItems,
  childrenLabel = "Дочерние задачи",
  hideChildren = false,
  onAddChild,
  onOpenItem,
}: WorkItemHierarchySectionProps) {
  const headingId = useId();
  const completedCount = childItems.reduce(
    (count, item) => count + (item.status.category === "DONE" ? 1 : 0),
    0,
  );
  const progressPercent =
    childItems.length > 0
      ? Math.round((completedCount / childItems.length) * 100)
      : 0;

  return (
    <section className="work-item-hierarchy" aria-labelledby={headingId}>
      <header className="work-item-hierarchy__header">
        <div className="work-item-hierarchy__heading">
          <span className="work-item-hierarchy__heading-icon" aria-hidden="true">
            <GitBranch size={17} strokeWidth={1.9} />
          </span>
          <div>
            <h2 id={headingId}>Иерархия задачи</h2>
          </div>
        </div>
        {onAddChild ? (
          <Button
            className="work-item-hierarchy__add"
            size="sm"
            variant="secondary"
            onClick={onAddChild}
          >
            <Plus size={15} strokeWidth={2} aria-hidden="true" />
            {addActionLabel}
          </Button>
        ) : null}
      </header>

      <div className="work-item-hierarchy__parent">
        <span className="work-item-hierarchy__label">Родительская задача</span>
        {ancestors.length > 0 ? (
          <nav aria-label="Родительские задачи">
            <ol className="work-item-hierarchy__breadcrumbs">
              {ancestors.map((ancestor, index) => (
                <li key={ancestor.id}>
                  {index > 0 ? (
                    <ChevronRight size={14} strokeWidth={1.8} aria-hidden="true" />
                  ) : null}
                  <a
                    href={workItemRoutePath(ancestor.key)}
                    title={`${ancestor.key}: ${ancestor.title}`}
                    onClick={(event) =>
                      handleWorkItemClick(event, () => onOpenItem(ancestor.id))
                    }
                  >
                    <WorkItemTypeIcon type={ancestor.type} size={14} />
                    <span>{ancestor.key}</span>
                    <strong>{ancestor.title}</strong>
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        ) : (
          <p className="work-item-hierarchy__no-parent">
            Эта задача находится на верхнем уровне.
          </p>
        )}
      </div>

      {!hideChildren ? (
        <>
          <div className="work-item-hierarchy__children-header">
            <div>
              <span className="work-item-hierarchy__label">{childrenLabel}</span>
              <strong>{getChildCountCopy(childItems.length, childrenLabel)}</strong>
            </div>
            {childItems.length > 0 ? (
              <div className="work-item-hierarchy__progress-copy">
                <span>
                  {completedCount} из {childItems.length} выполнено
                </span>
                <strong>{progressPercent}%</strong>
              </div>
            ) : null}
          </div>

          {childItems.length > 0 ? (
            <>
              <progress
                className="work-item-hierarchy__progress"
                aria-label={
                  childrenLabel === "Подзадачи"
                    ? "Выполнено подзадач"
                    : "Выполнено дочерних задач"
                }
                max={childItems.length}
                value={completedCount}
              />
              <ul className="work-item-hierarchy__list">
                {childItems.map((child) => {
                  const statusStyle = {
                    "--hierarchy-status-color": child.status.color,
                  } as CSSProperties;

                  return (
                    <li key={child.id}>
                      <a
                        className="work-item-hierarchy__row"
                        href={workItemRoutePath(child.key)}
                        aria-label={`Открыть ${child.key}: ${child.title}`}
                        onClick={(event) =>
                          handleWorkItemClick(event, () => onOpenItem(child.id))
                        }
                      >
                        <span className="work-item-hierarchy__row-icon">
                          <WorkItemTypeIcon type={child.type} size={16} />
                        </span>
                        <span className="work-item-hierarchy__row-main">
                          <span className="work-item-hierarchy__row-meta">
                            <span>{child.key}</span>
                            <span aria-hidden="true">·</span>
                            <span>{child.type.name}</span>
                          </span>
                          <strong>{child.title}</strong>
                        </span>
                        <span
                          className="work-item-hierarchy__status"
                          style={statusStyle}
                        >
                          <span aria-hidden="true" />
                          {child.status.name}
                        </span>
                        {child.childCount && child.childCount > 0 ? (
                          <span
                            className="work-item-hierarchy__descendants"
                            aria-label={getChildCountCopy(
                              child.childCount,
                              child.type.key === "EPIC"
                                ? "Дочерние задачи"
                                : "Подзадачи",
                            )}
                          >
                            <CornerDownRight
                              size={13}
                              strokeWidth={1.9}
                              aria-hidden="true"
                            />
                            {child.childCount}
                          </span>
                        ) : null}
                        <ChevronRight
                          className="work-item-hierarchy__open-icon"
                          size={16}
                          strokeWidth={1.9}
                          aria-hidden="true"
                        />
                      </a>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <div className="work-item-hierarchy__empty" role="status">
              <span aria-hidden="true">
                <ListTree size={20} strokeWidth={1.7} />
              </span>
              <div>
                <strong>
                  {childrenLabel === "Подзадачи"
                    ? "Подзадач пока нет"
                    : "Дочерних задач пока нет"}
                </strong>
                <p>Разбейте работу на понятные шаги и отслеживайте прогресс.</p>
              </div>
            </div>
          )}
        </>
      ) : null}
    </section>
  );
}
