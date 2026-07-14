import { cleanup, render, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createSeedState, SEED_IDS } from "../../data/seed";
import type { ResourceBooking } from "../../domain/types";
import {
  ResourcePlanningView,
  type ResourcePlanningViewProps,
} from "./ResourcePlanningView";

const NOW = "2026-07-13T09:00:00.000Z";

function stateForView() {
  const state = createSeedState(new Date(NOW));
  const item = state.workItems.find(
    (candidate) => candidate.projectId === SEED_IDS.projects.pmSystem,
  )!;
  item.statusId = SEED_IDS.statuses.todo;
  item.archivedAt = undefined;
  item.startDate = "2026-07-13";
  item.dueDate = "2026-07-15";
  item.remainingEstimateMinutes = 600;
  const resourceBooking: ResourceBooking = {
    id: "booking-ui",
    createdAt: NOW,
    updatedAt: NOW,
    workspaceId: SEED_IDS.workspace,
    projectId: SEED_IDS.projects.pmSystem,
    userId: SEED_IDS.users.daniyar,
    workItemId: item.id,
    startDate: "2026-07-13",
    endDate: "2026-07-15",
    totalMinutes: 300,
    status: "CONFIRMED",
  };
  state.resourceBookings = [resourceBooking];
  state.resourceAbsences = [];
  return { item, resourceBooking, state };
}

function callbacks() {
  return {
    onCreateAbsence: vi.fn(() => true),
    onCreateBooking: vi.fn(() => true),
    onDeleteAbsence: vi.fn(() => true),
    onDeleteBooking: vi.fn(() => true),
    onOpenWorkItem: vi.fn(),
    onUpdateAbsence: vi.fn(() => true),
    onUpdateBooking: vi.fn(() => true),
  };
}

function renderView(overrides: Partial<ResourcePlanningViewProps> = {}) {
  const fixture = stateForView();
  const handlers = callbacks();
  const props: ResourcePlanningViewProps = {
    canSchedule: true,
    initialRangeWeeks: 2,
    scope: { kind: "WORKSPACE", workspaceId: SEED_IDS.workspace },
    state: fixture.state,
    today: "2026-07-13",
    ...handlers,
    ...overrides,
  };
  const view = render(<ResourcePlanningView {...props} />);
  return { ...fixture, ...handlers, props, view };
}

beforeEach(() => {
  window.history.replaceState({}, "", "/resources");
});

afterEach(cleanup);

describe("ResourcePlanningView", () => {
  it("показывает сквозной план в локальном scroller и сохраняет состояние в настоящих ссылках", () => {
    const { view } = renderView();
    const ui = within(view.container);

    expect(ui.getByRole("heading", { name: "Ресурсы портфеля" })).toBeInTheDocument();
    expect(ui.getByRole("region", { name: "Сквозной план ресурсов" }))
      .toBeInTheDocument();
    expect(view.container.querySelector(".resource-grid-scroller"))
      .toBeInTheDocument();
    expect(view.container.querySelectorAll(".resource-grid__days time"))
      .toHaveLength(10);
    expect(ui.getByRole("tab", { name: "Табель" })).toHaveAttribute(
      "href",
      expect.stringContaining("rt=timesheet"),
    );
    expect(ui.getByRole("tab", { name: "Табель" })).toHaveAttribute(
      "href",
      expect.stringContaining("rw=2"),
    );
    expect(view.container.querySelector("select")).toBeNull();
  });

  it("оставляет задачу настоящей ссылкой и открывает её внутри приложения обычным кликом", async () => {
    const { item, onOpenWorkItem, state, view } = renderView();
    const project = state.projects.find((candidate) => candidate.id === item.projectId)!;
    const key = `${project.key}-${item.sequence}`;
    const taskLink = within(view.container).getByRole("link", {
      name: `${key}: открыть задачу`,
    });

    expect(taskLink).toHaveAttribute("href", `/browse/${key}`);
    await userEvent.click(taskLink);
    expect(onOpenWorkItem).toHaveBeenCalledWith(item.id);
  });

  it("переключает вкладку через URL и рендерит табель", async () => {
    const { view } = renderView();
    const ui = within(view.container);
    const timesheet = ui.getByRole("tab", { name: "Табель" });

    await userEvent.click(timesheet);

    expect(timesheet).toHaveAttribute("aria-selected", "true");
    expect(window.location.search).toContain("rt=timesheet");
    expect(ui.getByRole("heading", { name: "Табель" })).toBeInTheDocument();
    expect(ui.getByRole("tabpanel")).toHaveAttribute(
      "aria-labelledby",
      timesheet.id,
    );
  });

  it("открывает диалог бронирования с датой текущего периода и референсными статусами", async () => {
    const { view } = renderView();
    await userEvent.click(
      within(view.container).getByRole("button", { name: "Бронирование" }),
    );
    const dialog = within(document.body).getByRole("dialog");

    expect(within(dialog).getByRole("heading", { name: "Новое бронирование" }))
      .toBeInTheDocument();
    expect(within(dialog).getByLabelText(/^Начало/)).toHaveValue("2026-07-13");
    expect(within(dialog).getByLabelText(/^Окончание/)).toHaveValue("2026-07-13");

    await userEvent.click(
      within(dialog).getByRole("button", { name: /Статус бронирования/ }),
    );
    expect(within(document.body).getByRole("option", { name: "Подтверждённое" }))
      .toBeInTheDocument();
    expect(within(document.body).getByRole("option", { name: "Предварительное" }))
      .toBeInTheDocument();
  });

  it("регистрирует отдельные keyboard/pointer handles для move и обеих границ", () => {
    const { view } = renderView();
    const ui = within(view.container);
    const move = ui.getByRole("button", { name: /Перенести бронирование/ });
    const resizeStart = ui.getByRole("button", { name: /Изменить начало бронирования/ });
    const resizeEnd = ui.getByRole("button", { name: /Изменить окончание бронирования/ });

    expect(move).toHaveAttribute(
      "aria-roledescription",
      "перетаскиваемое бронирование",
    );
    expect(resizeStart).toHaveAttribute(
      "aria-roledescription",
      "изменение границы бронирования",
    );
    expect(resizeEnd).toHaveAttribute(
      "aria-roledescription",
      "изменение границы бронирования",
    );
    expect(move).not.toBeDisabled();
    expect(resizeStart).not.toBeDisabled();
    expect(resizeEnd).not.toBeDisabled();
  });

  it("скрывает команды изменения и отключает DnD в режиме чтения", () => {
    const { view } = renderView({ canSchedule: false });
    const ui = within(view.container);

    expect(ui.queryByRole("button", { name: "Бронирование" }))
      .not.toBeInTheDocument();
    expect(ui.queryByRole("button", { name: "Отсутствие" }))
      .not.toBeInTheDocument();
    expect(ui.getByRole("button", { name: /Перенести бронирование/ }))
      .toBeDisabled();
  });

  it("в проекте сохраняет проектный scope и общую доступность команды", () => {
    const { view } = renderView({
      initialRangeWeeks: 1,
      scope: { kind: "PROJECT", projectId: SEED_IDS.projects.pmSystem },
    });
    const ui = within(view.container);

    expect(ui.getByRole("heading", { name: "План ресурсов" })).toBeInTheDocument();
    expect(ui.getByText(/бронирования проекта и общая доступность команды/))
      .toBeInTheDocument();
    expect(ui.queryByRole("button", { name: "Фильтр планирования по проекту" }))
      .not.toBeInTheDocument();
  });

  it("separates scoped plan, external load, and scoped actuals in project reports", async () => {
    const fixture = stateForView();
    const portalItem = fixture.state.workItems.find(
      (item) => item.projectId === SEED_IDS.projects.portal,
    )!;
    fixture.state.resourceBookings.push({
      id: "booking-external-ui",
      createdAt: NOW,
      updatedAt: NOW,
      workspaceId: SEED_IDS.workspace,
      projectId: SEED_IDS.projects.portal,
      userId: SEED_IDS.users.daniyar,
      workItemId: portalItem.id,
      startDate: "2026-07-13",
      endDate: "2026-07-13",
      totalMinutes: 120,
      status: "CONFIRMED",
    });
    fixture.state.worklogs = [
      {
        id: "worklog-project-ui",
        createdAt: NOW,
        updatedAt: NOW,
        workItemId: fixture.item.id,
        projectId: SEED_IDS.projects.pmSystem,
        authorId: SEED_IDS.users.daniyar,
        workDate: "2026-07-13",
        durationMinutes: 180,
      },
      {
        id: "worklog-external-ui",
        createdAt: NOW,
        updatedAt: NOW,
        workItemId: portalItem.id,
        projectId: SEED_IDS.projects.portal,
        authorId: SEED_IDS.users.daniyar,
        workDate: "2026-07-13",
        durationMinutes: 120,
      },
    ];
    const { view } = renderView({
      initialRangeWeeks: 1,
      scope: { kind: "PROJECT", projectId: SEED_IDS.projects.pmSystem },
      state: fixture.state,
    });
    const ui = within(view.container);

    expect(ui.getByText(/5 ч в выбранном проекте · 2 ч вне проекта/))
      .toBeInTheDocument();
    await userEvent.click(ui.getByRole("tab", { name: "Отчёты" }));
    const person = ui.getByText("Данияр Ким").closest("article")!;
    const report = within(person);
    expect(report.getByText("В выбранном проекте")).toBeInTheDocument();
    expect(report.getByText("Вне проекта")).toBeInTheDocument();
    expect(report.getByText("5 ч")).toBeInTheDocument();
    expect(report.getByText("2 ч")).toBeInTheDocument();
    expect(report.getByText("Факт")).toBeInTheDocument();
    expect(report.getByText("3 ч")).toBeInTheDocument();
  });

  it("normalizes a project filter from another workspace before building the view", () => {
    const fixture = stateForView();
    const foreignProject = fixture.state.projects.find(
      (project) => project.id === SEED_IDS.projects.portal,
    )!;
    foreignProject.workspaceId = "workspace-foreign";
    const foreignItem = fixture.state.workItems.find(
      (item) => item.projectId === foreignProject.id,
    )!;
    foreignItem.statusId = SEED_IDS.statuses.todo;
    foreignItem.archivedAt = undefined;
    foreignItem.remainingEstimateMinutes = 600;
    foreignItem.title = "Foreign workspace task";
    window.history.replaceState(
      {},
      "",
      `/resources?rproject=${foreignProject.id}`,
    );

    const { view } = renderView({ state: fixture.state });
    const ui = within(view.container);

    expect(ui.queryByText("Foreign workspace task")).not.toBeInTheDocument();
  });
});
