import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { VisualSelectOption } from "../../components/ui/VisualSelect";
import type { BulkUpdateWorkItemsInput } from "../../domain/commands";
import type { PlanningBucket, WorkItemPriority } from "../../domain/types";
import { BulkEditDialog } from "./BulkEditDialog";

afterEach(cleanup);

const PRIORITIES: readonly VisualSelectOption<WorkItemPriority>[] = [
  { label: "Высокий", value: "HIGH" },
  { label: "Срочный", value: "URGENT" },
];
const PLANNING: readonly VisualSelectOption<PlanningBucket>[] = [
  { label: "Бэклог", value: "BACKLOG" },
  { label: "Активная работа", value: "ACTIVE" },
];

describe("BulkEditDialog", () => {
  it("показывает сводку и подтверждает одну атомарную массовую правку", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn(() => true);
    const onDismiss = vi.fn();

    function Harness() {
      const [draft, setDraft] = useState<BulkUpdateWorkItemsInput>({});
      return (
        <BulkEditDialog
          assigneeOptions={[{ label: "Анна Смирнова", value: "user-anna" }]}
          draft={draft}
          onChange={setDraft}
          onConfirm={onConfirm}
          onDismiss={onDismiss}
          open
          planningOptions={PLANNING}
          priorityOptions={PRIORITIES}
          selectedCount={3}
          stageOptions={[{ label: "Разработка", value: "stage-dev" }]}
          statusOptions={[{ label: "В работе", value: "status-progress" }]}
        />
      );
    }
    render(<Harness />);

    expect(screen.getByRole("button", { name: "Применить к 3 задачам" })).toBeDisabled();

    await user.click(
      screen.getByRole("button", {
        name: "Новый приоритет: Не менять. Изменить",
      }),
    );
    await user.click(screen.getByRole("option", { name: "Высокий" }));

    await user.click(
      screen.getByRole("button", { name: "Новый этап: Не менять. Изменить" }),
    );
    await user.click(screen.getByRole("option", { name: "Без этапа" }));

    const summary = screen.getByRole("status");
    expect(summary).toHaveTextContent("ПриоритетВысокий");
    expect(summary).toHaveTextContent("ЭтапБез этапа");

    await user.click(screen.getByRole("button", { name: "Применить к 3 задачам" }));
    expect(onConfirm).toHaveBeenCalledWith({ priority: "HIGH", stageId: null });
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it("объясняет, почему этап недоступен для задач из разных проектов", () => {
    render(
      <BulkEditDialog
        assigneeOptions={[]}
        draft={{}}
        onChange={vi.fn()}
        onConfirm={vi.fn()}
        onDismiss={vi.fn()}
        open
        planningOptions={PLANNING}
        priorityOptions={PRIORITIES}
        selectedCount={2}
        stageDisabledReason="Этап можно менять только у задач одного проекта."
        stageOptions={[]}
        statusOptions={[]}
      />,
    );

    expect(screen.getByText("Этап можно менять только у задач одного проекта.")).toBeVisible();
    expect(
      screen.getByRole("button", { name: /Новый этап: Не менять/ }),
    ).toBeDisabled();
  });
});
