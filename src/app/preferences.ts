import type { WorkItemFilters } from "../features/work-items/work-item-filters";
import { EMPTY_FILTERS } from "../features/work-items/work-item-filters";

export const APP_PREFERENCES_STORAGE_KEY = "inf-project:ui-preferences";
export const APP_PREFERENCES_VERSION = 2 as const;
const LEGACY_APP_PREFERENCES_VERSION = 1 as const;

export const TASK_VIEW_MODES = ["PANEL", "DIALOG"] as const;
export const TASK_PANEL_WIDTH_MIN = 420;
export const TASK_PANEL_WIDTH_MAX = 720;
export const DEFAULT_TASK_PANEL_WIDTH = 520;

export const APP_SECTIONS = [
  "DASHBOARD",
  "MY_WORK",
  "INBOX",
  "PROJECTS",
  "RESOURCES",
  "FINANCIALS",
  "ALL_TASKS",
  "SETTINGS",
  "PROJECT",
] as const;

export const PROJECT_TABS = [
  "BACKLOG",
  "BOARD",
  "LIST",
  "TIMELINE",
  "WORKLOAD",
  "BUDGET",
  "DECISIONS",
  "OVERVIEW",
] as const;

export type AppSection = (typeof APP_SECTIONS)[number];
export type ProjectTab = (typeof PROJECT_TABS)[number];
export type TaskViewMode = (typeof TASK_VIEW_MODES)[number];

interface AppPreferencesV1 {
  section: AppSection;
  projectTab: ProjectTab;
  selectedProjectId?: string;
  selectedWorkItemId?: string;
  filters: WorkItemFilters;
}

export interface AppPreferences extends AppPreferencesV1 {
  taskViewMode: TaskViewMode;
  taskPanelWidth: number;
}

export interface PreferencesStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

interface PersistedPreferencesV1 {
  version: typeof LEGACY_APP_PREFERENCES_VERSION;
  preferences: AppPreferencesV1;
}

interface PersistedPreferencesV2 {
  version: typeof APP_PREFERENCES_VERSION;
  preferences: AppPreferences;
}

export const DEFAULT_APP_PREFERENCES: AppPreferences = {
  section: "DASHBOARD",
  projectTab: "BOARD",
  taskViewMode: "PANEL",
  taskPanelWidth: DEFAULT_TASK_PANEL_WIDTH,
  filters: { ...EMPTY_FILTERS },
};

const PLANNING_BUCKETS = ["ALL", "BACKLOG", "ACTIVE"] as const;
const FILTER_PRESETS = ["ALL", "MINE", "HIGH", "OVERDUE"] as const;
const PRIORITIES = [
  "ALL",
  "NO_PRIORITY",
  "LOW",
  "MEDIUM",
  "HIGH",
  "URGENT",
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isOneOf<const T extends readonly string[]>(
  value: unknown,
  allowed: T,
): value is T[number] {
  return typeof value === "string" && allowed.includes(value);
}

function isEntityId(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isOptionalEntityId(value: unknown): value is string | undefined {
  return value === undefined || isEntityId(value);
}

function isWorkItemFilters(value: unknown): value is WorkItemFilters {
  if (!isRecord(value)) return false;

  return (
    isEntityId(value.assigneeId) &&
    isOneOf(value.planningBucket, PLANNING_BUCKETS) &&
    isOneOf(value.preset, FILTER_PRESETS) &&
    isOneOf(value.priority, PRIORITIES) &&
    isEntityId(value.statusId) &&
    isEntityId(value.typeId)
  );
}

function isAppPreferencesV1(value: unknown): value is AppPreferencesV1 {
  if (!isRecord(value)) return false;

  return (
    isOneOf(value.section, APP_SECTIONS) &&
    isOneOf(value.projectTab, PROJECT_TABS) &&
    isOptionalEntityId(value.selectedProjectId) &&
    isOptionalEntityId(value.selectedWorkItemId) &&
    isWorkItemFilters(value.filters)
  );
}

function isAppPreferences(value: unknown): value is AppPreferences {
  return (
    isAppPreferencesV1(value) &&
    isRecord(value) &&
    isOneOf(value.taskViewMode, TASK_VIEW_MODES) &&
    typeof value.taskPanelWidth === "number" &&
    Number.isFinite(value.taskPanelWidth)
  );
}

export function clampTaskPanelWidth(width: number): number {
  return Math.min(
    TASK_PANEL_WIDTH_MAX,
    Math.max(TASK_PANEL_WIDTH_MIN, Math.round(width)),
  );
}

function clonePreferences(preferences: AppPreferences): AppPreferences {
  return {
    section: preferences.section,
    projectTab: preferences.projectTab,
    taskViewMode: preferences.taskViewMode,
    taskPanelWidth: clampTaskPanelWidth(preferences.taskPanelWidth),
    ...(preferences.selectedProjectId === undefined
      ? {}
      : { selectedProjectId: preferences.selectedProjectId }),
    ...(preferences.selectedWorkItemId === undefined
      ? {}
      : { selectedWorkItemId: preferences.selectedWorkItemId }),
    filters: { ...preferences.filters },
  };
}

function migratePreferencesV1(preferences: AppPreferencesV1): AppPreferences {
  return clonePreferences({
    ...preferences,
    taskViewMode: DEFAULT_APP_PREFERENCES.taskViewMode,
    taskPanelWidth: DEFAULT_APP_PREFERENCES.taskPanelWidth,
  });
}

function getDefaultPreferences(): AppPreferences {
  return clonePreferences(DEFAULT_APP_PREFERENCES);
}

function resolveStorage(storage?: PreferencesStorage): PreferencesStorage | undefined {
  if (storage) return storage;

  try {
    return (globalThis as { localStorage?: PreferencesStorage }).localStorage;
  } catch {
    return undefined;
  }
}

export function loadAppPreferences(storage?: PreferencesStorage): AppPreferences {
  try {
    const raw = resolveStorage(storage)?.getItem(APP_PREFERENCES_STORAGE_KEY);
    if (raw === null || raw === undefined) return getDefaultPreferences();

    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return getDefaultPreferences();

    if (
      parsed.version === APP_PREFERENCES_VERSION &&
      isAppPreferences(parsed.preferences)
    ) {
      return clonePreferences(parsed.preferences);
    }

    if (
      parsed.version === LEGACY_APP_PREFERENCES_VERSION &&
      isAppPreferencesV1(parsed.preferences)
    ) {
      const payload: PersistedPreferencesV1 = {
        version: LEGACY_APP_PREFERENCES_VERSION,
        preferences: parsed.preferences,
      };
      return migratePreferencesV1(payload.preferences);
    }

    return getDefaultPreferences();
  } catch {
    return getDefaultPreferences();
  }
}

export function saveAppPreferences(
  preferences: AppPreferences,
  storage?: PreferencesStorage,
): boolean {
  try {
    if (!isAppPreferences(preferences)) return false;

    const target = resolveStorage(storage);
    if (!target) return false;

    const payload: PersistedPreferencesV2 = {
      version: APP_PREFERENCES_VERSION,
      preferences: clonePreferences(preferences),
    };
    target.setItem(APP_PREFERENCES_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}
