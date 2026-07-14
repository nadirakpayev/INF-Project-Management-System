import { cleanup, render, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createSeedState, SEED_IDS } from "../../data/seed";
import {
  RESOURCE_ANNOUNCEMENTS,
  RESOURCE_SCREEN_READER_INSTRUCTIONS,
  getResourceDropSchedule,
  resourceCollisionDetection,
  resourceKeyboardCoordinates,
} from "./resource-dnd";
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

function dndRect(left: number, top: number, width = 100, height = 50) {
  return {
    bottom: top + height,
    height,
    left,
    right: left + width,
    top,
    width,
  };
}

function dropContainer(
  id: string,
  data: {
    date: string;
    dateLabel: string;
    userId: string;
    userName: string;
  },
) {
  return {
    data: { current: data },
    disabled: false,
    id,
    key: id,
    node: { current: null },
    rect: { current: null },
  };
}

describe("ResourcePlanningView drag and drop", () => {
  it("разделяет ссылку задачи и отдельную drag handle", async () => {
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
    const taskLink = ui.getByRole("link", { name: "PM-1: открыть задачу" });
    const dragHandle = ui.getByRole("button", {
      name: "Перенести PM-1 в плане ресурсов",
    });

    expect(taskLink).not.toBe(dragHandle);
    expect(taskLink).toHaveAttribute("href", "/browse/PM-1");
    expect(dragHandle).toHaveAttribute(
      "aria-roledescription",
      "перетаскиваемая задача",
    );

    await userEvent.click(taskLink);

    expect(onOpenWorkItem).toHaveBeenCalledWith("work-item-pm-1");
  });

  it("не разрешает перетаскивать задачу без оставшейся оценки", () => {
    const missingEstimateState = createSeedState(
      new Date("2026-07-13T09:00:00.000Z"),
    );
    missingEstimateState.workItems = missingEstimateState.workItems.map((item) =>
      item.id === "work-item-pm-6"
        ? {
            ...item,
            originalEstimateMinutes: undefined,
            remainingEstimateMinutes: undefined,
          }
        : item,
    );
    const view = render(
      <ResourcePlanningView
        canSchedule
        initialRangeWeeks={2}
        scope={{ kind: "WORKSPACE", workspaceId: SEED_IDS.workspace }}
        state={missingEstimateState}
        today="2026-07-13"
        onOpenWorkItem={vi.fn()}
        onScheduleWorkItem={vi.fn()}
      />,
    );
    const handle = within(view.container).getByRole("button", {
      name: "Сначала задайте оставшуюся оценку для PM-6",
    });

    expect(handle).toBeDisabled();
    expect(handle).toHaveAttribute(
      "title",
      "Нельзя запланировать: сначала задайте оставшуюся оценку",
    );
    expect(handle.closest(".resource-pool-item")).toHaveAttribute(
      "data-missing-estimate",
      "true",
    );
  });

  it("не создаёт UI-команду для drop в исходную ячейку", () => {
    const workItem = {
      ...state.workItems.find((item) => item.id === "work-item-pm-4")!,
      assigneeId: SEED_IDS.users.daniyar,
      startDate: "2026-07-13" as const,
      dueDate: "2026-07-15" as const,
    };

    expect(
      getResourceDropSchedule(
        workItem,
        SEED_IDS.users.daniyar,
        "2026-07-13",
        { date: "2026-07-13", userId: SEED_IDS.users.daniyar },
      ),
    ).toBeUndefined();
    expect(
      getResourceDropSchedule(
        { ...workItem, planningBucket: "BACKLOG" },
        SEED_IDS.users.daniyar,
        "2026-07-13",
      ),
    ).toEqual({
      assigneeId: SEED_IDS.users.daniyar,
      startDate: "2026-07-13",
      dueDate: "2026-07-15",
    });
    expect(
      getResourceDropSchedule(
        workItem,
        SEED_IDS.users.daniyar,
        "2026-07-13",
      ),
    ).toBeUndefined();
    expect(
      getResourceDropSchedule(
        workItem,
        SEED_IDS.users.maria,
        "2026-07-17",
      ),
    ).toEqual({
      assigneeId: SEED_IDS.users.maria,
      startDate: "2026-07-17",
      dueDate: "2026-07-21",
    });
  });

  it("выбирает pointer target раньше центра длинной полосы и сохраняет fallback", () => {
    const firstData = {
      date: "2026-07-13",
      dateLabel: "13 июля 2026 г.",
      userId: SEED_IDS.users.alina,
      userName: "Алина Соколова",
    };
    const secondData = { ...firstData, date: "2026-07-14", dateLabel: "14 июля 2026 г." };
    const first = dropContainer("day-first", firstData);
    const second = dropContainer("day-second", secondData);
    const firstRect = dndRect(0, 0);
    const secondRect = dndRect(100, 0);
    const base = {
      active: {
        data: {
          current: {
            workItemId: "work-item-pm-1",
            workItemKey: "PM-1",
            workItemTitle: "Интерактивный MVP системы",
          },
        },
        id: "resource-bar:work-item-pm-1",
        rect: { current: { initial: firstRect, translated: null } },
      },
      collisionRect: firstRect,
      droppableContainers: [first, second],
      droppableRects: new Map([
        [first.id, firstRect],
        [second.id, secondRect],
      ]),
    };

    expect(
      resourceCollisionDetection({
        ...base,
        pointerCoordinates: { x: 150, y: 25 },
      } as never)[0]?.id,
    ).toBe(second.id);
    expect(
      resourceCollisionDetection({
        ...base,
        pointerCoordinates: { x: 350, y: 25 },
      } as never),
    ).toEqual([]);
    expect(
      resourceCollisionDetection({
        ...base,
        pointerCoordinates: null,
      } as never)[0]?.id,
    ).toBe(first.id);
  });

  it("держит keyboard grab в исходной ячейке и двигается ровно на один день", () => {
    const firstData = {
      date: "2026-07-13",
      dateLabel: "13 июля 2026 г.",
      userId: SEED_IDS.users.alina,
      userName: "Алина Соколова",
    };
    const secondData = { ...firstData, date: "2026-07-14", dateLabel: "14 июля 2026 г." };
    const first = dropContainer("day-first", firstData);
    const second = dropContainer("day-second", secondData);
    const firstRect = dndRect(0, 0);
    const secondRect = dndRect(100, 0);
    const active = {
      data: {
        current: {
          sourceAnchor: {
            date: firstData.date,
            userId: firstData.userId,
          },
          workItemId: "work-item-pm-1",
          workItemKey: "PM-1",
          workItemTitle: "Интерактивный MVP системы",
        },
      },
      id: "resource-bar:work-item-pm-1",
      rect: { current: { initial: firstRect, translated: null } },
    };

    expect(
      resourceCollisionDetection({
        active,
        collisionRect: firstRect,
        droppableContainers: [first, second],
        droppableRects: new Map([
          [first.id, firstRect],
          [second.id, secondRect],
        ]),
        pointerCoordinates: null,
      } as never)[0]?.id,
    ).toBe(first.id);
    expect(
      resourceCollisionDetection({
        active,
        collisionRect: { ...firstRect, left: 100, right: 200 },
        droppableContainers: [first, second],
        droppableRects: new Map([
          [first.id, firstRect],
          [second.id, secondRect],
        ]),
        pointerCoordinates: null,
      } as never)[0]?.id,
    ).toBe(second.id);

    const coordinates = resourceKeyboardCoordinates(
      new KeyboardEvent("keydown", { code: "ArrowRight" }),
      {
        context: {
          active,
          collisionRect: firstRect,
          droppableContainers: { getEnabled: () => [first, second] },
          droppableRects: new Map([
            [first.id, firstRect],
            [second.id, secondRect],
          ]),
          over: { data: first.data, id: first.id, rect: firstRect },
        } as never,
        currentCoordinates: { x: 0, y: 0 },
        active: active.id,
      },
    );

    expect(coordinates).toEqual({ x: 100, y: 0 });
  });

  it("озвучивает перенос по-русски без внутренних id", () => {
    const active = {
      data: {
        current: {
          sourceAnchor: {
            date: "2026-07-13",
            userId: SEED_IDS.users.alina,
          },
          workItemId: "work-item-pm-1",
          workItemKey: "PM-1",
          workItemTitle: "Интерактивный MVP системы",
        },
      },
      id: "resource-bar:work-item-pm-1",
    };
    const sameCell = {
      data: {
        current: {
          date: "2026-07-13",
          dateLabel: "13 июля 2026 г.",
          userId: SEED_IDS.users.alina,
          userName: "Алина Соколова",
        },
      },
      id: "resource-day:user-alina:2026-07-13",
    };
    const nextCell = {
      data: {
        current: {
          date: "2026-07-14",
          dateLabel: "14 июля 2026 г.",
          userId: SEED_IDS.users.maria,
          userName: "Мария Волкова",
        },
      },
      id: "resource-day:user-maria:2026-07-14",
    };

    expect(
      RESOURCE_ANNOUNCEMENTS.onDragEnd({
        active: active as never,
        over: sameCell as never,
      }),
    ).toBe("Задача PM-1 осталась без изменений.");
    const moved = RESOURCE_ANNOUNCEMENTS.onDragEnd({
      active: active as never,
      over: nextCell as never,
    });
    expect(moved).toBe(
      "Задача PM-1 перенесена: Мария Волкова, 14 июля 2026 г.",
    );
    expect(moved).not.toContain("work-item");
    expect(RESOURCE_SCREEN_READER_INSTRUCTIONS.draggable).toContain(
      "стрелками вверх и вниз — сотрудника",
    );
  });
});
