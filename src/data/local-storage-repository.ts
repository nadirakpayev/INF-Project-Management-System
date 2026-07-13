import { assertDomainStateIntegrity } from "../domain/invariants";
import { DOMAIN_SCHEMA_VERSION, type DomainState } from "../domain/types";
import { createSeedState } from "./seed";
import type {
  DomainRepository,
  DomainImportPreview,
  RepositoryLoadResult,
  RepositoryImportResult,
  RepositorySaveResult,
  RepositoryStorageKind,
  StorageLike,
} from "./repository";

export const DEFAULT_STORAGE_KEY = "inf-project:r0:domain-state";
export const STORAGE_ENVELOPE_VERSION = 1 as const;

interface PersistedEnvelopeV1 {
  version: typeof STORAGE_ENVELOPE_VERSION;
  savedAt: string;
  data: DomainState;
}

interface DecodedState {
  state: DomainState;
  migrated: boolean;
}

export interface LocalStorageDomainRepositoryOptions {
  key?: string;
  storage?: StorageLike;
  seedFactory?: (firstLaunch?: Date) => DomainState;
  now?: () => Date;
}

export class MemoryStorage implements StorageLike {
  private readonly values = new Map<string, string>();

  get length(): number {
    return this.values.size;
  }

  clear(): void {
    this.values.clear();
  }

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  key(index: number): string | null {
    return [...this.values.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

function cloneState(state: DomainState): DomainState {
  if (typeof globalThis.structuredClone === "function") {
    return globalThis.structuredClone(state);
  }
  return JSON.parse(JSON.stringify(state)) as DomainState;
}

function getBrowserLocalStorage(): StorageLike | undefined {
  try {
    const candidate = (globalThis as { localStorage?: StorageLike }).localStorage;
    if (!candidate) return undefined;
    const probeKey = `${DEFAULT_STORAGE_KEY}:probe`;
    candidate.setItem(probeKey, "1");
    candidate.removeItem(probeKey);
    return candidate;
  } catch {
    return undefined;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function migrateDomainState(candidate: Record<string, unknown>): DecodedState {
  if (candidate.schemaVersion === DOMAIN_SCHEMA_VERSION) {
    return { state: candidate as unknown as DomainState, migrated: false };
  }
  if (candidate.schemaVersion !== 1) {
    throw new Error("Версия локальных данных не поддерживается.");
  }

  return {
    state: {
      ...candidate,
      schemaVersion: DOMAIN_SCHEMA_VERSION,
      worklogs: Array.isArray(candidate.worklogs) ? candidate.worklogs : [],
      activeTimers: Array.isArray(candidate.activeTimers)
        ? candidate.activeTimers
        : [],
    } as unknown as DomainState,
    migrated: true,
  };
}

function decodeEnvelope(raw: string): DecodedState {
  const parsed: unknown = JSON.parse(raw);
  if (!isRecord(parsed)) {
    throw new Error("Локальное состояние имеет неверный формат.");
  }

  // Совместимость с ранним внутренним прототипом, где state мог храниться без envelope.
  const candidate =
    parsed.version === STORAGE_ENVELOPE_VERSION && "data" in parsed
      ? parsed.data
      : parsed.schemaVersion === DOMAIN_SCHEMA_VERSION || parsed.schemaVersion === 1
        ? parsed
        : undefined;

  if (!isRecord(candidate)) {
    throw new Error("Версия локальных данных не поддерживается.");
  }

  const decoded = migrateDomainState(candidate);
  const migratedCandidate = decoded.state as unknown as Record<string, unknown>;

  const arrayFields = [
    "workspaces",
    "users",
    "workspaceMembers",
    "teams",
    "teamMembers",
    "projects",
    "stages",
    "workItemTypes",
    "workItemTypeSchemes",
    "workflows",
    "workflowStatuses",
    "workflowTransitions",
    "workflowSchemes",
    "boardColumns",
    "workItems",
    "comments",
    "worklogs",
    "activeTimers",
    "activityEvents",
  ];
  if (
    typeof migratedCandidate.currentUserId !== "string" ||
    typeof migratedCandidate.seededAt !== "string" ||
    arrayFields.some((field) => !Array.isArray(migratedCandidate[field]))
  ) {
    throw new Error("Локальное состояние неполно или повреждено.");
  }

  const state = decoded.state;
  assertDomainStateIntegrity(state);
  return { state: cloneState(state), migrated: decoded.migrated };
}

function buildEnvelope(state: DomainState, savedAt: string): PersistedEnvelopeV1 {
  return {
    version: STORAGE_ENVELOPE_VERSION,
    savedAt,
    data: cloneState(state),
  };
}

function getEnvelopeMetadata(raw: string): {
  savedAt?: string;
  source: DomainImportPreview["source"];
} {
  const parsed: unknown = JSON.parse(raw);
  if (
    isRecord(parsed) &&
    parsed.version === STORAGE_ENVELOPE_VERSION &&
    "data" in parsed
  ) {
    return {
      savedAt: typeof parsed.savedAt === "string" ? parsed.savedAt : undefined,
      source: "ENVELOPE",
    };
  }
  return { source: "RAW_STATE" };
}

export class LocalStorageDomainRepository implements DomainRepository {
  private readonly key: string;
  private readonly seedFactory: (firstLaunch?: Date) => DomainState;
  private readonly now: () => Date;
  private readonly fallbackStorage = new MemoryStorage();
  private storage: StorageLike;
  private storageKind: RepositoryStorageKind;

  constructor(options: LocalStorageDomainRepositoryOptions = {}) {
    this.key = options.key ?? DEFAULT_STORAGE_KEY;
    this.seedFactory = options.seedFactory ?? createSeedState;
    this.now = options.now ?? (() => new Date());
    if (options.storage) {
      this.storage = options.storage;
      this.storageKind = "CUSTOM";
    } else {
      const browserStorage = getBrowserLocalStorage();
      this.storage = browserStorage ?? this.fallbackStorage;
      this.storageKind = browserStorage ? "LOCAL_STORAGE" : "MEMORY";
    }
  }

  load(): RepositoryLoadResult {
    let raw: string | null;
    try {
      raw = this.storage.getItem(this.key);
    } catch {
      this.switchToMemory();
      raw = this.storage.getItem(this.key);
    }

    if (raw === null) {
      const state = this.seedFactory(this.now());
      const saveResult = this.save(state);
      return {
        state: cloneState(state),
        source: "SEED",
        storageKind: saveResult.storageKind,
        warning: saveResult.warning,
      };
    }

    try {
      const decoded = decodeEnvelope(raw);
      const migrationSaveResult = decoded.migrated
        ? this.save(decoded.state)
        : undefined;
      return {
        state: decoded.state,
        source: "STORAGE",
        storageKind: migrationSaveResult?.storageKind ?? this.storageKind,
        warning: migrationSaveResult?.warning,
      };
    } catch (error) {
      const reason =
        error instanceof Error
          ? error.message
          : "Неизвестная ошибка чтения локальных данных.";
      const backupKey = `${this.key}:corrupt:${this.now().toISOString()}`;
      try {
        this.storage.setItem(backupKey, raw);
        this.storage.removeItem(this.key);
      } catch {
        this.switchToMemory();
        this.storage.setItem(backupKey, raw);
      }
      const state = this.seedFactory(this.now());
      const saveResult = this.save(state);
      return {
        state: cloneState(state),
        source: "RECOVERED",
        storageKind: saveResult.storageKind,
        warning:
          `Локальные данные повреждены. Восстановлен demo seed: ${reason}`,
        backupKey,
        recovery: { backupKey, rawData: raw, reason },
      };
    }
  }

  save(state: DomainState): RepositorySaveResult {
    try {
      assertDomainStateIntegrity(state);
    } catch (error) {
      return {
        persisted: false,
        storageKind: this.storageKind,
        warning:
          error instanceof Error
            ? `Состояние не сохранено: ${error.message}`
            : "Состояние не прошло проверку и не сохранено.",
      };
    }

    const envelope = buildEnvelope(state, this.now().toISOString());
    const payload = JSON.stringify(envelope);
    try {
      this.storage.setItem(this.key, payload);
      return {
        persisted: this.storageKind !== "MEMORY",
        storageKind: this.storageKind,
        warning:
          this.storageKind === "MEMORY"
            ? "LocalStorage недоступен: изменения сохраняются только до перезапуска приложения."
            : undefined,
      };
    } catch {
      this.switchToMemory();
      this.storage.setItem(this.key, payload);
      return {
        persisted: false,
        storageKind: "MEMORY",
        warning:
          "Не удалось записать LocalStorage: состояние временно сохранено в памяти.",
      };
    }
  }

  reset(): RepositoryLoadResult {
    const state = this.seedFactory(this.now());
    const saveResult = this.save(state);
    return {
      state: cloneState(state),
      source: "SEED",
      storageKind: saveResult.storageKind,
      warning: saveResult.warning,
    };
  }

  exportState(state: DomainState): string {
    assertDomainStateIntegrity(state);
    return JSON.stringify(buildEnvelope(state, this.now().toISOString()), null, 2);
  }

  previewImport(raw: string): DomainImportPreview {
    const state = decodeEnvelope(raw).state;
    const metadata = getEnvelopeMetadata(raw);
    return {
      state,
      ...metadata,
      summary: {
        projects: state.projects.length,
        workItems: state.workItems.length,
        comments: state.comments.length,
        activityEvents: state.activityEvents.length,
      },
    };
  }

  importState(raw: string, currentState: DomainState): RepositoryImportResult {
    const preview = this.previewImport(raw);
    const timestamp = this.now().toISOString();
    const backupKey = `${this.key}:backup:${timestamp}`;
    const currentPayload = JSON.stringify(buildEnvelope(currentState, timestamp));

    try {
      this.storage.setItem(backupKey, currentPayload);
    } catch {
      this.switchToMemory();
      this.storage.setItem(backupKey, currentPayload);
    }

    const saveResult = this.save(preview.state);
    return {
      ...saveResult,
      backupKey,
      state: cloneState(preview.state),
    };
  }

  clear(): void {
    try {
      this.storage.removeItem(this.key);
    } catch {
      this.switchToMemory();
      this.storage.removeItem(this.key);
    }
  }

  private switchToMemory(): void {
    this.storage = this.fallbackStorage;
    this.storageKind = "MEMORY";
  }
}
