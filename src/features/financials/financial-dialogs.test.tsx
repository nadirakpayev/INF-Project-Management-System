import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import type {
  BudgetService,
  ClientCompany,
  Project,
  ProjectBudget,
} from "../../domain/types";
import { BudgetServiceDialog } from "./BudgetServiceDialog";
import { ProjectBudgetDialog } from "./ProjectBudgetDialog";

afterEach(cleanup);

const timestamp = "2026-07-14T00:00:00.000Z";
const project: Project = {
  id: "project-pilot",
  createdAt: timestamp,
  updatedAt: timestamp,
  workspaceId: "workspace-1",
  teamId: "team-1",
  key: "PILOT",
  name: "Пилотная система",
  ownerId: "user-1",
  status: "ACTIVE",
  health: "ON_TRACK",
  typeSchemeId: "types-1",
  workflowSchemeId: "workflow-1",
};

const clientCompanies: ClientCompany[] = [
  {
    id: "client-acme",
    createdAt: timestamp,
    updatedAt: timestamp,
    workspaceId: "workspace-1",
    name: "Acme Kazakhstan",
  },
];

const budget: ProjectBudget = {
  id: "budget-pilot",
  createdAt: timestamp,
  updatedAt: timestamp,
  projectId: project.id,
  currencyCode: "KZT",
  budgetMinor: 50_000_000,
};

const service: BudgetService = {
  id: "service-pilot",
  createdAt: timestamp,
  updatedAt: timestamp,
  projectBudgetId: budget.id,
  name: "Поддержка",
  billingModel: "TIME_AND_MATERIALS",
  billableRateMinorPerHour: 20_000,
  costRateMinorPerHour: 10_000,
};

describe("financial dialogs", () => {
  it("creates a project budget in minor units through visual selectors", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn(() => true);
    const onDismiss = vi.fn();
    const { container } = render(
      <ProjectBudgetDialog
        clientCompanies={clientCompanies}
        onDismiss={onDismiss}
        onSave={onSave}
        project={project}
      />,
    );

    expect(container.querySelector("select")).toBeNull();
    await user.click(
      screen.getByRole("button", {
        name: "Клиент проекта: Без клиента. Изменить",
      }),
    );
    await user.click(screen.getByRole("option", { name: /Acme Kazakhstan/ }));
    await user.type(screen.getByLabelText(/Общий бюджет/), "125000,50");
    await user.click(screen.getByRole("button", { name: "Создать бюджет" }));

    expect(onSave).toHaveBeenCalledWith({
      budgetMinor: 12_500_050,
      clientCompanyId: "client-acme",
      currencyCode: "KZT",
    });
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it("allows a zero budget for an internal non-billable project", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn(() => true);
    render(
      <ProjectBudgetDialog
        clientCompanies={[]}
        onDismiss={vi.fn()}
        onSave={onSave}
        project={project}
      />,
    );

    await user.type(screen.getByLabelText(/Общий бюджет/), "0");
    await user.click(screen.getByRole("button", { name: "Создать бюджет" }));

    expect(onSave).toHaveBeenCalledWith({
      budgetMinor: 0,
      clientCompanyId: undefined,
      currencyCode: "KZT",
    });
  });

  it("validates a fixed service budget before submitting", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn(() => true);
    render(
      <BudgetServiceDialog
        budget={budget}
        onDismiss={vi.fn()}
        onSave={onSave}
      />,
    );

    await user.type(screen.getByLabelText(/Название услуги/), "Аналитика");
    await user.click(
      screen.getByRole("button", {
        name: /Модель оплаты: Время и материалы/,
      }),
    );
    await user.click(
      screen.getByRole("option", { name: /Фиксированная стоимость/ }),
    );
    await user.type(screen.getByLabelText(/Бюджет услуги/), "800000");
    await user.type(screen.getByLabelText(/Себестоимость/), "12000");
    await user.click(screen.getByRole("button", { name: "Добавить услугу" }));

    expect(onSave).toHaveBeenCalledWith({
      billingModel: "FIXED",
      budgetMinor: 80_000_000,
      costRateMinorPerHour: 1_200_000,
      name: "Аналитика",
    });
  });

  it("can create and attach the first client while saving a budget", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn(() => true);
    render(
      <ProjectBudgetDialog
        clientCompanies={[]}
        onDismiss={vi.fn()}
        onSave={onSave}
        project={project}
      />,
    );

    await user.click(
      screen.getByRole("button", {
        name: "Клиент проекта: Без клиента. Изменить",
      }),
    );
    await user.click(
      screen.getByRole("option", { name: /Создать нового клиента/ }),
    );
    await user.type(screen.getByLabelText(/Название нового клиента/), "  New Co  ");
    await user.type(screen.getByLabelText(/Общий бюджет/), "1000");
    await user.click(screen.getByRole("button", { name: "Создать бюджет" }));

    expect(onSave).toHaveBeenCalledWith({
      budgetMinor: 100_000,
      currencyCode: "KZT",
      clientCompanyId: undefined,
      newClientName: "New Co",
    });
  });

  it("keeps non-billable work explicit and does not render a native select", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn(() => true);
    const { container } = render(
      <BudgetServiceDialog
        budget={budget}
        onDismiss={vi.fn()}
        onSave={onSave}
      />,
    );

    await user.type(screen.getByLabelText(/Название услуги/), "Внутренние встречи");
    await user.click(
      screen.getByRole("button", {
        name: /Модель оплаты: Время и материалы/,
      }),
    );
    await user.click(
      screen.getByRole("option", { name: /Невыставляемая работа/ }),
    );
    expect(screen.queryByLabelText(/Ставка клиенту/)).not.toBeInTheDocument();
    expect(container.querySelector("select")).toBeNull();
    await user.type(screen.getByLabelText(/Себестоимость/), "5000");
    await user.click(screen.getByRole("button", { name: "Добавить услугу" }));

    expect(onSave).toHaveBeenCalledWith({
      billingModel: "NON_BILLABLE",
      costRateMinorPerHour: 500_000,
      name: "Внутренние встречи",
    });
  });

  it("explains locked financial choices and disables archived clients", async () => {
    const user = userEvent.setup();
    const archivedClient: ClientCompany = {
      ...clientCompanies[0]!,
      id: "client-legacy",
      name: "Legacy client",
      archivedAt: timestamp,
    };

    render(
      <ProjectBudgetDialog
        budget={{ ...budget, clientCompanyId: archivedClient.id }}
        clientCompanies={[...clientCompanies, archivedClient]}
        currencyLocked
        onDismiss={vi.fn()}
        onSave={() => true}
        project={project}
      />,
    );

    expect(
      screen.getByRole("button", { name: /Валюта бюджета: KZT/ }),
    ).toBeDisabled();
    expect(
      screen.getByText("Валюту нельзя изменить после учёта времени в проекте."),
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: /Клиент проекта: Legacy client/ }),
    );
    expect(screen.getByRole("option", { name: /Legacy client/ })).toBeDisabled();

    cleanup();
    render(
      <BudgetServiceDialog
        billingModelLocked
        budget={budget}
        onDismiss={vi.fn()}
        onSave={() => true}
        service={service}
      />,
    );

    expect(
      screen.getByRole("button", { name: /Модель оплаты: Время и материалы/ }),
    ).toBeDisabled();
    expect(
      screen.getByText("Модель нельзя изменить после учёта времени."),
    ).toBeInTheDocument();
  });
});
