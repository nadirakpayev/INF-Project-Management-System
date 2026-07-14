import Bell from "lucide-react/dist/esm/icons/bell.mjs";
import BadgeDollarSign from "lucide-react/dist/esm/icons/badge-dollar-sign.mjs";
import Folder from "lucide-react/dist/esm/icons/folder.mjs";
import FolderKanban from "lucide-react/dist/esm/icons/folder-kanban.mjs";
import ListTodo from "lucide-react/dist/esm/icons/list-todo.mjs";
import LayoutDashboard from "lucide-react/dist/esm/icons/layout-dashboard.mjs";
import Menu from "lucide-react/dist/esm/icons/menu.mjs";
import RotateCcw from "lucide-react/dist/esm/icons/rotate-ccw.mjs";
import Search from "lucide-react/dist/esm/icons/search.mjs";
import Settings from "lucide-react/dist/esm/icons/settings.mjs";
import SquareCheckBig from "lucide-react/dist/esm/icons/square-check-big.mjs";
import UsersRound from "lucide-react/dist/esm/icons/users-round.mjs";
import type { MouseEvent } from "react";

import {
  projectRoutePath,
  sectionRoutePath,
  shouldHandleClientNavigation,
} from "../../app/routes";
import { Avatar } from "../../components/ui/Avatar";
import { IconButton } from "../../components/ui/IconButton";
import { VisualSelect } from "../../components/ui/VisualSelect";
import type { AppSection } from "../../app/preferences";
import type {
  EntityId,
  Project,
  User,
  WorkspaceRole,
} from "../../domain/types";

export type { AppSection } from "../../app/preferences";

function handleRouteClick(
  event: MouseEvent<HTMLAnchorElement>,
  navigate: () => void,
) {
  if (!shouldHandleClientNavigation(event)) return;
  event.preventDefault();
  navigate();
}

interface AppSidebarProps {
  currentRole: WorkspaceRole;
  currentUser: User;
  interactionLocked?: boolean;
  onNavigate: (section: AppSection) => void;
  onOpenDataManagement: () => void;
  onReset: () => void;
  onSelectProject: (projectId: EntityId) => void;
  onSwitchUser: (userId: EntityId) => void;
  projects: Project[];
  section: AppSection;
  selectedProjectId: EntityId;
  unreadCount?: number;
  users: Array<{ role: WorkspaceRole; user: User }>;
}

function roleLabel(role: WorkspaceRole): string {
  const labels: Record<WorkspaceRole, string> = {
    ADMIN: "Администратор",
    MANAGER: "Руководитель",
    MEMBER: "Участник",
    VIEWER: "Наблюдатель",
  };
  return labels[role];
}

export function AppSidebar({
  currentUser,
  interactionLocked = false,
  onNavigate,
  onReset,
  onSelectProject,
  onSwitchUser,
  projects,
  section,
  selectedProjectId,
  unreadCount = 0,
  users,
}: AppSidebarProps) {
  return (
    <aside
      className="app-sidebar"
      aria-label="Основная навигация"
      aria-hidden={interactionLocked || undefined}
      inert={interactionLocked}
    >
      <a
        className="brand"
        href={sectionRoutePath("DASHBOARD")}
        onClick={(event) =>
          handleRouteClick(event, () => onNavigate("DASHBOARD"))
        }
        aria-label="Открыть обзор портфеля"
      >
        <span className="brand__mark" aria-hidden="true">
          i
        </span>
        <span>Inf Project</span>
      </a>

      <nav className="sidebar-nav" aria-label="Разделы">
        <a
          className="sidebar-nav__item"
          data-active={section === "DASHBOARD"}
          aria-current={section === "DASHBOARD" ? "page" : undefined}
          href={sectionRoutePath("DASHBOARD")}
          onClick={(event) =>
            handleRouteClick(event, () => onNavigate("DASHBOARD"))
          }
        >
          <LayoutDashboard size={18} strokeWidth={1.8} />
          <span>Обзор</span>
        </a>
        <a
          className="sidebar-nav__item"
          data-active={section === "MY_WORK"}
          aria-current={section === "MY_WORK" ? "page" : undefined}
          href={sectionRoutePath("MY_WORK")}
          onClick={(event) =>
            handleRouteClick(event, () => onNavigate("MY_WORK"))
          }
        >
          <SquareCheckBig size={18} strokeWidth={1.8} />
          <span>Моя работа</span>
        </a>
        <a
          className="sidebar-nav__item"
          data-active={section === "INBOX"}
          aria-current={section === "INBOX" ? "page" : undefined}
          href={sectionRoutePath("INBOX")}
          onClick={(event) =>
            handleRouteClick(event, () => onNavigate("INBOX"))
          }
        >
          <Bell size={18} strokeWidth={1.8} />
          <span className="sidebar-nav__label">
            <span>Входящие</span>
            {unreadCount > 0 ? (
              <span
                className="navigation-unread-badge"
                aria-label={`${unreadCount} непрочитанных уведомлений`}
              >
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            ) : null}
          </span>
        </a>
        <a
          className="sidebar-nav__item"
          data-active={section === "PROJECTS"}
          aria-current={section === "PROJECTS" ? "page" : undefined}
          href={sectionRoutePath("PROJECTS")}
          onClick={(event) =>
            handleRouteClick(event, () => onNavigate("PROJECTS"))
          }
        >
          <Folder size={18} strokeWidth={1.8} />
          <span>Проекты</span>
        </a>
        <a
          className="sidebar-nav__item"
          data-active={section === "RESOURCES"}
          aria-current={section === "RESOURCES" ? "page" : undefined}
          href={sectionRoutePath("RESOURCES")}
          onClick={(event) =>
            handleRouteClick(event, () => onNavigate("RESOURCES"))
          }
        >
          <UsersRound size={18} strokeWidth={1.8} />
          <span>Ресурсы</span>
        </a>
        <a
          className="sidebar-nav__item"
          data-active={section === "FINANCIALS"}
          aria-current={section === "FINANCIALS" ? "page" : undefined}
          href={sectionRoutePath("FINANCIALS")}
          onClick={(event) =>
            handleRouteClick(event, () => onNavigate("FINANCIALS"))
          }
        >
          <BadgeDollarSign size={18} strokeWidth={1.8} />
          <span>Финансы</span>
        </a>
        <a
          className="sidebar-nav__item"
          data-active={section === "ALL_TASKS"}
          aria-current={section === "ALL_TASKS" ? "page" : undefined}
          href={sectionRoutePath("ALL_TASKS")}
          onClick={(event) =>
            handleRouteClick(event, () => onNavigate("ALL_TASKS"))
          }
        >
          <ListTodo size={18} strokeWidth={1.8} />
          <span>Все задачи</span>
        </a>
        <a
          className="sidebar-nav__item"
          data-active={section === "SETTINGS"}
          aria-current={section === "SETTINGS" ? "page" : undefined}
          href={sectionRoutePath("SETTINGS")}
          onClick={(event) =>
            handleRouteClick(event, () => onNavigate("SETTINGS"))
          }
        >
          <Settings size={18} strokeWidth={1.8} />
          <span>Настройки</span>
        </a>
      </nav>

      <div className="sidebar-projects">
        <div className="sidebar-section-title">
          <span>Проекты</span>
          <FolderKanban size={15} strokeWidth={1.8} aria-hidden="true" />
        </div>
        <div className="sidebar-projects__list">
          {projects.map((project) => (
            <a
              className="sidebar-project"
              data-active={
                section === "PROJECT" && project.id === selectedProjectId
              }
              aria-current={
                section === "PROJECT" && project.id === selectedProjectId
                  ? "page"
                  : undefined
              }
              key={project.id}
              href={projectRoutePath(project.key)}
              onClick={(event) =>
                handleRouteClick(event, () => onSelectProject(project.id))
              }
            >
              <span
                className="sidebar-project__dot"
                style={{ backgroundColor: project.color ?? "var(--accent)" }}
                aria-hidden="true"
              />
              <span className="sidebar-project__name">{project.name}</span>
            </a>
          ))}
        </div>
      </div>

      <div className="sidebar-footer">
        <VisualSelect
          ariaLabel="Переключить демо-пользователя"
          className="demo-user-switcher"
          menuLabel="Демо-пользователи"
          onChange={onSwitchUser}
          options={users.map(({ role, user }) => ({
            description: `${roleLabel(role)} · демо`,
            icon: <Avatar name={user.displayName} size="sm" />,
            keywords: [user.email, roleLabel(role)],
            label: user.displayName,
            value: user.id,
          }))}
          searchable={users.length > 5}
          value={currentUser.id}
          variant="identity"
        />

        <div className="sidebar-footer__actions">
          <IconButton label="Сбросить демо-данные" size="sm" onClick={onReset}>
            <RotateCcw size={17} />
          </IconButton>
          <a
            aria-label="Открыть настройки"
            className="ui-icon-button ui-icon-button--ghost ui-icon-button--sm"
            href={sectionRoutePath("SETTINGS")}
            title="Открыть настройки"
            onClick={(event) =>
              handleRouteClick(event, () => onNavigate("SETTINGS"))
            }
          >
            <Settings size={17} />
          </a>
        </div>
      </div>
    </aside>
  );
}

interface MobileTopBarProps {
  canCreate: boolean;
  onCreate: () => void;
  onOpenMenu: () => void;
  onSearch: () => void;
  projectName: string;
}

export function MobileTopBar({
  canCreate,
  onCreate,
  onOpenMenu,
  onSearch,
  projectName,
}: MobileTopBarProps) {
  return (
    <header className="mobile-topbar">
      <IconButton label="Открыть меню" onClick={onOpenMenu}>
        <Menu size={22} />
      </IconButton>
      <div className="mobile-topbar__project">
        <FolderKanban size={20} strokeWidth={1.8} />
        <span>{projectName}</span>
      </div>
      <IconButton label="Открыть поиск" onClick={onSearch}>
        <Search size={21} />
      </IconButton>
      <IconButton
        label={canCreate ? "Создать задачу" : "Создание недоступно для этой роли"}
        variant="accent"
        disabled={!canCreate}
        onClick={onCreate}
      >
        <span className="mobile-plus" aria-hidden="true">
          +
        </span>
      </IconButton>
    </header>
  );
}

interface MobileBottomNavProps {
  onNavigate: (section: AppSection) => void;
  section: AppSection;
  unreadCount?: number;
}

export function MobileBottomNav({
  onNavigate,
  section,
  unreadCount = 0,
}: MobileBottomNavProps) {
  return (
    <nav className="mobile-bottom-nav" aria-label="Мобильная навигация">
      <a
        href={sectionRoutePath("DASHBOARD")}
        data-active={section === "DASHBOARD"}
        aria-current={section === "DASHBOARD" ? "page" : undefined}
        onClick={(event) =>
          handleRouteClick(event, () => onNavigate("DASHBOARD"))
        }
      >
        <LayoutDashboard size={21} />
        <span>Обзор</span>
      </a>
      <a
        href={sectionRoutePath("MY_WORK")}
        data-active={section === "MY_WORK"}
        aria-current={section === "MY_WORK" ? "page" : undefined}
        onClick={(event) =>
          handleRouteClick(event, () => onNavigate("MY_WORK"))
        }
      >
        <SquareCheckBig size={21} />
        <span>Моя работа</span>
      </a>
      <a
        href={sectionRoutePath("PROJECTS")}
        data-active={section === "PROJECT" || section === "PROJECTS"}
        aria-current={
          section === "PROJECT" || section === "PROJECTS" ? "page" : undefined
        }
        onClick={(event) =>
          handleRouteClick(event, () => onNavigate("PROJECTS"))
        }
      >
        <FolderKanban size={21} />
        <span>Проекты</span>
      </a>
      <a
        href={sectionRoutePath("INBOX")}
        data-active={section === "INBOX"}
        aria-current={section === "INBOX" ? "page" : undefined}
        onClick={(event) =>
          handleRouteClick(event, () => onNavigate("INBOX"))
        }
      >
        <span className="mobile-nav-icon">
          <Bell size={21} />
          {unreadCount > 0 ? (
            <span
              className="navigation-unread-badge navigation-unread-badge--mobile"
              aria-label={`${unreadCount} непрочитанных уведомлений`}
            >
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          ) : null}
        </span>
        <span>Входящие</span>
      </a>
      <a
        href={sectionRoutePath("ALL_TASKS")}
        data-active={section === "ALL_TASKS"}
        aria-current={section === "ALL_TASKS" ? "page" : undefined}
        onClick={(event) =>
          handleRouteClick(event, () => onNavigate("ALL_TASKS"))
        }
      >
        <ListTodo size={21} />
        <span>Все задачи</span>
      </a>
    </nav>
  );
}
