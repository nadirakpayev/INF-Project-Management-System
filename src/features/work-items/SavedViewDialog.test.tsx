import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SavedViewDialog } from "./SavedViewDialog";

afterEach(cleanup);

describe("SavedViewDialog", () => {
  it("создаёт общее представление с нормализованным названием", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn(() => true);
    const onDismiss = vi.fn();

    render(
      <SavedViewDialog
        mode="CREATE"
        open
        onDismiss={onDismiss}
        onSubmit={onSubmit}
      />,
    );

    await user.type(screen.getByRole("textbox", { name: /Название/ }), "  Релиз команды  ");
    await user.click(
      screen.getByRole("button", {
        name: "Доступность представления: Личное. Изменить",
      }),
    );
    await user.click(screen.getByRole("option", { name: /Общее/ }));
    expect(screen.getByText(/смогут открывать и добавлять в избранное/)).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Создать представление" }));
    expect(onSubmit).toHaveBeenCalledWith({
      name: "Релиз команды",
      visibility: "SHARED",
    });
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it("показывает отдельный сценарий сохранения копии", () => {
    render(
      <SavedViewDialog
        initialName="Мои задачи — копия"
        initialVisibility="PERSONAL"
        mode="COPY"
        open
        onDismiss={vi.fn()}
        onSubmit={vi.fn()}
      />,
    );

    expect(screen.getByRole("dialog", { name: "Сохранить как новое" })).toBeVisible();
    expect(screen.getByRole("textbox", { name: /Название/ })).toHaveValue(
      "Мои задачи — копия",
    );
    expect(screen.getByRole("button", { name: "Сохранить копию" })).toBeEnabled();
  });
});
