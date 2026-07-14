import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";

import type { SavedWorkItemViewSort } from "../../domain/types";
import { ViewSortControl } from "./ViewSortControl";

afterEach(cleanup);

function SortHarness() {
  const [sort, setSort] = useState<SavedWorkItemViewSort[]>([]);
  return (
    <>
      <ViewSortControl sort={sort} onChange={setSort} />
      <output data-testid="sort">{JSON.stringify(sort)}</output>
    </>
  );
}

describe("ViewSortControl", () => {
  it("задаёт одно поле, меняет направление и сбрасывает сортировку", async () => {
    const user = userEvent.setup();
    render(<SortHarness />);

    await user.click(
      screen.getByRole("button", {
        name: "Поле сортировки: Без сортировки. Изменить",
      }),
    );
    await user.click(screen.getByRole("option", { name: "Приоритет" }));
    expect(screen.getByTestId("sort")).toHaveTextContent(
      '[{"field":"PRIORITY","direction":"ASC"}]',
    );

    await user.click(
      screen.getByRole("button", {
        name: "Направление сортировки: По возрастанию. Изменить",
      }),
    );
    await user.click(screen.getByRole("option", { name: "По убыванию" }));
    expect(screen.getByTestId("sort")).toHaveTextContent('"direction":"DESC"');

    await user.click(screen.getByRole("button", { name: "Сбросить сортировку" }));
    expect(screen.getByTestId("sort")).toHaveTextContent("[]");
  });
});
