import Activity from "lucide-react/dist/esm/icons/activity.mjs";
import AlertTriangle from "lucide-react/dist/esm/icons/triangle-alert.mjs";
import ArrowRight from "lucide-react/dist/esm/icons/arrow-right.mjs";
import BriefcaseBusiness from "lucide-react/dist/esm/icons/briefcase-business.mjs";
import CalendarClock from "lucide-react/dist/esm/icons/calendar-clock.mjs";
import CheckCircle2 from "lucide-react/dist/esm/icons/check-circle-2.mjs";
import CircleGauge from "lucide-react/dist/esm/icons/gauge.mjs";
import FolderKanban from "lucide-react/dist/esm/icons/folder-kanban.mjs";
import TrendingUp from "lucide-react/dist/esm/icons/trending-up.mjs";
import type { MouseEvent } from "react";

import {
  projectRoutePath,
  shouldHandleClientNavigation,
  workItemRoutePath,
} from "../../app/routes";
import { Avatar } from "../../components/ui/Avatar";
import { Badge } from "../../components/ui/Badge";
import { classNames } from "../../components/ui/classNames";
import { getWorkItemKey } from "../../domain/selectors";
import type { DomainState, EntityId, ProjectHealth, User } from "../../domain/types";
import {
  buildReleaseDashboardModel,
  formatReleaseDate,
  getHealthLabel,
  type DashboardKpi,
} from "./release-view-model";
import "./release.css";

export interface ReleaseDashboardProps {
  state: DomainState;
  currentUser: User;
  selectedProjectId?: EntityId;
  today?: string;
  className?: string;
  onOpenProject?: (projectId: EntityId) => void;
  onOpenWorkItem?: (workItemId: EntityId) => void;
}

function healthTone(health: ProjectHealth): "neutral" | "success" | "warning" | "danger" {
  if (health === "ON_TRACK" || health === "DONE") {
    return "success";
  }
  if (health === "AT_RISK") {
    return "warning";
  }
  if (health === "OFF_TRACK") {
    return "danger";
  }
  return "neutral";
}

function KpiIcon({ id }: Pick<DashboardKpi, "id">) {
  if (id === "ACTIVE_PROJECTS") {
    return <FolderKanban aria-hidden="true" />;
  }
  if (id === "PORTFOLIO_PROGRESS") {
    return <TrendingUp aria-hidden="true" />;
  }
  if (id === "AT_RISK") {
    return <CircleGauge aria-hidden="true" />;
  }
  return <CalendarClock aria-hidden="true" />;
}

function handleRouteClick(
  event: MouseEvent<HTMLAnchorElement>,
  navigate: () => void,
) {
  if (!shouldHandleClientNavigation(event)) return;
  event.preventDefault();
  navigate();
}

export function ReleaseDashboard({
  state,
  currentUser,
  selectedProjectId,
  today,
  className,
  onOpenProject,
  onOpenWorkItem,
}: ReleaseDashboardProps) {
  const model = buildReleaseDashboardModel(state, currentUser.id, today);
  const projectById = new Map(state.projects.map((project) => [project.id, project]));
  const workItemById = new Map(state.workItems.map((workItem) => [workItem.id, workItem]));

  const openAttentionItem = (projectId: EntityId, workItemId?: EntityId) => {
    if (workItemId && onOpenWorkItem) {
      onOpenWorkItem(workItemId);
      return;
    }
    onOpenProject?.(projectId);
  };

  return (
    <section className={classNames("release-page release-dashboard", className)}>
      <header className="release-page__header">
        <div>
          <h1>Обзор портфеля</h1>
          <p>Сроки, риски и движение команды на {model.todayLabel}.</p>
        </div>
        <div className="release-user-summary" aria-label="Моя работа">
          <Avatar name={currentUser.displayName} />
          <span>
            <strong>{model.myOpenCount}</strong>
            <small>моих открытых задач</small>
          </span>
        </div>
      </header>

      <section className="release-focus" aria-labelledby="release-focus-heading">
        <header className="release-focus__header">
          <div>
            <h2 id="release-focus-heading">
              Фокус на сегодня
              <span aria-label={`${model.focus.length} рекомендаций`}>
                {model.focus.length}
              </span>
            </h2>
            <p>
              <CheckCircle2 size={15} aria-hidden="true" />
              Автоматика проверила сроки, приоритеты, исполнителей и риски проектов.
            </p>
          </div>
          <details className="release-focus__explanation">
            <summary>Как это работает</summary>
            <p>
              Сначала показываются срочные задачи без исполнителя, затем просрочки,
              риски проектов и ближайшие личные сроки. Система ничего не меняет
              без вашего действия.
            </p>
          </details>
        </header>

        {model.focus.length > 0 ? (
          <ol className="release-focus__list">
            {model.focus.map((item, index) => {
              const workItem = item.workItemId
                ? workItemById.get(item.workItemId)
                : undefined;
              const project = projectById.get(item.projectId);
              const href = workItem
                ? workItemRoutePath(getWorkItemKey(state, workItem))
                : project
                  ? projectRoutePath(project.key)
                  : undefined;
              const openTarget = () =>
                item.workItemId
                  ? onOpenWorkItem?.(item.workItemId)
                  : onOpenProject?.(item.projectId);

              return (
                <li data-severity={item.severity} key={item.id}>
                  <span className="release-focus__rank" aria-hidden="true">
                    {index + 1}
                  </span>
                  <span className="release-signal-dot" aria-hidden="true" />
                  <span className="release-focus__copy">
                    <strong>{item.title}</strong>
                    <small>{item.reason}</small>
                  </span>
                  <span className="release-focus__context">{item.context}</span>
                  {href ? (
                    <a
                      className="release-focus__action"
                      href={href}
                      onClick={(event) => handleRouteClick(event, openTarget)}
                    >
                      {item.actionLabel}
                      <ArrowRight size={15} aria-hidden="true" />
                    </a>
                  ) : null}
                </li>
              );
            })}
          </ol>
        ) : (
          <div className="release-focus__empty">
            <CheckCircle2 size={19} aria-hidden="true" />
            <span>
              <strong>Срочных действий нет</strong>
              <small>Просрочки, ближайшие сроки и риски не найдены.</small>
            </span>
          </div>
        )}
      </section>

      <section className="release-kpis" aria-label="Ключевые показатели портфеля">
        {model.kpis.map((kpi) => (
          <article className="release-kpi" data-tone={kpi.tone} key={kpi.id}>
            <span className="release-kpi__icon">
              <KpiIcon id={kpi.id} />
            </span>
            <div>
              <span className="release-kpi__label">{kpi.label}</span>
              <strong>
                {kpi.value}
                {kpi.suffix}
              </strong>
              <small>{kpi.detail}</small>
            </div>
          </article>
        ))}
      </section>

      <div className="release-command-grid">
        <section className="release-panel release-portfolio" aria-labelledby="portfolio-heading">
          <header className="release-panel__header">
            <div>
              <h2 id="portfolio-heading">Портфель проектов</h2>
              <p>{model.projects.length} проектов в рабочем контуре</p>
            </div>
            <BriefcaseBusiness size={18} aria-hidden="true" />
          </header>

          <div className="release-project-table" aria-label="Проекты портфеля">
            <div className="release-project-table__head" aria-hidden="true">
              <span>Проект</span>
              <span>Владелец</span>
              <span>Здоровье</span>
              <span>Прогресс</span>
              <span>Срок</span>
              <span />
            </div>
            {model.projects.map((summary) => {
              const content = (
                <>
                <span className="release-project-row__identity">
                  <i style={{ background: summary.project.color ?? "var(--accent)" }} />
                  <span>
                    <strong>{summary.project.name}</strong>
                    <small>
                      {summary.project.key} · {summary.openCount} открыто
                      {summary.overdueCount ? ` · ${summary.overdueCount} просрочено` : ""}
                    </small>
                  </span>
                </span>
                <span className="release-project-row__owner">
                  {summary.owner ? <Avatar name={summary.owner.displayName} size="sm" /> : null}
                  <span>{summary.owner?.displayName ?? "Не назначен"}</span>
                </span>
                <span>
                  <Badge withDot tone={healthTone(summary.project.health)}>
                    {getHealthLabel(summary.project.health)}
                  </Badge>
                </span>
                <span className="release-project-progress">
                  <span
                    role="progressbar"
                    aria-label={`Прогресс проекта ${summary.project.name}`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={summary.progress}
                  >
                    <i style={{ width: `${summary.progress}%` }} />
                  </span>
                  <strong>{summary.progress}%</strong>
                </span>
                <span className="release-project-row__date">
                  {formatReleaseDate(summary.project.targetDate)}
                </span>
                  <ArrowRight size={16} aria-hidden="true" />
                </>
              );
              return onOpenProject ? (
                <a
                  className="release-project-row"
                  data-selected={summary.project.id === selectedProjectId}
                  href={projectRoutePath(summary.project.key)}
                  key={summary.project.id}
                  onClick={(event) =>
                    handleRouteClick(event, () => onOpenProject(summary.project.id))
                  }
                >
                  {content}
                </a>
              ) : (
                <button
                  className="release-project-row"
                  data-selected={summary.project.id === selectedProjectId}
                  disabled
                  key={summary.project.id}
                  type="button"
                >
                  {content}
                </button>
              );
            })}
          </div>
        </section>

        <aside className="release-command-side">
          <section className="release-panel release-attention" aria-labelledby="attention-heading">
            <header className="release-panel__header">
              <div>
                <h2 id="attention-heading">Требует внимания</h2>
                <p>Самые близкие управленческие сигналы</p>
              </div>
              <AlertTriangle size={18} aria-hidden="true" />
            </header>
            <div className="release-attention__list">
              {model.attention.map((item) => {
                const project = projectById.get(item.projectId);
                const workItem = item.workItemId
                  ? workItemById.get(item.workItemId)
                  : undefined;
                const href =
                  workItem && onOpenWorkItem
                    ? workItemRoutePath(getWorkItemKey(state, workItem))
                    : project && onOpenProject
                      ? projectRoutePath(project.key)
                      : undefined;
                const content = (
                  <>
                  <span className="release-signal-dot" aria-hidden="true" />
                  <span>
                    <strong>{item.title}</strong>
                    <small>{item.detail}</small>
                  </span>
                    <ArrowRight size={15} aria-hidden="true" />
                  </>
                );
                return href ? (
                  <a
                    data-severity={item.severity}
                    href={href}
                    key={item.id}
                    onClick={(event) =>
                      handleRouteClick(event, () =>
                        openAttentionItem(item.projectId, item.workItemId),
                      )
                    }
                  >
                    {content}
                  </a>
                ) : (
                  <button
                    data-severity={item.severity}
                    disabled
                    key={item.id}
                    type="button"
                  >
                    {content}
                  </button>
                );
              })}
              {model.attention.length === 0 ? (
                <div className="release-empty-state">
                  <span>✓</span>
                  <strong>Всё под контролем</strong>
                  <small>Просрочек и критичных сигналов нет.</small>
                </div>
              ) : null}
            </div>
          </section>

          <section className="release-panel release-activity" aria-labelledby="activity-heading">
            <header className="release-panel__header">
              <div>
                <h2 id="activity-heading">Последние изменения</h2>
                <p>Движение работы в командах</p>
              </div>
              <Activity size={18} aria-hidden="true" />
            </header>
            <ol className="release-activity__list">
              {model.recentActivity.map((item) => {
                const content = (
                  <>
                    <span>
                      <strong>{item.actor?.displayName ?? "Участник"}</strong> {item.action}
                    </span>
                    <small>{item.subject}</small>
                    <time dateTime={item.event.occurredAt}>{item.timestampLabel}</time>
                  </>
                );
                return (
                  <li key={item.event.id}>
                    {item.actor ? <Avatar name={item.actor.displayName} size="sm" /> : null}
                    {item.workItem && onOpenWorkItem ? (
                      <a
                        href={workItemRoutePath(getWorkItemKey(state, item.workItem))}
                        onClick={(event) =>
                          handleRouteClick(event, () => onOpenWorkItem(item.workItem!.id))
                        }
                      >
                        {content}
                      </a>
                    ) : (
                      <button type="button" disabled>
                        {content}
                      </button>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>
        </aside>
      </div>
    </section>
  );
}
