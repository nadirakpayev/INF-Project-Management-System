import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createSeedState, SEED_IDS } from "../../data/seed";
import type { DomainState } from "../../domain/types";
import { FinancialPortfolioView } from "./FinancialPortfolioView";
import { ProjectBudgetView } from "./ProjectBudgetView";

const NOW = "2026-07-14T09:00:00.000Z";
const TODAY = "2026-07-14";
const TOMORROW = "2026-07-15";
const time = { createdAt: NOW, updatedAt: NOW };

afterEach(cleanup);

function createFinancialState(): DomainState {
  const seed = createSeedState(new Date(NOW));
  const pmSystem = seed.projects.find(
    (project) => project.id === SEED_IDS.projects.pmSystem,
  )!;
  const portal = seed.projects.find(
    (project) => project.id === SEED_IDS.projects.portal,
  )!;
  const mobile = seed.projects.find(
    (project) => project.id === SEED_IDS.projects.mobile,
  )!;

  return {
    ...seed,
    projects: [pmSystem, portal, mobile],
    clientCompanies: [
      {
        id: "client-acme",
        workspaceId: SEED_IDS.workspace,
        name: "Acme",
        ...time,
      },
    ],
    projectBudgets: [
      {
        id: "budget-kzt",
        projectId: pmSystem.id,
        clientCompanyId: "client-acme",
        currencyCode: "KZT",
        budgetMinor: 3_000_000,
        ...time,
      },
      {
        id: "budget-usd",
        projectId: portal.id,
        currencyCode: "USD",
        budgetMinor: 900_000,
        ...time,
      },
    ],
    budgetServices: [
      {
        id: "service-fixed",
        projectBudgetId: "budget-kzt",
        name: "Фиксированная разработка",
        billingModel: "FIXED",
        budgetMinor: 1_500_000,
        costRateMinorPerHour: 10_000,
        ...time,
      },
      {
        id: "service-tm",
        projectBudgetId: "budget-kzt",
        name: "Почасовая поддержка",
        billingModel: "TIME_AND_MATERIALS",
        billableRateMinorPerHour: 25_000,
        costRateMinorPerHour: 12_000,
        ...time,
      },
      {
        id: "service-internal",
        projectBudgetId: "budget-kzt",
        name: "Внутренняя координация",
        billingModel: "NON_BILLABLE",
        costRateMinorPerHour: 8_000,
        ...time,
      },
      {
        id: "service-archived",
        projectBudgetId: "budget-kzt",
        name: "Архивная услуга",
        billingModel: "FIXED",
        budgetMinor: 100_000,
        costRateMinorPerHour: 8_000,
        archivedAt: NOW,
        ...time,
      },
      {
        id: "service-usd",
        projectBudgetId: "budget-usd",
        name: "Portal delivery",
        billingModel: "TIME_AND_MATERIALS",
        billableRateMinorPerHour: 7_000,
        costRateMinorPerHour: 4_000,
        ...time,
      },
    ],
    workItems: [],
    worklogs: [
      {
        id: "worklog-fixed",
        workItemId: "work-fixed",
        projectId: pmSystem.id,
        authorId: SEED_IDS.users.alina,
        workDate: TODAY,
        durationMinutes: 60,
        budgetServiceId: "service-fixed",
        billingModelSnapshot: "FIXED",
        currencyCodeSnapshot: "KZT",
        costRateMinorPerHourSnapshot: 10_000,
        ...time,
      },
      {
        id: "worklog-tm",
        workItemId: "work-tm",
        projectId: pmSystem.id,
        authorId: SEED_IDS.users.alina,
        workDate: TODAY,
        durationMinutes: 60,
        budgetServiceId: "service-tm",
        billingModelSnapshot: "TIME_AND_MATERIALS",
        currencyCodeSnapshot: "KZT",
        billableRateMinorPerHourSnapshot: 25_000,
        costRateMinorPerHourSnapshot: 12_000,
        ...time,
      },
    ],
    resourceBookings: [
      {
        id: "booking-confirmed",
        workspaceId: SEED_IDS.workspace,
        projectId: pmSystem.id,
        userId: SEED_IDS.users.alina,
        budgetServiceId: "service-tm",
        startDate: TOMORROW,
        endDate: TOMORROW,
        totalMinutes: 120,
        status: "CONFIRMED",
        ...time,
      },
      {
        id: "booking-tentative",
        workspaceId: SEED_IDS.workspace,
        projectId: pmSystem.id,
        userId: SEED_IDS.users.alina,
        budgetServiceId: "service-tm",
        startDate: TOMORROW,
        endDate: TOMORROW,
        totalMinutes: 60,
        status: "TENTATIVE",
        ...time,
      },
    ],
  };
}

describe("financial views", () => {
  it("shows service billing models and keeps progress in percent units", () => {
    const state = createFinancialState();
    const onEditService = vi.fn();

    const { container } = render(
      <ProjectBudgetView
        canManage
        projectId={SEED_IDS.projects.pmSystem}
        state={state}
        today={TODAY}
        onArchiveService={() => true}
        onBack={() => undefined}
        onCreateService={() => undefined}
        onEditBudget={() => undefined}
        onEditService={onEditService}
      />,
    );

    expect(screen.getByText("Фиксированная разработка")).toBeInTheDocument();
    expect(screen.getByText("Почасовая поддержка")).toBeInTheDocument();
    expect(screen.getByText("Внутренняя координация")).toBeInTheDocument();
    expect(screen.getByText("Архивная услуга")).toBeInTheDocument();
    expect(screen.getAllByText("Фиксированная").length).toBeGreaterThan(0);
    expect(screen.getByText("Время и материалы")).toBeInTheDocument();
    expect(screen.getByText("Невыставляемая работа")).toBeInTheDocument();
    expect(screen.getAllByText("100 %").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Архив").length).toBeGreaterThan(0);
    expect(
      screen.queryByRole("button", { name: "Архивная услуга" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Изменить Архивная услуга" }),
    ).not.toBeInTheDocument();
    expect(container.querySelector("select")).toBeNull();
    expect(container.querySelector("main")).toBeNull();
  });

  it("renders a budget call to action for an unbudgeted project", async () => {
    const user = userEvent.setup();
    const state = createFinancialState();
    const onEditBudget = vi.fn();

    render(
      <ProjectBudgetView
        canManage
        projectId={SEED_IDS.projects.mobile}
        state={state}
        today={TODAY}
        onBack={() => undefined}
        onCreateService={() => undefined}
        onEditBudget={onEditBudget}
        onEditService={() => undefined}
      />,
    );

    expect(screen.getByText("У проекта пока нет бюджета")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Финансы" })).toHaveAttribute(
      "href",
      "/financials",
    );
    await user.click(screen.getByRole("button", { name: "Добавить бюджет" }));
    expect(onEditBudget).toHaveBeenCalledOnce();
  });

  it("switches portfolio currencies and exposes unbudgeted projects", async () => {
    const user = userEvent.setup();
    const state = createFinancialState();
    const onOpenProject = vi.fn();
    const onCreateBudget = vi.fn();

    const { container } = render(
      <FinancialPortfolioView
        canManage
        state={state}
        today={TODAY}
        onCreateBudget={onCreateBudget}
        onOpenProject={onOpenProject}
      />,
    );

    expect(screen.getByText("Финансы портфеля")).toBeInTheDocument();
    expect(screen.getByText("Проекты без бюджета")).toBeInTheDocument();
    expect(screen.getByText(state.projects[2]!.name)).toBeInTheDocument();
    expect(container.querySelector("select")).toBeNull();
    expect(container.querySelector("main")).toBeNull();

    await user.click(
      screen.getByRole("button", { name: /Валюта портфеля: KZT/ }),
    );
    await user.click(screen.getByRole("option", { name: /USD/ }));

    expect(screen.getByText(state.projects[1]!.name)).toBeInTheDocument();
    const projectLink = screen.getByRole("link", {
      name: `Открыть финансы проекта ${state.projects[1]!.name}`,
    });
    expect(projectLink).toHaveAttribute(
      "href",
      `/projects/${state.projects[1]!.key}/budget`,
    );
    fireEvent.click(projectLink, { ctrlKey: true });
    expect(onOpenProject).not.toHaveBeenCalled();
    await user.click(projectLink);
    expect(onOpenProject).toHaveBeenCalledWith(SEED_IDS.projects.portal);

    await user.click(screen.getByRole("button", { name: "Добавить бюджет" }));
    expect(onCreateBudget).toHaveBeenCalledWith(SEED_IDS.projects.mobile);
  });
});
