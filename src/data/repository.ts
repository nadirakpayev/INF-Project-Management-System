import type { DomainState } from "../domain/types";

export type RepositoryLoadSource = "STORAGE" | "SEED" | "RECOVERED";
export type RepositoryStorageKind = "LOCAL_STORAGE" | "CUSTOM" | "MEMORY";

export interface RepositoryRecoveryInfo {
  backupKey: string;
  rawData: string;
  reason: string;
}

export interface DomainImportPreview {
  state: DomainState;
  savedAt?: string;
  source: "ENVELOPE" | "RAW_STATE";
  summary: {
    projects: number;
    workItems: number;
    comments: number;
    activityEvents: number;
  };
}

export interface RepositoryImportResult extends RepositorySaveResult {
  backupKey: string;
  state: DomainState;
}

export interface RepositoryLoadResult {
  state: DomainState;
  source: RepositoryLoadSource;
  storageKind: RepositoryStorageKind;
  warning?: string;
  backupKey?: string;
  recovery?: RepositoryRecoveryInfo;
}

export interface RepositorySaveResult {
  persisted: boolean;
  storageKind: RepositoryStorageKind;
  warning?: string;
}

export interface DomainRepository {
  load(): RepositoryLoadResult;
  save(state: DomainState): RepositorySaveResult;
  reset(): RepositoryLoadResult;
  clear(): void;
}

export interface StorageLike {
  readonly length: number;
  clear(): void;
  getItem(key: string): string | null;
  key(index: number): string | null;
  removeItem(key: string): void;
  setItem(key: string, value: string): void;
}
