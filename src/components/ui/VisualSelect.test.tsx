import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  VisualSelect,
  type VisualSelectOption,
} from "./VisualSelect";

type PersonId = "alina" | "boris" | "diana";

const PERSON_OPTIONS: readonly VisualSelectOption<PersonId>[] = [
  {
    value: "alina",
    label: "Алина",
    description: "Руководитель проекта",
    icon: <span data-testid="alina-icon">A</span>,
    keywords: ["product", "продукт"],
    meta: "2 задачи",
  },
  {
    value: "boris",
    label: "Борис",
    description: "Разработчик",
    icon: <span data-testid="boris-icon">Б</span>,
    keywords: ["backend", "сервер"],
    meta: "4 задачи",
  },
  {
    value: "diana",
    label: "Диана",
    description: "Тестировщик",
    disabled: true,
  },
];

afterEach(cleanup);

function PersonSelect({ searchable = false }: { searchable?: boolean }) {
  const [value, setValue] = useState<PersonId>("alina");
  return (
    <VisualSelect
      ariaLabel="Исполнитель"
      label="Исполнитель"
      hint="Можно изменить позже"
      name="assigneeId"
      value={value}
      options={PERSON_OPTIONS}
      searchable={searchable}
      onChange={setValue}
    />
  );
}

describe("VisualSelect", () => {
  it("показывает rich options, обновляет controlled value и возвращает фокус", async () => {
    const user = userEvent.setup();
    render(<PersonSelect />);

    const trigger = screen.getByRole("button", {
      name: "Исполнитель: Алина. Изменить",
    });
    expect(trigger).toHaveAttribute("aria-describedby");
    expect(screen.getByDisplayValue("alina")).toHaveAttribute("name", "assigneeId");

    await user.click(trigger);
    expect(screen.getByRole("listbox", { name: "Исполнитель" })).toBeVisible();
    expect(
      screen.getByRole("option", { name: /Борис.*Разработчик.*4 задачи/ }),
    ).toBeVisible();
    expect(screen.getByTestId("boris-icon")).toBeInTheDocument();

    await user.click(screen.getByRole("option", { name: /Борис/ }));

    const updatedTrigger = screen.getByRole("button", {
      name: "Исполнитель: Борис. Изменить",
    });
    await waitFor(() => expect(updatedTrigger).toHaveFocus());
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(screen.getByDisplayValue("boris")).toBeInTheDocument();
  });

  it("поддерживает Arrow, Home, End, Enter, Space и Escape, пропуская disabled option", async () => {
    const user = userEvent.setup();
    render(<PersonSelect />);

    const trigger = screen.getByRole("button", {
      name: "Исполнитель: Алина. Изменить",
    });
    trigger.focus();
    await user.keyboard("{ArrowDown}");

    const alina = screen.getByRole("option", { name: /Алина/ });
    const boris = screen.getByRole("option", { name: /Борис/ });
    const diana = screen.getByRole("option", { name: /Диана/ });
    await waitFor(() => expect(alina).toHaveFocus());
    expect(diana).toHaveAttribute("aria-disabled", "true");

    await user.keyboard("{ArrowDown}");
    expect(boris).toHaveFocus();
    await user.keyboard("{Home}");
    expect(alina).toHaveFocus();
    await user.keyboard("{End}");
    expect(boris).toHaveFocus();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();

    await user.keyboard("{ArrowDown}");
    await waitFor(() =>
      expect(screen.getByRole("option", { name: /Алина/ })).toHaveFocus(),
    );
    await user.keyboard("{ArrowDown}{Space}");
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Исполнитель: Борис. Изменить" }),
      ).toHaveFocus(),
    );
  });

  it("фильтрует по label, description и keywords и сообщает об отсутствии результатов", async () => {
    const user = userEvent.setup();
    render(<PersonSelect searchable />);

    await user.click(
      screen.getByRole("button", { name: "Исполнитель: Алина. Изменить" }),
    );
    const search = screen.getByRole("combobox", { name: "Исполнитель: поиск" });
    await waitFor(() => expect(search).toHaveFocus());

    await user.type(search, "сервер");
    expect(screen.getByRole("option", { name: /Борис/ })).toBeVisible();
    expect(screen.queryByRole("option", { name: /Алина/ })).not.toBeInTheDocument();
    await user.keyboard("{Enter}");

    const trigger = screen.getByRole("button", {
      name: "Исполнитель: Борис. Изменить",
    });
    await waitFor(() => expect(trigger).toHaveFocus());
    await user.click(trigger);
    await user.type(
      screen.getByRole("combobox", { name: "Исполнитель: поиск" }),
      "нет такого пользователя",
    );
    expect(screen.getByRole("status")).toHaveTextContent("Ничего не найдено");
    expect(screen.queryByRole("option")).not.toBeInTheDocument();
  });

  it("закрывается по Tab и внешнему клику без перехвата следующего фокуса", async () => {
    const user = userEvent.setup();
    render(
      <>
        <PersonSelect />
        <button type="button">Следующее действие</button>
      </>,
    );

    const trigger = screen.getByRole("button", {
      name: "Исполнитель: Алина. Изменить",
    });
    await user.click(trigger);
    await waitFor(() =>
      expect(screen.getByRole("option", { name: /Алина/ })).toHaveFocus(),
    );
    await user.tab();
    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Следующее действие" })).toHaveFocus();

    await user.click(trigger);
    await user.click(screen.getByRole("button", { name: "Следующее действие" }));
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("сохраняет Home и End для каретки поиска и переводит Tab к следующему полю", async () => {
    const user = userEvent.setup();
    render(
      <>
        <PersonSelect searchable />
        <button type="button">Следующее действие</button>
      </>,
    );

    await user.click(
      screen.getByRole("button", {
        name: "Исполнитель: Алина. Изменить",
      }),
    );
    const search = screen.getByRole("combobox", { name: "Исполнитель: поиск" });
    await waitFor(() => expect(search).toHaveFocus());
    expect(screen.getByRole("option", { name: /Алина/ })).toHaveAttribute(
      "tabindex",
      "-1",
    );
    expect(fireEvent.keyDown(search, { key: "Home" })).toBe(true);
    expect(fireEvent.keyDown(search, { key: "End" })).toBe(true);

    await user.tab();

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Следующее действие" })).toHaveFocus();
  });

  it("рендерит popover порталом в ближайший dialog и позиционирует его во viewport", async () => {
    const user = userEvent.setup();
    render(
      <dialog open aria-label="Создание задачи">
        <PersonSelect />
      </dialog>,
    );

    const dialog = screen.getByRole("dialog", { name: "Создание задачи" });
    const trigger = within(dialog).getByRole("button", {
      name: "Исполнитель: Алина. Изменить",
    });
    vi.spyOn(trigger, "getBoundingClientRect").mockReturnValue({
      bottom: 760,
      height: 40,
      left: 900,
      right: 1000,
      top: 720,
      width: 100,
      x: 900,
      y: 720,
      toJSON: () => ({}),
    });

    await user.click(trigger);

    const listbox = within(dialog).getByRole("listbox", { name: "Исполнитель" });
    const popover = listbox.closest(".choice-picker__popover");
    expect(popover?.parentElement).toBe(dialog);
    await waitFor(() => expect(popover).toHaveAttribute("data-positioned", "true"));
    expect(popover).toHaveAttribute("data-placement", "top");
    expect(popover).toHaveStyle({ position: "fixed" });
  });

  it("показывает роль выбранного пользователя в identity trigger", () => {
    render(
      <VisualSelect
        ariaLabel="Демо-пользователь"
        options={PERSON_OPTIONS}
        value="alina"
        variant="identity"
        onChange={vi.fn()}
      />,
    );

    const trigger = screen.getByRole("button", {
      name: "Демо-пользователь: Алина. Изменить",
    });
    expect(trigger).toHaveTextContent("Алина");
    expect(trigger).toHaveTextContent("Руководитель проекта");
  });

  it("обрабатывает отсутствующее controlled value, empty options, required, error и disabled", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { rerender } = render(
      <VisualSelect
        ariaLabel="Владелец"
        label="Владелец"
        value={"missing"}
        options={[]}
        required
        error="Выберите владельца"
        noResultsLabel="Нет доступных пользователей"
        onChange={onChange}
      />,
    );

    const trigger = screen.getByRole("button", {
      name: "Владелец: Не выбрано. Изменить",
    });
    expect(trigger).toHaveAttribute("aria-required", "true");
    expect(trigger).toHaveAttribute("aria-invalid", "true");
    expect(trigger).toHaveAccessibleDescription("Выберите владельца");
    await user.click(trigger);
    expect(screen.getByRole("status")).toHaveTextContent("Нет доступных пользователей");
    expect(onChange).not.toHaveBeenCalled();

    rerender(
      <VisualSelect
        ariaLabel="Владелец"
        label="Владелец"
        value={"missing"}
        options={[]}
        disabled
        onChange={onChange}
      />,
    );
    expect(
      screen.getByRole("button", { name: "Владелец: Не выбрано. Изменить" }),
    ).toBeDisabled();
  });
});
