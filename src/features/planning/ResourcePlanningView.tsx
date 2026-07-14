import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import CalendarDays from "lucide-react/dist/esm/icons/calendar-days.mjs";
import ChartNoAxesCombined from "lucide-react/dist/esm/icons/chart-no-axes-combined.mjs";
import ChevronLeft from "lucide-react/dist/esm/icons/chevron-left.mjs";
import ChevronRight from "lucide-react/dist/esm/icons/chevron-right.mjs";
import Clock3 from "lucide-react/dist/esm/icons/clock-3.mjs";
import Gauge from "lucide-react/dist/esm/icons/gauge.mjs";
import GripVertical from "lucide-react/dist/esm/icons/grip-vertical.mjs";
import Layers3 from "lucide-react/dist/esm/icons/layers-3.mjs";
import ListFilter from "lucide-react/dist/esm/icons/list-filter.mjs";
import Search from "lucide-react/dist/esm/icons/search.mjs";
import TriangleAlert from "lucide-react/dist/esm/icons/triangle-alert.mjs";
import {
  useMemo,
  useState,
  type CSSProperties,
  type MouseEvent,
} from "react";

import {
  shouldHandleClientNavigation,
  workItemRoutePath,
} from "../../app/routes";
import { Avatar } from "../../components/ui/Avatar";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { IconButton } from "../../components/ui/IconButton";
import { VisualSelect } from "../../components/ui/VisualSelect";
import { classNames } from "../../components/ui/classNames";
import type {
  DomainState,
  EntityId,
  IsoDate,
} from "../../domain/types";
import {
  getModeLevel,
  getModeMinutes,
  shiftResourceWeek,
  startOfResourceWeek,
  type ResourcePlanningMode,
  type ResourcePlanningTab,
} from "./capacity-model";
import {
  RESOURCE_ANNOUNCEMENTS,
  RESOURCE_SCREEN_READER_INSTRUCTIONS,
  getResourceDropSchedule,
  resourceCollisionDetection,
  resourceKeyboardCoordinates,
  type ResourceDragTaskData,
  type ResourceDropDayData,
} from "./resource-dnd";
import {
  buildScopedResourcePlanningModel,
  type ResourcePlanningScope,
  type ResourceRangeWeeks,
  type ScopedResourceDayMetrics,
  type ScopedResourcePlanningModel,
  type ScopedResourcePoolItem,
  type ScopedResourceRow,
  type ScopedResourceTaskAllocation,
} from "./resource-scope-model";
import "./resource-planning.css";

const TAB_COPY: ReadonlyArray<{
  value: ResourcePlanningTab;
  label: string;
}> = [
  { value: "PLANNER", label: "Планировщик" },
  { value: "TIMESHEET", label: "Табель" },
  { value: "REPORTS", label: "Отчёты" },
];

const MODE_COPY: ReadonlyArray<{
  value: ResourcePlanningMode;
  label: string;
}> = [
  { value: "WORKLOAD", label: "Нагрузка" },
  { value: "AVAILABILITY", label: "Доступность" },
  { value: "ACTUAL", label: "Факт" },
];

const MONTH_FORMATTER = new Intl.DateTimeFormat("ru-RU", {
  month: "long",
  timeZone: "UTC",
});

const MONTH_YEAR_FORMATTER = new Intl.DateTimeFormat("ru-RU", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const FULL_DATE_FORMATTER = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

type TimelineStyle = CSSProperties & {
  "--resource-lanes": number;
};

type GridStyle = CSSProperties & {
  "--resource-days": number;
  "--resource-grid-min-width": string;
  "--resource-timeline-min-width": string;
};

type TaskStyle = CSSProperties & {
  "--resource-task-color": string;
};

export interface ResourcePlanningViewProps {
  canSchedule: boolean;
  className?: string;
  initialMode?: ResourcePlanningMode;
  initialRangeWeeks?: ResourceRangeWeeks;
  initialTab?: ResourcePlanningTab;
  onOpenWorkItem: (workItemId: EntityId) => void;
  onScheduleWorkItem: (
    workItemId: EntityId,
    userId: EntityId,
    startDate: IsoDate,
    dueDate: IsoDate,
  ) => void;
  scope: ResourcePlanningScope;
  state: DomainState;
  today?: IsoDate;
}

function localToday(): IsoDate {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseDate(value: IsoDate): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

function formatWeek(model: ScopedResourcePlanningModel): string {
  const start = parseDate(model.weekStart);
  const end = parseDate(model.weekEnd);
  const startMonth = start.getUTCMonth();
  const endMonth = end.getUTCMonth();
  const startDay = start.getUTCDate();
  const endDay = end.getUTCDate();

  if (startMonth === endMonth) {
    return `${startDay}–${endDay} ${MONTH_YEAR_FORMATTER.format(end)}`;
  }
  return `${startDay} ${MONTH_FORMATTER.format(start)} — ${endDay} ${MONTH_YEAR_FORMATTER.format(end)}`;
}

function formatResourceMinutes(minutes?: number): string {
  if (minutes === undefined) return "Не задано";
  const sign = minutes < 0 ? "−" : "";
  const absolute = Math.abs(minutes);
  const hours = absolute / 60;
  const value = Number.isInteger(hours)
    ? String(hours)
    : hours.toLocaleString("ru-RU", {
        maximumFractionDigits: 1,
        minimumFractionDigits: 1,
      });
  return `${sign}${value} ч`;
}

function usesScopedSlice(model: ScopedResourcePlanningModel): boolean {
  return (
    model.scope.kind === "PROJECT" ||
    (model.scope.kind === "WORKSPACE" &&
      Boolean(model.scope.projectIds?.length))
  );
}

function visibleDayActual(
  model: ScopedResourcePlanningModel,
  day: ScopedResourceDayMetrics,
): number {
  return usesScopedSlice(model) ? day.scopeActualMinutes : day.actualMinutes;
}

function visibleRowActual(
  model: ScopedResourcePlanningModel,
  row: ScopedResourceRow,
): number {
  return usesScopedSlice(model) ? row.scopeActualMinutes : row.actualMinutes;
}

function poolReason(item: ScopedResourcePoolItem): string {
  const reasons = [
    item.isBacklog ? "Backlog" : undefined,
    item.missingAssignee ? "без исполнителя" : undefined,
    item.missingDates ? "без дат" : undefined,
    item.missingEstimate ? "без оценки" : undefined,
  ].filter(Boolean);
  return reasons.join(", ");
}

function openWorkItemFromLink(
  event: MouseEvent<HTMLAnchorElement>,
  workItemId: EntityId,
  onOpen: (workItemId: EntityId) => void,
) {
  if (!shouldHandleClientNavigation(event)) return;
  event.preventDefault();
  onOpen(workItemId);
}

function DraggablePoolItem({
  canSchedule,
  item,
  onOpen,
  showProjectContext,
}: {
  canSchedule: boolean;
  item: ScopedResourcePoolItem;
  onOpen: (workItemId: EntityId) => void;
  showProjectContext: boolean;
}) {
  const canDrag = canSchedule && !item.missingEstimate;
  const {
    attributes,
    isDragging,
    listeners,
    setActivatorNodeRef,
    setNodeRef,
    transform,
  } = useDraggable({
    id: `resource-pool:${item.workItem.id}`,
    data: {
      workItemId: item.workItem.id,
      workItemKey: item.key,
      workItemTitle: item.workItem.title,
    } satisfies ResourceDragTaskData,
    disabled: !canDrag,
    attributes: { roleDescription: "перетаскиваемая задача" },
  });

  return (
    <article
      ref={setNodeRef}
      className="resource-pool-item"
      data-dragging={isDragging}
      data-scheduling-disabled={!canDrag}
      data-missing-estimate={item.missingEstimate}
      style={{ transform: CSS.Translate.toString(transform) }}
    >
      <a
        className="resource-pool-item__main"
        href={workItemRoutePath(item.key)}
        onClick={(event) =>
          openWorkItemFromLink(event, item.workItem.id, onOpen)
        }
      >
        <span>
          <strong>{item.key}</strong>
          {item.isBacklog ? <Badge tone="neutral">Backlog</Badge> : null}
        </span>
        <span>{item.workItem.title}</span>
        <small>
          {showProjectContext ? `${item.project.name} · ` : ""}
          {poolReason(item)}
        </small>
      </a>
      <button
        {...attributes}
        {...listeners}
        ref={setActivatorNodeRef}
        className="resource-pool-item__drag"
        type="button"
        disabled={!canDrag}
        aria-label={
          !canSchedule
            ? `Планирование ${item.key} недоступно`
            : item.missingEstimate
              ? `Сначала задайте оставшуюся оценку для ${item.key}`
              : `Запланировать ${item.key} перетаскиванием`
        }
        title={
          !canSchedule
            ? "Недоступно: нет прав изменять план"
            : item.missingEstimate
              ? "Нельзя запланировать: сначала задайте оставшуюся оценку"
              : "Перетащите на участника и рабочий день"
        }
      >
        <GripVertical size={16} aria-hidden="true" />
      </button>
    </article>
  );
}

function DroppableResourceDay({
  canSchedule,
  day,
  dayIndex,
  mode,
  showScopedSlice,
  scopeKind,
  today,
  userId,
  userName,
}: {
  canSchedule: boolean;
  day: ScopedResourceDayMetrics;
  dayIndex: number;
  mode: ResourcePlanningMode;
  showScopedSlice: boolean;
  scopeKind: ResourcePlanningScope["kind"];
  today: IsoDate;
  userId: EntityId;
  userName: string;
}) {
  const dateLabel = FULL_DATE_FORMATTER.format(parseDate(day.date));
  const { isOver, setNodeRef } = useDroppable({
    id: `resource-day:${userId}:${day.date}`,
    data: {
      date: day.date,
      dateLabel,
      userId,
      userName,
    } satisfies ResourceDropDayData,
    disabled: !canSchedule,
  });
  const actualMinutes = showScopedSlice
    ? day.scopeActualMinutes
    : day.actualMinutes;
  const actualUtilizationPercent =
    day.capacityMinutes !== undefined && day.capacityMinutes > 0
      ? Math.round((actualMinutes / day.capacityMinutes) * 100)
      : undefined;
  const level =
    mode === "ACTUAL" && showScopedSlice
      ? getModeLevel({ ...day, actualMinutes }, mode)
      : getModeLevel(day, mode);
  const value =
    mode === "ACTUAL" && showScopedSlice
      ? actualMinutes
      : getModeMinutes(day, mode);

  return (
    <div
      ref={setNodeRef}
      className="resource-day-cell"
      data-level={level.toLocaleLowerCase()}
      data-over={isOver}
      data-scheduling-disabled={!canSchedule}
      data-today={day.date === today}
      role="group"
      style={{ gridColumn: dayIndex + 1 }}
      aria-label={`${FULL_DATE_FORMATTER.format(parseDate(day.date))}: ${formatResourceMinutes(value)}${mode === "WORKLOAD" && showScopedSlice && day.externalPlannedMinutes > 0 ? `, ${formatResourceMinutes(day.externalPlannedMinutes)} в других проектах` : ""}`}
    >
      <strong>{formatResourceMinutes(value)}</strong>
      <small>
        {mode === "WORKLOAD" && showScopedSlice
          ? `${formatResourceMinutes(day.scopePlannedMinutes)} ${scopeKind === "PROJECT" ? "здесь" : "в проекте"}${day.externalPlannedMinutes > 0 ? ` · ${formatResourceMinutes(day.externalPlannedMinutes)} ${scopeKind === "PROJECT" ? "извне" : "в других"}` : ""}`
          : mode === "ACTUAL"
          ? actualUtilizationPercent === undefined
            ? day.capacityMinutes === undefined
              ? "Ёмкость не задана"
              : "Процент не рассчитан"
            : `${actualUtilizationPercent}% дня`
          : day.capacityMinutes === undefined
            ? "Ёмкость не задана"
            : `${formatResourceMinutes(day.capacityMinutes)} ёмкость`}
      </small>
    </div>
  );
}

function DraggableTaskBar({
  allocation,
  canSchedule,
  color,
  onOpen,
  sourceAnchorDate,
  sourceUserId,
}: {
  allocation: ScopedResourceTaskAllocation;
  canSchedule: boolean;
  color: string;
  onOpen: (workItemId: EntityId) => void;
  sourceAnchorDate: IsoDate;
  sourceUserId: EntityId;
}) {
  const hasEstimate =
    allocation.workItem.remainingEstimateMinutes !== undefined ||
    allocation.workItem.originalEstimateMinutes !== undefined;
  const canDrag = canSchedule && hasEstimate;
  const {
    attributes,
    isDragging,
    listeners,
    setActivatorNodeRef,
    setNodeRef,
    transform,
  } = useDraggable({
    id: `resource-bar:${allocation.workItem.id}`,
    data: {
      workItemId: allocation.workItem.id,
      workItemKey: allocation.key,
      workItemTitle: allocation.workItem.title,
      sourceAnchor: {
        date: sourceAnchorDate,
        userId: sourceUserId,
      },
    } satisfies ResourceDragTaskData,
    disabled: !canDrag,
    attributes: { roleDescription: "перетаскиваемая задача" },
  });
  const style: TaskStyle = {
    "--resource-task-color": color,
    gridColumn: `${allocation.startColumn} / span ${allocation.span}`,
    gridRow: allocation.lane + 2,
    transform: CSS.Translate.toString(transform),
  };

  return (
    <div
      ref={setNodeRef}
      className="resource-task-bar"
      data-dragging={isDragging}
      data-scheduling-disabled={!canDrag}
      data-missing-estimate={!hasEstimate}
      style={style}
    >
      <button
        {...attributes}
        {...listeners}
        ref={setActivatorNodeRef}
        className="resource-task-bar__drag"
        type="button"
        disabled={!canDrag}
        aria-label={
          !canSchedule
            ? `Перенос ${allocation.key} недоступен`
            : !hasEstimate
              ? `Сначала задайте оставшуюся оценку для ${allocation.key}`
              : `Перенести ${allocation.key} в плане ресурсов`
        }
        title={
          !canSchedule
            ? "Недоступно: нет прав изменять план"
            : !hasEstimate
              ? "Нельзя перенести: сначала задайте оставшуюся оценку"
              : "Перетащите, чтобы изменить исполнителя или дату начала"
        }
      >
        <GripVertical size={14} aria-hidden="true" />
      </button>
      <a
        className="resource-task-bar__link"
        draggable={false}
        href={workItemRoutePath(allocation.key)}
        onClick={(event) =>
          openWorkItemFromLink(event, allocation.workItem.id, onOpen)
        }
        aria-label={`${allocation.key}: открыть задачу`}
        title={`${allocation.key}: ${allocation.workItem.title}. ${formatResourceMinutes(allocation.visiblePlannedMinutes)} за выбранный период`}
      >
        <span>{allocation.key}</span>
        <strong>{allocation.workItem.title}</strong>
        <small>{formatResourceMinutes(allocation.visiblePlannedMinutes)}</small>
      </a>
    </div>
  );
}

function ResourceTimelineRow({
  canSchedule,
  mode,
  onOpenWorkItem,
  projectColorById,
  row,
  showScopedSlice,
  scopeKind,
  today,
  typeColorById,
}: {
  canSchedule: boolean;
  mode: ResourcePlanningMode;
  onOpenWorkItem: (workItemId: EntityId) => void;
  projectColorById: Map<EntityId, string>;
  row: ScopedResourceRow;
  showScopedSlice: boolean;
  scopeKind: ResourcePlanningScope["kind"];
  today: IsoDate;
  typeColorById: Map<EntityId, string>;
}) {
  const style: TimelineStyle = { "--resource-lanes": row.laneCount };
  return (
    <article className="resource-person-row">
      <div className="resource-person-row__identity">
        <Avatar name={row.user.displayName} />
        <span>
          <strong>{row.user.displayName}</strong>
          <small>{row.user.jobTitle ?? "Участник команды"}</small>
          <small className="resource-person-row__scope">
            {!row.schedulable
              ? row.plannedMinutes > 0
                ? `${formatResourceMinutes(row.plannedMinutes)} запланировано · новые назначения недоступны`
                : "Исторические данные · новые назначения недоступны"
              : scopeKind === "PROJECT"
              ? `${formatResourceMinutes(row.scopePlannedMinutes)} в проекте${row.externalPlannedMinutes > 0 ? ` · ${formatResourceMinutes(row.externalPlannedMinutes)} в других` : ""}`
              : row.projects.length === 1
                ? "1 активный проект"
                : `${row.projects.length} активных проектов`}
          </small>
        </span>
        <Badge
          tone={
            row.overloaded ? "danger" : "neutral"
          }
          title={
            row.schedulable
              ? "Плановая загрузка за выбранный период"
              : "Пользователь недоступен для новых назначений"
          }
        >
          {!row.schedulable
            ? "Недоступен"
            : row.capacityMinutes === undefined
            ? "Не задано"
            : row.utilizationPercent === undefined
              ? "—"
              : `${row.utilizationPercent}%`}
        </Badge>
      </div>
      <div className="resource-person-row__timeline" style={style}>
        {row.days.map((day, index) => (
          <DroppableResourceDay
            canSchedule={canSchedule && row.schedulable}
            day={day}
            dayIndex={index}
            key={day.date}
            mode={mode}
            showScopedSlice={showScopedSlice}
            scopeKind={scopeKind}
            today={today}
            userId={row.user.id}
            userName={row.user.displayName}
          />
        ))}
        {row.allocations.map((allocation) => (
          <DraggableTaskBar
            allocation={allocation}
            canSchedule={canSchedule}
            color={
              scopeKind === "WORKSPACE"
                ? projectColorById.get(allocation.project.id) ?? "#0c66e4"
                : typeColorById.get(allocation.workItem.typeId) ?? "#0c66e4"
            }
            key={allocation.workItem.id}
            onOpen={onOpenWorkItem}
            sourceAnchorDate={row.days[allocation.startColumn - 1]!.date}
            sourceUserId={row.user.id}
          />
        ))}
      </div>
    </article>
  );
}

function PlannerPanel({
  canSchedule,
  mode,
  model,
  onOpenWorkItem,
  projectColorById,
  rows,
  showScopedSlice,
  scopeKind,
  today,
  typeColorById,
}: {
  canSchedule: boolean;
  mode: ResourcePlanningMode;
  model: ScopedResourcePlanningModel;
  onOpenWorkItem: (workItemId: EntityId) => void;
  projectColorById: Map<EntityId, string>;
  rows: ScopedResourceRow[];
  showScopedSlice: boolean;
  scopeKind: ResourcePlanningScope["kind"];
  today: IsoDate;
  typeColorById: Map<EntityId, string>;
}) {
  return (
    <div className="resource-planner-layout">
      <aside className="resource-pool" aria-label="Backlog и незапланированные задачи">
        <header>
          <span>
            <ListFilter size={16} aria-hidden="true" />
            <strong>К планированию</strong>
          </span>
          <Badge tone={model.pool.length ? "warning" : "neutral"}>
            {model.pool.length}
          </Badge>
        </header>
        <p>Backlog и задачи без исполнителя, дат или оставшейся оценки.</p>
        <div className="resource-pool__list">
          {model.pool.map((item) => (
            <DraggablePoolItem
              canSchedule={canSchedule}
              item={item}
              key={item.workItem.id}
              onOpen={onOpenWorkItem}
              showProjectContext={scopeKind === "WORKSPACE"}
            />
          ))}
          {model.pool.length === 0 ? (
            <div className="resource-pool__empty">
              <CalendarDays size={19} aria-hidden="true" />
              <strong>Всё запланировано</strong>
              <small>Новых задач в очереди нет.</small>
            </div>
          ) : null}
        </div>
      </aside>

      <section
        className="resource-grid-panel"
        aria-label={
          scopeKind === "WORKSPACE"
            ? "Сквозной план ресурсов"
            : "План ресурсов команды"
        }
      >
        <div className="resource-grid-scroller">
          <div
            className="resource-grid"
            style={
              {
                "--resource-days": model.days.length,
                "--resource-grid-min-width": `${230 + model.days.length * 98}px`,
                "--resource-timeline-min-width": `${model.days.length * 98}px`,
              } as GridStyle
            }
          >
            <header className="resource-grid__header">
              <div className="resource-grid__resource-label">
                <Gauge size={16} aria-hidden="true" />
                <span>Команда</span>
              </div>
              <div className="resource-grid__days">
                {model.days.map((day) => (
                  <time data-today={day.date === today} dateTime={day.date} key={day.date}>
                    <span>{day.shortLabel}</span>
                    <strong>{day.dayNumber}</strong>
                  </time>
                ))}
              </div>
            </header>
            {rows.map((row) => (
              <ResourceTimelineRow
                canSchedule={canSchedule}
                key={row.user.id}
                mode={mode}
                onOpenWorkItem={onOpenWorkItem}
                projectColorById={projectColorById}
                row={row}
                showScopedSlice={showScopedSlice}
                scopeKind={scopeKind}
                today={today}
                typeColorById={typeColorById}
              />
            ))}
            {rows.length === 0 ? (
              <div className="resource-grid__empty" role="status">
                <Search size={18} aria-hidden="true" />
                <strong>Ресурсы не найдены</strong>
                <span>Измените поиск или отключите фильтр перегрузки.</span>
              </div>
            ) : null}
          </div>
        </div>
      </section>
    </div>
  );
}

function TimesheetPanel({
  model,
  rows,
}: {
  model: ScopedResourcePlanningModel;
  rows: ScopedResourceRow[];
}) {
  return (
    <section className="resource-table-panel" aria-label="Табель команды за период">
      <header>
        <div>
          <h2>
            {model.scope.kind === "WORKSPACE"
              ? "Сквозной табель"
              : "Табель проекта"}
          </h2>
          <p>
            {model.scope.kind === "PROJECT"
              ? "Фактически списанное время по задачам выбранного проекта."
              : usesScopedSlice(model)
                ? "Фактически списанное время по выбранному срезу портфеля."
                : "Фактически списанное время по всем активным проектам."}
          </p>
        </div>
        <Clock3 size={19} aria-hidden="true" />
      </header>
      <div className="resource-table-scroller">
        <table className="resource-timesheet-table">
          <thead>
            <tr>
              <th>Участник</th>
              {model.days.map((day) => (
                <th key={day.date}>
                  {day.shortLabel}, {day.dayNumber}
                </th>
              ))}
              <th>Итого</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.user.id}>
                <th scope="row">
                  <Avatar name={row.user.displayName} size="sm" />
                  <span>{row.user.displayName}</span>
                </th>
                {row.days.map((day) => (
                  <td
                    data-empty={
                      visibleDayActual(model, day) === 0
                    }
                    key={day.date}
                  >
                    {formatResourceMinutes(visibleDayActual(model, day))}
                  </td>
                ))}
                <td>
                  <strong>
                    {formatResourceMinutes(visibleRowActual(model, row))}
                  </strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ReportsPanel({
  model,
  rows,
}: {
  model: ScopedResourcePlanningModel;
  rows: ScopedResourceRow[];
}) {
  return (
    <section className="resource-table-panel" aria-label="План-факт ресурсов">
      <header>
        <div>
          <h2>План-факт по участникам</h2>
          <p>
            Видимая работа сравнивается со сквозной загрузкой и доступностью.
          </p>
        </div>
        <ChartNoAxesCombined size={19} aria-hidden="true" />
      </header>
      <div className="resource-table-scroller">
        <table className="resource-report-table">
          <thead>
            <tr>
              <th>Участник</th>
              <th>Ёмкость</th>
              <th>
                {model.scope.kind === "PROJECT"
                  ? "В проекте"
                  : usesScopedSlice(model)
                    ? "В выбранном проекте"
                    : "В портфеле"}
              </th>
              <th>Сквозной план</th>
              <th>Другие проекты</th>
              <th>Доступно</th>
              <th>Факт</th>
              <th>Отклонение</th>
              <th>Загрузка</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                data-overloaded={row.overloaded}
                key={row.user.id}
              >
                <th scope="row">
                  <Avatar name={row.user.displayName} size="sm" />
                  <span>{row.user.displayName}</span>
                </th>
                <td>{formatResourceMinutes(row.capacityMinutes)}</td>
                <td>{formatResourceMinutes(row.scopePlannedMinutes)}</td>
                <td>{formatResourceMinutes(row.plannedMinutes)}</td>
                <td>{formatResourceMinutes(row.externalPlannedMinutes)}</td>
                <td>{formatResourceMinutes(row.availableMinutes)}</td>
                <td>
                  {formatResourceMinutes(visibleRowActual(model, row))}
                </td>
                <td>
                  {formatResourceMinutes(
                    visibleRowActual(model, row) - row.scopePlannedMinutes,
                  )}
                </td>
                <td>
                  {row.capacityMinutes === undefined ? (
                    <span className="resource-utilization resource-utilization--unset">
                      Не задано
                    </span>
                  ) : row.utilizationPercent === undefined ? (
                    <span className="resource-utilization resource-utilization--unset">
                      Нет расчёта
                    </span>
                  ) : (
                    <span className="resource-utilization">
                      <span aria-hidden="true">
                        <i
                          style={{
                            width: `${Math.min(row.utilizationPercent, 100)}%`,
                          }}
                        />
                      </span>
                      <strong>{row.utilizationPercent}%</strong>
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function SummaryStrip({ model }: { model: ScopedResourcePlanningModel }) {
  const isWorkspace = model.scope.kind === "WORKSPACE";
  const scopedSlice = usesScopedSlice(model);
  return (
    <section className="resource-summary" aria-label="Сводка ресурсов периода">
      <article>
        {isWorkspace ? <Layers3 size={15} aria-hidden="true" /> : null}
        <span>{isWorkspace ? "Проекты в плане" : "План проекта"}</span>
        <strong>
          {isWorkspace
            ? model.totals.activeProjects
            : formatResourceMinutes(model.totals.scopePlannedMinutes)}
        </strong>
      </article>
      <article>
        <span>{isWorkspace ? "Ёмкость" : "Другие проекты"}</span>
        <strong>
          {formatResourceMinutes(
            isWorkspace
              ? model.totals.capacityMinutes
              : model.totals.externalPlannedMinutes,
          )}
        </strong>
      </article>
      <article>
        <span>Сквозной план</span>
        <strong>{formatResourceMinutes(model.totals.plannedMinutes)}</strong>
      </article>
      <article>
        <span>Доступно</span>
        <strong>{formatResourceMinutes(model.totals.availableMinutes)}</strong>
      </article>
      <article>
        <span>
          {isWorkspace
            ? scopedSlice
              ? "Факт в фильтре"
              : "Факт"
            : "Факт проекта"}
        </span>
        <strong>
          {formatResourceMinutes(
            scopedSlice
              ? model.totals.scopeActualMinutes
              : model.totals.actualMinutes,
          )}
        </strong>
      </article>
      <article data-warning={model.totals.overloadedPeople > 0}>
        <TriangleAlert size={15} aria-hidden="true" />
        <span>Перегруз</span>
        <strong>{model.totals.overloadedPeople}</strong>
      </article>
    </section>
  );
}

export function ResourcePlanningView({
  canSchedule,
  className,
  initialMode = "WORKLOAD",
  initialRangeWeeks,
  initialTab = "PLANNER",
  onOpenWorkItem,
  onScheduleWorkItem,
  scope,
  state,
  today = localToday(),
}: ResourcePlanningViewProps) {
  const [tab, setTab] = useState<ResourcePlanningTab>(initialTab);
  const [mode, setMode] = useState<ResourcePlanningMode>(initialMode);
  const [rangeWeeks, setRangeWeeks] = useState<ResourceRangeWeeks>(
    initialRangeWeeks ?? (scope.kind === "WORKSPACE" ? 2 : 1),
  );
  const [anchorDate, setAnchorDate] = useState<IsoDate>(() =>
    startOfResourceWeek(today),
  );
  const [projectFilterId, setProjectFilterId] = useState<EntityId | "ALL">(
    "ALL",
  );
  const [resourceSearch, setResourceSearch] = useState("");
  const [onlyOverloaded, setOnlyOverloaded] = useState(false);
  const workspaceId = scope.kind === "WORKSPACE" ? scope.workspaceId : undefined;
  const projectId = scope.kind === "PROJECT" ? scope.projectId : undefined;
  const effectiveScope = useMemo<ResourcePlanningScope>(() => {
    if (scope.kind === "PROJECT") {
      return { kind: "PROJECT", projectId: projectId! };
    }
    return projectFilterId === "ALL"
      ? { kind: "WORKSPACE", workspaceId: workspaceId! }
      : {
          kind: "WORKSPACE",
          workspaceId: workspaceId!,
          projectIds: [projectFilterId],
        };
  }, [projectFilterId, projectId, scope.kind, workspaceId]);
  const model = useMemo(
    () =>
      buildScopedResourcePlanningModel(
        state,
        effectiveScope,
        anchorDate,
        rangeWeeks,
      ),
    [anchorDate, effectiveScope, rangeWeeks, state],
  );
  const activeProjects = useMemo(
    () =>
      state.projects
        .filter(
          (project) =>
            !project.archivedAt &&
            project.status !== "ARCHIVED" &&
            project.status !== "COMPLETED" &&
            (scope.kind === "WORKSPACE"
              ? project.workspaceId === workspaceId
              : project.id === projectId),
        )
        .toSorted((left, right) => left.name.localeCompare(right.name, "ru")),
    [projectId, scope.kind, state.projects, workspaceId],
  );
  const filteredRows = useMemo(() => {
    const query = resourceSearch.trim().toLocaleLowerCase("ru");
    return model.rows.filter((row) => {
      if (
        query &&
        !`${row.user.displayName} ${row.user.jobTitle ?? ""}`
          .toLocaleLowerCase("ru")
          .includes(query)
      ) {
        return false;
      }
      return (
        !onlyOverloaded || row.overloaded
      );
    });
  }, [model.rows, onlyOverloaded, resourceSearch]);
  const workItemsById = useMemo(
    () => new Map(state.workItems.map((workItem) => [workItem.id, workItem])),
    [state.workItems],
  );
  const typeColorById = useMemo(
    () =>
      new Map(
        state.workItemTypes.map((type) => [type.id, type.color ?? "#0c66e4"]),
      ),
    [state.workItemTypes],
  );
  const projectColorById = useMemo(
    () =>
      new Map(
        state.projects.map((project) => [project.id, project.color ?? "#0c66e4"]),
      ),
    [state.projects],
  );
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: resourceKeyboardCoordinates,
      scrollBehavior: "auto",
    }),
  );

  function handleDragEnd(event: DragEndEvent) {
    if (!canSchedule) return;
    const taskData = event.active.data.current as
      | ResourceDragTaskData
      | undefined;
    const dayData = event.over?.data.current as ResourceDropDayData | undefined;
    if (!taskData?.workItemId || !dayData?.userId || !dayData.date) return;

    const workItem = workItemsById.get(taskData.workItemId);
    if (!workItem) return;
    if (
      workItem.remainingEstimateMinutes === undefined &&
      workItem.originalEstimateMinutes === undefined
    ) {
      return;
    }
    const schedule = getResourceDropSchedule(
      workItem,
      dayData.userId,
      dayData.date,
      taskData.sourceAnchor,
    );
    if (!schedule) return;
    onScheduleWorkItem(
      workItem.id,
      schedule.assigneeId,
      schedule.startDate,
      schedule.dueDate,
    );
  }

  return (
    <section
      className={classNames("resource-planning", className)}
      data-scope={scope.kind.toLocaleLowerCase()}
    >
      <header className="resource-planning__header">
        <div>
          <h1>
            {scope.kind === "WORKSPACE"
              ? "Ресурсы портфеля"
              : "План ресурсов"}
          </h1>
          <p>
            {scope.kind === "WORKSPACE"
              ? `Сквозной план людей и задач по ${activeProjects.length} активным проектам`
              : `${model.project?.name ?? "Проект"} · задачи проекта и сквозная доступность команды`}
          </p>
        </div>
        <nav className="resource-planning__tabs" role="tablist" aria-label="Раздел ресурсов">
          {TAB_COPY.map((item) => (
            <button
              type="button"
              role="tab"
              id={`resource-tab-${item.value.toLocaleLowerCase()}`}
              aria-controls="resource-tabpanel"
              aria-selected={tab === item.value}
              data-active={tab === item.value}
              key={item.value}
              tabIndex={tab === item.value ? 0 : -1}
              onClick={() => setTab(item.value)}
              onKeyDown={(event) => {
                if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
                  return;
                }
                event.preventDefault();
                const currentIndex = TAB_COPY.findIndex(
                  (candidate) => candidate.value === item.value,
                );
                const direction = event.key === "ArrowRight" ? 1 : -1;
                const next =
                  TAB_COPY[
                    (currentIndex + direction + TAB_COPY.length) %
                      TAB_COPY.length
                  ];
                setTab(next.value);
                document
                  .getElementById(
                    `resource-tab-${next.value.toLocaleLowerCase()}`,
                  )
                  ?.focus();
              }}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      <div className="resource-scope-toolbar">
        {scope.kind === "WORKSPACE" ? (
          <VisualSelect
            ariaLabel="Фильтр планирования по проекту"
            className="resource-project-filter"
            menuLabel="Проекты в плане"
            onChange={(value) => setProjectFilterId(value)}
            options={[
              {
                value: "ALL",
                label: "Все активные проекты",
                description: `${activeProjects.length} проектов в общем плане`,
                icon: <Layers3 size={16} aria-hidden="true" />,
              },
              ...activeProjects.map((project) => ({
                value: project.id,
                label: project.name,
                description: `${project.key} · фокус без потери внешней загрузки`,
              })),
            ]}
            searchable={activeProjects.length > 5}
            value={projectFilterId}
          />
        ) : null}

        <label className="resource-search-filter">
          <span className="sr-only">Поиск участника</span>
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            value={resourceSearch}
            placeholder="Найти участника…"
            onChange={(event) => setResourceSearch(event.target.value)}
          />
        </label>

        <Button
          className="resource-risk-filter"
          data-active={onlyOverloaded}
          aria-pressed={onlyOverloaded}
          size="sm"
          variant="ghost"
          onClick={() => setOnlyOverloaded((current) => !current)}
        >
          <TriangleAlert size={15} aria-hidden="true" />
          Только перегруз
          <Badge tone={model.totals.overloadedPeople ? "danger" : "neutral"}>
            {model.totals.overloadedPeople}
          </Badge>
        </Button>

        <div
          className="resource-range-switcher"
          role="group"
          aria-label="Масштаб плана"
        >
          {(
            [
              [1, "Неделя"],
              [2, "2 недели"],
              [4, "Месяц"],
            ] as const
          ).map(([value, label]) => (
            <button
              type="button"
              aria-pressed={rangeWeeks === value}
              data-active={rangeWeeks === value}
              key={value}
              onClick={() => setRangeWeeks(value)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="resource-planning__toolbar">
        <div className="resource-week-navigation">
          <IconButton
            label="Предыдущий период"
            size="sm"
            onClick={() =>
              setAnchorDate((current) => shiftResourceWeek(current, -rangeWeeks))
            }
          >
            <ChevronLeft size={16} />
          </IconButton>
          <Button size="sm" onClick={() => setAnchorDate(startOfResourceWeek(today))}>
            Сегодня
          </Button>
          <IconButton
            label="Следующий период"
            size="sm"
            onClick={() =>
              setAnchorDate((current) => shiftResourceWeek(current, rangeWeeks))
            }
          >
            <ChevronRight size={16} />
          </IconButton>
          <strong>{formatWeek(model)}</strong>
        </div>

        {tab === "PLANNER" ? (
          <div className="resource-mode-switcher" role="group" aria-label="Показатель планировщика">
            {MODE_COPY.map((item) => (
              <button
                type="button"
                aria-pressed={mode === item.value}
                data-active={mode === item.value}
                key={item.value}
                onClick={() => setMode(item.value)}
              >
                {item.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <SummaryStrip model={model} />

      <DndContext
        accessibility={{
          announcements: RESOURCE_ANNOUNCEMENTS,
          screenReaderInstructions: RESOURCE_SCREEN_READER_INSTRUCTIONS,
        }}
        sensors={sensors}
        collisionDetection={resourceCollisionDetection}
        onDragEnd={handleDragEnd}
      >
        <div
          className="resource-planning__tabpanel"
          role="tabpanel"
          id="resource-tabpanel"
          aria-labelledby={`resource-tab-${tab.toLocaleLowerCase()}`}
        >
          {tab === "PLANNER" ? (
            <PlannerPanel
              canSchedule={canSchedule}
              mode={mode}
              model={model}
              onOpenWorkItem={onOpenWorkItem}
              projectColorById={projectColorById}
              rows={filteredRows}
              showScopedSlice={usesScopedSlice(model)}
              scopeKind={scope.kind}
              today={today}
              typeColorById={typeColorById}
            />
          ) : tab === "TIMESHEET" ? (
            <TimesheetPanel model={model} rows={filteredRows} />
          ) : (
            <ReportsPanel model={model} rows={filteredRows} />
          )}
        </div>
      </DndContext>
    </section>
  );
}
