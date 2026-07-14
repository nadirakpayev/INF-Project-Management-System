import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createSeedState } from "../../data/seed";
import { buildWorkItemViews } from "./view-model";
import { WorkItemList } from "./WorkItemList";

afterEach(cleanup);

describe("WorkItemList selection", () => {
  it("выбирает строку и все видимые задачи доступными чекбоксами", async () => {
    const user = userEvent.setup();
    const state = createSeedState(new Date("2026-07-14T08:00:00.000Z"));
    const views = buildWorkItemViews(state, state.workItems.slice(0, 2));
    const onToggle = vi.fn();
    const onToggleAll = vi.fn();

    render(
      <WorkItemList
        canEdit
        views={views}
        onOpenItem={vi.fn()}
        onToggleBucket={vi.fn()}
        selection={{
          selectedIds: new Set(),
          onToggle,
          onToggleAll,
        }}
      />,
    );

    const table = screen.getByRole("table");
    await user.click(
      within(table).getByRole("checkbox", {
        name: `Выбрать задачу ${views[0]!.key}`,
      }),
    );
    expect(onToggle).toHaveBeenCalledWith(views[0]!.item.id, true);

    await user.click(
      within(table).getByRole("checkbox", {
        name: "Выбрать все задачи в списке",
      }),
    );
    expect(onToggleAll).toHaveBeenCalledWith(
      expect.arrayContaining(views.map((view) => view.item.id)),
      true,
    );
  });
});
