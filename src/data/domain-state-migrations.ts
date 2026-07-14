import { DOMAIN_SCHEMA_VERSION, type DomainState } from "../domain/types";

export interface DomainStateMigrationResult {
  state: DomainState;
  migrated: boolean;
  fromVersion: number;
}

type MutableState = Record<string, unknown>;

function isRecord(value: unknown): value is MutableState {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cloneRecord(value: MutableState): MutableState {
  return JSON.parse(JSON.stringify(value)) as MutableState;
}

function readSchemaVersion(state: MutableState): number {
  const version = state.schemaVersion;
  if (!Number.isSafeInteger(version) || (version as number) < 1) {
    throw new Error("Версия локальных данных не поддерживается.");
  }
  return version as number;
}

function migrateV1ToV2(state: MutableState): MutableState {
  return {
    ...state,
    schemaVersion: 2,
    worklogs: Array.isArray(state.worklogs) ? state.worklogs : [],
    activeTimers: Array.isArray(state.activeTimers) ? state.activeTimers : [],
  };
}

function migrateV2ToV3(state: MutableState): MutableState {
  return {
    ...state,
    schemaVersion: 3,
    savedWorkItemViews: Array.isArray(state.savedWorkItemViews)
      ? state.savedWorkItemViews
      : [],
    savedViewFavorites: Array.isArray(state.savedViewFavorites)
      ? state.savedViewFavorites
      : [],
  };
}

/**
 * Applies every domain migration in order. The input is cloned, so callers may
 * safely retain an untouched snapshot for recovery or audit purposes.
 */
export function migrateDomainState(candidate: unknown): DomainStateMigrationResult {
  if (!isRecord(candidate)) {
    throw new Error("Локальное состояние имеет неверный формат.");
  }

  let working = cloneRecord(candidate);
  const fromVersion = readSchemaVersion(working);
  if (fromVersion > DOMAIN_SCHEMA_VERSION) {
    throw new Error("Версия локальных данных не поддерживается.");
  }

  while (readSchemaVersion(working) < DOMAIN_SCHEMA_VERSION) {
    switch (readSchemaVersion(working)) {
      case 1:
        working = migrateV1ToV2(working);
        break;
      case 2:
        working = migrateV2ToV3(working);
        break;
      default:
        throw new Error("Версия локальных данных не поддерживается.");
    }
  }

  return {
    state: working as unknown as DomainState,
    migrated: fromVersion !== DOMAIN_SCHEMA_VERSION,
    fromVersion,
  };
}
