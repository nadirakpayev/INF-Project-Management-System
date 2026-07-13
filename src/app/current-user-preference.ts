import type { EntityId } from "../domain/types";

export const CURRENT_USER_STORAGE_KEY = "inf-project:shared-current-user";

interface CurrentUserPreference {
  userId: EntityId;
  version: 1;
}

interface PreferenceStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function resolveStorage(storage?: PreferenceStorage): PreferenceStorage | undefined {
  if (storage) return storage;
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

export function loadCurrentUserPreference(
  storage?: PreferenceStorage,
): EntityId | undefined {
  try {
    const raw = resolveStorage(storage)?.getItem(CURRENT_USER_STORAGE_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as Partial<CurrentUserPreference>;
    return parsed.version === 1 && typeof parsed.userId === "string" && parsed.userId.trim()
      ? parsed.userId
      : undefined;
  } catch {
    return undefined;
  }
}

export function saveCurrentUserPreference(
  userId: EntityId,
  storage?: PreferenceStorage,
): boolean {
  try {
    const target = resolveStorage(storage);
    if (!target || !userId.trim()) return false;
    const preference: CurrentUserPreference = { userId, version: 1 };
    target.setItem(CURRENT_USER_STORAGE_KEY, JSON.stringify(preference));
    return true;
  } catch {
    return false;
  }
}
