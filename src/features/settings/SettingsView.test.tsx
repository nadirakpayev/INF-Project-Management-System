import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createSeedState } from "../../data/seed";
import { DOMAIN_SCHEMA_VERSION } from "../../domain/types";
import { SettingsView } from "./SettingsView";
import {
  UserManagementPanel,
  type UserManagementPanelProps,
} from "./UserManagementPanel";
import type { SettingsUserRecord } from "./UserDialog";

afterEach(() => cleanup());

function getRecords(): SettingsUserRecord[] {
  const state = createSeedState(new Date("2026-07-13T09:00:00.000Z"));
  return state.workspaceMembers.flatMap((member) => {
    const user = state.users.find((candidate) => candidate.id === member.userId);
    return user ? [{ role: member.role, user }] : [];
  });
}

function renderUsers(overrides?: {
  onAddUser?: UserManagementPanelProps["onAddUser"];
  onSetUserStatus?: UserManagementPanelProps["onSetUserStatus"];
}) {
  const users = getRecords();
  const onAddUser = overrides?.onAddUser ?? vi.fn(() => true);
  const onSetUserStatus = overrides?.onSetUserStatus ?? vi.fn(() => true);

  const result = render(
    <UserManagementPanel
      canManage
      currentUserId={users[0]!.user.id}
      users={users}
      onAddUser={onAddUser}
      onUpdateUser={vi.fn(() => true)}
      onSetUserRole={vi.fn(() => true)}
      onSetUserStatus={onSetUserStatus}
    />,
  );

  return { ...result, onAddUser, onSetUserStatus, users };
}

describe("UserManagementPanel", () => {
  it("фильтрует пользователей и не использует native select", async () => {
    const user = userEvent.setup();
    const { container, users } = renderUsers();
    const target = users.at(-1)!;

    await user.type(
      screen.getByRole("searchbox", { name: "Поиск пользователей" }),
      target.user.email,
    );

    expect(screen.getByText(target.user.displayName)).toBeInTheDocument();
    expect(
      screen.queryByText(users[0]!.user.displayName),
    ).not.toBeInTheDocument();
    expect(container.querySelector("select")).toBeNull();
  });

  it("добавляет пользователя и преобразует часы в минуты", async () => {
    const user = userEvent.setup();
    const onAddUser = vi.fn(() => true);
    renderUsers({ onAddUser });

    await user.click(
      screen.getByRole("button", { name: "Добавить пользователя" }),
    );
    await user.type(screen.getByRole("textbox", { name: /Имя/ }), "Ирина Лебедева");
    await user.type(
      screen.getByRole("textbox", { name: /Электронная почта/ }),
      "irina@example.com",
    );
    await user.type(
      screen.getByRole("textbox", { name: /Рабочая ёмкость/ }),
      "7,5",
    );
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Добавить пользователя",
      }),
    );

    expect(onAddUser).toHaveBeenCalledWith(
      expect.objectContaining({
        capacityMinutesPerDay: 450,
        displayName: "Ирина Лебедева",
        email: "irina@example.com",
        role: "MEMBER",
        status: "ACTIVE",
      }),
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("оставляет форму открытой, когда команда отклонена", async () => {
    const user = userEvent.setup();
    renderUsers({ onAddUser: vi.fn(() => false) });

    await user.click(
      screen.getByRole("button", { name: "Добавить пользователя" }),
    );
    await user.type(screen.getByRole("textbox", { name: /Имя/ }), "Тестовый пользователь");
    await user.type(
      screen.getByRole("textbox", { name: /Электронная почта/ }),
      "test@example.com",
    );
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Добавить пользователя",
      }),
    );

    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("подтверждает деактивацию и закрывает confirm только после успеха", async () => {
    const user = userEvent.setup();
    const onSetUserStatus = vi
      .fn<(userId: string, status: "ACTIVE" | "INACTIVE") => boolean>()
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true);
    const { users } = renderUsers({ onSetUserStatus });
    const target = users.find(
      (record) =>
        record.user.id !== users[0]!.user.id && record.user.status === "ACTIVE",
    )!;

    await user.click(
      screen.getByRole("button", {
        name: new RegExp(`Статус: ${target.user.displayName}`, "u"),
      }),
    );
    await user.click(
      screen.getByRole("option", { name: /Неактивен/ }),
    );

    const confirm = screen.getByRole("dialog", {
      name: "Деактивировать пользователя?",
    });
    await user.click(
      within(confirm).getByRole("button", { name: "Деактивировать" }),
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Деактивировать",
      }),
    );
    expect(onSetUserStatus).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("SettingsView", () => {
  it("переключает разделы ролей и данных", async () => {
    const user = userEvent.setup();
    const state = createSeedState(new Date("2026-07-13T09:00:00.000Z"));
    const records = getRecords();

    render(
      <SettingsView
        canManage
        currentUserId={state.currentUserId}
        workspace={state.workspaces[0]!}
        users={records}
        dataSummary={{
          activityEvents: state.activityEvents.length,
          comments: state.comments.length,
          projects: state.projects.length,
          schemaVersion: state.schemaVersion,
          users: state.users.length,
          workItems: state.workItems.length,
          worklogs: state.worklogs.length,
        }}
        onAddUser={vi.fn(() => true)}
        onUpdateUser={vi.fn(() => true)}
        onSetUserRole={vi.fn(() => true)}
        onSetUserStatus={vi.fn(() => true)}
        onOpenDataManagement={vi.fn()}
        onResetDemo={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Роли и доступ" }));
    expect(
      screen.getByRole("heading", { name: "Роли и доступ" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Просмотр рабочей области")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Данные" }));
    expect(screen.getByRole("heading", { name: "Данные" })).toBeInTheDocument();
    expect(
      screen.getByText(`Schema v${DOMAIN_SCHEMA_VERSION}`),
    ).toBeInTheDocument();
  });
});
