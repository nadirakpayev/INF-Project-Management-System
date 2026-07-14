import Menu from "lucide-react/dist/esm/icons/menu.mjs";
import Plus from "lucide-react/dist/esm/icons/plus.mjs";
import Search from "lucide-react/dist/esm/icons/search.mjs";
import { useEffect, useRef } from "react";
import type { MouseEvent, RefObject } from "react";

import {
  projectRoutePath,
  shouldHandleClientNavigation,
} from "../../app/routes";
import { Button } from "../../components/ui/Button";
import { IconButton } from "../../components/ui/IconButton";
import { StatusDot } from "../../components/ui/Badge";
import type { ProjectTab } from "../../app/preferences";
import type { Project, ProjectHealth } from "../../domain/types";

export type { ProjectTab } from "../../app/preferences";

const HEALTH_COPY: Record<
  ProjectHealth,
  { label: string; tone: "success" | "warning" | "danger" | "neutral" }
> = {
  ON_TRACK: { label: "По плану", tone: "success" },
  AT_RISK: { label: "Есть риск", tone: "warning" },
  OFF_TRACK: { label: "Вне плана", tone: "danger" },
  PAUSED: { label: "На паузе", tone: "neutral" },
  DONE: { label: "Завершено", tone: "success" },
};

interface ProjectHeaderProps {
  canCreate: boolean;
  onCreate: () => void;
  onOpenSidebar: () => void;
  onSearchChange: (value: string) => void;
  onSearchFocus?: () => void;
  onTabChange: (tab: ProjectTab) => void;
  project: Project;
  search: string;
  searchInputRef?: RefObject<HTMLInputElement | null>;
  tab: ProjectTab;
}

export function ProjectHeader({
  canCreate,
  onCreate,
  onOpenSidebar,
  onSearchChange,
  onSearchFocus,
  onTabChange,
  project,
  search,
  searchInputRef,
  tab,
}: ProjectHeaderProps) {
  const health = HEALTH_COPY[project.health];
  const activeTabRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    const activeTab = activeTabRef.current;
    if (!activeTab || typeof activeTab.scrollIntoView !== "function") return;

    const pageLeft = window.scrollX;
    const pageTop = window.scrollY;
    activeTab.scrollIntoView({
      behavior: "auto",
      block: "nearest",
      inline: "nearest",
    });

    if (window.scrollX !== pageLeft || window.scrollY !== pageTop) {
      window.scrollTo({
        behavior: "auto",
        left: pageLeft,
        top: pageTop,
      });
    }
  }, [project.id, tab]);

  return (
    <div className="project-header-shell">
      <header className="project-header">
        <IconButton
          className="project-header__menu"
          label="Открыть меню"
          onClick={onOpenSidebar}
        >
          <Menu size={20} />
        </IconButton>

        <div className="project-header__identity">
          <h1>{project.name}</h1>
          <span className="project-health">
            <StatusDot tone={health.tone} size="sm" />
            {health.label}
          </span>
        </div>

        <label className="global-search">
          <span className="sr-only">Поиск проектов и задач</span>
          <Search size={17} strokeWidth={1.8} aria-hidden="true" />
          <input
            ref={searchInputRef}
            name="project-search"
            type="search"
            value={search}
            placeholder="Поиск проектов и задач…"
            onChange={(event) => onSearchChange(event.target.value)}
            onFocus={onSearchFocus}
          />
          <kbd>/</kbd>
        </label>

        <Button variant="primary" onClick={onCreate} disabled={!canCreate}>
          <Plus size={16} strokeWidth={2} aria-hidden="true" />
          Создать
        </Button>
      </header>

      <nav className="project-tabs" aria-label="Представления проекта">
        {(
          [
            ["BACKLOG", "Бэклог"],
            ["BOARD", "Доска"],
            ["LIST", "Список"],
            ["TIMELINE", "План"],
            ["WORKLOAD", "Ресурсы"],
            ["BUDGET", "Бюджет"],
            ["DECISIONS", "Решения"],
            ["OVERVIEW", "Обзор"],
          ] as const
        ).map(([value, label]) => (
          <a
            key={value}
            ref={value === tab ? activeTabRef : undefined}
            href={projectRoutePath(project.key, value)}
            aria-current={tab === value ? "page" : undefined}
            data-active={tab === value}
            onClick={(event: MouseEvent<HTMLAnchorElement>) => {
              if (!shouldHandleClientNavigation(event)) return;
              event.preventDefault();
              onTabChange(value);
            }}
          >
            {label}
          </a>
        ))}
      </nav>
    </div>
  );
}
