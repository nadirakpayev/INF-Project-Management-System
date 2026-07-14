import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";

import {
  MAX_SAVED_VIEW_CONDITIONS,
  MAX_SAVED_VIEW_FILTER_VALUES,
  MAX_SAVED_VIEW_FILTER_VALUE_LENGTH,
  type SavedWorkItemViewQuery,
} from "../../domain/types";
import { getApplicableWorkItemQuery } from "./work-item-query";
import {
  FilterBuilder,
  type FilterFieldDefinition,
} from "./FilterBuilder";

afterEach(cleanup);

const FIELDS: readonly FilterFieldDefinition[] = [
  {
    field: "TYPE",
    label: "Тип",
    operators: ["IS", "IS_NOT"],
    options: [
      { label: "Задача", value: "type-task" },
      { label: "Ошибка", value: "type-bug" },
    ],
  },
  {
    field: "PRIORITY",
    label: "Приоритет",
    operators: ["IS", "IN"],
    options: [
      { label: "Высокий", value: "HIGH" },
      { label: "Срочный", value: "URGENT" },
    ],
  },
];

function FilterHarness() {
  const [query, setQuery] = useState<SavedWorkItemViewQuery>({
    match: "ALL",
    conditions: [],
  });
  return (
    <>
      <FilterBuilder fields={FIELDS} query={query} resultCount={8} onChange={setQuery} />
      <output data-testid="query">{JSON.stringify(query)}</output>
    </>
  );
}

describe("FilterBuilder", () => {
  it("disables adding conditions at the shared domain limit", () => {
    render(
      <FilterBuilder
        fields={FIELDS}
        query={{
          match: "ALL",
          conditions: Array.from(
            { length: MAX_SAVED_VIEW_CONDITIONS },
            (_, index) => ({
              field: "TYPE" as const,
              operator: "IS" as const,
              value: index % 2 === 0 ? "type-task" : "type-bug",
            }),
          ),
        }}
        onChange={() => undefined}
      />,
    );

    expect(screen.getByRole("button", { name: "Добавить условие" })).toBeDisabled();
  });

  it("caps multi-select values and text length at shared domain limits", () => {
    const { rerender } = render(
      <FilterBuilder
        fields={FIELDS}
        query={{
          match: "ALL",
          conditions: [
            {
              field: "PRIORITY",
              operator: "IN",
              value: Array.from(
                { length: MAX_SAVED_VIEW_FILTER_VALUES },
                (_, index) => `priority-${index}`,
              ),
            },
          ],
        }}
        onChange={() => undefined}
      />,
    );
    expect(
      screen.getByRole("button", {
        name: `Значение условия 1: Лимит: ${MAX_SAVED_VIEW_FILTER_VALUES} значений. Изменить`,
      }),
    ).toBeDisabled();

    rerender(
      <FilterBuilder
        fields={[
          {
            field: "LABEL",
            label: "Метка",
            operators: ["CONTAINS"],
            valueKind: "TEXT",
          },
        ]}
        query={{
          match: "ALL",
          conditions: [{ field: "LABEL", operator: "CONTAINS", value: "frontend" }],
        }}
        onChange={() => undefined}
      />,
    );
    expect(screen.getByRole("textbox", { name: "Значение условия 1" })).toHaveAttribute(
      "maxlength",
      String(MAX_SAVED_VIEW_FILTER_VALUE_LENGTH),
    );
  });

  it("сохраняет незавершённую строку редактора и применяет её после выбора значения", async () => {
    const user = userEvent.setup();
    function DraftHarness() {
      const [draft, setDraft] = useState<SavedWorkItemViewQuery>({
        match: "ALL",
        conditions: [],
      });
      const [applied, setApplied] = useState<SavedWorkItemViewQuery>({
        match: "ALL",
        conditions: [],
      });
      return (
        <>
          <FilterBuilder
            fields={FIELDS}
            query={draft}
            onChange={(nextDraft) => {
              setDraft(nextDraft);
              setApplied(getApplicableWorkItemQuery(nextDraft));
            }}
          />
          <output data-testid="draft-query">{JSON.stringify(draft)}</output>
          <output data-testid="applied-query">{JSON.stringify(applied)}</output>
        </>
      );
    }
    render(<DraftHarness />);

    await user.click(screen.getByRole("button", { name: "Добавить условие" }));
    expect(screen.getByRole("button", { name: /Поле условия 1/ })).toBeVisible();
    expect(screen.getByTestId("draft-query")).toHaveTextContent(
      '"conditions":[{"field":"TYPE","operator":"IS"}]',
    );
    expect(screen.getByTestId("applied-query")).toHaveTextContent(
      '"conditions":[]',
    );

    await user.click(
      screen.getByRole("button", {
        name: "Значение условия 1: Выберите значение. Изменить",
      }),
    );
    await user.click(screen.getByRole("option", { name: "Задача" }));
    expect(screen.getByTestId("applied-query")).toHaveTextContent(
      '"conditions":[{"field":"TYPE","operator":"IS","value":"type-task"}]',
    );
  });

  it("добавляет, меняет и удаляет условие в управляемом query", async () => {
    const user = userEvent.setup();
    render(<FilterHarness />);

    expect(screen.getByText("8 задач")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Добавить условие" }));
    expect(screen.getByTestId("query")).toHaveTextContent(
      '"conditions":[{"field":"TYPE","operator":"IS"}]',
    );

    await user.click(
      screen.getByRole("button", {
        name: "Поле условия 1: Тип. Изменить",
      }),
    );
    await user.click(screen.getByRole("option", { name: "Приоритет" }));
    expect(screen.getByTestId("query")).toHaveTextContent(
      '"field":"PRIORITY","operator":"IS"',
    );

    await user.click(
      screen.getByRole("button", {
        name: "Логика условий: Все условия (И). Изменить",
      }),
    );
    await user.click(screen.getByRole("option", { name: /Любое условие/ }));
    expect(screen.getByTestId("query")).toHaveTextContent('"match":"ANY"');

    await user.click(screen.getByRole("button", { name: "Удалить условие 1" }));
    expect(screen.getByText(/Пока нет условий/)).toBeVisible();
  });

  it("добавляет несколько значений оператору IN через VisualSelect", async () => {
    const user = userEvent.setup();
    function MultiHarness() {
      const [query, setQuery] = useState<SavedWorkItemViewQuery>({
        match: "ALL",
        conditions: [{ field: "PRIORITY", operator: "IN", value: [] }],
      });
      return (
        <>
          <FilterBuilder fields={FIELDS} query={query} onChange={setQuery} />
          <output data-testid="multi-query">{JSON.stringify(query)}</output>
        </>
      );
    }
    render(<MultiHarness />);

    await user.click(
      screen.getByRole("button", {
        name: "Значение условия 1: Добавить значение. Изменить",
      }),
    );
    await user.click(screen.getByRole("option", { name: "Высокий" }));
    expect(screen.getByTestId("multi-query")).toHaveTextContent('"value":["HIGH"]');
    expect(screen.getByText("Высокий")).toBeVisible();

    await user.click(
      screen.getByRole("button", {
        name: "Оператор условия 1: одно из. Изменить",
      }),
    );
    await user.click(screen.getByRole("option", { name: "равно" }));
    expect(screen.getByTestId("multi-query")).toHaveTextContent('"value":"HIGH"');
  });
});
