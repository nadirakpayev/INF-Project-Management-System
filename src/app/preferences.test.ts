import { describe, expect, it } from "vitest";

import {
  APP_PREFERENCES_STORAGE_KEY,
  APP_PREFERENCES_VERSION,
  DEFAULT_TASK_PANEL_WIDTH,
  DEFAULT_APP_PREFERENCES,
  TASK_PANEL_WIDTH_MAX,
  TASK_PANEL_WIDTH_MIN,
  loadAppPreferences,
  saveAppPreferences,
  type AppPreferences,
  type PreferencesStorage,
} from "./preferences";

class MemoryStorage implements PreferencesStorage {
  private readonly values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

class ThrowingStorage implements PreferencesStorage {
  getItem(): string | null {
    throw new Error("Storage is unavailable");
  }

  setItem(): void {
    throw new Error("Storage is unavailable");
  }
}

const preferences: AppPreferences = {
  section: "PROJECT",
  projectTab: "TIMELINE",
  taskViewMode: "DIALOG",
  taskPanelWidth: 612,
  selectedProjectId: "project-42",
  selectedWorkItemId: "work-item-7",
  filters: {
    assigneeId: "user-3",
    planningBucket: "ACTIVE",
    preset: "MINE",
    priority: "HIGH",
    statusId: "status-progress",
    typeId: "type-task",
  },
};

describe("app preferences", () => {
  it("returns defaults when preferences have not been saved", () => {
    const loaded = loadAppPreferences(new MemoryStorage());

    expect(loaded).toEqual(DEFAULT_APP_PREFERENCES);
    expect(loaded).not.toBe(DEFAULT_APP_PREFERENCES);
    expect(loaded.filters).not.toBe(DEFAULT_APP_PREFERENCES.filters);
  });

  it("saves a versioned payload and restores the complete UI context", () => {
    const storage = new MemoryStorage();

    expect(saveAppPreferences(preferences, storage)).toBe(true);
    expect(loadAppPreferences(storage)).toEqual(preferences);
    expect(
      JSON.parse(storage.getItem(APP_PREFERENCES_STORAGE_KEY) ?? "null"),
    ).toEqual({
      version: APP_PREFERENCES_VERSION,
      preferences,
    });
  });

  it("migrates a valid v1 payload without losing its UI context", () => {
    const storage = new MemoryStorage();
    const v1 = {
      section: preferences.section,
      projectTab: preferences.projectTab,
      selectedProjectId: preferences.selectedProjectId,
      selectedWorkItemId: preferences.selectedWorkItemId,
      filters: preferences.filters,
    };

    storage.setItem(
      APP_PREFERENCES_STORAGE_KEY,
      JSON.stringify({ version: 1, preferences: v1 }),
    );

    expect(loadAppPreferences(storage)).toEqual({
      ...v1,
      taskViewMode: "PANEL",
      taskPanelWidth: DEFAULT_TASK_PANEL_WIDTH,
    });
  });

  it("rejects a structurally invalid v1 payload instead of partially migrating it", () => {
    const storage = new MemoryStorage();
    storage.setItem(
      APP_PREFERENCES_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        preferences: {
          section: "PROJECT",
          projectTab: "BOARD",
          selectedProjectId: "project-42",
          filters: { preset: "ALL" },
        },
      }),
    );

    expect(loadAppPreferences(storage)).toEqual(DEFAULT_APP_PREFERENCES);
  });

  it.each([
    [120, TASK_PANEL_WIDTH_MIN],
    [9999, TASK_PANEL_WIDTH_MAX],
    [519.6, 520],
  ])("clamps a persisted panel width of %s to %s", (taskPanelWidth, expected) => {
    const storage = new MemoryStorage();
    storage.setItem(
      APP_PREFERENCES_STORAGE_KEY,
      JSON.stringify({
        version: APP_PREFERENCES_VERSION,
        preferences: { ...preferences, taskPanelWidth },
      }),
    );

    expect(loadAppPreferences(storage).taskPanelWidth).toBe(expected);
  });

  it("persists a normalized panel width", () => {
    const storage = new MemoryStorage();

    expect(
      saveAppPreferences(
        { ...preferences, taskPanelWidth: TASK_PANEL_WIDTH_MAX + 100 },
        storage,
      ),
    ).toBe(true);
    expect(
      JSON.parse(storage.getItem(APP_PREFERENCES_STORAGE_KEY) ?? "null")
        .preferences.taskPanelWidth,
    ).toBe(TASK_PANEL_WIDTH_MAX);
  });

  it("сохраняет общий раздел ресурсов как самостоятельный контекст", () => {
    const storage = new MemoryStorage();
    const resourcePreferences: AppPreferences = {
      ...preferences,
      section: "RESOURCES",
      selectedWorkItemId: undefined,
    };

    expect(saveAppPreferences(resourcePreferences, storage)).toBe(true);
    expect(loadAppPreferences(storage).section).toBe("RESOURCES");
  });

  it("сохраняет финансовый раздел и вкладку бюджета проекта", () => {
    const storage = new MemoryStorage();
    const financialPreferences: AppPreferences = {
      ...preferences,
      section: "FINANCIALS",
      projectTab: "BUDGET",
      selectedWorkItemId: undefined,
    };

    expect(saveAppPreferences(financialPreferences, storage)).toBe(true);
    expect(loadAppPreferences(storage)).toMatchObject({
      section: "FINANCIALS",
      projectTab: "BUDGET",
    });
  });

  it.each([
    ["malformed JSON", "{not-json"],
    [
      "unsupported version",
      JSON.stringify({ version: 99, preferences }),
    ],
    [
      "unknown section",
      JSON.stringify({
        version: APP_PREFERENCES_VERSION,
        preferences: { ...preferences, section: "UNKNOWN" },
      }),
    ],
    [
      "incomplete filters",
      JSON.stringify({
        version: APP_PREFERENCES_VERSION,
        preferences: { ...preferences, filters: { preset: "ALL" } },
      }),
    ],
    [
      "invalid filter value",
      JSON.stringify({
        version: APP_PREFERENCES_VERSION,
        preferences: {
          ...preferences,
          filters: { ...preferences.filters, priority: "CRITICAL" },
        },
      }),
    ],
    [
      "invalid selected id",
      JSON.stringify({
        version: APP_PREFERENCES_VERSION,
        preferences: { ...preferences, selectedProjectId: "" },
      }),
    ],
    [
      "invalid task view mode",
      JSON.stringify({
        version: APP_PREFERENCES_VERSION,
        preferences: { ...preferences, taskViewMode: "FULL_PAGE" },
      }),
    ],
    [
      "invalid task panel width",
      JSON.stringify({
        version: APP_PREFERENCES_VERSION,
        preferences: { ...preferences, taskPanelWidth: "wide" },
      }),
    ],
  ])("falls back to defaults for %s", (_caseName, raw) => {
    const storage = new MemoryStorage();
    storage.setItem(APP_PREFERENCES_STORAGE_KEY, raw);

    expect(() => loadAppPreferences(storage)).not.toThrow();
    expect(loadAppPreferences(storage)).toEqual(DEFAULT_APP_PREFERENCES);
  });

  it("does not throw when storage access fails", () => {
    const storage = new ThrowingStorage();

    expect(() => loadAppPreferences(storage)).not.toThrow();
    expect(loadAppPreferences(storage)).toEqual(DEFAULT_APP_PREFERENCES);
    expect(() => saveAppPreferences(preferences, storage)).not.toThrow();
    expect(saveAppPreferences(preferences, storage)).toBe(false);
  });

  it("refuses to persist runtime-invalid preferences", () => {
    const storage = new MemoryStorage();
    const invalid = {
      ...preferences,
      projectTab: "CALENDAR",
    } as unknown as AppPreferences;

    expect(saveAppPreferences(invalid, storage)).toBe(false);
    expect(storage.getItem(APP_PREFERENCES_STORAGE_KEY)).toBeNull();
  });
});
