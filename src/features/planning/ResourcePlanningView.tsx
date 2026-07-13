import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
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
import ListFilter from "lucide-react/dist/esm/icons/list-filter.mjs";
import TriangleAlert from "lucide-react/dist/esm/icons/triangle-alert.mjs";
import { useMemo, useState, type CSSProperties } from "react";

import { Avatar } from "../../components/ui/Avatar";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { IconButton } from "../../components/ui/IconButton";
import { classNames } from "../../components/ui/classNames";
import type {
  DomainState,
  EntityId,
  IsoDate,
  Project,
} from "../../domain/types";
import {
  buildResourcePlanningModel,
  getDroppedSchedule,
  getModeLevel,
  getModeMinutes,
  shiftResourceWeek,
  startOfResourceWeek,
  type ResourceDayMetrics,
  type ResourcePlanningMode,
  type ResourcePlanningModel,
  type ResourcePlanningTab,
  type ResourcePoolItem,
  type ResourceRow,
  type ResourceTaskAllocation,
} from "./capacity-model";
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

interface DragTaskData {
  workItemId: EntityId;
}

interface DropDayData {
  date: IsoDate;
  userId: EntityId;
}

type TimelineStyle = CSSProperties & {
  "--resource-lanes": number;
};

type TaskStyle = CSSProperties & {
  "--resource-task-color": string;
};

export interface ResourcePlanningViewProps {
  canSchedule: boolean;
  className?: string;
  initialMode?: ResourcePlanningMode;
  initialTab?: ResourcePlanningTab;
  onOpenWorkItem: (workItemId: EntityId) => void;
  onScheduleWorkItem: (
    workItemId: EntityId,
    userId: EntityId,
    startDate: IsoDate,
    dueDate: IsoDate,
  ) => void;
  project: Project;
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

function formatWeek(model: ResourcePlanningModel): string {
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

function poolReason(item: ResourcePoolItem): string {
  const reasons = [
    item.isBacklog ? "Backlog" : undefined,
    item.missingAssignee ? "без исполнителя" : undefined,
    item.missingDates ? "без дат" : undefined,
    item.missingEstimate ? "без оценки" : undefined,
  ].filter(Boolean);
  return reasons.join(", ");
}

function DraggablePoolItem({
  canSchedule,
  item,
  onOpen,
}: {
  canSchedule: boolean;
  item: ResourcePoolItem;
  onOpen: (workItemId: EntityId) => void;
}) {
  const {
    attributes,
    isDragging,
    listeners,
    setActivatorNodeRef,
    setNodeRef,
    transform,
  } = useDraggable({
    id: `resource-pool:${item.workItem.id}`,
    data: { workItemId: item.workItem.id } satisfies DragTaskData,
    disabled: !canSchedule,
  });

  return (
    <article
      ref={setNodeRef}
      className="resource-pool-item"
      data-dragging={isDragging}
      data-scheduling-disabled={!canSchedule}
      style={{ transform: CSS.Translate.toString(transform) }}
    >
      <button
        className="resource-pool-item__main"
        type="button"
        onClick={() => onOpen(item.workItem.id)}
      >
        <span>
          <strong>{item.key}</strong>
          {item.isBacklog ? <Badge tone="neutral">Backlog</Badge> : null}
        </span>
        <span>{item.workItem.title}</span>
        <small>{poolReason(item)}</small>
      </button>
      <button
        {...attributes}
        {...listeners}
        ref={setActivatorNodeRef}
        className="resource-pool-item__drag"
        type="button"
        disabled={!canSchedule}
        aria-label={
          canSchedule
            ? `Запланировать ${item.key} перетаскиванием`
            : `Планирование ${item.key} недоступно`
        }
        title={
          canSchedule
            ? "Перетащите на участника и рабочий день"
            : "Недоступно: нет прав изменять план"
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
  today,
  userId,
}: {
  canSchedule: boolean;
  day: ResourceDayMetrics;
  dayIndex: number;
  mode: ResourcePlanningMode;
  today: IsoDate;
  userId: EntityId;
}) {
  const { isOver, setNodeRef } = useDroppable({
    id: `resource-day:${userId}:${day.date}`,
    data: { date: day.date, userId } satisfies DropDayData,
    disabled: !canSchedule,
  });
  const level = getModeLevel(day, mode);
  const value = getModeMinutes(day, mode);

  return (
    <div
      ref={setNodeRef}
      className="resource-day-cell"
      data-level={level.toLocaleLowerCase()}
      data-over={isOver}
      data-scheduling-disabled={!canSchedule}
      data-today={day.date === today}
      style={{ gridColumn: dayIndex + 1 }}
      aria-label={`${FULL_DATE_FORMATTER.format(parseDate(day.date))}: ${formatResourceMinutes(value)}`}
    >
      <strong>{formatResourceMinutes(value)}</strong>
      <small>
        {mode === "ACTUAL"
          ? day.actualUtilizationPercent === undefined
            ? day.capacityMinutes === undefined
              ? "Ёмкость не задана"
              : "Процент не рассчитан"
            : `${day.actualUtilizationPercent}% дня`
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
}: {
  allocation: ResourceTaskAllocation;
  canSchedule: boolean;
  color: string;
  onOpen: (workItemId: EntityId) => void;
}) {
  const {
    attributes,
    isDragging,
    listeners,
    setNodeRef,
    transform,
  } = useDraggable({
    id: `resource-bar:${allocation.workItem.id}`,
    data: { workItemId: allocation.workItem.id } satisfies DragTaskData,
    disabled: !canSchedule,
  });
  const style: TaskStyle = {
    "--resource-task-color": color,
    gridColumn: `${allocation.startColumn} / span ${allocation.span}`,
    gridRow: allocation.lane + 2,
    transform: CSS.Translate.toString(transform),
  };

  return (
    <button
      {...(canSchedule ? attributes : {})}
      {...(canSchedule ? listeners : {})}
      ref={setNodeRef}
      className="resource-task-bar"
      data-dragging={isDragging}
      data-scheduling-disabled={!canSchedule}
      type="button"
      style={style}
      onClick={() => onOpen(allocation.workItem.id)}
      aria-label={`${allocation.key}: открыть задачу${canSchedule ? ", можно перенести в плане" : ", планирование недоступно"}`}
      title={`${allocation.key}: ${allocation.workItem.title}. ${formatResourceMinutes(allocation.visiblePlannedMinutes)} в этой неделе${canSchedule ? ". Перетащите, чтобы изменить план" : ". Нет прав изменять план"}`}
    >
      <span>{allocation.key}</span>
      <strong>{allocation.workItem.title}</strong>
      <small>{formatResourceMinutes(allocation.visiblePlannedMinutes)}</small>
    </button>
  );
}

function ResourceTimelineRow({
  canSchedule,
  mode,
  onOpenWorkItem,
  row,
  today,
  typeColorById,
}: {
  canSchedule: boolean;
  mode: ResourcePlanningMode;
  onOpenWorkItem: (workItemId: EntityId) => void;
  row: ResourceRow;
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
        </span>
        <Badge
          tone={
            row.utilizationPercent !== undefined &&
            row.utilizationPercent > 100
              ? "danger"
              : "neutral"
          }
          title="Плановая загрузка недели"
        >
          {row.capacityMinutes === undefined
            ? "Не задано"
            : row.utilizationPercent === undefined
              ? "—"
              : `${row.utilizationPercent}%`}
        </Badge>
      </div>
      <div className="resource-person-row__timeline" style={style}>
        {row.days.map((day, index) => (
          <DroppableResourceDay
            canSchedule={canSchedule}
            day={day}
            dayIndex={index}
            key={day.date}
            mode={mode}
            today={today}
            userId={row.user.id}
          />
        ))}
        {row.allocations.map((allocation) => (
          <DraggableTaskBar
            allocation={allocation}
            canSchedule={canSchedule}
            color={typeColorById.get(allocation.workItem.typeId) ?? "#0c66e4"}
            key={allocation.workItem.id}
            onOpen={onOpenWorkItem}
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
  today,
  typeColorById,
}: {
  canSchedule: boolean;
  mode: ResourcePlanningMode;
  model: ResourcePlanningModel;
  onOpenWorkItem: (workItemId: EntityId) => void;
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

      <section className="resource-grid-panel" aria-label="План ресурсов команды">
        <div className="resource-grid-scroller">
          <div className="resource-grid">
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
            {model.rows.map((row) => (
              <ResourceTimelineRow
                canSchedule={canSchedule}
                key={row.user.id}
                mode={mode}
                onOpenWorkItem={onOpenWorkItem}
                row={row}
                today={today}
                typeColorById={typeColorById}
              />
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

function TimesheetPanel({ model }: { model: ResourcePlanningModel }) {
  return (
    <section className="resource-table-panel" aria-label="Табель команды за неделю">
      <header>
        <div>
          <h2>Табель команды</h2>
          <p>Фактически списанное время по рабочим дням.</p>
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
            {model.rows.map((row) => (
              <tr key={row.user.id}>
                <th scope="row">
                  <Avatar name={row.user.displayName} size="sm" />
                  <span>{row.user.displayName}</span>
                </th>
                {row.days.map((day) => (
                  <td data-empty={day.actualMinutes === 0} key={day.date}>
                    {formatResourceMinutes(day.actualMinutes)}
                  </td>
                ))}
                <td>
                  <strong>{formatResourceMinutes(row.actualMinutes)}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ReportsPanel({ model }: { model: ResourcePlanningModel }) {
  return (
    <section className="resource-table-panel" aria-label="План-факт ресурсов">
      <header>
        <div>
          <h2>План-факт по участникам</h2>
          <p>Сравнение плановой загрузки, доступности и списанного времени.</p>
        </div>
        <ChartNoAxesCombined size={19} aria-hidden="true" />
      </header>
      <div className="resource-table-scroller">
        <table className="resource-report-table">
          <thead>
            <tr>
              <th>Участник</th>
              <th>Ёмкость</th>
              <th>План</th>
              <th>Доступно</th>
              <th>Факт</th>
              <th>Отклонение</th>
              <th>Загрузка</th>
            </tr>
          </thead>
          <tbody>
            {model.rows.map((row) => (
              <tr
                data-overloaded={
                  row.utilizationPercent !== undefined &&
                  row.utilizationPercent > 100
                }
                key={row.user.id}
              >
                <th scope="row">
                  <Avatar name={row.user.displayName} size="sm" />
                  <span>{row.user.displayName}</span>
                </th>
                <td>{formatResourceMinutes(row.capacityMinutes)}</td>
                <td>{formatResourceMinutes(row.plannedMinutes)}</td>
                <td>{formatResourceMinutes(row.availableMinutes)}</td>
                <td>{formatResourceMinutes(row.actualMinutes)}</td>
                <td>{formatResourceMinutes(row.actualMinutes - row.plannedMinutes)}</td>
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

function SummaryStrip({ model }: { model: ResourcePlanningModel }) {
  return (
    <section className="resource-summary" aria-label="Сводка ресурсов недели">
      <article>
        <span>Ёмкость</span>
        <strong>{formatResourceMinutes(model.totals.capacityMinutes)}</strong>
      </article>
      <article>
        <span>План</span>
        <strong>{formatResourceMinutes(model.totals.plannedMinutes)}</strong>
      </article>
      <article>
        <span>Доступно</span>
        <strong>{formatResourceMinutes(model.totals.availableMinutes)}</strong>
      </article>
      <article>
        <span>Факт</span>
        <strong>{formatResourceMinutes(model.totals.actualMinutes)}</strong>
      </article>
      <article>
        <span>Отклонение</span>
        <strong>
          {formatResourceMinutes(
            model.totals.actualMinutes - model.totals.plannedMinutes,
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
  initialTab = "PLANNER",
  onOpenWorkItem,
  onScheduleWorkItem,
  project,
  state,
  today = localToday(),
}: ResourcePlanningViewProps) {
  const [tab, setTab] = useState<ResourcePlanningTab>(initialTab);
  const [mode, setMode] = useState<ResourcePlanningMode>(initialMode);
  const [anchorDate, setAnchorDate] = useState<IsoDate>(() =>
    startOfResourceWeek(today),
  );
  const model = useMemo(
    () => buildResourcePlanningModel(state, project, anchorDate),
    [anchorDate, project, state],
  );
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
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );

  function handleDragEnd(event: DragEndEvent) {
    if (!canSchedule) return;
    const taskData = event.active.data.current as DragTaskData | undefined;
    const dayData = event.over?.data.current as DropDayData | undefined;
    if (!taskData?.workItemId || !dayData?.userId || !dayData.date) return;

    const workItem = workItemsById.get(taskData.workItemId);
    if (!workItem) return;
    const schedule = getDroppedSchedule(workItem, dayData.date);
    onScheduleWorkItem(
      workItem.id,
      dayData.userId,
      schedule.startDate,
      schedule.dueDate,
    );
  }

  return (
    <section className={classNames("resource-planning", className)}>
      <header className="resource-planning__header">
        <div>
          <h1>Планирование ресурсов</h1>
          <p>{project.name} · план, ёмкость и фактическое время команды</p>
        </div>
        <nav className="resource-planning__tabs" role="tablist" aria-label="Раздел ресурсов">
          {TAB_COPY.map((item) => (
            <button
              type="button"
              role="tab"
              aria-selected={tab === item.value}
              data-active={tab === item.value}
              key={item.value}
              onClick={() => setTab(item.value)}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      <div className="resource-planning__toolbar">
        <div className="resource-week-navigation">
          <IconButton
            label="Предыдущая неделя"
            size="sm"
            onClick={() => setAnchorDate((current) => shiftResourceWeek(current, -1))}
          >
            <ChevronLeft size={16} />
          </IconButton>
          <Button size="sm" onClick={() => setAnchorDate(startOfResourceWeek(today))}>
            Сегодня
          </Button>
          <IconButton
            label="Следующая неделя"
            size="sm"
            onClick={() => setAnchorDate((current) => shiftResourceWeek(current, 1))}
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
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        <div className="resource-planning__tabpanel" role="tabpanel">
          {tab === "PLANNER" ? (
            <PlannerPanel
              canSchedule={canSchedule}
              mode={mode}
              model={model}
              onOpenWorkItem={onOpenWorkItem}
              today={today}
              typeColorById={typeColorById}
            />
          ) : tab === "TIMESHEET" ? (
            <TimesheetPanel model={model} />
          ) : (
            <ReportsPanel model={model} />
          )}
        </div>
      </DndContext>
    </section>
  );
}
