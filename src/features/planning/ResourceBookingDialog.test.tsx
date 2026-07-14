import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createSeedState } from "../../data/seed";
import type { DomainState } from "../../domain/types";
import { ResourceBookingDialog } from "./ResourceBookingDialog";

afterEach(cleanup);

describe("ResourceBookingDialog financial classification", () => {
  it("наследует услугу задачи и передаёт её в новое бронирование", async () => {
    const user = userEvent.setup();
    const base = createSeedState(new Date("2026-07-14T09:00:00.000Z"));
    const item = base.workItems.find((candidate) => !candidate.archivedAt)!;
    const budgetId = "project-budget-dialog-test";
    const serviceId = "budget-service-dialog-test";
    const state: DomainState = {
      ...base,
      projectBudgets: [
        {
          id: budgetId,
          projectId: item.projectId,
          currencyCode: "KZT",
          budgetMinor: 10_000_000,
          createdAt: "2026-07-14T09:00:00.000Z",
          updatedAt: "2026-07-14T09:00:00.000Z",
        },
      ],
      budgetServices: [
        {
          id: serviceId,
          projectBudgetId: budgetId,
          name: "Разработка",
          billingModel: "TIME_AND_MATERIALS",
          billableRateMinorPerHour: 50_000,
          costRateMinorPerHour: 30_000,
          createdAt: "2026-07-14T09:00:00.000Z",
          updatedAt: "2026-07-14T09:00:00.000Z",
        },
      ],
      workItems: base.workItems.map((candidate) =>
        candidate.id === item.id
          ? { ...candidate, budgetServiceId: serviceId }
          : candidate,
      ),
    };
    const onCreate = vi.fn(() => true);

    render(
      <ResourceBookingDialog
        defaultProjectId={item.projectId}
        defaultStartDate="2026-07-15"
        defaultUserId={base.currentUserId}
        defaultWorkItemId={item.id}
        onCreate={onCreate}
        onDismiss={vi.fn()}
        onUpdate={vi.fn(() => true)}
        scope={{ kind: "PROJECT", projectId: item.projectId }}
        state={state}
      />,
    );

    expect(
      screen.getByRole("button", {
        name: /Финансовая услуга: Разработка\. Изменить/,
      }),
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Добавить бронирование" }),
    );

    expect(onCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        budgetServiceId: serviceId,
        projectId: item.projectId,
        workItemId: item.id,
      }),
    );
  });

  it("не наследует архивную услугу задачи в новое бронирование", async () => {
    const user = userEvent.setup();
    const base = createSeedState(new Date("2026-07-14T09:00:00.000Z"));
    const item = base.workItems.find((candidate) => !candidate.archivedAt)!;
    const budgetId = "project-budget-archived-test";
    const serviceId = "budget-service-archived-test";
    const state: DomainState = {
      ...base,
      projectBudgets: [
        {
          id: budgetId,
          projectId: item.projectId,
          currencyCode: "KZT",
          budgetMinor: 0,
          createdAt: "2026-07-14T09:00:00.000Z",
          updatedAt: "2026-07-14T09:00:00.000Z",
        },
      ],
      budgetServices: [
        {
          id: serviceId,
          projectBudgetId: budgetId,
          name: "Архивная поддержка",
          billingModel: "NON_BILLABLE",
          costRateMinorPerHour: 30_000,
          archivedAt: "2026-07-14T09:00:00.000Z",
          createdAt: "2026-07-14T09:00:00.000Z",
          updatedAt: "2026-07-14T09:00:00.000Z",
        },
      ],
      workItems: base.workItems.map((candidate) =>
        candidate.id === item.id
          ? { ...candidate, budgetServiceId: serviceId }
          : candidate,
      ),
    };
    const onCreate = vi.fn(() => true);

    render(
      <ResourceBookingDialog
        defaultProjectId={item.projectId}
        defaultStartDate="2026-07-15"
        defaultUserId={base.currentUserId}
        defaultWorkItemId={item.id}
        onCreate={onCreate}
        onDismiss={vi.fn()}
        onUpdate={vi.fn(() => true)}
        scope={{ kind: "PROJECT", projectId: item.projectId }}
        state={state}
      />,
    );

    expect(
      screen.getByRole("button", {
        name: /Финансовая услуга: Не классифицировано\. Изменить/,
      }),
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Добавить бронирование" }),
    );

    expect(onCreate).toHaveBeenCalledWith(
      expect.objectContaining({ budgetServiceId: undefined }),
    );
  });

  it("сохраняет историческую архивную услугу при редактировании бронирования", async () => {
    const user = userEvent.setup();
    const base = createSeedState(new Date("2026-07-14T09:00:00.000Z"));
    const booking = base.resourceBookings.find(
      (candidate) => candidate.id === "resource-booking-product-demo",
    )!;
    const budgetId = "project-budget-history-test";
    const serviceId = "budget-service-history-test";
    const state: DomainState = {
      ...base,
      projectBudgets: [
        {
          id: budgetId,
          projectId: booking.projectId,
          currencyCode: "KZT",
          budgetMinor: 0,
          createdAt: "2026-07-14T09:00:00.000Z",
          updatedAt: "2026-07-14T09:00:00.000Z",
        },
      ],
      budgetServices: [
        {
          id: serviceId,
          projectBudgetId: budgetId,
          name: "Архивная поддержка",
          billingModel: "NON_BILLABLE",
          costRateMinorPerHour: 30_000,
          archivedAt: "2026-07-14T09:00:00.000Z",
          createdAt: "2026-07-14T09:00:00.000Z",
          updatedAt: "2026-07-14T09:00:00.000Z",
        },
      ],
      resourceBookings: base.resourceBookings.map((candidate) =>
        candidate.id === booking.id
          ? { ...candidate, budgetServiceId: serviceId }
          : candidate,
      ),
    };
    const onUpdate = vi.fn(() => true);

    render(
      <ResourceBookingDialog
        booking={{ ...booking, budgetServiceId: serviceId }}
        onCreate={vi.fn(() => true)}
        onDismiss={vi.fn()}
        onUpdate={onUpdate}
        scope={{ kind: "PROJECT", projectId: booking.projectId }}
        state={state}
      />,
    );

    expect(
      screen.getByText(/Архивная услуга сохранена для истории/),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Сохранить" }));

    expect(onUpdate).toHaveBeenCalledWith(
      booking.id,
      expect.objectContaining({ budgetServiceId: serviceId }),
    );
  });
});
