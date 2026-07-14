import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";

import { createSeedState, SEED_IDS } from "../../data/seed";
import { ProjectHeader } from "../projects/ProjectHeader";
import { AppSidebar, MobileTopBar } from "./AppNavigation";

const state = createSeedState(new Date("2026-07-11T09:00:00.000Z"));
const currentUser = state.users.find((user) => user.id === SEED_IDS.users.alina)!;
const project = state.projects.find(
  (candidate) => candidate.id === SEED_IDS.projects.pmSystem,
)!;

describe("release navigation", () => {
  it("не дает Viewer открыть создание из мобильной панели", async () => {
    const onCreate = vi.fn();
    render(
      <MobileTopBar
        canCreate={false}
        projectName="Проект"
        onCreate={onCreate}
        onOpenMenu={vi.fn()}
        onSearch={vi.fn()}
      />,
    );

    const button = screen.getByRole("button", {
      name: "Создание недоступно для этой роли",
    });
    expect(button).toBeDisabled();
    await userEvent.click(button);
    expect(onCreate).not.toHaveBeenCalled();
  });

  it("показывает самостоятельный backlog, план и командный обзор как вкладки", () => {
    render(
      <ProjectHeader
        canCreate
        project={project}
        search=""
        searchInputRef={createRef<HTMLInputElement>()}
        tab="TIMELINE"
        onCreate={vi.fn()}
        onOpenSidebar={vi.fn()}
        onSearchChange={vi.fn()}
        onTabChange={vi.fn()}
      />,
    );

    expect(screen.getByRole("link", { name: "Бэклог" })).toHaveAttribute(
      "href",
      "/projects/PM/backlog",
    );
    expect(screen.getByRole("link", { name: "План" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Ресурсы" })).toHaveAttribute(
      "href",
      "/projects/PM/resources",
    );
    expect(screen.getByRole("link", { name: "Бюджет" })).toHaveAttribute(
      "href",
      "/projects/PM/budget",
    );
  });

  it("открывает модуль настроек из sidebar", async () => {
    const onOpenDataManagement = vi.fn();
    const onNavigate = vi.fn();
    render(
      <AppSidebar
        currentRole="MANAGER"
        currentUser={currentUser}
        projects={state.projects.filter((candidate) => !candidate.archivedAt)}
        section="DASHBOARD"
        selectedProjectId={project.id}
        users={[{ role: "MANAGER", user: currentUser }]}
        onNavigate={onNavigate}
        onOpenDataManagement={onOpenDataManagement}
        onReset={vi.fn()}
        onSelectProject={vi.fn()}
        onSwitchUser={vi.fn()}
      />,
    );

    await userEvent.click(
      screen.getByRole("link", { name: "Открыть настройки" }),
    );
    expect(onNavigate).toHaveBeenCalledWith("SETTINGS");
    expect(onOpenDataManagement).not.toHaveBeenCalled();
  });

  it("открывает общий модуль ресурсов из sidebar", async () => {
    const onNavigate = vi.fn();
    const view = render(
      <AppSidebar
        currentRole="MANAGER"
        currentUser={currentUser}
        projects={state.projects.filter((candidate) => !candidate.archivedAt)}
        section="DASHBOARD"
        selectedProjectId={project.id}
        users={[{ role: "MANAGER", user: currentUser }]}
        onNavigate={onNavigate}
        onOpenDataManagement={vi.fn()}
        onReset={vi.fn()}
        onSelectProject={vi.fn()}
        onSwitchUser={vi.fn()}
      />,
    );

    await userEvent.click(
      within(view.container).getByRole("link", { name: "Ресурсы" }),
    );
    expect(onNavigate).toHaveBeenCalledWith("RESOURCES");
  });

  it("открывает общий финансовый модуль из sidebar", async () => {
    const onNavigate = vi.fn();
    const view = render(
      <AppSidebar
        currentRole="MANAGER"
        currentUser={currentUser}
        projects={state.projects.filter((candidate) => !candidate.archivedAt)}
        section="DASHBOARD"
        selectedProjectId={project.id}
        users={[{ role: "MANAGER", user: currentUser }]}
        onNavigate={onNavigate}
        onOpenDataManagement={vi.fn()}
        onReset={vi.fn()}
        onSelectProject={vi.fn()}
        onSwitchUser={vi.fn()}
      />,
    );

    await userEvent.click(
      within(view.container).getByRole("link", { name: "Финансы" }),
    );
    expect(onNavigate).toHaveBeenCalledWith("FINANCIALS");
  });

  it("показывает счётчик и открывает входящие из sidebar", async () => {
    const onNavigate = vi.fn();
    const view = render(
      <AppSidebar
        currentRole="MANAGER"
        currentUser={currentUser}
        projects={state.projects.filter((candidate) => !candidate.archivedAt)}
        section="DASHBOARD"
        selectedProjectId={project.id}
        unreadCount={3}
        users={[{ role: "MANAGER", user: currentUser }]}
        onNavigate={onNavigate}
        onOpenDataManagement={vi.fn()}
        onReset={vi.fn()}
        onSelectProject={vi.fn()}
        onSwitchUser={vi.fn()}
      />,
    );

    const link = within(view.container).getByRole("link", { name: /Входящие/ });
    expect(link).toHaveAttribute("href", "/inbox");
    expect(
      within(view.container).getByLabelText("3 непрочитанных уведомлений"),
    ).toHaveTextContent("3");
    await userEvent.click(link);
    expect(onNavigate).toHaveBeenCalledWith("INBOX");
  });
});
