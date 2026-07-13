import type { CSSProperties, MouseEvent } from "react";
import CalendarRange from "lucide-react/dist/esm/icons/calendar-range.mjs";
import CircleDashed from "lucide-react/dist/esm/icons/circle-dashed.mjs";
import Diamond from "lucide-react/dist/esm/icons/diamond.mjs";
import Milestone from "lucide-react/dist/esm/icons/milestone.mjs";
import UserRound from "lucide-react/dist/esm/icons/user-round.mjs";

import {
  shouldHandleClientNavigation,
  workItemRoutePath,
} from "../../app/routes";
import { classNames } from "../../components/ui/classNames";
import type { DomainState, EntityId, Project, User } from "../../domain/types";
import {
  buildProjectTimelineModel,
  formatReleaseDate,
  type TimelineWorkItem,
} from "./release-view-model";
import "./release.css";

export interface ProjectTimelineProps {
  state: DomainState;
  project: Project;
  currentUser: User;
  today?: string;
  className?: string;
  onOpenWorkItem?: (workItemId: EntityId) => void;
}

type TimelineStyle = CSSProperties & {
  "--timeline-weeks": number;
};

type PositionedItemStyle = CSSProperties & {
  "--item-left": string;
  "--item-lane": number;
};

function markerLabel(item: TimelineWorkItem): string {
  const due = item.dueDate ? `Срок ${formatReleaseDate(item.dueDate)}` : "Без срока";
  return `${item.key}: ${item.workItem.title}. ${due}`;
}

function handleRouteClick(
  event: MouseEvent<HTMLAnchorElement>,
  navigate: () => void,
) {
  if (!shouldHandleClientNavigation(event)) return;
  event.preventDefault();
  navigate();
}

export function ProjectTimeline({
  state,
  project,
  currentUser,
  today,
  className,
  onOpenWorkItem,
}: ProjectTimelineProps) {
  const model = buildProjectTimelineModel(state, project, currentUser.id, today);
  const timelineStyle: TimelineStyle = { "--timeline-weeks": model.weeks.length };

  return (
    <section className={classNames("release-page release-timeline", className)} style={timelineStyle}>
      <header className="release-page__header release-timeline__header">
        <div>
          <h1>План проекта</h1>
          <p>
            Этапы и контрольные сроки «{project.name}» · {formatReleaseDate(model.rangeStart)} — {formatReleaseDate(model.rangeEnd)}
          </p>
        </div>
        <div className="release-timeline__summary" aria-label="Сводка планирования">
          <span>
            <strong>{model.scheduledCount}</strong>
            <small>в этапах</small>
          </span>
          <span data-warning={model.unscheduledCount > 0}>
            <strong>{model.unscheduledCount}</strong>
            <small>без этапа</small>
          </span>
        </div>
      </header>

      <section className="release-timeline__toolbar" aria-label="Легенда timeline">
        <span>
          <Milestone size={15} aria-hidden="true" /> Этап и его прогресс
        </span>
        <span>
          <Diamond size={13} aria-hidden="true" /> Срок задачи
        </span>
        <span className="release-timeline__legend-personal">
          <UserRound size={14} aria-hidden="true" /> Назначено мне
        </span>
        <span className="release-timeline__legend-overdue">
          <CircleDashed size={14} aria-hidden="true" /> Просрочено
        </span>
      </section>

      <section className="release-panel release-timeline__panel" aria-label="Календарный план проекта">
        <div className="release-timeline__scroller">
          <div className="release-timeline__table">
            <div className="release-timeline__scale-row">
              <div className="release-timeline__scale-label">
                <CalendarRange size={16} aria-hidden="true" />
                <span>Этапы проекта</span>
              </div>
              <div className="release-timeline__scale">
                {model.weeks.map((week) => (
                  <time data-current={week.isCurrent} dateTime={week.date} key={week.id}>
                    {week.label}
                  </time>
                ))}
              </div>
            </div>

            {model.rows.map((row) => (
              <article className="release-timeline-row" data-unplanned={!row.stage} key={row.id}>
                <div className="release-timeline-row__meta">
                  <span className="release-timeline-row__index">
                    {row.stage?.sequence ?? "—"}
                  </span>
                  <span>
                    <strong>{row.title}</strong>
                    <small>{row.periodLabel}</small>
                  </span>
                  <span className="release-timeline-row__count">
                    {row.items.length} {row.items.length === 1 ? "задача" : "задач"}
                  </span>
                </div>

                <div className="release-timeline-row__track">
                  {model.todayPercent !== undefined ? (
                    <span
                      className="release-timeline__today-line"
                      style={{ left: `${model.todayPercent}%` }}
                      aria-label="Сегодня"
                    />
                  ) : null}

                  {row.stage ? (
                    <div
                      className="release-stage-bar"
                      style={{ left: `${row.leftPercent}%`, width: `${row.widthPercent}%` }}
                      role="progressbar"
                      aria-label={`Прогресс этапа ${row.title}`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={row.progress}
                      title={`${row.title}: ${row.progress}%`}
                    >
                      <span style={{ width: `${row.progress}%` }} />
                      <strong>{row.progress}%</strong>
                    </div>
                  ) : null}

                  {row.items.map((item, index) => {
                    if (item.leftPercent === undefined) return null;
                    const commonProps = {
                      "aria-label": markerLabel(item),
                      className: "release-timeline-item",
                      "data-current-user": item.isCurrentUser,
                      "data-done": item.statusCategory === "DONE",
                      "data-edge": item.leftPercent > 84,
                      "data-overdue": item.isOverdue,
                      style: {
                        "--item-left": `${item.leftPercent}%`,
                        "--item-lane": index % 2,
                      } as PositionedItemStyle,
                      title: markerLabel(item),
                    };
                    const content = (
                      <>
                        <span aria-hidden="true" />
                        <small>{item.key}</small>
                      </>
                    );
                    return onOpenWorkItem ? (
                      <a
                        {...commonProps}
                        href={workItemRoutePath(item.key)}
                        key={item.workItem.id}
                        onClick={(event) =>
                          handleRouteClick(event, () => onOpenWorkItem(item.workItem.id))
                        }
                      >
                        {content}
                      </a>
                    ) : (
                      <button
                        {...commonProps}
                        disabled
                        key={item.workItem.id}
                        type="button"
                      >
                        {content}
                      </button>
                    );
                  })}
                </div>
              </article>
            ))}
          </div>
        </div>

        <footer className="release-timeline__footer">
          <span>Линия показывает текущую дату. На узком экране план прокручивается горизонтально.</span>
          <span>Сроки задач отображаются как контрольные точки — дата начала для задач пока не задана.</span>
        </footer>
      </section>
    </section>
  );
}
