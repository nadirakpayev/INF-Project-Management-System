import Filter from "lucide-react/dist/esm/icons/filter.mjs";
import RotateCcw from "lucide-react/dist/esm/icons/rotate-ccw.mjs";
import SlidersHorizontal from "lucide-react/dist/esm/icons/sliders-horizontal.mjs";
import { useState } from "react";

import { Button } from "../../components/ui/Button";
import { Avatar } from "../../components/ui/Avatar";
import { IconButton } from "../../components/ui/IconButton";
import { VisualSelect } from "../../components/ui/VisualSelect";
import type {
  User,
  PlanningBucket,
  WorkItemPriority,
  WorkItemType,
  WorkflowStatus,
} from "../../domain/types";
import {
  EMPTY_FILTERS,
  type FilterPreset,
  type WorkItemFilters,
} from "./work-item-filters";
import { getPriorityOptions, getWorkItemTypeOptions } from "./work-item-options";

interface FilterToolbarProps {
  filters: WorkItemFilters;
  onChange: (filters: WorkItemFilters) => void;
  statuses: WorkflowStatus[];
  types: WorkItemType[];
  users: User[];
}

const PRESETS: ReadonlyArray<[FilterPreset, string]> = [
  ["ALL", "Все"],
  ["MINE", "Мои"],
  ["HIGH", "Высокий приоритет"],
  ["OVERDUE", "Просрочено"],
];

export function FilterToolbar({
  filters,
  onChange,
  statuses,
  types,
  users,
}: FilterToolbarProps) {
  const [expanded, setExpanded] = useState(false);
  const advancedCount = [
    filters.assigneeId,
    filters.planningBucket,
    filters.priority,
    filters.statusId,
    filters.typeId,
  ].filter((value) => value !== "ALL").length;

  return (
    <div className="filter-area">
      <div className="filter-toolbar">
        <SlidersHorizontal size={17} strokeWidth={1.8} aria-hidden="true" />
        <div className="filter-toolbar__presets" role="group" aria-label="Быстрые фильтры">
          {PRESETS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              data-active={filters.preset === value}
              onClick={() => onChange({ ...filters, preset: value })}
            >
              {label}
            </button>
          ))}
        </div>
        <Button
          className="filter-toolbar__advanced"
          size="sm"
          variant="ghost"
          aria-expanded={expanded}
          onClick={() => setExpanded((current) => !current)}
        >
          <Filter size={15} strokeWidth={1.8} aria-hidden="true" />
          Фильтры{advancedCount > 0 ? ` · ${advancedCount}` : ""}
        </Button>
      </div>

      {expanded ? (
        <div className="advanced-filters">
          <VisualSelect
            ariaLabel="Фильтр по типу"
            label="Тип"
            options={[
              { label: "Все типы", value: "ALL" },
              ...getWorkItemTypeOptions(types),
            ]}
            value={filters.typeId}
            onChange={(typeId) => onChange({ ...filters, typeId })}
            variant="compact"
          />

          <VisualSelect
            ariaLabel="Фильтр по статусу"
            label="Статус"
            options={[
              { label: "Все статусы", value: "ALL" },
              ...statuses.toSorted((a, b) => a.order - b.order).map((status) => ({
                icon: (
                  <span
                    className="select-status-dot"
                    style={{ backgroundColor: status.color ?? "var(--text-subtle)" }}
                  />
                ),
                label: status.name,
                value: status.id,
              })),
            ]}
            value={filters.statusId}
            onChange={(statusId) => onChange({ ...filters, statusId })}
            variant="compact"
          />

          <VisualSelect
            ariaLabel="Фильтр по исполнителю"
            label="Исполнитель"
            options={[
              { label: "Все исполнители", value: "ALL" },
              ...users.map((user) => ({
                icon: <Avatar name={user.displayName} size="sm" />,
                keywords: [user.email],
                label: user.displayName,
                value: user.id,
              })),
            ]}
            searchable={users.length > 5}
            value={filters.assigneeId}
            onChange={(assigneeId) => onChange({ ...filters, assigneeId })}
            variant="compact"
          />

          <VisualSelect
            ariaLabel="Фильтр по приоритету"
            label="Приоритет"
            options={[
              { label: "Любой приоритет", value: "ALL" },
              ...getPriorityOptions(),
            ]}
            value={filters.priority}
            onChange={(priority) =>
              onChange({
                ...filters,
                priority: priority as WorkItemPriority | "ALL",
              })
            }
            variant="compact"
          />

          <VisualSelect
            ariaLabel="Фильтр по планированию"
            label="Планирование"
            options={[
              { label: "Backlog и активные", value: "ALL" },
              { label: "Только backlog", value: "BACKLOG" },
              { label: "Только активные", value: "ACTIVE" },
            ]}
            value={filters.planningBucket}
            onChange={(planningBucket) =>
              onChange({
                ...filters,
                planningBucket: planningBucket as PlanningBucket | "ALL",
              })
            }
            variant="compact"
          />

          <IconButton
            className="advanced-filters__reset"
            label="Сбросить все фильтры"
            variant="bordered"
            onClick={() => onChange(EMPTY_FILTERS)}
          >
            <RotateCcw size={16} />
          </IconButton>
        </div>
      ) : null}
    </div>
  );
}
