import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import CalendarOff from "lucide-react/dist/esm/icons/calendar-off.mjs";
import ChevronLeft from "lucide-react/dist/esm/icons/chevron-left.mjs";
import ChevronRight from "lucide-react/dist/esm/icons/chevron-right.mjs";
import Clock3 from "lucide-react/dist/esm/icons/clock-3.mjs";
import Gauge from "lucide-react/dist/esm/icons/gauge.mjs";
import GripVertical from "lucide-react/dist/esm/icons/grip-vertical.mjs";
import Layers3 from "lucide-react/dist/esm/icons/layers-3.mjs";
import ListFilter from "lucide-react/dist/esm/icons/list-filter.mjs";
import Pencil from "lucide-react/dist/esm/icons/pencil.mjs";
import Plus from "lucide-react/dist/esm/icons/plus.mjs";
import Search from "lucide-react/dist/esm/icons/search.mjs";
import TriangleAlert from "lucide-react/dist/esm/icons/triangle-alert.mjs";
import {
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type MouseEvent,
} from "react";

import { shouldHandleClientNavigation, workItemRoutePath } from "../../app/routes";
import { Avatar } from "../../components/ui/Avatar";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { VisualSelect } from "../../components/ui/VisualSelect";
import { classNames } from "../../components/ui/classNames";
import type { ActionResult } from "../../domain/action-result";
import type {
  CreateResourceAbsenceInput,
  CreateResourceBookingInput,
  UpdateResourceAbsenceInput,
  UpdateResourceBookingInput,
} from "../../domain/commands";
import type {
  DomainState,
  EntityId,
  IsoDate,
  ResourceAbsence,
  ResourceBooking,
} from "../../domain/types";
import {
  getModeLevel,
  getModeMinutes,
  getWorkingDates,
  shiftResourceWeek,
  startOfResourceWeek,
  type ResourcePlanningMode,
  type ResourcePlanningTab,
} from "./capacity-model";
import {
  RESOURCE_ANNOUNCEMENTS,
  RESOURCE_SCREEN_READER_INSTRUCTIONS,
  getResourceDropMutation,
  resourceCollisionDetection,
  resourceKeyboardCoordinates,
  type ResourceDragData,
  type ResourceDropDayData,
} from "./resource-dnd";
import { ResourceAbsenceDialog } from "./ResourceAbsenceDialog";
import { ResourceBookingDialog } from "./ResourceBookingDialog";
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

const TAB_COPY: ReadonlyArray<{ value: ResourcePlanningTab; label: string }> = [
  { value: "PLANNER", label: "Планировщик" },
  { value: "TIMESHEET", label: "Табель" },
  { value: "REPORTS", label: "Отчёты" },
];
const MODE_COPY: ReadonlyArray<{ value: ResourcePlanningMode; label: string }> = [
  { value: "WORKLOAD", label: "Нагрузка" },
  { value: "AVAILABILITY", label: "Доступность" },
  { value: "ACTUAL", label: "Факт" },
];
const MONTH_FORMATTER = new Intl.DateTimeFormat("ru-RU", { month: "long", timeZone: "UTC" });
const MONTH_YEAR_FORMATTER = new Intl.DateTimeFormat("ru-RU", { month: "long", year: "numeric", timeZone: "UTC" });
const FULL_DATE_FORMATTER = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

type TimelineStyle = CSSProperties & { "--resource-lanes": number };
type TaskStyle = CSSProperties & { "--resource-task-color": string };

interface ResourceUrlState {
  tab: ResourcePlanningTab;
  mode: ResourcePlanningMode;
  rangeWeeks: ResourceRangeWeeks;
  anchorDate: IsoDate;
  projectFilterId: EntityId | "ALL";
  resourceSearch: string;
  onlyOverloaded: boolean;
}

export interface ResourcePlanningViewProps {
  canSchedule: boolean;
  className?: string;
  initialMode?: ResourcePlanningMode;
  initialRangeWeeks?: ResourceRangeWeeks;
  initialTab?: ResourcePlanningTab;
  onCreateAbsence: (input: CreateResourceAbsenceInput) => ActionResult;
  onCreateBooking: (input: CreateResourceBookingInput) => ActionResult;
  onDeleteAbsence: (absenceId: EntityId) => ActionResult;
  onDeleteBooking: (bookingId: EntityId) => ActionResult;
  onOpenWorkItem: (workItemId: EntityId) => void;
  onUpdateAbsence: (absenceId: EntityId, input: UpdateResourceAbsenceInput) => ActionResult;
  onUpdateBooking: (bookingId: EntityId, input: UpdateResourceBookingInput) => ActionResult;
  scope: ResourcePlanningScope;
  state: DomainState;
  today?: IsoDate;
}

function localToday(): IsoDate {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function parseDate(value: IsoDate): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

function isIsoDate(value: string | null): value is IsoDate {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(parseDate(value!).getTime()));
}

function formatResourceMinutes(minutes?: number): string {
  if (minutes === undefined) return "Не задано";
  const sign = minutes < 0 ? "−" : "";
  const hours = Math.abs(minutes) / 60;
  return `${sign}${hours.toLocaleString("ru-RU", { maximumFractionDigits: 1 })} ч`;
}

function formatPeriod(model: ScopedResourcePlanningModel): string {
  const start = parseDate(model.weekStart);
  const end = parseDate(model.weekEnd);
  return start.getUTCMonth() === end.getUTCMonth()
    ? `${start.getUTCDate()}–${end.getUTCDate()} ${MONTH_YEAR_FORMATTER.format(end)}`
    : `${start.getUTCDate()} ${MONTH_FORMATTER.format(start)} — ${end.getUTCDate()} ${MONTH_YEAR_FORMATTER.format(end)}`;
}

function parseUrlState(
  defaults: ResourceUrlState,
  search = typeof window === "undefined" ? "" : window.location.search,
): ResourceUrlState {
  const params = new URLSearchParams(search);
  const tab = params.get("rt")?.toUpperCase();
  const mode = params.get("rm")?.toUpperCase();
  const range = Number(params.get("rw"));
  const week = params.get("rweek");
  return {
    tab: tab === "TIMESHEET" || tab === "REPORTS" || tab === "PLANNER" ? tab : defaults.tab,
    mode: mode === "AVAILABILITY" || mode === "ACTUAL" || mode === "WORKLOAD" ? mode : defaults.mode,
    rangeWeeks: range === 1 || range === 2 || range === 4 ? range : defaults.rangeWeeks,
    anchorDate: isIsoDate(week) ? startOfResourceWeek(week) : defaults.anchorDate,
    projectFilterId: params.get("rproject") || defaults.projectFilterId,
    resourceSearch: params.get("rquery") ?? defaults.resourceSearch,
    onlyOverloaded: params.get("roverload") === "1",
  };
}

function resourceHref(state: ResourceUrlState): string {
  if (typeof window === "undefined") return "#";
  const params = new URLSearchParams(window.location.search);
  params.set("rt", state.tab.toLocaleLowerCase());
  params.set("rm", state.mode.toLocaleLowerCase());
  params.set("rw", String(state.rangeWeeks));
  params.set("rweek", state.anchorDate);
  if (state.projectFilterId === "ALL") params.delete("rproject");
  else params.set("rproject", state.projectFilterId);
  if (state.resourceSearch) params.set("rquery", state.resourceSearch);
  else params.delete("rquery");
  if (state.onlyOverloaded) params.set("roverload", "1");
  else params.delete("roverload");
  return `${window.location.pathname}?${params.toString()}`;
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
  const canDrag = canSchedule && !item.missingEstimate && Boolean(item.remainingMinutes);
  const durationWorkingDays = item.workItem.startDate && item.workItem.dueDate
    ? Math.max(getWorkingDates(item.workItem.startDate, item.workItem.dueDate).length, 1)
    : 1;
  const data: ResourceDragData = {
    kind: "POOL",
    workItemId: item.workItem.id,
    workItemKey: item.key,
    title: item.workItem.title,
    remainingMinutes: item.remainingMinutes ?? 0,
    durationWorkingDays,
    projectId: item.project.id,
  };
  const {
    attributes,
    isDragging,
    listeners,
    setActivatorNodeRef,
    setNodeRef,
    transform,
  } = useDraggable({
    id: `resource-pool:${item.workItem.id}`,
    data,
    disabled: !canDrag,
    attributes: { roleDescription: "перетаскиваемая задача" },
  });
  return (
    <article ref={setNodeRef} className="resource-pool-item" data-dragging={isDragging} style={{ transform: CSS.Translate.toString(transform) }}>
      <a className="resource-pool-item__main" href={workItemRoutePath(item.key)} onClick={(event) => openWorkItemFromLink(event, item.workItem.id, onOpen)}>
        <span><strong>{item.key}</strong>{item.bookedMinutes > 0 ? <Badge tone="neutral">Разделено</Badge> : null}</span>
        <span>{item.workItem.title}</span>
        <small>{showProjectContext ? `${item.project.name} · ` : ""}{item.missingEstimate ? "оценка не задана" : `${formatResourceMinutes(item.remainingMinutes)} осталось из ${formatResourceMinutes(item.estimateMinutes)}`}</small>
      </a>
      <button {...attributes} {...listeners} ref={setActivatorNodeRef} className="resource-pool-item__drag" type="button" disabled={!canDrag} aria-label={item.missingEstimate ? `Сначала задайте оценку для ${item.key}` : `Запланировать ${item.key} перетаскиванием`}>
        <GripVertical size={16} aria-hidden="true" />
      </button>
    </article>
  );
}

function DroppableResourceDay({
  absence,
  canSchedule,
  day,
  dayIndex,
  mode,
  onEditAbsence,
  showScopedSlice,
  today,
  userId,
  userName,
}: {
  absence?: ResourceAbsence;
  canSchedule: boolean;
  day: ScopedResourceDayMetrics;
  dayIndex: number;
  mode: ResourcePlanningMode;
  onEditAbsence: (absence: ResourceAbsence) => void;
  showScopedSlice: boolean;
  today: IsoDate;
  userId: EntityId;
  userName: string;
}) {
  const dateLabel = FULL_DATE_FORMATTER.format(parseDate(day.date));
  const { isOver, setNodeRef } = useDroppable({
    id: `resource-day:${userId}:${day.date}`,
    data: { date: day.date, dateLabel, userId, userName } satisfies ResourceDropDayData,
    disabled: !canSchedule,
  });
  const actual = showScopedSlice ? day.scopeActualMinutes : day.actualMinutes;
  const metric = mode === "ACTUAL" && showScopedSlice ? { ...day, actualMinutes: actual } : day;
  return (
    <div ref={setNodeRef} className="resource-day-cell" data-level={getModeLevel(metric, mode).toLocaleLowerCase()} data-over={isOver} data-today={day.date === today} style={{ gridColumn: dayIndex + 1 }} role="group" aria-label={`${dateLabel}: ${formatResourceMinutes(getModeMinutes(metric, mode))}`}>
      <strong>{formatResourceMinutes(getModeMinutes(metric, mode))}</strong>
      <small>{mode === "WORKLOAD" ? `${formatResourceMinutes(day.confirmedMinutes)} подтверждено${day.tentativeMinutes ? ` · ${formatResourceMinutes(day.tentativeMinutes)} предварительно` : ""}` : mode === "AVAILABILITY" ? day.absenceMinutes ? `${formatResourceMinutes(day.absenceMinutes)} отсутствует` : `${formatResourceMinutes(day.capacityMinutes)} ёмкость` : day.capacityMinutes ? `${day.actualUtilizationPercent ?? 0}% дня` : "Ёмкость не задана"}</small>
      {absence ? <button aria-label={`Изменить отсутствие: ${userName}, ${dateLabel}`} className="resource-day-cell__absence" type="button" onClick={() => onEditAbsence(absence)}><CalendarOff size={12} aria-hidden="true" />Отсутствие</button> : null}
    </div>
  );
}

function BookingDragHandle({
  action,
  allocation,
  canSchedule,
}: {
  action: "MOVE" | "RESIZE_START" | "RESIZE_END";
  allocation: ScopedResourceTaskAllocation;
  canSchedule: boolean;
}) {
  const sourceDate = action === "RESIZE_END" ? allocation.booking.endDate : allocation.booking.startDate;
  const { attributes, listeners, setNodeRef } = useDraggable({
    id: `resource-booking:${allocation.booking.id}:${action}`,
    data: {
      kind: "BOOKING",
      action,
      bookingId: allocation.booking.id,
      label: allocation.key,
      sourceDate,
      sourceUserId: allocation.booking.userId,
    } satisfies ResourceDragData,
    disabled: !canSchedule,
    attributes: { roleDescription: action === "MOVE" ? "перетаскиваемое бронирование" : "изменение границы бронирования" },
  });
  return (
    <button {...attributes} {...listeners} ref={setNodeRef} className={`resource-task-bar__${action === "MOVE" ? "drag" : action === "RESIZE_START" ? "resize-start" : "resize-end"}`} type="button" disabled={!canSchedule} aria-label={action === "MOVE" ? `Перенести бронирование ${allocation.key}` : `${action === "RESIZE_START" ? "Изменить начало" : "Изменить окончание"} бронирования ${allocation.key}`}>
      {action === "MOVE" ? <GripVertical size={14} aria-hidden="true" /> : null}
    </button>
  );
}

function DraggableBookingBar({ allocation, canSchedule, color, onEdit, onOpen }: { allocation: ScopedResourceTaskAllocation; canSchedule: boolean; color: string; onEdit: (booking: ResourceBooking) => void; onOpen: (workItemId: EntityId) => void }) {
  const style: TaskStyle = { "--resource-task-color": color, gridColumn: `${allocation.startColumn} / span ${allocation.span}`, gridRow: allocation.lane + 2 };
  return (
    <div className="resource-task-bar" data-status={allocation.booking.status.toLocaleLowerCase()} style={style}>
      <BookingDragHandle action="RESIZE_START" allocation={allocation} canSchedule={canSchedule} />
      <BookingDragHandle action="MOVE" allocation={allocation} canSchedule={canSchedule} />
      {allocation.workItem ? (
        <a className="resource-task-bar__link" draggable={false} href={workItemRoutePath(allocation.key)} onClick={(event) => openWorkItemFromLink(event, allocation.workItem!.id, onOpen)} aria-label={`${allocation.key}: открыть задачу`}>
          <span>{allocation.key}{allocation.booking.status === "TENTATIVE" ? " · предварительно" : ""}</span><strong>{allocation.title}</strong><small>{formatResourceMinutes(allocation.visiblePlannedMinutes)}</small>
        </a>
      ) : (
        <button className="resource-task-bar__link resource-task-bar__link--button" type="button" onClick={() => onEdit(allocation.booking)}><span>{allocation.project.key}</span><strong>{allocation.title}</strong><small>{formatResourceMinutes(allocation.visiblePlannedMinutes)}</small></button>
      )}
      <button className="resource-task-bar__edit" type="button" aria-label={`Изменить бронирование ${allocation.key}`} onClick={() => onEdit(allocation.booking)}><Pencil size={12} /></button>
      <BookingDragHandle action="RESIZE_END" allocation={allocation} canSchedule={canSchedule} />
    </div>
  );
}

function ResourceTimelineRow({ canSchedule, mode, scopeKind, onEditAbsence, onEditBooking, onOpenWorkItem, projectColorById, row, showScopedSlice, today, typeColorById }: { canSchedule: boolean; mode: ResourcePlanningMode; scopeKind: ResourcePlanningScope["kind"]; onEditAbsence: (absence: ResourceAbsence) => void; onEditBooking: (booking: ResourceBooking) => void; onOpenWorkItem: (id: EntityId) => void; projectColorById: Map<EntityId, string>; row: ScopedResourceRow; showScopedSlice: boolean; today: IsoDate; typeColorById: Map<EntityId, string> }) {
  const style: TimelineStyle = { "--resource-lanes": row.laneCount };
  return (
    <article className="resource-person-row" data-overloaded={row.overloaded}>
      <div className="resource-person-row__identity"><Avatar name={row.user.displayName} /><span><strong>{row.user.displayName}</strong><small>{row.user.jobTitle ?? "Участник команды"}</small><small className="resource-person-row__scope">{row.absenceMinutes ? `${formatResourceMinutes(row.absenceMinutes)} отсутствия · ` : ""}{showScopedSlice ? `${formatResourceMinutes(row.scopePlannedMinutes)} в выбранном проекте · ${formatResourceMinutes(row.externalPlannedMinutes)} вне проекта` : `${formatResourceMinutes(row.confirmedMinutes)} подтверждено`}{(showScopedSlice ? row.scopeTentativeMinutes : row.tentativeMinutes) ? ` · ${formatResourceMinutes(showScopedSlice ? row.scopeTentativeMinutes : row.tentativeMinutes)} предварительно` : ""}</small></span><Badge tone={row.overloaded ? "danger" : "neutral"}>{row.capacityMinutes === undefined ? "Не задано" : `${row.utilizationPercent ?? 0}%`}</Badge></div>
      <div className="resource-person-row__timeline" style={style}>
        {row.days.map((day, index) => (
          <DroppableResourceDay key={day.date} absence={row.absences.find((absence) => absence.startDate <= day.date && absence.endDate >= day.date)} canSchedule={canSchedule && row.schedulable} day={day} dayIndex={index} mode={mode} onEditAbsence={onEditAbsence} showScopedSlice={showScopedSlice} today={today} userId={row.user.id} userName={row.user.displayName} />
        ))}
        {row.allocations.map((allocation) => (
          <DraggableBookingBar key={allocation.booking.id} allocation={allocation} canSchedule={canSchedule} color={scopeKind === "WORKSPACE" ? projectColorById.get(allocation.project.id) ?? "#0c66e4" : typeColorById.get(allocation.workItem?.typeId ?? "") ?? "#0c66e4"} onEdit={onEditBooking} onOpen={onOpenWorkItem} />
        ))}
      </div>
    </article>
  );
}

function PlannerPanel({ canSchedule, mode, model, onCreateBooking, onEditAbsence, onEditBooking, onOpenWorkItem, projectColorById, rows, showScopedSlice, today, typeColorById }: { canSchedule: boolean; mode: ResourcePlanningMode; model: ScopedResourcePlanningModel; onCreateBooking: () => void; onEditAbsence: (absence: ResourceAbsence) => void; onEditBooking: (booking: ResourceBooking) => void; onOpenWorkItem: (id: EntityId) => void; projectColorById: Map<EntityId, string>; rows: ScopedResourceRow[]; showScopedSlice: boolean; today: IsoDate; typeColorById: Map<EntityId, string> }) {
  return (
    <div className="resource-planner-layout">
      <aside className="resource-pool" aria-label="Нераспределённая оценка задач"><header><span><ListFilter size={16} /><strong>К планированию</strong></span><Badge tone={model.pool.length ? "warning" : "neutral"}>{model.pool.length}</Badge></header><p>Остаток оценки после всех подтверждённых и предварительных бронирований.</p><div className="resource-pool__list">{model.pool.map((item) => <DraggablePoolItem key={item.workItem.id} canSchedule={canSchedule} item={item} onOpen={onOpenWorkItem} showProjectContext={model.scope.kind === "WORKSPACE"} />)}{model.pool.length === 0 ? <div className="resource-pool__empty"><strong>Всё распределено</strong><span>У открытых задач нет незабронированной оценки.</span></div> : null}</div>{canSchedule ? <Button className="resource-pool__create" size="sm" variant="ghost" onClick={onCreateBooking}><Plus size={14} />Бронирование без задачи</Button> : null}</aside>
      <div className="resource-grid-scroller">
        <section className="resource-grid" aria-label={model.scope.kind === "WORKSPACE" ? "Сквозной план ресурсов" : "План ресурсов проекта"} style={{ "--resource-days": model.days.length, "--resource-mobile-grid-width": `${230 + model.days.length * 220}px`, minWidth: 230 + model.days.length * 98 } as CSSProperties}>
          <header className="resource-grid__header"><div className="resource-grid__resource-label">Участник</div><div className="resource-grid__days">{model.days.map((day) => <time key={day.date} dateTime={day.date} data-today={day.date === today}><span>{day.shortLabel}</span><strong>{day.dayNumber}</strong></time>)}</div></header>
          <div className="resource-grid__rows">{rows.map((row) => <ResourceTimelineRow key={row.user.id} canSchedule={canSchedule} mode={mode} scopeKind={model.scope.kind} onEditAbsence={onEditAbsence} onEditBooking={onEditBooking} onOpenWorkItem={onOpenWorkItem} projectColorById={projectColorById} row={row} showScopedSlice={showScopedSlice} today={today} typeColorById={typeColorById} />)}{rows.length === 0 ? <div className="resource-empty"><strong>Ресурсы не найдены</strong><span>Измените поиск или фильтр перегруза.</span></div> : null}</div>
        </section>
      </div>
    </div>
  );
}

function TimesheetPanel({ model, rows }: { model: ScopedResourcePlanningModel; rows: ScopedResourceRow[] }) {
  const scoped = model.scope.kind === "PROJECT" || (model.scope.kind === "WORKSPACE" && Boolean(model.scope.projectIds?.length));
  return <section className="resource-table-panel"><header><div><h2>Табель</h2><p>Фактическое время из журнала работ; плановые бронирования не подменяют факт.</p></div><Clock3 size={19} /></header><div className="resource-table-scroller"><table className="resource-timesheet-table"><thead><tr><th>Участник</th>{model.days.map((day) => <th key={day.date}>{day.shortLabel}, {day.dayNumber}</th>)}<th>Итого</th></tr></thead><tbody>{rows.map((row) => <tr key={row.user.id}><th><Avatar name={row.user.displayName} size="sm" />{row.user.displayName}</th>{row.days.map((day) => <td key={day.date}>{formatResourceMinutes(scoped ? day.scopeActualMinutes : day.actualMinutes)}</td>)}<td><strong>{formatResourceMinutes(scoped ? row.scopeActualMinutes : row.actualMinutes)}</strong></td></tr>)}</tbody></table></div></section>;
}

function ReportsPanel({ model, rows }: { model: ScopedResourcePlanningModel; rows: ScopedResourceRow[] }) {
  const scoped = model.scope.kind === "PROJECT" || (model.scope.kind === "WORKSPACE" && Boolean(model.scope.projectIds?.length));
  return <section className="resource-table-panel"><header><div><h2>Отчёт по загрузке</h2><p>Подтверждённый план влияет на ёмкость, предварительный показан отдельно.</p></div><Gauge size={19} /></header><div className="resource-report-list">{rows.map((row) => {
    const tentativeMinutes = scoped ? row.scopeTentativeMinutes : row.tentativeMinutes;
    return <article key={row.user.id} data-overloaded={row.overloaded}><div><Avatar name={row.user.displayName} /><span><strong>{row.user.displayName}</strong><small>{row.projects.length} проектов · {formatResourceMinutes(row.absenceMinutes)} отсутствия</small></span></div><dl><div><dt>{scoped ? "В выбранном проекте" : "Подтверждено"}</dt><dd>{formatResourceMinutes(scoped ? row.scopePlannedMinutes : row.confirmedMinutes)}</dd></div>{scoped ? <div><dt>Вне проекта</dt><dd>{formatResourceMinutes(row.externalPlannedMinutes)}</dd></div> : null}<div><dt>Предварительно</dt><dd>{formatResourceMinutes(tentativeMinutes)}</dd></div><div><dt>Доступно</dt><dd>{formatResourceMinutes(row.availableMinutes)}</dd></div><div><dt>Факт</dt><dd>{formatResourceMinutes(scoped ? row.scopeActualMinutes : row.actualMinutes)}</dd></div></dl></article>;
  })}</div></section>;
}

function SummaryStrip({ model }: { model: ScopedResourcePlanningModel }) {
  const scoped = model.scope.kind === "PROJECT" || (model.scope.kind === "WORKSPACE" && Boolean(model.scope.projectIds?.length));
  return <section className="resource-summary" aria-label="Итоги плана"><article><span>Ёмкость</span><strong>{formatResourceMinutes(model.totals.capacityMinutes)}</strong></article><article><span>{scoped ? "В выбранном проекте" : "Подтверждено"}</span><strong>{formatResourceMinutes(scoped ? model.totals.scopePlannedMinutes : model.totals.confirmedMinutes)}</strong></article>{scoped ? <article><span>Вне проекта</span><strong>{formatResourceMinutes(model.totals.externalPlannedMinutes)}</strong></article> : null}<article><span>Предварительно</span><strong>{formatResourceMinutes(scoped ? model.totals.scopeTentativeMinutes : model.totals.tentativeMinutes)}</strong></article><article><span>Отсутствия</span><strong>{formatResourceMinutes(model.totals.absenceMinutes)}</strong></article><article><span>Факт</span><strong>{formatResourceMinutes(model.totals.scopeActualMinutes)}</strong></article><article data-warning={model.totals.overloadedPeople > 0}><TriangleAlert size={15} /><span>Перегруз</span><strong>{model.totals.overloadedPeople}</strong></article></section>;
}

export function ResourcePlanningView({
  canSchedule,
  className,
  initialMode = "WORKLOAD",
  initialRangeWeeks,
  initialTab = "PLANNER",
  onCreateAbsence,
  onCreateBooking,
  onDeleteAbsence,
  onDeleteBooking,
  onOpenWorkItem,
  onUpdateAbsence,
  onUpdateBooking,
  scope,
  state,
  today = localToday(),
}: ResourcePlanningViewProps) {
  const defaults = useMemo<ResourceUrlState>(() => ({ tab: initialTab, mode: initialMode, rangeWeeks: initialRangeWeeks ?? (scope.kind === "WORKSPACE" ? 2 : 1), anchorDate: startOfResourceWeek(today), projectFilterId: "ALL", resourceSearch: "", onlyOverloaded: false }), [initialMode, initialRangeWeeks, initialTab, scope.kind, today]);
  const [urlState, setUrlState] = useState(() => parseUrlState(defaults));
  const [activeDrag, setActiveDrag] = useState<ResourceDragData>();
  const [bookingDialog, setBookingDialog] = useState<{ booking?: ResourceBooking; pool?: ScopedResourcePoolItem }>();
  const [absenceDialog, setAbsenceDialog] = useState<{ absence?: ResourceAbsence }>();
  const workspaceId = scope.kind === "WORKSPACE" ? scope.workspaceId : state.projects.find((project) => project.id === scope.projectId)?.workspaceId ?? "";
  const activeProjects = useMemo(() => state.projects.filter((project) => project.workspaceId === workspaceId && !project.archivedAt && project.status !== "ARCHIVED" && project.status !== "COMPLETED").toSorted((left, right) => left.name.localeCompare(right.name, "ru")), [state.projects, workspaceId]);
  const activeProjectIds = useMemo(
    () => new Set(activeProjects.map((project) => project.id)),
    [activeProjects],
  );
  const normalizedProjectFilterId =
    scope.kind === "WORKSPACE" &&
    urlState.projectFilterId !== "ALL" &&
    activeProjectIds.has(urlState.projectFilterId)
      ? urlState.projectFilterId
      : "ALL";

  function updateUrl(patch: Partial<ResourceUrlState>, replace = false) {
    const next = {
      ...urlState,
      projectFilterId: normalizedProjectFilterId,
      ...patch,
    };
    setUrlState(next);
    if (typeof window !== "undefined") {
      window.history[replace ? "replaceState" : "pushState"](
        {},
        "",
        resourceHref(next),
      );
    }
  }
  useEffect(() => {
    const onPopState = () => setUrlState(parseUrlState(defaults));
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [defaults]);
  const effectiveScope = useMemo<ResourcePlanningScope>(() => scope.kind === "PROJECT" ? scope : normalizedProjectFilterId === "ALL" ? scope : { ...scope, projectIds: [normalizedProjectFilterId] }, [normalizedProjectFilterId, scope]);
  const model = useMemo(() => buildScopedResourcePlanningModel(state, effectiveScope, urlState.anchorDate, urlState.rangeWeeks), [effectiveScope, state, urlState.anchorDate, urlState.rangeWeeks]);
  const filteredRows = useMemo(() => { const query = urlState.resourceSearch.trim().toLocaleLowerCase("ru"); return model.rows.filter((row) => (!query || `${row.user.displayName} ${row.user.jobTitle ?? ""}`.toLocaleLowerCase("ru").includes(query)) && (!urlState.onlyOverloaded || row.overloaded)); }, [model.rows, urlState.onlyOverloaded, urlState.resourceSearch]);
  const projectColors = useMemo(() => new Map(state.projects.map((project) => [project.id, project.color ?? "#0c66e4"])), [state.projects]);
  const typeColors = useMemo(() => new Map(state.workItemTypes.map((type) => [type.id, type.color ?? "#0c66e4"])), [state.workItemTypes]);
  const bookingsById = useMemo(() => new Map(state.resourceBookings.map((booking) => [booking.id, booking])), [state.resourceBookings]);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: resourceKeyboardCoordinates, scrollBehavior: "auto" }));

  function handleDragStart(event: DragStartEvent) {
    setActiveDrag(event.active.data.current as ResourceDragData | undefined);
  }
  function handleDragEnd(event: DragEndEvent) {
    setActiveDrag(undefined);
    if (!canSchedule) return;
    const drag = event.active.data.current as ResourceDragData | undefined;
    const drop = event.over?.data.current as ResourceDropDayData | undefined;
    if (!drag || !drop) return;
    const booking = drag.kind === "BOOKING" ? bookingsById.get(drag.bookingId) : undefined;
    const mutation = getResourceDropMutation(drag, drop, booking);
    if (!mutation) return;
    if (mutation.kind === "CREATE") {
      void onCreateBooking({ workspaceId, projectId: mutation.projectId, userId: mutation.userId, workItemId: mutation.workItemId, startDate: mutation.startDate, endDate: mutation.endDate, totalMinutes: mutation.totalMinutes, status: "CONFIRMED" });
    } else {
      void onUpdateBooking(mutation.bookingId, mutation.input);
    }
  }

  const showScopedSlice = scope.kind === "PROJECT" || normalizedProjectFilterId !== "ALL";
  const defaultDialogDate = today >= model.weekStart && today <= model.weekEnd
    ? today
    : urlState.anchorDate;
  return (
    <section className={classNames("resource-planning", className)} data-scope={scope.kind.toLocaleLowerCase()}>
      <header className="resource-planning__header"><div><h1>{scope.kind === "WORKSPACE" ? "Ресурсы портфеля" : "План ресурсов"}</h1><p>{scope.kind === "WORKSPACE" ? `Сквозной план по ${activeProjects.length} активным проектам` : `${model.project?.name ?? "Проект"} · бронирования проекта и общая доступность команды`}</p></div><div className="resource-planning__header-actions">{canSchedule ? <><Button size="sm" variant="ghost" onClick={() => setAbsenceDialog({})}><CalendarOff size={15} />Отсутствие</Button><Button size="sm" variant="primary" onClick={() => setBookingDialog({})}><Plus size={15} />Бронирование</Button></> : null}<nav className="resource-planning__tabs" role="tablist" aria-label="Раздел ресурсов">{TAB_COPY.map((item) => { const next = { ...urlState, tab: item.value }; return <a role="tab" id={`resource-tab-${item.value.toLocaleLowerCase()}`} aria-controls="resource-tabpanel" aria-selected={urlState.tab === item.value} data-active={urlState.tab === item.value} key={item.value} tabIndex={urlState.tab === item.value ? 0 : -1} href={resourceHref(next)} onClick={(event) => { if (!shouldHandleClientNavigation(event)) return; event.preventDefault(); updateUrl({ tab: item.value }); }}>{item.label}</a>; })}</nav></div></header>
      <div className="resource-scope-toolbar">{scope.kind === "WORKSPACE" ? <VisualSelect ariaLabel="Фильтр планирования по проекту" className="resource-project-filter" menuLabel="Проекты в плане" onChange={(value) => updateUrl({ projectFilterId: value })} options={[{ value: "ALL", label: "Все активные проекты", icon: <Layers3 size={16} /> }, ...activeProjects.map((project) => ({ value: project.id, label: project.name, description: project.key }))]} value={normalizedProjectFilterId} searchable={activeProjects.length > 5} /> : null}<label className="resource-search-filter"><Search size={16} /><input type="search" value={urlState.resourceSearch} placeholder="Найти участника…" onChange={(event) => updateUrl({ resourceSearch: event.target.value }, true)} /></label><Button className="resource-risk-filter" data-active={urlState.onlyOverloaded} aria-pressed={urlState.onlyOverloaded} size="sm" variant="ghost" onClick={() => updateUrl({ onlyOverloaded: !urlState.onlyOverloaded })}><TriangleAlert size={15} />Только перегруз<Badge tone={model.totals.overloadedPeople ? "danger" : "neutral"}>{model.totals.overloadedPeople}</Badge></Button><div className="resource-range-switcher" role="group" aria-label="Масштаб плана">{([[1, "Неделя"], [2, "2 недели"], [4, "Месяц"]] as const).map(([value, label]) => <a key={value} href={resourceHref({ ...urlState, rangeWeeks: value })} aria-pressed={urlState.rangeWeeks === value} data-active={urlState.rangeWeeks === value} onClick={(event) => { if (!shouldHandleClientNavigation(event)) return; event.preventDefault(); updateUrl({ rangeWeeks: value }); }}>{label}</a>)}</div></div>
      <div className="resource-planning__toolbar"><div className="resource-week-navigation"><a className="ui-icon-button ui-icon-button--ghost ui-icon-button--sm" aria-label="Предыдущий период" href={resourceHref({ ...urlState, anchorDate: shiftResourceWeek(urlState.anchorDate, -urlState.rangeWeeks) })} onClick={(event) => { if (!shouldHandleClientNavigation(event)) return; event.preventDefault(); updateUrl({ anchorDate: shiftResourceWeek(urlState.anchorDate, -urlState.rangeWeeks) }); }}><ChevronLeft size={16} /></a><a className="ui-button ui-button--secondary ui-button--sm" href={resourceHref({ ...urlState, anchorDate: startOfResourceWeek(today) })} onClick={(event) => { if (!shouldHandleClientNavigation(event)) return; event.preventDefault(); updateUrl({ anchorDate: startOfResourceWeek(today) }); }}>Сегодня</a><a className="ui-icon-button ui-icon-button--ghost ui-icon-button--sm" aria-label="Следующий период" href={resourceHref({ ...urlState, anchorDate: shiftResourceWeek(urlState.anchorDate, urlState.rangeWeeks) })} onClick={(event) => { if (!shouldHandleClientNavigation(event)) return; event.preventDefault(); updateUrl({ anchorDate: shiftResourceWeek(urlState.anchorDate, urlState.rangeWeeks) }); }}><ChevronRight size={16} /></a><strong>{formatPeriod(model)}</strong></div>{urlState.tab === "PLANNER" ? <div className="resource-mode-switcher" role="group" aria-label="Показатель планировщика">{MODE_COPY.map((item) => <a key={item.value} href={resourceHref({ ...urlState, mode: item.value })} aria-pressed={urlState.mode === item.value} data-active={urlState.mode === item.value} onClick={(event) => { if (!shouldHandleClientNavigation(event)) return; event.preventDefault(); updateUrl({ mode: item.value }); }}>{item.label}</a>)}</div> : null}</div>
      <SummaryStrip model={model} />
      <DndContext accessibility={{ announcements: RESOURCE_ANNOUNCEMENTS, screenReaderInstructions: RESOURCE_SCREEN_READER_INSTRUCTIONS }} sensors={sensors} collisionDetection={resourceCollisionDetection} onDragStart={handleDragStart} onDragCancel={() => setActiveDrag(undefined)} onDragEnd={handleDragEnd}>
        <div className="resource-planning__tabpanel" role="tabpanel" id="resource-tabpanel" aria-labelledby={`resource-tab-${urlState.tab.toLocaleLowerCase()}`}>{urlState.tab === "PLANNER" ? <PlannerPanel canSchedule={canSchedule} mode={urlState.mode} model={model} onCreateBooking={() => setBookingDialog({})} onEditAbsence={(absence) => setAbsenceDialog({ absence })} onEditBooking={(booking) => setBookingDialog({ booking })} onOpenWorkItem={onOpenWorkItem} projectColorById={projectColors} rows={filteredRows} showScopedSlice={showScopedSlice} today={today} typeColorById={typeColors} /> : urlState.tab === "TIMESHEET" ? <TimesheetPanel model={model} rows={filteredRows} /> : <ReportsPanel model={model} rows={filteredRows} />}</div>
        <DragOverlay dropAnimation={null}>{activeDrag ? <div className="resource-drag-overlay"><GripVertical size={14} />{activeDrag.kind === "POOL" ? `${activeDrag.workItemKey} · ${formatResourceMinutes(activeDrag.remainingMinutes)}` : activeDrag.label}</div> : null}</DragOverlay>
      </DndContext>
      {bookingDialog ? <ResourceBookingDialog booking={bookingDialog.booking} defaultProjectId={bookingDialog.pool?.project.id ?? (scope.kind === "PROJECT" ? scope.projectId : undefined)} defaultStartDate={bookingDialog.booking ? undefined : defaultDialogDate} defaultTotalMinutes={bookingDialog.pool?.remainingMinutes} defaultWorkItemId={bookingDialog.pool?.workItem.id} onCreate={onCreateBooking} onDelete={onDeleteBooking} onDismiss={() => setBookingDialog(undefined)} onUpdate={onUpdateBooking} scope={scope} state={state} /> : null}
      {absenceDialog ? <ResourceAbsenceDialog absence={absenceDialog.absence} defaultStartDate={absenceDialog.absence ? undefined : defaultDialogDate} onCreate={onCreateAbsence} onDelete={onDeleteAbsence} onDismiss={() => setAbsenceDialog(undefined)} onUpdate={onUpdateAbsence} state={state} workspaceId={workspaceId} /> : null}
    </section>
  );
}
