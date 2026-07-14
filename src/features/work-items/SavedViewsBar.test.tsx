import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { SavedWorkItemView } from "../../domain/types";
import { SavedViewsBar } from "./SavedViewsBar";

afterEach(cleanup);

const PERSONAL_VIEW: SavedWorkItemView = {
  id: "view-personal",
  createdAt: "2026-07-14T08:00:00.000Z",
  updatedAt: "2026-07-14T08:00:00.000Z",
  workspaceId: "workspace-1",
  ownerId: "user-1",
  name: "Мои срочные",
  visibility: "PERSONAL",
  location: { type: "WORKSPACE" },
  query: { match: "ALL", conditions: [] },
  sort: [],
};

const SHARED_VIEW: SavedWorkItemView = {
  ...PERSONAL_VIEW,
  id: "view-shared",
  name: "Релиз команды",
  visibility: "SHARED",
};

describe("SavedViewsBar", () => {
  it("выбирает, сохраняет и добавляет представление в избранное", async () => {
    const user = userEvent.setup();
    const onSelectView = vi.fn();
    const onSaveCurrent = vi.fn();
    const onToggleFavorite = vi.fn();
    const onEditView = vi.fn();

    render(
      <SavedViewsBar
        activeViewId={PERSONAL_VIEW.id}
        favoriteViewIds={new Set([SHARED_VIEW.id])}
        isCurrentViewDirty
        views={[PERSONAL_VIEW, SHARED_VIEW]}
        onCreateView={vi.fn()}
        onDeleteView={vi.fn()}
        onEditView={onEditView}
        onSaveCurrent={onSaveCurrent}
        onSelectView={onSelectView}
        onToggleFavorite={onToggleFavorite}
      />,
    );

    await user.click(screen.getByRole("tab", { name: /Релиз команды/ }));
    expect(onSelectView).toHaveBeenCalledWith(SHARED_VIEW.id);

    await user.click(screen.getByRole("button", { name: "Сохранить" }));
    expect(onSaveCurrent).toHaveBeenCalledOnce();

    await user.click(
      screen.getByRole("button", {
        name: "Настроить представление «Мои срочные»",
      }),
    );
    expect(onEditView).toHaveBeenCalledWith(PERSONAL_VIEW.id);

    await user.click(
      screen.getByRole("button", {
        name: "Добавить «Мои срочные» в избранное",
      }),
    );
    expect(onToggleFavorite).toHaveBeenCalledWith(PERSONAL_VIEW.id, true);
  });

  it("удаляет представление только после явного подтверждения", async () => {
    const user = userEvent.setup();
    const onDeleteView = vi.fn();

    render(
      <SavedViewsBar
        activeViewId={PERSONAL_VIEW.id}
        favoriteViewIds={new Set()}
        views={[PERSONAL_VIEW]}
        onCreateView={vi.fn()}
        onDeleteView={onDeleteView}
        onSaveCurrent={vi.fn()}
        onSelectView={vi.fn()}
        onToggleFavorite={vi.fn()}
      />,
    );

    await user.click(
      screen.getByRole("button", {
        name: "Удалить представление «Мои срочные»",
      }),
    );
    expect(onDeleteView).not.toHaveBeenCalled();
    expect(
      screen.getByRole("alertdialog", {
        name: "Удалить представление «Мои срочные»?",
      }),
    ).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Удалить" }));
    expect(onDeleteView).toHaveBeenCalledWith(PERSONAL_VIEW.id);
  });
});
