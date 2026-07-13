import Clock3 from "lucide-react/dist/esm/icons/clock-3.mjs";
import Pencil from "lucide-react/dist/esm/icons/pencil.mjs";
import Play from "lucide-react/dist/esm/icons/play.mjs";
import Plus from "lucide-react/dist/esm/icons/plus.mjs";
import Square from "lucide-react/dist/esm/icons/square.mjs";
import Trash2 from "lucide-react/dist/esm/icons/trash-2.mjs";
import X from "lucide-react/dist/esm/icons/x.mjs";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import { Avatar } from "../../components/ui/Avatar";
import { Button } from "../../components/ui/Button";
import { IconButton } from "../../components/ui/IconButton";
import { VisualSelect } from "../../components/ui/VisualSelect";
import type { ActionResult } from "../../domain/action-result";
import type {
  LogWorkInput,
  RemainingEstimateMode,
  UpdateWorklogInput,
} from "../../domain/commands";
import type { ActiveTimer, EntityId, User, Worklog } from "../../domain/types";
import {
  formatDuration,
  formatTimerElapsed,
  parseDuration,
} from "./time-format";

interface TimeTrackingSectionProps {
  activeTimer?: ActiveTimer;
  activeTimerTaskLabel?: string;
  canManageWorklogs: boolean;
  canTrackTime: boolean;
  currentUserId: EntityId;
  onDeleteWorklog: (worklogId: EntityId) => ActionResult;
  onDiscardTimer: () => ActionResult;
  onLogWork: (input: LogWorkInput) => ActionResult;
  onOriginalEstimateChange: (value: string) => void;
  onRemainingEstimateChange: (value: string) => void;
  onStartTimer: () => ActionResult;
  onStopTimer: (description?: string) => ActionResult;
  onUpdateWorklog: (worklogId: EntityId, input: UpdateWorklogInput) => ActionResult;
  originalEstimate: string;
  remainingEstimate: string;
  users: User[];
  workItemId: EntityId;
  worklogs: Worklog[];
}

interface WorklogDraft {
  description: string;
  duration: string;
  remainingEstimate: string;
  remainingMode: RemainingEstimateMode;
  workDate: string;
}

interface WorklogFormError {
  field: "duration" | "remaining";
  message: string;
}

const DATE_FORMATTER = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

function localToday(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function emptyWorklogDraft(): WorklogDraft {
  return {
    description: "",
    duration: "",
    remainingEstimate: "",
    remainingMode: "AUTO",
    workDate: localToday(),
  };
}

export function TimeTrackingSection({
  activeTimer,
  activeTimerTaskLabel,
  canManageWorklogs,
  canTrackTime,
  currentUserId,
  onDeleteWorklog,
  onDiscardTimer,
  onLogWork,
  onOriginalEstimateChange,
  onRemainingEstimateChange,
  onStartTimer,
  onStopTimer,
  onUpdateWorklog,
  originalEstimate,
  remainingEstimate,
  users,
  workItemId,
  worklogs,
}: TimeTrackingSectionProps) {
  const [formOpen, setFormOpen] = useState(false);
  const formErrorId = useId();
  const [editingWorklogId, setEditingWorklogId] = useState<EntityId>();
  const [draft, setDraft] = useState<WorklogDraft>(emptyWorklogDraft);
  const [formError, setFormError] = useState<WorklogFormError>();
  const [timerNote, setTimerNote] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const actionPendingRef = useRef(false);
  const [actionPending, setActionPending] = useState(false);

  const taskWorklogs = useMemo(
    () =>
      worklogs
        .filter((worklog) => worklog.workItemId === workItemId)
        .toSorted((left, right) =>
          right.workDate.localeCompare(left.workDate) ||
          right.createdAt.localeCompare(left.createdAt),
        ),
    [workItemId, worklogs],
  );
  const spentMinutes = taskWorklogs.reduce(
    (total, worklog) => total + worklog.durationMinutes,
    0,
  );
  const originalMinutes = parseDuration(originalEstimate);
  const progress = originalMinutes
    ? Math.min(100, Math.round((spentMinutes / originalMinutes) * 100))
    : 0;
  const timerForThisTask = activeTimer?.workItemId === workItemId ? activeTimer : undefined;

  useEffect(() => {
    if (!timerForThisTask) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [timerForThisTask]);

  async function runAction(action: () => ActionResult): Promise<boolean> {
    if (actionPendingRef.current) return false;
    actionPendingRef.current = true;
    setActionPending(true);
    try {
      return await action();
    } finally {
      actionPendingRef.current = false;
      setActionPending(false);
    }
  }

  function closeForm() {
    setFormOpen(false);
    setEditingWorklogId(undefined);
    setDraft(emptyWorklogDraft());
    setFormError(undefined);
  }

  function openCreateForm() {
    setEditingWorklogId(undefined);
    setDraft(emptyWorklogDraft());
    setFormError(undefined);
    setFormOpen(true);
  }

  function openEditForm(worklog: Worklog) {
    setEditingWorklogId(worklog.id);
    setDraft({
      description: worklog.description ?? "",
      duration: formatDuration(worklog.durationMinutes),
      remainingEstimate: "",
      remainingMode: "KEEP",
      workDate: worklog.workDate,
    });
    setFormError(undefined);
    setFormOpen(true);
  }

  async function submitWorklog() {
    const durationMinutes = parseDuration(draft.duration);
    if (!durationMinutes) {
      setFormError({
        field: "duration",
        message: "Укажите затраченное время, например 2ч 30м.",
      });
      return;
    }
    const nextRemaining =
      draft.remainingMode === "SET"
        ? parseDuration(draft.remainingEstimate)
        : undefined;
    if (draft.remainingMode === "SET" && nextRemaining === undefined) {
      setFormError({ field: "remaining", message: "Укажите оставшееся время." });
      return;
    }

    const success = await runAction(() =>
      editingWorklogId
        ? onUpdateWorklog(editingWorklogId, {
            description: draft.description.trim() || null,
            durationMinutes,
            remainingEstimateMode: draft.remainingMode,
            remainingEstimateMinutes: nextRemaining,
            workDate: draft.workDate,
          })
        : onLogWork({
            description: draft.description.trim() || undefined,
            durationMinutes,
            remainingEstimateMode: draft.remainingMode,
            remainingEstimateMinutes: nextRemaining,
            workDate: draft.workDate,
          }),
    );

    if (success) closeForm();
  }

  return (
    <div className="time-tracking" role="tabpanel">
      <section className="time-tracking__summary" aria-label="Сводка учета времени">
        <label>
          <span>Первоначальная оценка</span>
          <input
            name="work-item-original-estimate"
            aria-label="Первоначальная оценка"
            disabled={!canTrackTime}
            value={originalEstimate}
            placeholder="Например, 1д 4ч"
            onChange={(event) => onOriginalEstimateChange(event.target.value)}
          />
        </label>
        <div>
          <span>Затрачено</span>
          <strong>{formatDuration(spentMinutes)}</strong>
        </div>
        <label>
          <span>Осталось</span>
          <input
            name="work-item-remaining-estimate"
            aria-label="Оставшееся время"
            disabled={!canTrackTime}
            value={remainingEstimate}
            placeholder="Например, 5ч"
            onChange={(event) => onRemainingEstimateChange(event.target.value)}
          />
        </label>
        <span className="time-tracking__progress" aria-hidden="true">
          <i style={{ width: `${progress}%` }} />
        </span>
      </section>

      <div className="time-tracking__actions">
        {timerForThisTask ? (
          <div className="time-tracking__timer">
            <span className="sr-only" aria-live="polite">
              Таймер запущен для этой задачи.
            </span>
            <span className="time-tracking__pulse" aria-hidden="true" />
            <strong>{formatTimerElapsed(timerForThisTask.startedAt, now)}</strong>
            <input
              aria-label="Описание работы таймера"
              name="timer-description"
              disabled={actionPending}
              value={timerNote}
              placeholder="Что вы делаете?"
              onChange={(event) => setTimerNote(event.target.value)}
            />
            <Button
              size="sm"
              variant="primary"
              loading={actionPending}
              onClick={() => {
                void runAction(async () => {
                  const success = await onStopTimer(timerNote.trim() || undefined);
                  if (success) setTimerNote("");
                  return success;
                });
              }}
            >
              <Square size={13} fill="currentColor" aria-hidden="true" />
              Остановить и записать
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={actionPending}
              onClick={() => void runAction(onDiscardTimer)}
            >
              Сбросить
            </Button>
          </div>
        ) : (
          <>
            <Button
              size="sm"
              variant="primary"
              disabled={!canTrackTime || Boolean(activeTimer)}
              loading={actionPending}
              title={
                activeTimer
                  ? `Таймер уже запущен: ${activeTimerTaskLabel ?? "другая задача"}`
                  : undefined
              }
              onClick={() => void runAction(onStartTimer)}
            >
              <Play size={14} fill="currentColor" aria-hidden="true" />
              Запустить таймер
            </Button>
            <Button
              size="sm"
              disabled={!canTrackTime || actionPending}
              onClick={openCreateForm}
            >
              <Plus size={14} aria-hidden="true" />
              Добавить запись
            </Button>
            {activeTimer ? (
              <span className="time-tracking__other-timer">
                <Clock3 size={14} aria-hidden="true" />
                Таймер работает в другой задаче
              </span>
            ) : null}
          </>
        )}
      </div>

      {formOpen ? (
        <section className="worklog-form" aria-label={editingWorklogId ? "Изменить запись времени" : "Добавить запись времени"}>
          <header>
            <strong>{editingWorklogId ? "Изменить запись времени" : "Добавить запись времени"}</strong>
            <IconButton
              label="Закрыть форму"
              size="sm"
              disabled={actionPending}
              onClick={closeForm}
            >
              <X size={16} />
            </IconButton>
          </header>
          <div className="worklog-form__grid">
            <label>
              <span>Затраченное время</span>
              <input
                autoFocus
                name="worklog-duration"
                aria-describedby={formError?.field === "duration" ? formErrorId : undefined}
                aria-invalid={formError?.field === "duration"}
                value={draft.duration}
                placeholder="2ч 30м"
                onChange={(event) => {
                  setDraft((current) => ({ ...current, duration: event.target.value }));
                  setFormError(undefined);
                }}
              />
            </label>
            <label>
              <span>Дата работы</span>
              <input
                name="worklog-date"
                type="date"
                value={draft.workDate}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, workDate: event.target.value }))
                }
              />
            </label>
            <label className="worklog-form__description">
              <span>Описание работы</span>
              <input
                name="worklog-description"
                value={draft.description}
                placeholder="Кратко опишите выполненную работу"
                onChange={(event) =>
                  setDraft((current) => ({ ...current, description: event.target.value }))
                }
              />
            </label>
            <VisualSelect
              ariaLabel="Оставшееся время"
              label="Оставшееся время"
              name="worklog-remaining-mode"
              onChange={(remainingMode) =>
                setDraft((current) => ({
                  ...current,
                  remainingMode: remainingMode as RemainingEstimateMode,
                }))
              }
              options={[
                {
                  description: "Списанное время вычтется из оценки",
                  label: "Уменьшить автоматически",
                  value: "AUTO",
                },
                {
                  description: "Текущая оценка не изменится",
                  label: "Оставить без изменений",
                  value: "KEEP",
                },
                {
                  description: "Задайте новую оценку вручную",
                  label: "Указать вручную",
                  value: "SET",
                },
              ]}
              value={draft.remainingMode}
              variant="compact"
            />
            {draft.remainingMode === "SET" ? (
              <label>
                <span>Новое значение</span>
                <input
                  name="worklog-remaining-estimate"
                  aria-describedby={formError?.field === "remaining" ? formErrorId : undefined}
                  aria-invalid={formError?.field === "remaining"}
                  value={draft.remainingEstimate}
                  placeholder="Например, 5ч"
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      remainingEstimate: event.target.value,
                    }))
                  }
                />
              </label>
            ) : null}
          </div>
          <p className="worklog-form__hint">Используйте формат: 2н 4д 6ч 45м</p>
          {formError ? (
            <p className="worklog-form__error" id={formErrorId} role="alert">
              {formError.message}
            </p>
          ) : null}
          <footer>
            <Button size="sm" variant="ghost" disabled={actionPending} onClick={closeForm}>Отмена</Button>
            <Button
              size="sm"
              variant="primary"
              loading={actionPending}
              onClick={() => void submitWorklog()}
            >
              Сохранить
            </Button>
          </footer>
        </section>
      ) : null}

      <section className="worklog-list" aria-label="Журнал работ">
        {taskWorklogs.map((worklog) => {
          const author = users.find((user) => user.id === worklog.authorId);
          const canEdit = canTrackTime && (worklog.authorId === currentUserId || canManageWorklogs);
          return (
            <article key={worklog.id}>
              {author ? <Avatar name={author.displayName} size="sm" /> : null}
              <div className="worklog-list__author">
                <strong>{author?.displayName ?? "Пользователь"}</strong>
                <time dateTime={worklog.workDate}>
                  {DATE_FORMATTER.format(new Date(`${worklog.workDate}T12:00:00`))}
                </time>
              </div>
              <strong className="worklog-list__duration">{formatDuration(worklog.durationMinutes)}</strong>
              <p>{worklog.description || "Без описания"}</p>
              {canEdit ? (
                <div className="worklog-list__actions">
                  <IconButton
                    label={`Изменить запись ${formatDuration(worklog.durationMinutes)} от ${DATE_FORMATTER.format(new Date(`${worklog.workDate}T12:00:00`))}`}
                    size="sm"
                    disabled={actionPending}
                    onClick={() => openEditForm(worklog)}
                  >
                    <Pencil size={15} />
                  </IconButton>
                  <IconButton
                    label={`Удалить запись ${formatDuration(worklog.durationMinutes)} от ${DATE_FORMATTER.format(new Date(`${worklog.workDate}T12:00:00`))}`}
                    size="sm"
                    variant="danger"
                    disabled={actionPending}
                    onClick={() => {
                      if (window.confirm("Удалить запись времени?")) {
                        void runAction(() => onDeleteWorklog(worklog.id));
                      }
                    }}
                  >
                    <Trash2 size={15} />
                  </IconButton>
                </div>
              ) : null}
            </article>
          );
        })}
        {taskWorklogs.length === 0 ? (
          <div className="worklog-list__empty">
            <Clock3 size={20} aria-hidden="true" />
            <strong>Записей времени пока нет</strong>
            <span>Запустите таймер или добавьте запись вручную.</span>
          </div>
        ) : null}
      </section>
    </div>
  );
}
