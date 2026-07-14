import { describe, expect, it } from "vitest";

import { createSeedState, SEED_IDS } from "../data/seed";
import { applyDomainCommand, type DomainCommand } from "./commands";
import { DomainError } from "./errors";
import { assertDomainStateIntegrity } from "./invariants";
import {
  MAX_BUDGET_SERVICES_PER_PROJECT_BUDGET,
  MAX_CLIENT_COMPANIES_PER_WORKSPACE,
  MAX_MONEY_MINOR_UNITS,
  type DomainState,
} from "./types";

const NOW = "2026-07-14T12:00:00.000Z";
const ACTOR = SEED_IDS.users.alina;
let idSequence = 0;

function run(state: DomainState, command: DomainCommand): DomainState {
  return applyDomainCommand(state, command, {
    now: () => NOW,
    createId: (prefix) => `${prefix}-test-${++idSequence}`,
  });
}

function expectCode(action: () => unknown, code: string): void {
  try {
    action();
    throw new Error("Expected command to fail");
  } catch (error) {
    expect(error).toBeInstanceOf(DomainError);
    expect((error as DomainError).code).toBe(code);
  }
}

function withProjectBudget(
  state = createSeedState(new Date(NOW)),
  projectId = SEED_IDS.projects.pmSystem,
): DomainState {
  return run(state, {
    type: "UPSERT_PROJECT_BUDGET",
    actorId: ACTOR,
    input: {
      id: `budget-${projectId}`,
      projectId,
      currencyCode: "KZT",
      budgetMinor: 2_000_000,
    },
  });
}

function withTimeAndMaterialsService(
  state = withProjectBudget(),
  projectId = SEED_IDS.projects.pmSystem,
): DomainState {
  return run(state, {
    type: "CREATE_BUDGET_SERVICE",
    actorId: ACTOR,
    input: {
      id: `service-${projectId}`,
      projectBudgetId: `budget-${projectId}`,
      name: "Разработка",
      billingModel: "TIME_AND_MATERIALS",
      budgetMinor: 1_000_000,
      billableRateMinorPerHour: 25_000,
      costRateMinorPerHour: 12_000,
    },
  });
}

describe("financial domain", () => {
  it("creates, updates and archives workspace client companies", () => {
    let state = createSeedState(new Date(NOW));
    state = run(state, {
      type: "CREATE_CLIENT_COMPANY",
      actorId: ACTOR,
      input: {
        id: "client-acme",
        workspaceId: SEED_IDS.workspace,
        name: "Acme",
      },
    });
    state = run(state, {
      type: "UPDATE_CLIENT_COMPANY",
      actorId: ACTOR,
      clientCompanyId: "client-acme",
      input: { name: "Acme Group" },
    });
    state = run(state, {
      type: "UPSERT_PROJECT_BUDGET",
      actorId: ACTOR,
      input: {
        id: "budget-pm",
        projectId: SEED_IDS.projects.pmSystem,
        clientCompanyId: "client-acme",
        currencyCode: "USD",
        budgetMinor: 1_000_000,
      },
    });
    state = run(state, {
      type: "ARCHIVE_CLIENT_COMPANY",
      actorId: ACTOR,
      clientCompanyId: "client-acme",
    });

    expect(state.clientCompanies[0]).toMatchObject({
      name: "Acme Group",
      archivedAt: NOW,
    });
    expect(state.projectBudgets[0]?.clientCompanyId).toBe("client-acme");
    expect(() => assertDomainStateIntegrity(state)).not.toThrow();

    state = run(state, {
      type: "UPSERT_PROJECT_BUDGET",
      actorId: ACTOR,
      input: {
        projectId: SEED_IDS.projects.pmSystem,
        clientCompanyId: "client-acme",
        currencyCode: "USD",
        budgetMinor: 1_250_000,
      },
    });
    expect(state.projectBudgets[0]).toMatchObject({
      clientCompanyId: "client-acme",
      budgetMinor: 1_250_000,
    });

    expectCode(
      () =>
        run(state, {
          type: "UPSERT_PROJECT_BUDGET",
          actorId: ACTOR,
          input: {
            projectId: SEED_IDS.projects.portal,
            clientCompanyId: "client-acme",
            currencyCode: "USD",
            budgetMinor: 100,
          },
        }),
      "INVALID_INPUT",
    );
  });

  it("enforces financial integer caps, billing-model fields and active-name uniqueness", () => {
    const state = withTimeAndMaterialsService();

    expectCode(
      () =>
        run(state, {
          type: "UPSERT_PROJECT_BUDGET",
          actorId: ACTOR,
          input: {
            projectId: SEED_IDS.projects.portal,
            currencyCode: "KZT",
            budgetMinor: MAX_MONEY_MINOR_UNITS + 1,
          },
        }),
      "INVALID_INPUT",
    );
    expectCode(
      () =>
        run(state, {
          type: "CREATE_BUDGET_SERVICE",
          actorId: ACTOR,
          input: {
            projectBudgetId: `budget-${SEED_IDS.projects.pmSystem}`,
            name: "Неверный fixed",
            billingModel: "FIXED",
            billableRateMinorPerHour: 10,
            costRateMinorPerHour: 5,
          },
        }),
      "INVALID_INPUT",
    );
    expectCode(
      () =>
        run(state, {
          type: "CREATE_BUDGET_SERVICE",
          actorId: ACTOR,
          input: {
            projectBudgetId: `budget-${SEED_IDS.projects.pmSystem}`,
            name: "разработка",
            billingModel: "NON_BILLABLE",
            costRateMinorPerHour: 5,
          },
        }),
      "INVALID_INPUT",
    );
    expectCode(
      () =>
        run(state, {
          type: "CREATE_BUDGET_SERVICE",
          actorId: ACTOR,
          input: {
            projectBudgetId: `budget-${SEED_IDS.projects.pmSystem}`,
            name: "Сверх бюджета",
            billingModel: "FIXED",
            budgetMinor: 1_500_000,
            costRateMinorPerHour: 5,
          },
        }),
      "INVALID_INPUT",
    );
  });

  it("bounds client companies and services so portfolio money aggregates stay safe", () => {
    const clientLimited = createSeedState(new Date(NOW));
    clientLimited.clientCompanies = Array.from(
      { length: MAX_CLIENT_COMPANIES_PER_WORKSPACE },
      (_, index) => ({
        id: `client-limit-${index}`,
        createdAt: NOW,
        updatedAt: NOW,
        workspaceId: SEED_IDS.workspace,
        name: `Client ${index}`,
      }),
    );
    expectCode(
      () =>
        run(clientLimited, {
          type: "CREATE_CLIENT_COMPANY",
          actorId: ACTOR,
          input: {
            id: "client-over-limit",
            workspaceId: SEED_IDS.workspace,
            name: "Over limit",
          },
        }),
      "INVALID_INPUT",
    );

    const serviceLimited = withProjectBudget();
    serviceLimited.budgetServices = Array.from(
      { length: MAX_BUDGET_SERVICES_PER_PROJECT_BUDGET },
      (_, index) => ({
        id: `service-limit-${index}`,
        createdAt: NOW,
        updatedAt: NOW,
        projectBudgetId: `budget-${SEED_IDS.projects.pmSystem}`,
        name: `Service ${index}`,
        billingModel: "NON_BILLABLE" as const,
        costRateMinorPerHour: 0,
      }),
    );
    expectCode(
      () =>
        run(serviceLimited, {
          type: "CREATE_BUDGET_SERVICE",
          actorId: ACTOR,
          input: {
            id: "service-over-limit",
            projectBudgetId: `budget-${SEED_IDS.projects.pmSystem}`,
            name: "Over limit",
            billingModel: "NON_BILLABLE",
            costRateMinorPerHour: 0,
          },
        }),
      "INVALID_INPUT",
    );
  });

  it("assigns only active project services to tasks and resource bookings", () => {
    let state = withTimeAndMaterialsService();
    const item = state.workItems.find(
      (candidate) => candidate.id === "work-item-pm-3",
    )!;
    const booking = state.resourceBookings.find(
      (candidate) => candidate.projectId === SEED_IDS.projects.pmSystem,
    )!;

    state = run(state, {
      type: "ASSIGN_WORK_ITEM_BUDGET_SERVICE",
      actorId: ACTOR,
      workItemId: item.id,
      budgetServiceId: `service-${SEED_IDS.projects.pmSystem}`,
    });
    state = run(state, {
      type: "ASSIGN_RESOURCE_BOOKING_BUDGET_SERVICE",
      actorId: ACTOR,
      bookingId: booking.id,
      budgetServiceId: `service-${SEED_IDS.projects.pmSystem}`,
    });
    expect(
      state.workItems.find((candidate) => candidate.id === item.id)
        ?.budgetServiceId,
    ).toBe(`service-${SEED_IDS.projects.pmSystem}`);
    expect(
      state.resourceBookings.find((candidate) => candidate.id === booking.id)
        ?.budgetServiceId,
    ).toBe(`service-${SEED_IDS.projects.pmSystem}`);

    const portalItem = state.workItems.find(
      (candidate) => candidate.projectId === SEED_IDS.projects.portal,
    )!;
    expectCode(
      () =>
        run(state, {
          type: "ASSIGN_WORK_ITEM_BUDGET_SERVICE",
          actorId: ACTOR,
          workItemId: portalItem.id,
          budgetServiceId: `service-${SEED_IDS.projects.pmSystem}`,
        }),
      "INVALID_INPUT",
    );

    state = run(state, {
      type: "ARCHIVE_BUDGET_SERVICE",
      actorId: ACTOR,
      budgetServiceId: `service-${SEED_IDS.projects.pmSystem}`,
    });

    state = run(state, {
      type: "UPDATE_RESOURCE_BOOKING",
      actorId: ACTOR,
      bookingId: booking.id,
      input: { title: "Историческая классификация" },
    });
    expect(
      state.resourceBookings.find((candidate) => candidate.id === booking.id),
    ).toMatchObject({
      budgetServiceId: `service-${SEED_IDS.projects.pmSystem}`,
      title: "Историческая классификация",
    });

    expectCode(
      () =>
        run(state, {
          type: "ASSIGN_WORK_ITEM_BUDGET_SERVICE",
          actorId: ACTOR,
          workItemId: "work-item-pm-2",
          budgetServiceId: `service-${SEED_IDS.projects.pmSystem}`,
        }),
      "INVALID_INPUT",
    );
    expectCode(
      () =>
        run(state, {
          type: "CREATE_RESOURCE_BOOKING",
          actorId: ACTOR,
          input: {
            id: "booking-with-archived-service",
            workspaceId: SEED_IDS.workspace,
            projectId: SEED_IDS.projects.pmSystem,
            userId: SEED_IDS.users.daniyar,
            budgetServiceId: `service-${SEED_IDS.projects.pmSystem}`,
            title: "Новая классификация",
            startDate: "2026-07-15",
            endDate: "2026-07-15",
            totalMinutes: 60,
          },
        }),
      "INVALID_INPUT",
    );
    expect(() => assertDomainStateIntegrity(state)).not.toThrow();
  });

  it("snapshots an active task service on worklogs and never rewrites history on MOVE", () => {
    let state = withTimeAndMaterialsService();
    state = run(state, {
      type: "ASSIGN_WORK_ITEM_BUDGET_SERVICE",
      actorId: ACTOR,
      workItemId: "work-item-pm-3",
      budgetServiceId: `service-${SEED_IDS.projects.pmSystem}`,
    });
    state = run(state, {
      type: "LOG_WORK",
      actorId: SEED_IDS.users.daniyar,
      workItemId: "work-item-pm-3",
      input: {
        id: "worklog-financial",
        workDate: "2026-07-14",
        durationMinutes: 60,
        remainingEstimateMode: "KEEP",
      },
    });
    expect(state.worklogs.find((entry) => entry.id === "worklog-financial")).toMatchObject({
      projectId: SEED_IDS.projects.pmSystem,
      budgetServiceId: `service-${SEED_IDS.projects.pmSystem}`,
      billingModelSnapshot: "TIME_AND_MATERIALS",
      currencyCodeSnapshot: "KZT",
      billableRateMinorPerHourSnapshot: 25_000,
      costRateMinorPerHourSnapshot: 12_000,
    });

    state = run(state, {
      type: "UPDATE_BUDGET_SERVICE",
      actorId: ACTOR,
      budgetServiceId: `service-${SEED_IDS.projects.pmSystem}`,
      input: {
        billableRateMinorPerHour: 30_000,
        costRateMinorPerHour: 15_000,
      },
    });
    state = run(state, {
      type: "MOVE_WORK_ITEM",
      actorId: ACTOR,
      workItemId: "work-item-pm-3",
      input: {
        projectId: SEED_IDS.projects.portal,
        typeId: SEED_IDS.types.bug,
        statusId: SEED_IDS.statuses.inProgress,
        parentId: "work-item-portal-1",
      },
    });

    const historical = state.worklogs.find(
      (entry) => entry.id === "worklog-financial",
    );
    expect(historical).toMatchObject({
      projectId: SEED_IDS.projects.pmSystem,
      billableRateMinorPerHourSnapshot: 25_000,
      costRateMinorPerHourSnapshot: 12_000,
    });
    expect(
      state.workItems.find((entry) => entry.id === "work-item-pm-3")
        ?.budgetServiceId,
    ).toBeUndefined();
    expect(
      state.resourceBookings
        .filter((entry) => entry.workItemId === "work-item-pm-3")
        .every((entry) => entry.budgetServiceId === undefined),
    ).toBe(true);
    expect(() => assertDomainStateIntegrity(state)).not.toThrow();
  });

  it("does not classify new worklogs through an archived task service", () => {
    let state = withTimeAndMaterialsService();
    state = run(state, {
      type: "ASSIGN_WORK_ITEM_BUDGET_SERVICE",
      actorId: ACTOR,
      workItemId: "work-item-pm-2",
      budgetServiceId: `service-${SEED_IDS.projects.pmSystem}`,
    });
    state = run(state, {
      type: "ARCHIVE_BUDGET_SERVICE",
      actorId: ACTOR,
      budgetServiceId: `service-${SEED_IDS.projects.pmSystem}`,
    });
    state = run(state, {
      type: "LOG_WORK",
      actorId: SEED_IDS.users.daniyar,
      workItemId: "work-item-pm-2",
      input: {
        id: "worklog-after-archive",
        workDate: "2026-07-14",
        durationMinutes: 30,
        remainingEstimateMode: "KEEP",
      },
    });

    const worklog = state.worklogs.find(
      (entry) => entry.id === "worklog-after-archive",
    );
    expect(worklog?.projectId).toBe(SEED_IDS.projects.pmSystem);
    expect(worklog?.budgetServiceId).toBeUndefined();
  });

  it("uses the same immutable financial snapshot when stopping a timer", () => {
    let state = withTimeAndMaterialsService();
    state = run(state, {
      type: "ASSIGN_WORK_ITEM_BUDGET_SERVICE",
      actorId: ACTOR,
      workItemId: "work-item-pm-2",
      budgetServiceId: `service-${SEED_IDS.projects.pmSystem}`,
    });
    state = run(state, {
      type: "START_TIMER",
      actorId: SEED_IDS.users.daniyar,
      workItemId: "work-item-pm-2",
    });
    state = run(state, {
      type: "STOP_TIMER",
      actorId: SEED_IDS.users.daniyar,
    });

    expect(state.worklogs.at(-1)).toMatchObject({
      workItemId: "work-item-pm-2",
      projectId: SEED_IDS.projects.pmSystem,
      budgetServiceId: `service-${SEED_IDS.projects.pmSystem}`,
      billingModelSnapshot: "TIME_AND_MATERIALS",
      currencyCodeSnapshot: "KZT",
      billableRateMinorPerHourSnapshot: 25_000,
      costRateMinorPerHourSnapshot: 12_000,
    });
  });

  it("locks a service billing model after its first financial worklog", () => {
    let state = withTimeAndMaterialsService();
    state = run(state, {
      type: "ASSIGN_WORK_ITEM_BUDGET_SERVICE",
      actorId: ACTOR,
      workItemId: "work-item-pm-2",
      budgetServiceId: `service-${SEED_IDS.projects.pmSystem}`,
    });
    state = run(state, {
      type: "LOG_WORK",
      actorId: SEED_IDS.users.daniyar,
      workItemId: "work-item-pm-2",
      input: {
        id: "worklog-model-lock",
        workDate: "2026-07-14",
        durationMinutes: 30,
        remainingEstimateMode: "KEEP",
      },
    });

    expectCode(
      () =>
        run(state, {
          type: "UPDATE_BUDGET_SERVICE",
          actorId: ACTOR,
          budgetServiceId: `service-${SEED_IDS.projects.pmSystem}`,
          input: {
            billingModel: "FIXED",
            budgetMinor: 1_000_000,
            billableRateMinorPerHour: null,
          },
        }),
      "INVALID_INPUT",
    );

    const corrupted = structuredClone(state);
    const service = corrupted.budgetServices.find(
      (candidate) => candidate.id === `service-${SEED_IDS.projects.pmSystem}`,
    )!;
    service.billingModel = "FIXED";
    service.budgetMinor = 1_000_000;
    delete service.billableRateMinorPerHour;
    expect(() => assertDomainStateIntegrity(corrupted)).toThrow(DomainError);
  });

  it("keeps project currency immutable after a financial snapshot", () => {
    let state = withTimeAndMaterialsService();
    state = run(state, {
      type: "ASSIGN_WORK_ITEM_BUDGET_SERVICE",
      actorId: ACTOR,
      workItemId: "work-item-pm-2",
      budgetServiceId: `service-${SEED_IDS.projects.pmSystem}`,
    });
    state = run(state, {
      type: "LOG_WORK",
      actorId: SEED_IDS.users.daniyar,
      workItemId: "work-item-pm-2",
      input: {
        id: "worklog-currency-lock",
        workDate: "2026-07-14",
        durationMinutes: 30,
        remainingEstimateMode: "KEEP",
      },
    });
    expectCode(
      () =>
        run(state, {
          type: "UPSERT_PROJECT_BUDGET",
          actorId: ACTOR,
          input: {
            projectId: SEED_IDS.projects.pmSystem,
            currencyCode: "USD",
            budgetMinor: 2_000_000,
          },
        }),
      "INVALID_INPUT",
    );
  });

  it("requires an existing manager role for financial mutations", () => {
    const state = createSeedState(new Date(NOW));
    expectCode(
      () =>
        run(state, {
          type: "UPSERT_PROJECT_BUDGET",
          actorId: SEED_IDS.users.daniyar,
          input: {
            projectId: SEED_IDS.projects.pmSystem,
            currencyCode: "KZT",
            budgetMinor: 100,
          },
        }),
      "FORBIDDEN",
    );
  });
});
