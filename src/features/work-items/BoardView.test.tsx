import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { BoardColumn } from "../../domain/types";
import type { WorkItemView } from "./view-model";
import { BoardView, type BoardMoveDestination } from "./BoardView";

interface DndHarnessProps {
  accessibility?: {
    announcements?: {
      onDragCancel: (event: { active: { id: string } }) => string | undefined;
      onDragEnd: (event: {
        active: { id: string };
        over: { id: string } | null;
      }) => string | undefined;
      onDragOver: (event: {
        active: { id: string };
        over: { id: string } | null;
      }) => string | undefined;
      onDragStart: (event: { active: { id: string } }) => string | undefined;
    };
    screenReaderInstructions?: { draggable: string };
  };
  onDragCancel?: () => void;
  onDragEnd?: (event: {
    active: { id: string };
    over: { id: string } | null;
  }) => void;
  onDragStart?: (event: { active: { id: string } }) => void;
}

const dndHarness = vi.hoisted(() => ({
  overId: undefined as string | undefined,
  props: undefined as DndHarnessProps | undefined,
  setActivatorNodeRef: vi.fn(),
}));

vi.mock("@dnd-kit/core", () => {
  return {
    DndContext: ({
      children,
      ...props
    }: {
      children?: ReactNode;
    } & DndHarnessProps) => {
      dndHarness.props = props;
      return children;
    },
    KeyboardSensor: function KeyboardSensor() {},
    PointerSensor: function PointerSensor() {},
    closestCenter: vi.fn(),
    pointerWithin: vi.fn(),
    useDraggable: () => ({
      attributes: {
        "aria-disabled": false,
        "aria-roledescription": "draggable",
      },
      isDragging: false,
      listeners: { onKeyDown: vi.fn(), onPointerDown: vi.fn() },
      setActivatorNodeRef: dndHarness.setActivatorNodeRef,
      setNodeRef: vi.fn(),
      transform: null,
    }),
    useDroppable: ({ id }: { id: string }) => ({
      isOver: dndHarness.overId === id,
      setNodeRef: vi.fn(),
    }),
    useSensor: vi.fn(),
    useSensors: () => [],
  };
});

const now = "2026-07-14T08:00:00.000Z";

function makeColumn(
  id: string,
  name: string,
  order: number,
  mappedStatusIds: string[],
): BoardColumn {
  return {
    id,
    createdAt: now,
    updatedAt: now,
    mappedStatusIds,
    name,
    order,
  };
}

function makeView(id: string, statusId: string, sequence: number): WorkItemView {
  const reporter = {
    id: "user-1",
    avatarColor: "#0c66e4",
    createdAt: now,
    displayName: "Ирина Волкова",
    email: "irina@example.test",
    status: "ACTIVE" as const,
    updatedAt: now,
  };

  return {
    childCount: 0,
    commentCount: 0,
    completedChildCount: 0,
    item: {
      id,
      createdAt: now,
      labels: [],
      planningBucket: "ACTIVE",
      priority: "MEDIUM",
      projectId: "project-1",
      reporterId: reporter.id,
      sequence,
      statusId,
      title: `Задача ${sequence}`,
      typeId: "type-task",
      updatedAt: now,
    },
    key: `PM-${sequence}`,
    project: {
      id: "project-1",
      createdAt: now,
      health: "ON_TRACK",
      key: "PM",
      name: "Project management",
      ownerId: reporter.id,
      status: "ACTIVE",
      teamId: "team-1",
      typeSchemeId: "type-scheme-1",
      updatedAt: now,
      workflowSchemeId: "workflow-scheme-1",
      workspaceId: "workspace-1",
    },
    reporter,
    status: {
      id: statusId,
      category: statusId === "done" ? "DONE" : "IN_PROGRESS",
      color: "#0c66e4",
      createdAt: now,
      key: statusId.toUpperCase(),
      name: statusId,
      order: sequence,
      updatedAt: now,
      workflowId: "workflow-1",
    },
    type: {
      id: "type-task",
      allowedParentTypeIds: [],
      canBeStandalone: true,
      createdAt: now,
      hierarchyLevel: 2,
      icon: "square-check",
      key: "TASK",
      name: "Задача",
      updatedAt: now,
    },
  };
}

const columns = [
  makeColumn("todo", "К выполнению", 1, ["todo"]),
  makeColumn("progress", "В работе", 2, ["progress"]),
  makeColumn("done", "Готово", 3, ["done"]),
];

function renderBoard({
  canEdit = true,
  getMoveValidation = vi.fn(() => ({ allowed: true, state: "ALLOWED" as const })),
  onInvalidMove = vi.fn(),
  onMove = vi.fn(),
  testColumns = columns,
  views = [makeView("item-1", "todo", 1)],
}: {
  canEdit?: boolean;
  getMoveValidation?: (
    workItemId: string,
    destination: BoardMoveDestination,
  ) => { allowed: boolean; reason?: string; state: "ALLOWED" | "BLOCKED" | "CURRENT" };
  onInvalidMove?: (reason: string) => void;
  onMove?: (workItemId: string, destination: BoardMoveDestination) => void;
  testColumns?: BoardColumn[];
  views?: WorkItemView[];
} = {}) {
  render(
    <BoardView
      canEdit={canEdit}
      columns={testColumns}
      getMoveValidation={getMoveValidation}
      onCreateInColumn={vi.fn()}
      onInvalidMove={onInvalidMove}
      onMove={onMove}
      onOpenItem={vi.fn()}
      views={views}
    />,
  );

  return { getMoveValidation, onInvalidMove, onMove };
}

beforeEach(() => {
  dndHarness.overId = undefined;
  dndHarness.props = undefined;
  dndHarness.setActivatorNodeRef.mockClear();
});

afterEach(cleanup);

describe("BoardView workflow transitions", () => {
  it("показывает текущую, разрешённую и заблокированную колонки во время переноса", () => {
    const getMoveValidation = vi.fn(
      (_workItemId: string, destination: BoardMoveDestination) => {
        if (destination.statusIds?.includes("todo")) {
          return { allowed: true, state: "CURRENT" as const };
        }
        if (destination.statusIds?.includes("progress")) {
          return { allowed: true, state: "ALLOWED" as const };
        }
        return {
          allowed: false,
          reason: "Сначала переведите задачу в работу.",
          state: "BLOCKED" as const,
        };
      },
    );

    dndHarness.overId = "status:done";
    renderBoard({ getMoveValidation });

    act(() => {
      dndHarness.props?.onDragStart?.({ active: { id: "item-1" } });
    });

    expect(screen.getByRole("region", { name: "К выполнению: 1" })).toHaveAttribute(
      "data-drop-state",
      "CURRENT",
    );
    expect(screen.getByRole("region", { name: "В работе: 0" })).toHaveAttribute(
      "data-drop-state",
      "ALLOWED",
    );
    const blockedColumn = screen.getByRole("region", { name: "Готово: 0" });
    expect(blockedColumn).toHaveAttribute(
      "data-drop-state",
      "BLOCKED",
    );
    expect(within(blockedColumn).getByText("Переход недоступен")).toBeInTheDocument();

    expect(getMoveValidation).toHaveBeenCalledWith(
      "item-1",
      expect.objectContaining({ statusIds: ["todo"] }),
    );
  });

  it("объясняет запрещённый переход и не вызывает изменение задачи", async () => {
    const user = userEvent.setup();
    const getMoveValidation = vi.fn(
      (_workItemId: string, destination: BoardMoveDestination) =>
        destination.statusIds?.includes("done")
          ? {
              allowed: false,
              reason: "Из статуса «К выполнению» нельзя сразу перейти в «Готово».",
              state: "BLOCKED" as const,
            }
          : { allowed: true, state: "CURRENT" as const },
    );
    const onInvalidMove = vi.fn();
    const onMove = vi.fn();

    renderBoard({ getMoveValidation, onInvalidMove, onMove });

    act(() => {
      dndHarness.props?.onDragEnd?.({
        active: { id: "item-1" },
        over: { id: "status:done" },
      });
    });

    expect(onMove).not.toHaveBeenCalled();
    expect(onInvalidMove).toHaveBeenCalledOnce();
    expect(onInvalidMove).toHaveBeenCalledWith(
      "Из статуса «К выполнению» нельзя сразу перейти в «Готово».",
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Из статуса «К выполнению» нельзя сразу перейти в «Готово».",
    );
    expect(
      within(screen.getByRole("region", { name: "К выполнению: 1" })).getByText(
        "Задача 1",
      ),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Понятно" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("отображает и передаёт все статусы, сопоставленные одной колонке", () => {
    const multiStatusColumns = [
      makeColumn("todo", "К выполнению", 1, ["todo"]),
      makeColumn("active", "В работе", 2, ["review", "progress"]),
    ];
    const views = [
      makeView("item-1", "todo", 1),
      makeView("item-2", "progress", 2),
      makeView("item-3", "review", 3),
    ];
    const onMove = vi.fn();
    const getMoveValidation = vi.fn(() => ({
      allowed: true,
      state: "ALLOWED" as const,
    }));

    renderBoard({
      getMoveValidation,
      onMove,
      testColumns: multiStatusColumns,
      views,
    });

    const activeColumn = screen.getByRole("region", { name: "В работе: 2" });
    expect(within(activeColumn).getByText("Задача 2")).toBeInTheDocument();
    expect(within(activeColumn).getByText("Задача 3")).toBeInTheDocument();

    act(() => {
      dndHarness.props?.onDragEnd?.({
        active: { id: "item-1" },
        over: { id: "status:active" },
      });
    });

    expect(getMoveValidation).toHaveBeenCalledWith("item-1", {
      columnName: "В работе",
      planningBucket: "ACTIVE",
      statusId: "review",
      statusIds: ["review", "progress"],
    });
    expect(onMove).toHaveBeenCalledOnce();
    expect(onMove).toHaveBeenCalledWith("item-1", {
      columnName: "В работе",
      planningBucket: "ACTIVE",
      statusId: "review",
      statusIds: ["review", "progress"],
    });
  });

  it("отменяет перенос и очищает состояния колонок без изменения задачи", () => {
    const onMove = vi.fn();
    renderBoard({ onMove });

    act(() => {
      dndHarness.props?.onDragStart?.({ active: { id: "item-1" } });
    });
    expect(screen.getByRole("region", { name: "К выполнению: 1" })).toHaveAttribute(
      "data-drop-state",
    );

    act(() => {
      dndHarness.props?.onDragCancel?.();
    });

    for (const column of screen.getAllByRole("region")) {
      expect(column).not.toHaveAttribute("data-drop-state");
    }
    expect(onMove).not.toHaveBeenCalled();
  });

  it("не изменяет задачу при завершении переноса вне колонок", () => {
    const onMove = vi.fn();
    renderBoard({ onMove });

    act(() => {
      dndHarness.props?.onDragEnd?.({
        active: { id: "item-1" },
        over: null,
      });
    });

    expect(onMove).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("BoardView drag accessibility", () => {
  it("оставляет ссылку обычной и переносит DnD-атрибуты на отдельный handle", () => {
    renderBoard();

    const link = document.querySelector<HTMLAnchorElement>('a[href="/browse/PM-1"]');
    const handle = screen.getByRole("button", { name: "Перетащить задачу PM-1" });

    expect(link).toBeInTheDocument();
    expect(link).not.toHaveAttribute("aria-disabled");
    expect(link).not.toHaveAttribute("aria-roledescription");
    expect(handle).toHaveAttribute("aria-disabled", "false");
    expect(handle).toHaveAttribute("aria-roledescription", "draggable");
    expect(handle.closest("a")).toBeNull();
    expect(dndHarness.setActivatorNodeRef).toHaveBeenCalled();
  });

  it("не помечает ссылку Viewer как disabled и не показывает drag handle", () => {
    renderBoard({ canEdit: false });

    const link = document.querySelector<HTMLAnchorElement>('a[href="/browse/PM-1"]');

    expect(link).toBeInTheDocument();
    expect(link).not.toHaveAttribute("aria-disabled");
    expect(link).not.toHaveAttribute("aria-roledescription");
    expect(
      screen.queryByRole("button", { name: "Перетащить задачу PM-1" }),
    ).not.toBeInTheDocument();
  });

  it("передаёт русские инструкции и озвучивает workflow validation", () => {
    const getMoveValidation = vi.fn(
      (_workItemId: string, destination: BoardMoveDestination) =>
        destination.statusIds?.includes("done")
          ? {
              allowed: false,
              reason: "Сначала переведите задачу в работу.",
              state: "BLOCKED" as const,
            }
          : { allowed: true, state: "ALLOWED" as const },
    );
    renderBoard({ getMoveValidation });

    const accessibility = dndHarness.props?.accessibility;
    expect(accessibility?.screenReaderInstructions?.draggable).toContain(
      "Чтобы переместить задачу, нажмите Пробел или Enter.",
    );
    expect(
      accessibility?.announcements?.onDragStart({ active: { id: "item-1" } }),
    ).toBe("Задача PM-1 «Задача 1» выбрана для перемещения.");
    expect(
      accessibility?.announcements?.onDragOver({
        active: { id: "item-1" },
        over: { id: "status:done" },
      }),
    ).toBe(
      "Колонка «Готово»: переход недоступен. Сначала переведите задачу в работу.",
    );
    expect(
      accessibility?.announcements?.onDragCancel({ active: { id: "item-1" } }),
    ).toBe("Перемещение задачи PM-1 «Задача 1» отменено.");
  });

  it("показывает устойчивое пустое состояние без DnD-контекста", () => {
    renderBoard({ testColumns: [], views: [] });

    expect(screen.getByRole("status")).toHaveTextContent("Доска пока не настроена");
    expect(screen.getByRole("status")).toHaveTextContent(
      "Добавьте хотя бы одну колонку",
    );
    expect(dndHarness.props).toBeUndefined();
  });
});
