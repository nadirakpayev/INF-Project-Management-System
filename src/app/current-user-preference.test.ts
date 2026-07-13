import { describe, expect, it } from "vitest";

import {
  CURRENT_USER_STORAGE_KEY,
  loadCurrentUserPreference,
  saveCurrentUserPreference,
} from "./current-user-preference";

class MemoryStorage {
  readonly values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

describe("shared current-user preference", () => {
  it("round-trips a browser-local demo user", () => {
    const storage = new MemoryStorage();

    expect(saveCurrentUserPreference("user-maria", storage)).toBe(true);
    expect(loadCurrentUserPreference(storage)).toBe("user-maria");
    expect(JSON.parse(storage.values.get(CURRENT_USER_STORAGE_KEY) ?? "null")).toEqual({
      userId: "user-maria",
      version: 1,
    });
  });

  it("ignores malformed preferences", () => {
    const storage = new MemoryStorage();
    storage.setItem(CURRENT_USER_STORAGE_KEY, "{bad-json");

    expect(loadCurrentUserPreference(storage)).toBeUndefined();
  });
});
