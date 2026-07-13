import { describe, expect, it } from "vitest";
import { createSeedState, SEED_IDS } from "../data/seed";
import {
  assertPermission,
  can,
  getWorkspaceRole,
  isReadOnlyRole,
} from "./permissions";

describe("role-aware permission helpers", () => {
  it("разрешает Viewer только чтение", () => {
    expect(can("VIEWER", "READ")).toBe(true);
    expect(can("VIEWER", "EDIT_WORK_ITEMS")).toBe(false);
    expect(can("VIEWER", "ADD_COMMENTS")).toBe(false);
    expect(isReadOnlyRole("VIEWER")).toBe(true);
  });

  it("разделяет управление проектом и ежедневную работу", () => {
    expect(can("MEMBER", "CREATE_WORK_ITEMS")).toBe(true);
    expect(can("MEMBER", "MANAGE_PROJECTS")).toBe(false);
    expect(can("MANAGER", "MANAGE_PROJECTS")).toBe(true);
    expect(can("ADMIN", "MANAGE_WORKSPACE")).toBe(true);
    expect(can("MEMBER", "TRACK_TIME")).toBe(true);
    expect(can("MEMBER", "MANAGE_WORKLOGS")).toBe(false);
    expect(can("MANAGER", "MANAGE_WORKLOGS")).toBe(true);
    expect(can("VIEWER", "TRACK_TIME")).toBe(false);
  });

  it("получает роль из workspace membership и отклоняет запрещенное действие", () => {
    const state = createSeedState(new Date("2026-07-11T09:00:00.000Z"));
    expect(getWorkspaceRole(state, SEED_IDS.users.alina)).toBe("MANAGER");
    expect(() =>
      assertPermission(
        state,
        SEED_IDS.users.olga,
        "ADD_COMMENTS",
        SEED_IDS.workspace,
      ),
    ).toThrowError(/нет прав/i);
  });
});
