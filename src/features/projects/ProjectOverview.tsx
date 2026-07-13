import ArrowDown from "lucide-react/dist/esm/icons/arrow-down.mjs";
import ArrowUp from "lucide-react/dist/esm/icons/arrow-up.mjs";
import CalendarDays from "lucide-react/dist/esm/icons/calendar-days.mjs";
import CircleAlert from "lucide-react/dist/esm/icons/circle-alert.mjs";
import Pencil from "lucide-react/dist/esm/icons/pencil.mjs";
import Plus from "lucide-react/dist/esm/icons/plus.mjs";
import Trash2 from "lucide-react/dist/esm/icons/trash-2.mjs";

import { Avatar } from "../../components/ui/Avatar";
import { Button } from "../../components/ui/Button";
import { IconButton } from "../../components/ui/IconButton";
import type { EntityId, Project, ProjectStage, User } from "../../domain/types";
import { formatFullDate, HEALTH_COPY } from "../work-items/work-item-copy";

export interface StageMetric {
  done: number;
  open: number;
  overdue: number;
  progress: number;
  stage: ProjectStage;
}

interface ProjectOverviewProps {
  canManage: boolean;
  onCreateStage: () => void;
  onDeleteStage: (stageId: EntityId) => void;
  onEditProject: () => void;
  onEditStage: (stageId: EntityId) => void;
  onMoveStage: (stageId: EntityId, direction: "UP" | "DOWN") => void;
  owner?: User;
  progress: number;
  project: Project;
  stageMetrics: StageMetric[];
}

export function ProjectOverview({
  canManage,
  onCreateStage,
  onDeleteStage,
  onEditProject,
  onEditStage,
  onMoveStage,
  owner,
  progress,
  project,
  stageMetrics,
}: ProjectOverviewProps) {
  const sortedMetrics = stageMetrics.toSorted(
    (left, right) => left.stage.sequence - right.stage.sequence,
  );

  return (
    <div className="project-overview">
      <section className="project-overview__summary">
        <div className="project-overview__copy">
          <span className="project-overview__key">{project.key}</span>
          <h2>{project.summary || project.name}</h2>
          <p>
            {project.description ||
              "Описание проекта пока не заполнено. Добавьте цель и ожидаемый результат."}
          </p>
          {canManage ? (
            <Button size="sm" variant="secondary" onClick={onEditProject}>
              <Pencil size={14} />
              Изменить проект
            </Button>
          ) : null}
        </div>

        <dl className="project-overview__facts">
          <div>
            <dt>Владелец</dt>
            <dd>
              {owner ? <Avatar name={owner.displayName} size="sm" /> : null}
              {owner?.displayName ?? "Не назначен"}
            </dd>
          </div>
          <div>
            <dt>Здоровье</dt>
            <dd>{HEALTH_COPY[project.health]}</dd>
          </div>
          <div>
            <dt>Период</dt>
            <dd>
              <CalendarDays size={14} />
              {formatFullDate(project.startDate)} — {formatFullDate(project.targetDate)}
            </dd>
          </div>
          <div>
            <dt>Прогресс</dt>
            <dd className="overview-progress">
              <span>
                <i style={{ width: `${progress}%` }} />
              </span>
              {progress}%
            </dd>
          </div>
        </dl>
      </section>

      <section className="project-stages">
        <header>
          <div>
            <h2>Этапы проекта</h2>
            <p>Плановые контейнеры для epic и связанных задач.</p>
          </div>
          <Button variant="secondary" onClick={onCreateStage} disabled={!canManage}>
            <Plus size={15} />
            Добавить этап
          </Button>
        </header>

        <div className="stage-list">
          {sortedMetrics.map((metric, index) => (
            <article className="stage-row" key={metric.stage.id}>
              <span className="stage-row__number">{metric.stage.sequence}</span>
              <div className="stage-row__main">
                <div className="stage-row__title">
                  <h3>{metric.stage.title}</h3>
                  <span>
                    {formatFullDate(metric.stage.startDate)} — {formatFullDate(metric.stage.endDate)}
                  </span>
                </div>
                <p>{metric.stage.description || "Описание этапа не заполнено."}</p>
              </div>
              <div className="stage-row__metrics">
                <span>{metric.open} открыто</span>
                <span>{metric.done} готово</span>
                {metric.overdue > 0 ? (
                  <span className="stage-row__overdue">
                    <CircleAlert size={13} />
                    {metric.overdue} просрочено
                  </span>
                ) : null}
              </div>
              <div className="stage-row__progress">
                <span>
                  <i style={{ width: `${metric.progress}%` }} />
                </span>
                <strong>{metric.progress}%</strong>
              </div>
              {canManage ? (
                <div className="stage-row__actions">
                  <IconButton
                    label="Переместить этап выше"
                    size="sm"
                    disabled={index === 0}
                    onClick={() => onMoveStage(metric.stage.id, "UP")}
                  >
                    <ArrowUp size={14} />
                  </IconButton>
                  <IconButton
                    label="Переместить этап ниже"
                    size="sm"
                    disabled={index === sortedMetrics.length - 1}
                    onClick={() => onMoveStage(metric.stage.id, "DOWN")}
                  >
                    <ArrowDown size={14} />
                  </IconButton>
                  <IconButton label="Изменить этап" size="sm" onClick={() => onEditStage(metric.stage.id)}>
                    <Pencil size={14} />
                  </IconButton>
                  <IconButton label="Удалить этап" size="sm" variant="danger" onClick={() => onDeleteStage(metric.stage.id)}>
                    <Trash2 size={14} />
                  </IconButton>
                </div>
              ) : null}
            </article>
          ))}
          {sortedMetrics.length === 0 ? (
            <div className="stage-list__empty">
              <h3>Этапов пока нет</h3>
              <p>Добавьте первый этап, чтобы связать план проекта и epic.</p>
              {canManage ? (
                <Button variant="primary" onClick={onCreateStage}>
                  Добавить этап
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}
