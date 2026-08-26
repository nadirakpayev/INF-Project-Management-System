import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createSeedState, SEED_IDS } from "../../data/seed";
import { QuickCreateDialog } from "./QuickCreateDialog";

const state = createSeedState(new Date("2026-07-13T09:00:00.000Z"));

afterEach(cleanup);

describe("QuickCreateDialog hierarchy defaults", () => {
  it("создаёт подзадачу с заранее выбранными проектом, типом и родителем", async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn();
    const parent = state.workItems.find((item) => item.id === "work-item-pm-3")!;

    render(
      <QuickCreateDialog
        defaultParentId={parent.id}
        defaultProjectId={SEED_IDS.projects.portal}
        defaultTypeId={SEED_IDS.types.subtask}
        onCreate={onCreate}
        onDismiss={vi.fn()}
        projects={state.projects}
        stages={state.stages}
        types={state.workItemTypes}
        users={state.users}
        workItems={state.workItems}
      />,
    );

    expect(screen.getByRole("heading", { name: "Создать подзадачу" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Тип задачи: Подзадача/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Родительская задача: Защитить/ })).toBeInTheDocument();

    await user.type(screen.getByRole("textbox", { name: "Название" }), "Проверить импорт");
    await user.click(screen.getByRole("button", { name: /^Создать$/ }));

    expect(onCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        parentId: parent.id,
        projectId: parent.projectId,
        title: "Проверить импорт",
        typeId: SEED_IDS.types.subtask,
      }),
    );
  });

  it("прозрачно подставляет исполнителя из контекста «Моя работа»", async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn();

    render(
      <QuickCreateDialog
        defaultAssigneeId={SEED_IDS.users.alina}
        defaultProjectId={SEED_IDS.projects.pmSystem}
        onCreate={onCreate}
        onDismiss={vi.fn()}
        projects={state.projects}
        stages={state.stages}
        types={state.workItemTypes}
        users={state.users}
        workItems={state.workItems}
      />,
    );

    expect(
      screen.getByText("Подставлено из контекста «Моя работа».")
    ).toBeInTheDocument();
    await user.type(screen.getByRole("textbox", { name: "Название" }), "Проверить отчёт");
    await user.click(screen.getByRole("button", { name: /^Создать$/ }));

    expect(onCreate).toHaveBeenCalledWith(
      expect.objectContaining({ assigneeId: SEED_IDS.users.alina }),
    );
  });
});
