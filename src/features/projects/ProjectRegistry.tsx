import Archive from "lucide-react/dist/esm/icons/archive.mjs";
import ArrowRight from "lucide-react/dist/esm/icons/arrow-right.mjs";
import CalendarDays from "lucide-react/dist/esm/icons/calendar-days.mjs";
import Pencil from "lucide-react/dist/esm/icons/pencil.mjs";
import Plus from "lucide-react/dist/esm/icons/plus.mjs";

import { Avatar } from "../../components/ui/Avatar";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { IconButton } from "../../components/ui/IconButton";
import {
  projectRoutePath,
  shouldHandleClientNavigation,
} from "../../app/routes";
import type { EntityId, Project, User } from "../../domain/types";
import { formatShortDate, HEALTH_COPY } from "../work-items/work-item-copy";

interface ProjectRegistryProps {
  canManage: boolean;
  onArchive: (projectId: EntityId) => void;
  onCreate: () => void;
  onEdit: (projectId: EntityId) => void;
  onOpen: (projectId: EntityId) => void;
  owners: User[];
  progressByProject: Record<EntityId, number>;
  projects: Project[];
  showArchived: boolean;
  onToggleArchived: () => void;
}

export function ProjectRegistry({
  canManage,
  onArchive,
  onCreate,
  onEdit,
  onOpen,
  owners,
  progressByProject,
  projects,
  showArchived,
  onToggleArchived,
}: ProjectRegistryProps) {
  return (
    <div className="project-registry">
      <header className="section-heading">
        <div>
          <h1>Проекты</h1>
          <p>План, здоровье и текущий прогресс команд.</p>
        </div>
        <div className="section-heading__actions">
          <Button size="sm" variant="ghost" onClick={onToggleArchived}>
            <Archive size={15} />
            {showArchived ? "Скрыть архив" : "Показать архив"}
          </Button>
          <Button variant="primary" onClick={onCreate} disabled={!canManage}>
            <Plus size={16} />
            Новый проект
          </Button>
        </div>
      </header>

      <div className="project-registry__table" role="list">
        {projects.map((project) => {
          const owner = owners.find((user) => user.id === project.ownerId);
          const progress = progressByProject[project.id] ?? 0;
          const mainContent = (
            <>
              <span
                className="project-row__color"
                style={{ backgroundColor: project.color ?? "var(--accent)" }}
                aria-hidden="true"
              />
              <span className="project-row__identity">
                <strong>{project.name}</strong>
                <small>
                  {project.key}{project.archivedAt ? " · Архив" : ""}
                </small>
              </span>
              <Badge
                withDot
                tone={
                  project.health === "ON_TRACK" || project.health === "DONE"
                    ? "success"
                    : project.health === "AT_RISK"
                      ? "warning"
                      : project.health === "OFF_TRACK"
                        ? "danger"
                        : "neutral"
                }
              >
                {HEALTH_COPY[project.health]}
              </Badge>
              <span className="project-row__owner">
                {owner ? <Avatar name={owner.displayName} size="sm" /> : null}
                {owner?.displayName ?? "Без владельца"}
              </span>
              <span className="project-row__date">
                <CalendarDays size={14} />
                {formatShortDate(project.targetDate)}
              </span>
              <span className="project-progress">
                <span>
                  <i style={{ width: `${progress}%` }} />
                </span>
                <strong>{progress}%</strong>
              </span>
              <ArrowRight size={17} className="project-row__arrow" />
            </>
          );
          return (
            <article className="project-row" key={project.id} role="listitem">
              {project.archivedAt ? (
                <button
                  className="project-row__main"
                  type="button"
                  disabled
                  title="Архивный проект доступен только в реестре"
                >
                  {mainContent}
                </button>
              ) : (
                <a
                  className="project-row__main"
                  href={projectRoutePath(project.key)}
                  title={`Открыть проект «${project.name}»`}
                  onClick={(event) => {
                    if (!shouldHandleClientNavigation(event)) return;
                    event.preventDefault();
                    onOpen(project.id);
                  }}
                >
                  {mainContent}
                </a>
              )}
              {canManage && !project.archivedAt ? (
                <div className="project-row__actions">
                  <IconButton label={`Изменить «${project.name}»`} size="sm" onClick={() => onEdit(project.id)}>
                    <Pencil size={14} />
                  </IconButton>
                  <IconButton label={`Архивировать «${project.name}»`} size="sm" onClick={() => onArchive(project.id)}>
                    <Archive size={14} />
                  </IconButton>
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
    </div>
  );
}
