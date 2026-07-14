import { describe, expect, it } from "vitest";
import { createSeedState } from "./seed";
import {
  DEFAULT_STORAGE_KEY,
  LocalStorageDomainRepository,
  MemoryStorage,
} from "./local-storage-repository";
import type { StorageLike } from "./repository";

const fixedDate = new Date("2026-07-11T09:00:00.000Z");

class ThrowingStorage implements StorageLike {
  readonly length = 0;
  clear(): void {
    throw new Error("blocked");
  }
  getItem(): string | null {
    throw new Error("blocked");
  }
  key(): string | null {
    return null;
  }
  removeItem(): void {
    throw new Error("blocked");
  }
  setItem(): void {
    throw new Error("blocked");
  }
}

describe("LocalStorageDomainRepository", () => {
  it("мигрирует persisted domain v1 в v2 до integrity check и сохраняет результат", () => {
    const storage = new MemoryStorage();
    const current = createSeedState(fixedDate);
    const legacy = structuredClone(current) as unknown as {
      schemaVersion: number;
      users: Array<Record<string, unknown>>;
      workItems: Array<Record<string, unknown>>;
      worklogs?: unknown;
      activeTimers?: unknown;
      savedWorkItemViews?: unknown;
      savedViewFavorites?: unknown;
      resourceBookings?: unknown;
      resourceAbsences?: unknown;
      projects: Array<{ id: string; name: string }>;
      comments: Array<{ id: string; body: string }>;
    };
    legacy.schemaVersion = 1;
    delete legacy.worklogs;
    delete legacy.activeTimers;
    delete legacy.savedWorkItemViews;
    delete legacy.savedViewFavorites;
    delete legacy.resourceBookings;
    delete legacy.resourceAbsences;
    legacy.users.forEach((user) => delete user.capacityMinutesPerDay);
    legacy.workItems.forEach((item) => {
      delete item.startDate;
      delete item.originalEstimateMinutes;
      delete item.remainingEstimateMinutes;
    });
    const originalProject = structuredClone(legacy.projects[0]);
    const originalComment = structuredClone(legacy.comments[0]);
    storage.setItem(
      DEFAULT_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        savedAt: "2026-07-10T08:00:00.000Z",
        data: legacy,
      }),
    );

    const repository = new LocalStorageDomainRepository({
      storage,
      now: () => fixedDate,
    });
    const result = repository.load();

    expect(result.source).toBe("STORAGE");
    expect(result.state.schemaVersion).toBe(6);
    expect(result.state.worklogs).toEqual([]);
    expect(result.state.activeTimers).toEqual([]);
    expect(result.state.projects[0]).toMatchObject(originalProject);
    expect(result.state.comments[0]).toMatchObject(originalComment);
    const persisted = JSON.parse(storage.getItem(DEFAULT_STORAGE_KEY) ?? "{}") as {
      data?: {
        schemaVersion?: number;
        worklogs?: unknown[];
        activeTimers?: unknown[];
        savedWorkItemViews?: unknown[];
        savedViewFavorites?: unknown[];
        resourceBookings?: unknown[];
        resourceAbsences?: unknown[];
        workItemAttachments?: unknown[];
        workItemChecklists?: unknown[];
        workItemChecklistItems?: unknown[];
        workItemApprovalRequests?: unknown[];
        workItemApprovalResponses?: unknown[];
        projectDecisions?: unknown[];
      };
    };
    expect(persisted.data).toMatchObject({
      schemaVersion: 6,
      worklogs: [],
      activeTimers: [],
      savedWorkItemViews: [],
      savedViewFavorites: [],
      resourceAbsences: [],
      workItemAttachments: [],
      workItemChecklists: [],
      workItemChecklistItems: [],
      workItemApprovalRequests: [],
      workItemApprovalResponses: [],
      projectDecisions: [],
    });
  });

  it("при previewImport принимает raw domain v1 без изменения существующих данных", () => {
    const repository = new LocalStorageDomainRepository({
      storage: new MemoryStorage(),
      now: () => fixedDate,
    });
    const legacy = structuredClone(createSeedState(fixedDate)) as unknown as {
      schemaVersion: number;
      worklogs?: unknown;
      activeTimers?: unknown;
      savedWorkItemViews?: unknown;
      savedViewFavorites?: unknown;
      resourceBookings?: unknown;
      resourceAbsences?: unknown;
      projects: Array<{ name: string }>;
    };
    legacy.schemaVersion = 1;
    delete legacy.worklogs;
    delete legacy.activeTimers;
    delete legacy.savedWorkItemViews;
    delete legacy.savedViewFavorites;
    delete legacy.resourceBookings;
    delete legacy.resourceAbsences;
    legacy.projects[0].name = "Проект из v1";

    const preview = repository.previewImport(JSON.stringify(legacy));

    expect(preview.source).toBe("RAW_STATE");
    expect(preview.state.schemaVersion).toBe(6);
    expect(preview.state.projects[0].name).toBe("Проект из v1");
    expect(preview.state.worklogs).toEqual([]);
  });

  it("принимает raw domain v2 и применяет централизованную миграцию v2 → v3", () => {
    const repository = new LocalStorageDomainRepository({
      storage: new MemoryStorage(),
      now: () => fixedDate,
    });
    const legacy = structuredClone(createSeedState(fixedDate)) as unknown as Record<
      string,
      unknown
    >;
    legacy.schemaVersion = 2;
    delete legacy.savedWorkItemViews;
    delete legacy.savedViewFavorites;
    delete legacy.resourceBookings;
    delete legacy.resourceAbsences;

    const preview = repository.previewImport(JSON.stringify(legacy));

    expect(preview.state.schemaVersion).toBe(6);
    expect(preview.state.savedWorkItemViews).toEqual([]);
    expect(preview.state.savedViewFavorites).toEqual([]);
    expect(preview.state.resourceBookings.length).toBeGreaterThan(0);
    expect(preview.state.resourceAbsences).toEqual([]);
  });

  it("migrates a raw v3 import and persists the new resource collections", () => {
    const storage = new MemoryStorage();
    const repository = new LocalStorageDomainRepository({
      storage,
      now: () => fixedDate,
    });
    const legacy = structuredClone(createSeedState(fixedDate)) as unknown as Record<
      string,
      unknown
    >;
    legacy.schemaVersion = 3;
    delete legacy.resourceBookings;
    delete legacy.resourceAbsences;

    const preview = repository.previewImport(JSON.stringify(legacy));
    expect(preview.state.schemaVersion).toBe(6);
    expect(
      preview.state.resourceBookings.find(
        (booking) => booking.workItemId === "work-item-pm-3",
      )?.id,
    ).toBe("resource-booking-migrated-work-item-pm-3");
    expect(preview.state.resourceAbsences).toEqual([]);
    expect(preview.state.workItemAttachments).toEqual([]);
    expect(preview.state.projectDecisions).toEqual([]);

    repository.importState(JSON.stringify(legacy), createSeedState(fixedDate));
    const loaded = repository.load().state;
    expect(loaded.schemaVersion).toBe(6);
    expect(loaded.resourceBookings).toEqual(preview.state.resourceBookings);
    expect(loaded.resourceAbsences).toEqual([]);
  });

  it("accepts a raw v4 export and adds empty collaboration collections", () => {
    const repository = new LocalStorageDomainRepository({
      storage: new MemoryStorage(),
      now: () => fixedDate,
    });
    const legacy = structuredClone(createSeedState(fixedDate)) as unknown as Record<
      string,
      unknown
    >;
    legacy.schemaVersion = 4;
    delete legacy.workItemAttachments;
    delete legacy.workItemChecklists;
    delete legacy.workItemChecklistItems;
    delete legacy.workItemApprovalRequests;
    delete legacy.workItemApprovalResponses;
    delete legacy.projectDecisions;

    const preview = repository.previewImport(JSON.stringify(legacy));

    expect(preview.state.schemaVersion).toBe(6);
    expect(preview.state.workItemAttachments).toEqual([]);
    expect(preview.state.workItemChecklists).toEqual([]);
    expect(preview.state.workItemChecklistItems).toEqual([]);
    expect(preview.state.workItemApprovalRequests).toEqual([]);
    expect(preview.state.workItemApprovalResponses).toEqual([]);
    expect(preview.state.projectDecisions).toEqual([]);
  });

  it("accepts a raw v5 export and backfills v6 financial structure", () => {
    const repository = new LocalStorageDomainRepository({
      storage: new MemoryStorage(),
      now: () => fixedDate,
    });
    const legacy = structuredClone(createSeedState(fixedDate)) as unknown as Record<
      string,
      unknown
    >;
    legacy.schemaVersion = 5;
    delete legacy.clientCompanies;
    delete legacy.projectBudgets;
    delete legacy.budgetServices;
    for (const worklog of legacy.worklogs as Array<Record<string, unknown>>) {
      delete worklog.projectId;
    }

    const preview = repository.previewImport(JSON.stringify(legacy));

    expect(preview.state.schemaVersion).toBe(6);
    expect(preview.state.clientCompanies).toEqual([]);
    expect(preview.state.projectBudgets).toEqual([]);
    expect(preview.state.budgetServices).toEqual([]);
    expect(
      preview.state.worklogs.every((worklog) => {
        const item = preview.state.workItems.find(
          (candidate) => candidate.id === worklog.workItemId,
        );
        return worklog.projectId === item?.projectId;
      }),
    ).toBe(true);
  });

  it("создает seed один раз и затем загружает сохраненное состояние", () => {
    const storage = new MemoryStorage();
    const repository = new LocalStorageDomainRepository({
      storage,
      now: () => fixedDate,
    });
    const first = repository.load();
    expect(first.source).toBe("SEED");
    expect(storage.getItem(DEFAULT_STORAGE_KEY)).not.toBeNull();

    first.state.projects[0].name = "Измененное имя";
    expect(repository.save(first.state).persisted).toBe(true);
    const second = repository.load();
    expect(second.source).toBe("STORAGE");
    expect(second.state.projects[0].name).toBe("Измененное имя");
  });

  it("не отдает наружу ссылку на сохраненный объект", () => {
    const repository = new LocalStorageDomainRepository({
      storage: new MemoryStorage(),
      now: () => fixedDate,
    });
    const first = repository.load();
    first.state.projects[0].name = "Локальное изменение без save";
    const second = repository.load();
    expect(second.state.projects[0].name).not.toBe("Локальное изменение без save");
  });

  it("сохраняет поврежденный payload в backup и восстанавливает seed", () => {
    const storage = new MemoryStorage();
    storage.setItem(DEFAULT_STORAGE_KEY, "{not-valid-json");
    const repository = new LocalStorageDomainRepository({
      storage,
      now: () => fixedDate,
    });
    const result = repository.load();
    expect(result.source).toBe("RECOVERED");
    expect(result.warning).toMatch(/повреждены/i);
    expect(result.backupKey).toContain(":corrupt:");
    expect(storage.getItem(result.backupKey ?? "")).toBe("{not-valid-json");
    expect(result.recovery).toMatchObject({
      backupKey: result.backupKey,
      rawData: "{not-valid-json",
    });
    expect(result.state.projects.length).toBeGreaterThan(1);
  });

  it("безопасно отклоняет неподдерживаемую версию", () => {
    const storage = new MemoryStorage();
    storage.setItem(
      DEFAULT_STORAGE_KEY,
      JSON.stringify({ version: 99, data: createSeedState(fixedDate) }),
    );
    const repository = new LocalStorageDomainRepository({
      storage,
      now: () => fixedDate,
    });
    expect(repository.load().source).toBe("RECOVERED");
  });

  it("восстанавливает seed при семантически поврежденных связях", () => {
    const storage = new MemoryStorage();
    const state = createSeedState(fixedDate);
    state.workItems[0].reporterId = "missing-user";
    storage.setItem(
      DEFAULT_STORAGE_KEY,
      JSON.stringify({ version: 1, savedAt: fixedDate.toISOString(), data: state }),
    );
    const repository = new LocalStorageDomainRepository({
      storage,
      now: () => fixedDate,
    });
    const result = repository.load();
    expect(result.source).toBe("RECOVERED");
    expect(result.state.workItems[0].reporterId).not.toBe("missing-user");
  });

  it("переходит на memory fallback, если storage недоступен", () => {
    const repository = new LocalStorageDomainRepository({
      storage: new ThrowingStorage(),
      now: () => fixedDate,
    });
    const result = repository.load();
    expect(result.storageKind).toBe("MEMORY");
    expect(result.warning).toMatch(/LocalStorage недоступен/i);
  });

  it("не сохраняет состояние, которое не прошло проверку целостности", () => {
    const repository = new LocalStorageDomainRepository({
      storage: new MemoryStorage(),
      now: () => fixedDate,
    });
    const state = createSeedState(fixedDate);
    state.currentUserId = "missing-user";
    const result = repository.save(state);
    expect(result.persisted).toBe(false);
    expect(result.warning).toMatch(/не сохранено/i);
  });

  it("экспортирует состояние и показывает проверенное превью до импорта", () => {
    const repository = new LocalStorageDomainRepository({
      storage: new MemoryStorage(),
      now: () => fixedDate,
    });
    const state = createSeedState(fixedDate);

    const raw = repository.exportState(state);
    const preview = repository.previewImport(raw);

    expect(preview.source).toBe("ENVELOPE");
    expect(preview.savedAt).toBe(fixedDate.toISOString());
    expect(preview.summary).toEqual({
      projects: state.projects.length,
      workItems: state.workItems.length,
      comments: state.comments.length,
      activityEvents: state.activityEvents.length,
    });
    expect(preview.state).toEqual(state);
  });

  it("перед импортом сохраняет backup текущего состояния", () => {
    const storage = new MemoryStorage();
    const repository = new LocalStorageDomainRepository({
      storage,
      now: () => fixedDate,
    });
    const current = createSeedState(fixedDate);
    const imported = createSeedState(fixedDate);
    imported.projects[0].name = "Импортированный проект";

    const result = repository.importState(repository.exportState(imported), current);

    expect(storage.getItem(result.backupKey)).toContain(current.projects[0].name);
    expect(repository.load().state.projects[0].name).toBe("Импортированный проект");
  });

  it("отклоняет формально корректное состояние без проектов", () => {
    const repository = new LocalStorageDomainRepository({
      storage: new MemoryStorage(),
      now: () => fixedDate,
    });
    const state = createSeedState(fixedDate);
    state.projects = [];
    state.stages = [];
    state.workItems = [];
    state.comments = [];
    state.activityEvents = [];

    expect(() => repository.previewImport(JSON.stringify(state))).toThrow(
      /отсутствуют проекты/i,
    );
  });
});
