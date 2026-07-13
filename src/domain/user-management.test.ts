import { describe, expect, it } from "vitest";

import { createSeedState, SEED_IDS } from "../data/seed";
import {
  applyDomainCommand,
  type AddWorkspaceUserInput,
  type CommandExecutionContext,
} from "./commands";
import { DomainError } from "./errors";
import { assertDomainStateIntegrity } from "./invariants";
import {
  PERMISSION_ACTIONS,
  ROLE_PERMISSION_MATRIX,
  can,
} from "./permissions";

const fixedNow = "2026-07-13T12:00:00.000Z";

function seed() {
  return createSeedState(new Date("2026-07-13T09:00:00.000Z"));
}

function context(): CommandExecutionContext {
  let counter = 0;
  return {
    now: () => fixedNow,
    createId: (prefix) => `${prefix}-settings-${++counter}`,
  };
}

function newUserInput(
  overrides: Partial<AddWorkspaceUserInput> = {},
): AddWorkspaceUserInput {
  return {
    id: "user-new",
    workspaceMemberId: "workspace-member-new",
    teamMemberId: "team-member-new",
    workspaceId: SEED_IDS.workspace,
    teamId: SEED_IDS.team,
    displayName: "Новый пользователь",
    email: "new.user@example.com",
    role: "MEMBER",
    jobTitle: "Инженер",
    capacityMinutesPerDay: 420,
    ...overrides,
  };
}

function expectDomainCode(
  action: () => unknown,
  code: DomainError["code"],
): void {
  try {
    action();
    throw new Error("Expected DomainError");
  } catch (error) {
    expect(error).toBeInstanceOf(DomainError);
    expect((error as DomainError).code).toBe(code);
  }
}

describe("workspace user management", () => {
  it("добавляет активного пользователя, membership, команду и событие аудита", () => {
    const state = applyDomainCommand(
      seed(),
      {
        type: "ADD_WORKSPACE_USER",
        actorId: SEED_IDS.users.alexey,
        input: newUserInput({
          displayName: "  Елена Новикова  ",
          email: "  ELENA.NOVIKOVA@EXAMPLE.COM ",
        }),
      },
      context(),
    );

    expect(state.users.find((user) => user.id === "user-new")).toMatchObject({
      displayName: "Елена Новикова",
      email: "elena.novikova@example.com",
      status: "ACTIVE",
      capacityMinutesPerDay: 420,
    });
    expect(state.workspaceMembers).toContainEqual(
      expect.objectContaining({
        id: "workspace-member-new",
        workspaceId: SEED_IDS.workspace,
        userId: "user-new",
        role: "MEMBER",
      }),
    );
    expect(state.teamMembers).toContainEqual(
      expect.objectContaining({
        id: "team-member-new",
        teamId: SEED_IDS.team,
        userId: "user-new",
        isLead: false,
      }),
    );
    expect(state.activityEvents.at(-1)).toMatchObject({
      entityType: "USER",
      entityId: "user-new",
      actorId: SEED_IDS.users.alexey,
      eventType: "USER_ADDED",
    });
  });

  it("обновляет профиль, нормализует email и позволяет сбросить доступность", () => {
    const ctx = context();
    let state = applyDomainCommand(
      seed(),
      {
        type: "ADD_WORKSPACE_USER",
        actorId: SEED_IDS.users.alexey,
        input: newUserInput(),
      },
      ctx,
    );
    state = applyDomainCommand(
      state,
      {
        type: "UPDATE_USER",
        actorId: SEED_IDS.users.alexey,
        workspaceId: SEED_IDS.workspace,
        userId: "user-new",
        input: {
          displayName: "  Елена Новикова ",
          email: "ELENA@EXAMPLE.COM",
          jobTitle: null,
          capacityMinutesPerDay: null,
        },
      },
      ctx,
    );

    expect(state.users.find((user) => user.id === "user-new")).toMatchObject({
      displayName: "Елена Новикова",
      email: "elena@example.com",
      updatedAt: fixedNow,
    });
    expect(state.users.find((user) => user.id === "user-new")?.jobTitle).toBeUndefined();
    expect(
      state.users.find((user) => user.id === "user-new")?.capacityMinutesPerDay,
    ).toBeUndefined();
    expect(state.activityEvents.at(-1)?.eventType).toBe("USER_UPDATED");
  });

  it("запрещает управление пользователями не-администратору", () => {
    const state = seed();
    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "ADD_WORKSPACE_USER",
          actorId: SEED_IDS.users.alina,
          input: newUserInput(),
        }),
      "FORBIDDEN",
    );
    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "SET_USER_ROLE",
          actorId: SEED_IDS.users.daniyar,
          workspaceId: SEED_IDS.workspace,
          userId: SEED_IDS.users.maria,
          role: "VIEWER",
        }),
      "FORBIDDEN",
    );
  });

  it("отклоняет повторный email и доступность вне диапазона 1..1440", () => {
    const state = seed();
    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "ADD_WORKSPACE_USER",
          actorId: SEED_IDS.users.alexey,
          input: newUserInput({ email: " ALINA@INF.DEMO " }),
        }),
      "DUPLICATE_KEY",
    );
    for (const capacityMinutesPerDay of [0, 1441]) {
      expectDomainCode(
        () =>
          applyDomainCommand(state, {
            type: "ADD_WORKSPACE_USER",
            actorId: SEED_IDS.users.alexey,
            input: newUserInput({ capacityMinutesPerDay }),
          }),
        "INVALID_INPUT",
      );
    }
  });

  it("не позволяет убрать последнего активного администратора", () => {
    let state = applyDomainCommand(seed(), {
      type: "SET_USER_ROLE",
      actorId: SEED_IDS.users.alexey,
      workspaceId: SEED_IDS.workspace,
      userId: SEED_IDS.users.alina,
      role: "ADMIN",
    });
    state = applyDomainCommand(state, {
      type: "SET_USER_ROLE",
      actorId: SEED_IDS.users.alina,
      workspaceId: SEED_IDS.workspace,
      userId: SEED_IDS.users.alexey,
      role: "MANAGER",
    });

    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "SET_USER_ROLE",
          actorId: SEED_IDS.users.alina,
          workspaceId: SEED_IDS.workspace,
          userId: SEED_IDS.users.alina,
          role: "MANAGER",
        }),
      "INVALID_INPUT",
    );
  });

  it("не дает администратору деактивировать себя", () => {
    const state = seed();
    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "SET_USER_STATUS",
          actorId: SEED_IDS.users.alexey,
          workspaceId: SEED_IDS.workspace,
          userId: SEED_IDS.users.alexey,
          status: "INACTIVE",
        }),
      "INVALID_INPUT",
    );
  });

  it("деактивирует и восстанавливает пользователя без удаления исторических ссылок", () => {
    let state = applyDomainCommand(seed(), {
      type: "SET_USER_STATUS",
      actorId: SEED_IDS.users.alexey,
      workspaceId: SEED_IDS.workspace,
      userId: SEED_IDS.users.daniyar,
      status: "INACTIVE",
    });

    expect(state.users.find((user) => user.id === SEED_IDS.users.daniyar)?.status).toBe(
      "INACTIVE",
    );
    expect(
      state.workItems.some((item) => item.assigneeId === SEED_IDS.users.daniyar),
    ).toBe(true);
    expect(state.activityEvents.at(-1)?.eventType).toBe("USER_STATUS_CHANGED");
    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "SET_CURRENT_USER",
          userId: SEED_IDS.users.daniyar,
        }),
      "NOT_FOUND",
    );

    state = applyDomainCommand(state, {
      type: "SET_USER_STATUS",
      actorId: SEED_IDS.users.alexey,
      workspaceId: SEED_IDS.workspace,
      userId: SEED_IDS.users.daniyar,
      status: "ACTIVE",
    });
    expect(state.users.find((user) => user.id === SEED_IDS.users.daniyar)?.status).toBe(
      "ACTIVE",
    );
  });

  it("просит завершить активный таймер перед деактивацией", () => {
    const state = seed();
    state.activeTimers = [
      {
        userId: SEED_IDS.users.daniyar,
        workItemId: "work-item-pm-2",
        startedAt: "2026-07-13T10:00:00.000Z",
      },
    ];
    assertDomainStateIntegrity(state);

    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "SET_USER_STATUS",
          actorId: SEED_IDS.users.alexey,
          workspaceId: SEED_IDS.workspace,
          userId: SEED_IDS.users.daniyar,
          status: "INACTIVE",
        }),
      "INVALID_INPUT",
    );
  });
});

describe("user and membership integrity", () => {
  it("отклоняет повторный membership и пользователя без membership", () => {
    const duplicateMembership = seed();
    duplicateMembership.workspaceMembers.push({
      ...duplicateMembership.workspaceMembers[0],
      id: "workspace-member-duplicate-pair",
    });
    expectDomainCode(
      () => assertDomainStateIntegrity(duplicateMembership),
      "CORRUPTED_STATE",
    );

    const orphanUser = seed();
    orphanUser.workspaceMembers = orphanUser.workspaceMembers.filter(
      (member) => member.userId !== SEED_IDS.users.olga,
    );
    orphanUser.teamMembers = orphanUser.teamMembers.filter(
      (member) => member.userId !== SEED_IDS.users.olga,
    );
    expectDomainCode(
      () => assertDomainStateIntegrity(orphanUser),
      "CORRUPTED_STATE",
    );
  });

  it("отклоняет неактивного current user и рабочую область без active admin", () => {
    const inactiveCurrent = seed();
    inactiveCurrent.users = inactiveCurrent.users.map((user) =>
      user.id === inactiveCurrent.currentUserId
        ? { ...user, status: "INACTIVE" }
        : user,
    );
    expectDomainCode(
      () => assertDomainStateIntegrity(inactiveCurrent),
      "CORRUPTED_STATE",
    );

    const withoutAdmin = seed();
    withoutAdmin.workspaceMembers = withoutAdmin.workspaceMembers.map((member) =>
      member.role === "ADMIN" ? { ...member, role: "MANAGER" } : member,
    );
    expectDomainCode(
      () => assertDomainStateIntegrity(withoutAdmin),
      "CORRUPTED_STATE",
    );
  });
});

describe("role permission matrix", () => {
  it("публикует ту же матрицу, которую использует can", () => {
    for (const [role, permissions] of Object.entries(ROLE_PERMISSION_MATRIX)) {
      for (const action of PERMISSION_ACTIONS) {
        expect(permissions[action]).toBe(
          can(role as keyof typeof ROLE_PERMISSION_MATRIX, action),
        );
      }
    }
    expect(ROLE_PERMISSION_MATRIX.ADMIN.MANAGE_WORKSPACE).toBe(true);
    expect(ROLE_PERMISSION_MATRIX.MANAGER.MANAGE_WORKSPACE).toBe(false);
  });
});
