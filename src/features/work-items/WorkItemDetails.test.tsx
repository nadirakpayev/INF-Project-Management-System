import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { TaskViewMode } from "../../app/preferences";
import { createSeedState } from "../../data/seed";
import type { ActionResult } from "../../domain/action-result";
import type { LogWorkInput } from "../../domain/commands";
import type { BudgetService, Comment } from "../../domain/types";
import { getAvailableTransitionsForItem } from "../../domain/workflow";
import { buildWorkItemView, type WorkItemView } from "./view-model";
import {
  WorkItemDetails,
  type AddCommentInput,
  type WorkItemUpdateInput,
} from "./WorkItemDetails";

const state = createSeedState(new Date("2026-07-13T09:00:00.000Z"));
const item = state.workItems.find((candidate) => !candidate.archivedAt)!;
const view = buildWorkItemView(state, item);

afterEach(cleanup);

interface HarnessProps {
  canEdit?: boolean;
  canManageFinancials?: boolean;
  canWatch?: boolean;
  budgetServices?: BudgetService[];
  comments?: Comment[];
  initialMode?: TaskViewMode;
  initialWatcherCount?: number;
  initialWatching?: boolean;
  itemView?: WorkItemView;
  onAddComment?: (input: AddCommentInput) => ActionResult;
  onDismiss?: () => void;
  onModeChange?: (mode: TaskViewMode) => void;
  onLogWork?: (input: LogWorkInput) => boolean;
  onSave?: (updates: WorkItemUpdateInput) => ActionResult;
  onStartTimer?: () => boolean;
  onToggleWatch?: () => void;
}

function Harness({
  canEdit = true,
  canManageFinancials = false,
  canWatch = true,
  budgetServices = [],
  comments = state.comments.filter((comment) => comment.workItemId === item.id),
  initialMode = "PANEL",
  initialWatcherCount = 2,
  initialWatching = false,
  itemView = view,
  onAddComment = vi.fn(() => true),
  onDismiss = vi.fn(),
  onModeChange = vi.fn(),
  onLogWork = vi.fn(() => true),
  onSave = vi.fn(() => true),
  onStartTimer = vi.fn(() => true),
  onToggleWatch = vi.fn(),
}: HarnessProps) {
  const [mode, setMode] = useState<TaskViewMode>(initialMode);
  const [isWatching, setIsWatching] = useState(initialWatching);
  const [watcherCount, setWatcherCount] = useState(initialWatcherCount);

  return (
    <WorkItemDetails
      activities={state.activityEvents.filter(
        (activity) => activity.entityId === item.id,
      )}
      availableTransitions={getAvailableTransitionsForItem(state, item)}
      canComment
      canEdit={canEdit}
      canManageFinancials={canManageFinancials}
      canManageWorklogs={canEdit}
      canMove={canEdit}
      canTrackTime={canEdit}
      canWatch={canWatch}
      comments={comments}
      budgetServices={budgetServices}
      currentUserId={state.currentUserId}
      hierarchyAncestors={[]}
      hierarchyChildren={[]}
      isWatching={isWatching}
      mode={mode}
      panelAvailable
      panelWidth={520}
      projectItems={state.workItems.filter(
        (candidate) => candidate.projectId === item.projectId,
      )}
      returnFocusRef={createRef<HTMLElement>()}
      stages={state.stages}
      types={state.workItemTypes}
      users={state.users}
      view={itemView}
      onAddComment={onAddComment}
      onArchive={vi.fn()}
      onDismiss={onDismiss}
      onDeleteWorklog={vi.fn(() => true)}
      onDiscardTimer={vi.fn(() => true)}
      onLogWork={onLogWork}
      onModeChange={(nextMode) => {
        onModeChange(nextMode);
        setMode(nextMode);
      }}
      onMove={vi.fn()}
      onOpenRelatedItem={vi.fn()}
      onPanelWidthChange={vi.fn()}
      onSave={onSave}
      onStartTimer={onStartTimer}
      onStopTimer={vi.fn(() => true)}
      onToggleBucket={vi.fn()}
      onToggleWatch={() => {
        onToggleWatch();
        setWatcherCount((current) =>
          Math.max(0, current + (isWatching ? -1 : 1)),
        );
        setIsWatching((current) => !current);
      }}
      onTransition={vi.fn()}
      onUpdateWorklog={vi.fn(() => true)}
      watcherCount={watcherCount}
      worklogs={state.worklogs}
    />
  );
}

describe("work item details release 0.4", () => {
  it("переключает наблюдение и показывает актуальное число наблюдателей", async () => {
    const user = userEvent.setup();
    const onToggleWatch = vi.fn();
    render(
      <Harness
        initialWatcherCount={2}
        initialWatching={false}
        onToggleWatch={onToggleWatch}
      />,
    );

    const watchButton = screen.getByRole("button", {
      name: "Наблюдать за задачей. Наблюдателей: 2",
    });
    expect(watchButton).toHaveAttribute("aria-pressed", "false");
    await user.click(watchButton);

    expect(onToggleWatch).toHaveBeenCalledOnce();
    const unwatchButton = screen.getByRole("button", {
      name: "Перестать наблюдать за задачей. Наблюдателей: 3",
    });
    expect(unwatchButton).toHaveAttribute("aria-pressed", "true");
    expect(unwatchButton).toHaveTextContent("Вы наблюдаете");

    await user.click(unwatchButton);
    expect(onToggleWatch).toHaveBeenCalledTimes(2);
    expect(
      screen.getByRole("button", {
        name: "Наблюдать за задачей. Наблюдателей: 2",
      }),
    ).toHaveAttribute("aria-pressed", "false");
  });

  it("не позволяет менять наблюдение без доступного действия", async () => {
    const user = userEvent.setup();
    const onToggleWatch = vi.fn();
    render(<Harness canWatch={false} onToggleWatch={onToggleWatch} />);

    const watchButton = screen.getByRole("button", {
      name: "Наблюдать за задачей. Наблюдателей: 2",
    });
    expect(watchButton).toBeDisabled();
    await user.click(watchButton);
    expect(onToggleWatch).not.toHaveBeenCalled();
  });

  it("сохраняет черновик полей и комментария при panel → dialog → panel", async () => {
    const user = userEvent.setup();
    const onDismiss = vi.fn();
    const onModeChange = vi.fn();
    const onSave = vi.fn(() => true);
    render(
      <Harness
        onDismiss={onDismiss}
        onModeChange={onModeChange}
        onSave={onSave}
      />,
    );

    const title = screen.getByRole("textbox", { name: "Название" });
    const description = screen.getByRole("textbox", { name: "Описание" });
    const comment = screen.getByRole("textbox", { name: "Новый комментарий" });
    await user.clear(title);
    await user.type(title, "Новый заголовок черновика");
    await user.clear(description);
    await user.type(description, "Контекст, который нельзя потерять");
    await user.type(comment, "Черновик комментария");

    await user.click(screen.getByRole("button", { name: "Диалог" }));
    expect(screen.getByRole("dialog")).toHaveAttribute("aria-modal", "true");
    expect(screen.getByRole("textbox", { name: "Название" })).toHaveValue(
      "Новый заголовок черновика",
    );
    expect(screen.getByRole("textbox", { name: "Описание" })).toHaveValue(
      "Контекст, который нельзя потерять",
    );
    expect(screen.getByRole("textbox", { name: "Новый комментарий" })).toHaveValue(
      "Черновик комментария",
    );

    await user.click(screen.getByRole("button", { name: "Сбоку" }));
    expect(document.querySelector(".task-detail-panel")).toBeInTheDocument();
    expect(document.querySelector(".task-detail-panel")).not.toHaveAttribute(
      "aria-modal",
    );
    expect(screen.getByRole("textbox", { name: "Название" })).toHaveValue(
      "Новый заголовок черновика",
    );
    expect(onModeChange).toHaveBeenNthCalledWith(1, "DIALOG");
    expect(onModeChange).toHaveBeenNthCalledWith(2, "PANEL");
    expect(onSave).not.toHaveBeenCalled();
    expect(onDismiss).not.toHaveBeenCalled();
  }, 10_000);

  it("не теряет невалидный черновик и ошибку при смене оболочки", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    fireEvent.change(screen.getByRole("textbox", { name: "Название" }), {
      target: { value: "" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Сохранить/ }));
    expect(screen.getByText("Название не может быть пустым.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Диалог" }));
    expect(screen.getByText("Название не может быть пустым.")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Название" })).toHaveValue("");
  });

  it("показывает трехвариантную защиту от потери dirty-черновика", async () => {
    const user = userEvent.setup();
    const onDismiss = vi.fn();
    render(<Harness onDismiss={onDismiss} />);

    fireEvent.change(screen.getByRole("textbox", { name: "Название" }), {
      target: { value: `${item.title} + правка` },
    });
    await user.click(screen.getByRole("button", { name: "Закрыть задачу" }));

    expect(screen.getByText("Сохранить изменения?")).toBeInTheDocument();
    expect(onDismiss).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Остаться" }));
    expect(screen.queryByText("Сохранить изменения?")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Закрыть задачу" }));
    await user.click(screen.getByRole("button", { name: "Не сохранять" }));
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it("оставляет Escape верхнему модальному окну поверх боковой задачи", () => {
    const onDismiss = vi.fn();
    render(<Harness onDismiss={onDismiss} />);
    const nestedDialog = document.createElement("dialog");
    nestedDialog.setAttribute("open", "");
    document.body.append(nestedDialog);

    fireEvent.keyDown(nestedDialog, { key: "Escape" });
    expect(onDismiss).not.toHaveBeenCalled();

    nestedDialog.remove();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it("сохраняет поля по Ctrl+Enter, а комментарий — своим сочетанием", async () => {
    const onSave = vi.fn(() => true);
    const onAddComment = vi.fn(() => true);
    render(<Harness onAddComment={onAddComment} onSave={onSave} />);

    const title = screen.getByRole("textbox", { name: "Название" });
    fireEvent.change(title, { target: { value: `${item.title} уточнение` } });
    fireEvent.keyDown(title, { key: "Enter", ctrlKey: true });
    expect(onSave).toHaveBeenCalledOnce();

    const comment = screen.getByRole("textbox", { name: "Новый комментарий" });
    fireEvent.change(comment, { target: { value: "Комментарий с клавиатуры" } });
    fireEvent.keyDown(comment, { key: "Enter", ctrlKey: true });
    expect(onAddComment).toHaveBeenCalledWith({
      body: "Комментарий с клавиатуры",
    });
    await waitFor(() => expect(comment).toHaveValue(""));
  });

  it("отвечает в корневой тред и семантически упоминает автора ответа", async () => {
    const user = userEvent.setup();
    const onAddComment = vi.fn(() => true);
    const [rootAuthor, replyAuthor] = state.users.filter(
      (candidate) => candidate.id !== state.currentUserId && candidate.status === "ACTIVE",
    );
    expect(rootAuthor).toBeDefined();
    expect(replyAuthor).toBeDefined();
    const comments: Comment[] = [
      {
        id: "comment-root",
        authorId: rootAuthor!.id,
        body: "Корневой комментарий",
        createdAt: "2026-07-13T09:00:00.000Z",
        updatedAt: "2026-07-13T09:00:00.000Z",
        workItemId: item.id,
      },
      {
        id: "comment-reply",
        authorId: replyAuthor!.id,
        body: "Ответ в треде",
        createdAt: "2026-07-13T10:00:00.000Z",
        updatedAt: "2026-07-13T10:00:00.000Z",
        parentCommentId: "comment-root",
        workItemId: item.id,
      },
    ];
    render(
      <Harness
        comments={comments}
        onAddComment={onAddComment}
      />,
    );

    await user.click(screen.getAllByRole("button", { name: "Ответить" })[1]!);
    expect(document.querySelector(".comment-reply-context")).toHaveTextContent(
      `Ответ для ${replyAuthor!.displayName}`,
    );
    const editor = screen.getByRole("textbox", { name: "Ответ на комментарий" });
    expect(editor).toHaveValue(`@${replyAuthor!.displayName} `);
    await user.click(screen.getAllByRole("button", { name: "Ответить" })[0]!);
    expect(editor).toHaveValue(`@${rootAuthor!.displayName} `);
    await user.click(
      document.querySelector<HTMLButtonElement>(
        ".comment-reply-context button",
      )!,
    );
    expect(
      screen.getByRole("textbox", { name: "Новый комментарий" }),
    ).toHaveValue("");
    await user.click(screen.getAllByRole("button", { name: "Ответить" })[1]!);
    await user.type(editor, "проверьте, пожалуйста");
    await user.click(screen.getByRole("button", { name: "Отправить ответ" }));

    const token = `@${replyAuthor!.displayName}`;
    expect(onAddComment).toHaveBeenCalledWith({
      body: `${token} проверьте, пожалуйста`,
      mentions: [
        { userId: replyAuthor!.id, start: 0, end: token.length },
      ],
      parentCommentId: "comment-root",
    });
  });

  it("принимает удалённое изменение нетронутого поля и сохраняет локальную правку", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn(() => true);
    const { rerender } = render(<Harness itemView={view} onSave={onSave} />);
    const localTitle = `${item.title} — локальное уточнение`;
    const remoteDescription = "Описание, обновлённое коллегой";

    await user.clear(screen.getByRole("textbox", { name: "Название" }));
    await user.type(
      screen.getByRole("textbox", { name: "Название" }),
      localTitle,
    );

    const remoteView: WorkItemView = {
      ...view,
      item: { ...view.item, description: remoteDescription },
    };
    rerender(<Harness itemView={remoteView} onSave={onSave} />);

    await waitFor(() => {
      expect(screen.getByRole("textbox", { name: "Название" })).toHaveValue(
        localTitle,
      );
      expect(screen.getByRole("textbox", { name: "Описание" })).toHaveValue(
        remoteDescription,
      );
    });

    await user.click(screen.getByRole("button", { name: /^Сохранить/ }));
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          description: remoteDescription,
          title: localTitle,
        }),
      ),
    );
  });

  it("блокирует сохранение конфликта до повторного изменения поля пользователем", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn(() => true);
    const { rerender } = render(<Harness itemView={view} onSave={onSave} />);
    const title = screen.getByRole("textbox", { name: "Название" });
    const localTitle = `${item.title} — локальная версия`;

    await user.clear(title);
    await user.type(title, localTitle);

    const remoteView: WorkItemView = {
      ...view,
      item: { ...view.item, title: `${item.title} — версия коллеги` },
    };
    rerender(<Harness itemView={remoteView} onSave={onSave} />);

    expect(
      await screen.findByText(/Коллега одновременно изменил поля: название/),
    ).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Название" })).toHaveValue(
      localTitle,
    );

    await user.click(screen.getByRole("button", { name: /^Сохранить/ }));
    expect(onSave).not.toHaveBeenCalled();

    const reviewedTitle = `${localTitle} — проверено`;
    await user.clear(screen.getByRole("textbox", { name: "Название" }));
    await user.type(
      screen.getByRole("textbox", { name: "Название" }),
      reviewedTitle,
    );
    expect(
      screen.queryByText(/Коллега одновременно изменил поля: название/),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^Сохранить/ }));
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({ title: reviewedTitle }),
      ),
    );
  });

  it("не отправляет комментарий повторно, пока первый запрос не завершён", async () => {
    let resolveComment: ((result: boolean) => void) | undefined;
    const pendingComment = new Promise<boolean>((resolve) => {
      resolveComment = resolve;
    });
    const onAddComment = vi.fn(() => pendingComment);
    render(<Harness onAddComment={onAddComment} />);

    const comment = screen.getByRole("textbox", { name: "Новый комментарий" });
    fireEvent.change(comment, { target: { value: "Один комментарий" } });
    const submit = screen.getByRole("button", { name: "Добавить комментарий" });
    expect(submit).toBeEnabled();
    fireEvent.click(submit);

    await waitFor(() => expect(onAddComment).toHaveBeenCalledOnce());
    expect(screen.getByRole("button", { name: "Добавить комментарий" })).toBeDisabled();
    fireEvent.keyDown(comment, { key: "Enter", ctrlKey: true });
    fireEvent.click(
      screen.getByRole("button", { name: "Добавить комментарий" }),
    );
    expect(onAddComment).toHaveBeenCalledOnce();

    resolveComment?.(true);
    await waitFor(() => expect(comment).toHaveValue(""));
  });

  it("не показывает editable-affordance пользователю только для чтения", () => {
    const { container } = render(<Harness canEdit={false} />);

    expect(container.querySelectorAll('[data-editable="true"]')).toHaveLength(0);
    expect(screen.queryByRole("button", { name: /^Сохранить$/ })).not.toBeInTheDocument();
    expect(screen.getByText(/Поля доступны только для чтения/)).toBeInTheDocument();
  });

  it("выбирает тип задачи с иконкой и сохраняет его в общем черновике", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn(() => true);
    render(<Harness onSave={onSave} />);

    await user.click(
      screen.getByRole("button", { name: /Тип задачи: Эпик\. Изменить/ }),
    );
    const typeMenu = screen.getByRole("listbox", { name: "Выберите тип задачи" });
    expect(typeMenu).toBeInTheDocument();
    await user.click(screen.getByRole("option", { name: /Ошибка/ }));

    expect(
      screen.getByRole("button", { name: /Тип задачи: Ошибка\. Изменить/ }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^Сохранить/ }));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ typeId: state.workItemTypes.find((type) => type.key === "BUG")?.id }),
    );
  });

  it("управляет visual picker типа задачи с клавиатуры", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    const trigger = screen.getByRole("button", {
      name: /Тип задачи: Эпик\. Изменить/,
    });
    trigger.focus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("listbox", { name: "Выберите тип задачи" })).toBeVisible();
    await user.keyboard("{ArrowDown}{Enter}");

    expect(
      screen.getByRole("button", { name: /Тип задачи: Задача\. Изменить/ }),
    ).toHaveFocus();
  });

  it("не меняет зависимые поля при повторном выборе текущего типа", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(
      screen.getByRole("button", { name: /Тип задачи: Эпик\. Изменить/ }),
    );
    await user.click(screen.getByRole("option", { name: /Эпик/ }));

    expect(screen.getByRole("button", { name: /^Сохранить/ })).toBeDisabled();
    expect(screen.queryByText("Черновик")).not.toBeInTheDocument();
  });

  it("привязывает задачу к финансовой услуге в общем черновике", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn(() => true);
    const service: BudgetService = {
      id: "budget-service-analysis",
      projectBudgetId: "project-budget-test",
      name: "Аналитика",
      billingModel: "TIME_AND_MATERIALS",
      billableRateMinorPerHour: 25_000,
      costRateMinorPerHour: 15_000,
      createdAt: "2026-07-14T09:00:00.000Z",
      updatedAt: "2026-07-14T09:00:00.000Z",
    };
    render(
      <Harness
        budgetServices={[service]}
        canManageFinancials
        onSave={onSave}
      />,
    );

    await user.click(
      screen.getByRole("button", {
        name: /Финансовая услуга: Не классифицировано\. Изменить/,
      }),
    );
    await user.click(screen.getByRole("option", { name: /Аналитика/ }));
    await user.click(screen.getByRole("button", { name: /^Сохранить/ }));

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ budgetServiceId: service.id }),
    );
  });

  it("добавляет Jira-подобную запись из вкладки журнала работ", async () => {
    const user = userEvent.setup();
    const onLogWork = vi.fn(() => true);
    render(<Harness onLogWork={onLogWork} />);

    await user.click(screen.getByRole("tab", { name: /Журнал работ/ }));
    await user.click(screen.getByRole("button", { name: "Добавить запись" }));
    await user.type(
      screen.getByRole("textbox", { name: "Затраченное время" }),
      "2ч 15м",
    );
    await user.type(
      screen.getByRole("textbox", { name: "Описание работы" }),
      "Проверка сценария",
    );
    await user.click(screen.getByRole("button", { name: "Сохранить" }));

    expect(onLogWork).toHaveBeenCalledWith(
      expect.objectContaining({
        description: "Проверка сценария",
        durationMinutes: 135,
        remainingEstimateMode: "AUTO",
      }),
    );
  });
});
