import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createSeedState, SEED_IDS } from "../../data/seed";
import type { DomainState } from "../../domain/types";
import { MoveWorkItemDialog } from "./MoveWorkItemDialog";

const NOW = new Date("2026-07-13T09:00:00.000Z");

afterEach(cleanup);

function createState(): DomainState {
  return createSeedState(NOW);
}

describe("MoveWorkItemDialog", () => {
  it("показывает только доступные целевые проекты, сводку и новый ключ иерархии", async () => {
    const user = userEvent.setup();
    const state = createState();
    const portal = state.projects.find(
      (project) => project.id === SEED_IDS.projects.portal,
    )!;
    portal.nextWorkItemSequence = 11;

    const { container } = render(
      <MoveWorkItemDialog
        state={state}
        workItemId="work-item-pm-1"
        onDismiss={vi.fn()}
        onMove={vi.fn(() => true)}
      />,
    );

    expect(screen.getByRole("dialog", { name: "Переместить задачу" })).toBeVisible();
    const summary = container.querySelector(".move-work-item-summary");
    expect(summary).not.toBeNull();
    const summaryItems = within(summary as HTMLElement).getAllByText(
      (_content, element) => element?.tagName === "SPAN",
    );
    expect(summaryItems[0]).toHaveTextContent("4 задач вместе с иерархией");
    expect(summaryItems[1]).toHaveTextContent("1 комментариев");
    expect(summaryItems[2]).toHaveTextContent("3 записей времени");
    expect(screen.getByText(/Комментарии, учёт времени, исполнители и связи/)).toBeVisible();

    const keyPreview = screen.getByRole("status");
    expect(keyPreview).toHaveTextContent("PM-1");
    expect(keyPreview).toHaveTextContent("PORTAL-11");

    await user.click(
      screen.getByRole("button", {
        name: "Целевой проект: Клиентский портал. Изменить",
      }),
    );
    const projectMenu = screen.getByRole("listbox", {
      name: "Выберите целевой проект",
    });
    expect(within(projectMenu).getByRole("option", { name: /Клиентский портал/ })).toBeEnabled();
    expect(within(projectMenu).getByRole("option", { name: /Мобильное приложение 2\.0/ })).toBeEnabled();
    expect(within(projectMenu).getByRole("option", { name: /Внутренняя база знаний/ })).toBeEnabled();
    expect(within(projectMenu).queryByRole("option", { name: /Запуск PM-системы/ })).not.toBeInTheDocument();
    expect(within(projectMenu).queryByRole("option", { name: /Редизайн сайта/ })).not.toBeInTheDocument();
  });

  it("передаёт выбранные проект, тип, статус и этап", async () => {
    const user = userEvent.setup();
    const state = createState();
    const onDismiss = vi.fn();
    const onMove = vi.fn(() => true);

    render(
      <MoveWorkItemDialog
        state={state}
        workItemId="work-item-pm-2"
        onDismiss={onDismiss}
        onMove={onMove}
      />,
    );

    await user.click(
      screen.getByRole("button", {
        name: "Целевой проект: Клиентский портал. Изменить",
      }),
    );
    await user.click(
      screen.getByRole("option", { name: /Мобильное приложение 2\.0/ }),
    );

    await user.click(
      screen.getByRole("button", {
        name: "Тип задачи после переноса: Задача. Изменить",
      }),
    );
    await user.click(screen.getByRole("option", { name: "Ошибка" }));

    await user.click(
      screen.getByRole("button", {
        name: "Статус после переноса: На проверке. Изменить",
      }),
    );
    await user.click(screen.getByRole("option", { name: "К выполнению" }));

    await user.click(
      screen.getByRole("button", {
        name: "Этап после переноса: Без этапа. Изменить",
      }),
    );
    await user.click(screen.getByRole("option", { name: /Прототип/ }));

    expect(screen.getByRole("status")).toHaveTextContent("MOBILE-3");
    await user.click(screen.getByRole("button", { name: "Переместить" }));

    expect(onMove).toHaveBeenCalledWith({
      directStageId: "stage-mobile-prototype",
      projectId: SEED_IDS.projects.mobile,
      statusId: SEED_IDS.statuses.todo,
      typeId: SEED_IDS.types.bug,
    });
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it("объясняет отсутствие совместимого проекта и блокирует перенос", async () => {
    const user = userEvent.setup();
    const state = createState();
    state.workItemTypeSchemes[0] = {
      ...state.workItemTypeSchemes[0]!,
      workItemTypeIds: [SEED_IDS.types.epic],
    };
    const onMove = vi.fn(() => true);

    render(
      <MoveWorkItemDialog
        state={state}
        workItemId="work-item-pm-1"
        onDismiss={vi.fn()}
        onMove={onMove}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Нет другого проекта с совместимой схемой типов задач.",
    );
    expect(screen.getByRole("button", { name: "Переместить" })).toBeDisabled();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", {
        name: "Целевой проект: Не выбрано. Изменить",
      }),
    );
    const options = screen.getAllByRole("option");
    expect(options).not.toHaveLength(0);
    options.forEach((option) => expect(option).toBeDisabled());
    expect(onMove).not.toHaveBeenCalled();
  });

  it("не отправляет перенос повторно и не закрывается до завершения запроса", async () => {
    let resolveMove: ((result: boolean) => void) | undefined;
    const pendingMove = new Promise<boolean>((resolve) => {
      resolveMove = resolve;
    });
    const onMove = vi.fn(() => pendingMove);
    const onDismiss = vi.fn();

    render(
      <MoveWorkItemDialog
        state={createState()}
        workItemId="work-item-pm-2"
        onDismiss={onDismiss}
        onMove={onMove}
      />,
    );

    const moveButton = screen.getByRole("button", { name: "Переместить" });
    fireEvent.click(moveButton);
    fireEvent.click(moveButton);

    expect(onMove).toHaveBeenCalledOnce();
    await waitFor(() => expect(moveButton).toBeDisabled());
    fireEvent.click(screen.getByRole("button", { name: "Закрыть" }));
    expect(onDismiss).not.toHaveBeenCalled();

    resolveMove?.(true);
    await waitFor(() => expect(onDismiss).toHaveBeenCalledOnce());
  });
});
