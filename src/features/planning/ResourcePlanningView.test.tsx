import { cleanup, render, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createSeedState, SEED_IDS } from "../../data/seed";
import { ResourcePlanningView } from "./ResourcePlanningView";

const state = createSeedState(new Date("2026-07-13T09:00:00.000Z"));

afterEach(cleanup);

describe("ResourcePlanningView scopes", () => {
  it("открывает карточки обычным кликом и оставляет адрес задачи настоящей ссылкой", async () => {
    const onOpenWorkItem = vi.fn();
    const view = render(
      <ResourcePlanningView
        canSchedule
        initialRangeWeeks={2}
        scope={{ kind: "WORKSPACE", workspaceId: SEED_IDS.workspace }}
        state={state}
        today="2026-07-13"
        onOpenWorkItem={onOpenWorkItem}
        onScheduleWorkItem={vi.fn()}
      />,
    );
    const ui = within(view.container);
    const taskLink = ui.getAllByRole("link", {
      name: /открыть задачу/,
    })[0]!;

    expect(taskLink.getAttribute("href")).toMatch(/^\/browse\/[A-Z]+-\d+$/);

    await userEvent.click(taskLink);

    expect(onOpenWorkItem).toHaveBeenCalledOnce();
    expect(onOpenWorkItem).toHaveBeenCalledWith(expect.any(String));
  });

  it("показывает общий сквозной план с проектным фильтром и двухнедельным диапазоном", () => {
    const view = render(
      <ResourcePlanningView
        canSchedule
        initialRangeWeeks={2}
        scope={{ kind: "WORKSPACE", workspaceId: SEED_IDS.workspace }}
        state={state}
        today="2026-07-13"
        onOpenWorkItem={vi.fn()}
        onScheduleWorkItem={vi.fn()}
      />,
    );
    const ui = within(view.container);

    expect(
      ui.getByRole("heading", { name: "Ресурсы портфеля" }),
    ).toBeInTheDocument();
    expect(
      ui.getByRole("button", {
        name: "Фильтр планирования по проекту: Все активные проекты. Изменить",
      }),
    ).toBeInTheDocument();
    expect(
      ui.getByRole("region", { name: "Сквозной план ресурсов" }),
    ).toBeInTheDocument();
    expect(view.container.querySelectorAll(".resource-grid__days time")).toHaveLength(
      10,
    );
    expect(view.container.querySelector("select")).toBeNull();
  });

  it("в проекте показывает свою работу и сообщает о внешней загрузке", () => {
    const view = render(
      <ResourcePlanningView
        canSchedule
        scope={{ kind: "PROJECT", projectId: SEED_IDS.projects.pmSystem }}
        state={state}
        today="2026-07-13"
        onOpenWorkItem={vi.fn()}
        onScheduleWorkItem={vi.fn()}
      />,
    );
    const ui = within(view.container);

    expect(ui.getByRole("heading", { name: "План ресурсов" })).toBeInTheDocument();
    expect(
      ui.getByText(/задачи проекта и сквозная доступность команды/),
    ).toBeInTheDocument();
    expect(view.container).toHaveTextContent(/в других/);
    expect(
      ui.queryByRole("button", {
        name: /Фильтр планирования по проекту/,
      }),
    ).not.toBeInTheDocument();
  });

  it("фильтр перегруза оставляет понятное пустое состояние", async () => {
    const view = render(
      <ResourcePlanningView
        canSchedule={false}
        scope={{ kind: "WORKSPACE", workspaceId: SEED_IDS.workspace }}
        state={state}
        today="2026-07-13"
        onOpenWorkItem={vi.fn()}
        onScheduleWorkItem={vi.fn()}
      />,
    );
    const ui = within(view.container);
    const filter = ui.getByRole("button", { name: /Только перегруз/ });

    await userEvent.click(filter);

    expect(filter).toHaveAttribute("aria-pressed", "true");
    expect(ui.getByText("Ресурсы не найдены")).toBeInTheDocument();
    expect(
      ui.getAllByRole("button", { name: /Планирование .* недоступно/ }).length,
    ).toBeGreaterThan(0);
  });

  it("показывает в табеле факт выбранного проекта, сохраняя внешний факт вне среза", async () => {
    const scopedState = createSeedState(
      new Date("2026-07-13T09:00:00.000Z"),
    );
    scopedState.worklogs.push({
      id: "worklog-portal-current-period",
      createdAt: "2026-07-13T09:00:00.000Z",
      updatedAt: "2026-07-13T09:00:00.000Z",
      workItemId: "work-item-portal-2",
      authorId: SEED_IDS.users.daniyar,
      workDate: "2026-07-13",
      durationMinutes: 600,
      description: "Внешний факт для проверки проектного среза.",
    });
    const view = render(
      <ResourcePlanningView
        canSchedule
        scope={{ kind: "WORKSPACE", workspaceId: SEED_IDS.workspace }}
        state={scopedState}
        today="2026-07-13"
        onOpenWorkItem={vi.fn()}
        onScheduleWorkItem={vi.fn()}
      />,
    );
    const ui = within(view.container);

    await userEvent.click(
      ui.getByRole("button", {
        name: "Фильтр планирования по проекту: Все активные проекты. Изменить",
      }),
    );
    await userEvent.click(
      within(document.body).getByRole("option", {
        name: /Запуск PM-системыPM · фокус без потери внешней загрузки/,
      }),
    );
    await userEvent.click(ui.getByRole("tab", { name: "Табель" }));

    const daniyarRow = ui.getByRole("row", { name: /Данияр Ким/ });
    expect(within(daniyarRow).getAllByRole("cell").at(-1)).toHaveTextContent(
      "3 ч",
    );
    expect(view.container).toHaveTextContent("выбранному срезу портфеля");
  });

  it("переключает вкладки стрелками и связывает их с tabpanel", async () => {
    const view = render(
      <ResourcePlanningView
        canSchedule
        scope={{ kind: "WORKSPACE", workspaceId: SEED_IDS.workspace }}
        state={state}
        today="2026-07-13"
        onOpenWorkItem={vi.fn()}
        onScheduleWorkItem={vi.fn()}
      />,
    );
    const ui = within(view.container);
    const plannerTab = ui.getByRole("tab", { name: "Планировщик" });

    plannerTab.focus();
    await userEvent.keyboard("{ArrowRight}");

    const timesheetTab = ui.getByRole("tab", { name: "Табель" });
    expect(timesheetTab).toHaveAttribute("aria-selected", "true");
    expect(timesheetTab).toHaveFocus();
    expect(ui.getByRole("tabpanel")).toHaveAttribute(
      "aria-labelledby",
      timesheetTab.id,
    );
  });
});
