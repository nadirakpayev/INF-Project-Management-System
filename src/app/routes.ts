import type {
  AppSection,
  ProjectTab,
  TaskViewMode,
} from "./preferences";

export interface AppRoute {
  section: AppSection;
  projectKey?: string;
  projectTab?: ProjectTab;
  search?: string;
  taskViewMode?: TaskViewMode;
  workItemKey?: string;
}

const SECTION_PATHS: Record<Exclude<AppSection, "PROJECT">, string> = {
  ALL_TASKS: "/tasks",
  DASHBOARD: "/overview",
  INBOX: "/inbox",
  MY_WORK: "/my-work",
  PROJECTS: "/projects",
  RESOURCES: "/resources",
  FINANCIALS: "/financials",
  SETTINGS: "/settings",
};

const PROJECT_TAB_PATHS: Record<ProjectTab, string> = {
  BACKLOG: "backlog",
  BOARD: "board",
  LIST: "list",
  TIMELINE: "timeline",
  WORKLOAD: "resources",
  BUDGET: "budget",
  DECISIONS: "decisions",
  OVERVIEW: "overview",
};

const PROJECT_TAB_BY_PATH = Object.fromEntries(
  Object.entries(PROJECT_TAB_PATHS).map(([tab, path]) => [path, tab]),
) as Record<string, ProjectTab>;

function safeDecode(value: string): string | undefined {
  try {
    const decoded = decodeURIComponent(value).trim();
    return decoded || undefined;
  } catch {
    return undefined;
  }
}

export function sectionRoutePath(
  section: Exclude<AppSection, "PROJECT">,
): string {
  return SECTION_PATHS[section];
}

export function projectRoutePath(
  projectKey: string,
  tab: ProjectTab = "BOARD",
): string {
  return `/projects/${encodeURIComponent(projectKey)}/${PROJECT_TAB_PATHS[tab]}`;
}

export function workItemRoutePath(
  workItemKey: string,
  mode?: TaskViewMode,
): string {
  const base = `/browse/${encodeURIComponent(workItemKey)}`;
  return mode ? `${base}?view=${mode.toLocaleLowerCase()}` : base;
}

export function parseAppRoute(
  pathname: string,
  search = "",
): AppRoute {
  const preservedSearch = search
    ? search.startsWith("?")
      ? search
      : `?${search}`
    : undefined;
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length === 0 || parts[0] === "overview") {
    return {
      section: "DASHBOARD",
      ...(preservedSearch ? { search: preservedSearch } : {}),
    };
  }
  if (parts.length === 1) {
    const section = Object.entries(SECTION_PATHS).find(
      ([, path]) => path === `/${parts[0]}`,
    )?.[0] as Exclude<AppSection, "PROJECT"> | undefined;
    if (section) {
      return {
        section,
        ...(preservedSearch ? { search: preservedSearch } : {}),
      };
    }
  }
  if (parts[0] === "projects" && parts.length >= 2) {
    const projectKey = safeDecode(parts[1]!);
    const projectTab = PROJECT_TAB_BY_PATH[parts[2] ?? "board"] ?? "BOARD";
    if (projectKey) {
      return {
        section: "PROJECT",
        projectKey,
        projectTab,
        ...(preservedSearch ? { search: preservedSearch } : {}),
      };
    }
  }
  if (parts[0] === "browse" && parts.length === 2) {
    const workItemKey = safeDecode(parts[1]!);
    const requestedMode = new URLSearchParams(search).get("view")?.toUpperCase();
    const taskViewMode =
      requestedMode === "PANEL" || requestedMode === "DIALOG"
        ? requestedMode
        : undefined;
    if (workItemKey) {
      return {
        section: "PROJECT",
        workItemKey,
        ...(taskViewMode ? { taskViewMode } : {}),
      };
    }
  }
  return { section: "DASHBOARD" };
}

export function shouldHandleClientNavigation(event: {
  altKey: boolean;
  button: number;
  ctrlKey: boolean;
  defaultPrevented: boolean;
  metaKey: boolean;
  shiftKey: boolean;
}): boolean {
  return (
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}
