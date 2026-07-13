import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { WorkItemHierarchyItem } from "./WorkItemHierarchySection";
import { WorkItemHierarchySection } from "./WorkItemHierarchySection";

const epicType = {
  color: "#6554c0",
  icon: "layers",
  key: "EPIC",
  name: "Эпик",
} as const;

const taskType = {
  color: "#0c66e4",
  icon: "square-check",
  key: "TASK",
  name: "Задача",
} as const;

const subtaskType = {
  color: "#0b8f71",
  icon: "corner-down-right",
  key: "SUBTASK",
  name: "Подзадача",
} as const;

const parent: WorkItemHierarchyItem = {
  id: "epic-1",
  key: "PM-1",
  status: { category: "IN_PROGRESS", color: "#0c66e4", name: "В работе" },
  title: "Запуск нового кабинета",
  type: epicType,
};

const childItems: WorkItemHierarchyItem[] = [
  {
    childCount: 2,
    id: "task-1",
    key: "PM-12",
    status: { category: "DONE", color: "#0b8f71", name: "Готово" },
    title: "Подготовить навигацию",
    type: taskType,
  },
  {
    id: "subtask-1",
    key: "PM-13",
    status: { category: "TODO", color: "#626f86", name: "К выполнению" },
    title: "Проверить мобильную версию",
    type: subtaskType,
  },
];

afterEach(cleanup);

describe("WorkItemHierarchySection", () => {
  it("показывает родителя, прямых детей и прогресс выполнения", async () => {
    const user = userEvent.setup();
    const onOpenItem = vi.fn();
    const onAddChild = vi.fn();

    render(
      <WorkItemHierarchySection
        addActionLabel="Добавить подзадачу"
        ancestors={[parent]}
        childItems={childItems}
        childrenLabel="Подзадачи"
        onAddChild={onAddChild}
        onOpenItem={onOpenItem}
      />,
    );

    expect(screen.getByRole("navigation", { name: "Родительские задачи" })).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Выполнено подзадач" })).toHaveAttribute(
      "value",
      "1",
    );
    expect(screen.getByText("1 из 2 выполнено")).toBeInTheDocument();
    expect(screen.getByText("2 подзадачи")).toBeInTheDocument();
    expect(screen.getByText("Подзадачи")).toBeInTheDocument();
    expect(screen.getByText("Подзадача")).toBeInTheDocument();

    await user.click(screen.getByTitle("PM-1: Запуск нового кабинета"));
    const subtaskLink = screen.getByRole("link", {
      name: "Открыть PM-13: Проверить мобильную версию",
    });
    expect(subtaskLink).toHaveAttribute("href", "/browse/PM-13");
    await user.click(subtaskLink);
    await user.click(screen.getByRole("button", { name: "Добавить подзадачу" }));

    expect(onOpenItem).toHaveBeenNthCalledWith(1, "epic-1");
    expect(onOpenItem).toHaveBeenNthCalledWith(2, "subtask-1");
    expect(onAddChild).toHaveBeenCalledOnce();
  });

  it("показывает доступное пустое состояние без неразрешённых действий", () => {
    render(
      <WorkItemHierarchySection
        childItems={[]}
        onOpenItem={vi.fn()}
      />,
    );

    expect(screen.getByText("Эта задача находится на верхнем уровне.")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Дочерних задач пока нет");
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Добавить дочернюю" })).not.toBeInTheDocument();
  });

  it("для подзадачи оставляет только цепочку родителей", () => {
    render(
      <WorkItemHierarchySection
        ancestors={[parent]}
        childItems={[]}
        hideChildren
        onOpenItem={vi.fn()}
      />,
    );

    expect(screen.getByRole("navigation", { name: "Родительские задачи" })).toBeInTheDocument();
    expect(screen.queryByText("Дочерние задачи")).not.toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
