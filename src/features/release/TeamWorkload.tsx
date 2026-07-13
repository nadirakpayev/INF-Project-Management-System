import AlertCircle from "lucide-react/dist/esm/icons/circle-alert.mjs";
import ArrowRight from "lucide-react/dist/esm/icons/arrow-right.mjs";
import CheckCircle2 from "lucide-react/dist/esm/icons/circle-check-big.mjs";
import Gauge from "lucide-react/dist/esm/icons/gauge.mjs";
import UsersRound from "lucide-react/dist/esm/icons/users-round.mjs";
import type { MouseEvent } from "react";

import {
  shouldHandleClientNavigation,
  workItemRoutePath,
} from "../../app/routes";
import { Avatar } from "../../components/ui/Avatar";
import { Badge } from "../../components/ui/Badge";
import { classNames } from "../../components/ui/classNames";
import type { DomainState, EntityId, Project, User } from "../../domain/types";
import {
  buildTeamWorkloadModel,
  DEFAULT_ITEM_CAPACITY,
  formatReleaseDate,
  type TeamMemberWorkload,
} from "./release-view-model";
import "./release.css";

export interface TeamWorkloadProps {
  state: DomainState;
  project: Project;
  currentUser: User;
  today?: string;
  capacityPerMember?: number;
  className?: string;
  onOpenWorkItem?: (workItemId: EntityId) => void;
}

const LEVEL_COPY: Record<
  TeamMemberWorkload["level"],
  { label: string; tone: "neutral" | "accent" | "warning" | "danger" }
> = {
  AVAILABLE: { label: "Есть резерв", tone: "neutral" },
  BALANCED: { label: "В норме", tone: "accent" },
  HIGH: { label: "Высокая", tone: "warning" },
  OVERLOADED: { label: "Перегруз", tone: "danger" },
};

function handleRouteClick(
  event: MouseEvent<HTMLAnchorElement>,
  navigate: () => void,
) {
  if (!shouldHandleClientNavigation(event)) return;
  event.preventDefault();
  navigate();
}

export function TeamWorkload({
  state,
  project,
  currentUser,
  today,
  capacityPerMember = DEFAULT_ITEM_CAPACITY,
  className,
  onOpenWorkItem,
}: TeamWorkloadProps) {
  const model = buildTeamWorkloadModel(
    state,
    project,
    currentUser.id,
    today,
    capacityPerMember,
  );

  return (
    <section className={classNames("release-page release-workload", className)}>
      <header className="release-page__header release-workload__header">
        <div>
          <h1>Открытая работа команды</h1>
          <p>
            Активные задачи проекта «{project.name}». Ориентир — {model.capacityPerMember} задач на участника; это обзор количества, а не учет трудозатрат.
          </p>
        </div>
        <div className="release-workload__health" data-warning={model.overloadedCount > 0}>
          <Gauge size={19} aria-hidden="true" />
          <span>
            <strong>
              {model.overloadedCount > 0 ? `${model.overloadedCount} выше ориентира` : "Распределение стабильное"}
            </strong>
            <small>{model.availableCapacity} свободных условных слотов</small>
          </span>
        </div>
      </header>

      <section className="release-workload__stats" aria-label="Сводка открытой работы">
        <article>
          <UsersRound size={17} aria-hidden="true" />
          <span>
            <strong>{model.members.length}</strong>
            <small>участников</small>
          </span>
        </article>
        <article>
          <CheckCircle2 size={17} aria-hidden="true" />
          <span>
            <strong>{model.totalOpen}</strong>
            <small>активных задач</small>
          </span>
        </article>
        <article data-warning={model.unassignedCount > 0}>
          <AlertCircle size={17} aria-hidden="true" />
          <span>
            <strong>{model.unassignedCount}</strong>
            <small>без исполнителя</small>
          </span>
        </article>
      </section>

      <div className="release-workload__grid">
        <section className="release-panel release-workload__team" aria-labelledby="team-load-heading">
          <header className="release-panel__header">
            <div>
              <h2 id="team-load-heading">Распределение по участникам</h2>
              <p>Считаются открытые задачи из активного планирования, без весовых коэффициентов</p>
            </div>
            <span className="release-workload__scale">0 · {model.capacityPerMember}+</span>
          </header>

          <div className="release-workload__member-list">
            {model.members.map((member) => {
              const level = LEVEL_COPY[member.level];
              return (
                <article className="release-workload-member" key={member.user.id}>
                  <div className="release-workload-member__person">
                    <Avatar name={member.user.displayName} />
                    <span>
                      <strong>
                        {member.user.displayName}
                        {member.isCurrentUser ? <em>Вы</em> : null}
                      </strong>
                      <small>{member.user.jobTitle ?? "Участник команды"}</small>
                    </span>
                  </div>

                  <div className="release-workload-member__load">
                    <div>
                      <span
                        className="release-workload-bar"
                        data-level={member.level}
                        role="progressbar"
                        aria-label={`Доля задач относительно ориентира для ${member.user.displayName}`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.min(member.utilizationPercent, 100)}
                      >
                        <i style={{ width: `${member.barPercent}%` }} />
                      </span>
                      <strong>{member.openCount}</strong>
                    </div>
                    <span className="release-workload-member__meta">
                      {member.overdueCount ? <b>{member.overdueCount} просрочено</b> : null}
                      {member.urgentCount ? <b>{member.urgentCount} срочно</b> : null}
                      <small>{member.completedCount} завершено</small>
                    </span>
                  </div>

                  <Badge tone={level.tone}>{level.label}</Badge>
                </article>
              );
            })}
          </div>
        </section>

        <aside className="release-panel release-workload__risk" aria-labelledby="risk-queue-heading">
          <header className="release-panel__header">
            <div>
              <h2 id="risk-queue-heading">Очередь риска</h2>
              <p>Просроченные и срочные задачи</p>
            </div>
            <AlertCircle size={18} aria-hidden="true" />
          </header>

          <div className="release-workload__risk-list">
            {model.riskQueue.map((item) => {
              const content = (
                <>
                <span className="release-workload__risk-topline">
                  <strong>{item.key}</strong>
                  <Badge tone={item.isOverdue ? "danger" : "warning"}>
                    {item.isOverdue ? "Просрочено" : "Срочно"}
                  </Badge>
                </span>
                <span className="release-workload__risk-title">{item.workItem.title}</span>
                <span className="release-workload__risk-meta">
                  {item.assignee ? <Avatar name={item.assignee.displayName} size="sm" /> : null}
                  <small>{item.assignee?.displayName ?? "Без исполнителя"}</small>
                  <time dateTime={item.workItem.dueDate}>
                    {formatReleaseDate(item.workItem.dueDate)}
                  </time>
                    <ArrowRight size={14} aria-hidden="true" />
                  </span>
                </>
              );
              return onOpenWorkItem ? (
                <a
                  href={workItemRoutePath(item.key)}
                  key={item.workItem.id}
                  onClick={(event) =>
                    handleRouteClick(event, () => onOpenWorkItem(item.workItem.id))
                  }
                >
                  {content}
                </a>
              ) : (
                <button disabled key={item.workItem.id} type="button">
                  {content}
                </button>
              );
            })}
            {model.riskQueue.length === 0 ? (
              <div className="release-empty-state release-workload__empty">
                <CheckCircle2 size={20} aria-hidden="true" />
                <strong>Очередь чиста</strong>
                <small>Срочных и просроченных задач нет.</small>
              </div>
            ) : null}
          </div>
        </aside>
      </div>
    </section>
  );
}
