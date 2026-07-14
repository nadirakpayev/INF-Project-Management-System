import type {
  BudgetService,
  CurrencyCode,
  Project,
  ProjectBudget,
  ResourceBooking,
  WorkItem,
  Worklog,
  WorkflowStatus,
} from "../../domain/types";
import { describe, expect, it } from "vitest";
import {
  buildFinancialPortfolio,
  buildProjectFinancialSummary,
  calculateFixedDeliveryProgress,
  calculateMarginMinor,
  calculateMarginPercent,
  calculateUtilizationPercent,
  formatHours,
  formatMoneyMinor,
  formatPercent,
  getFutureBookingMinutes,
  minorFromMinutesAtHourlyRate,
  type FinancialDomainState,
} from "./financial-model";

const NOW = "2026-07-14T08:00:00.000Z";
const DONE_STATUS_ID = "status-done";
const OPEN_STATUS_ID = "status-open";

function project(id: string): Project {
  return {
    id,
    createdAt: NOW,
    updatedAt: NOW,
    workspaceId: "workspace-1",
    teamId: "team-1",
    key: id.toUpperCase(),
    name: `Project ${id}`,
    ownerId: "user-1",
    status: "ACTIVE",
    health: "ON_TRACK",
    typeSchemeId: "type-scheme-1",
    workflowSchemeId: "workflow-scheme-1",
  };
}

function budget(
  id: string,
  projectId: string,
  currencyCode: CurrencyCode = "KZT",
  budgetMinor = 1_000_000,
): ProjectBudget {
  return {
    id,
    createdAt: NOW,
    updatedAt: NOW,
    projectId,
    currencyCode,
    budgetMinor,
  };
}

function service(
  id: string,
  projectBudgetId: string,
  overrides: Partial<BudgetService> = {},
): BudgetService {
  return {
    id,
    createdAt: NOW,
    updatedAt: NOW,
    projectBudgetId,
    name: id,
    billingModel: "TIME_AND_MATERIALS",
    billableRateMinorPerHour: 6_000,
    costRateMinorPerHour: 3_000,
    ...overrides,
  };
}

function workItem(
  id: string,
  projectId: string,
  overrides: Partial<WorkItem> = {},
): WorkItem {
  return {
    id,
    createdAt: NOW,
    updatedAt: NOW,
    projectId,
    sequence: 1,
    typeId: "type-task",
    title: id,
    statusId: OPEN_STATUS_ID,
    reporterId: "user-1",
    priority: "MEDIUM",
    planningBucket: "ACTIVE",
    labels: [],
    ...overrides,
  };
}

function worklog(
  id: string,
  projectId: string,
  overrides: Partial<Worklog> = {},
): Worklog {
  return {
    id,
    createdAt: NOW,
    updatedAt: NOW,
    projectId,
    workItemId: `item-${projectId}`,
    authorId: "user-1",
    workDate: "2026-07-01",
    durationMinutes: 60,
    ...overrides,
  };
}

function booking(
  id: string,
  projectId: string,
  overrides: Partial<ResourceBooking> = {},
): ResourceBooking {
  return {
    id,
    createdAt: NOW,
    updatedAt: NOW,
    workspaceId: "workspace-1",
    projectId,
    userId: "user-1",
    startDate: "2026-07-01",
    endDate: "2026-07-05",
    totalMinutes: 300,
    status: "CONFIRMED",
    ...overrides,
  };
}

const workflowStatuses: WorkflowStatus[] = [
  {
    id: OPEN_STATUS_ID,
    createdAt: NOW,
    updatedAt: NOW,
    workflowId: "workflow-1",
    key: "OPEN",
    name: "Open",
    category: "TODO",
    order: 0,
    color: "#888",
  },
  {
    id: DONE_STATUS_ID,
    createdAt: NOW,
    updatedAt: NOW,
    workflowId: "workflow-1",
    key: "DONE",
    name: "Done",
    category: "DONE",
    order: 1,
    color: "#080",
  },
];

function financialState(
  overrides: Partial<FinancialDomainState> = {},
): FinancialDomainState {
  return {
    projects: [],
    clientCompanies: [],
    projectBudgets: [],
    budgetServices: [],
    worklogs: [],
    workItems: [],
    resourceBookings: [],
    workflowStatuses,
    ...overrides,
  };
}

describe("financial model helpers", () => {
  it("distributes a booking by calendar days and forecasts strictly after asOf", () => {
    const value = booking("booking-1", "project-1");

    expect(getFutureBookingMinutes(value, "2026-06-30")).toBe(300);
    expect(getFutureBookingMinutes(value, "2026-07-02")).toBe(180);
    expect(getFutureBookingMinutes(value, "2026-07-05")).toBe(0);
    expect(
      getFutureBookingMinutes(
        { startDate: "2026-07-01", endDate: "2026-07-03", totalMinutes: 7 },
        "2026-07-01",
      ),
    ).toBe(4);
  });

  it("uses exact minor-unit arithmetic and refuses an unsafe result", () => {
    expect(minorFromMinutesAtHourlyRate(91, 100)).toBe(152);
    expect(
      minorFromMinutesAtHourlyRate(Number.MAX_SAFE_INTEGER, 60),
    ).toBe(Number.MAX_SAFE_INTEGER);
    expect(() =>
      minorFromMinutesAtHourlyRate(Number.MAX_SAFE_INTEGER, 61),
    ).toThrow(RangeError);
  });

  it("handles zero and negative margin without a misleading percentage", () => {
    expect(calculateMarginMinor(100, 200)).toBe(-100);
    expect(calculateMarginPercent(100, 200)).toBe(-100);
    expect(calculateMarginPercent(0, 200)).toBeNull();
    expect(calculateUtilizationPercent(0, 0)).toBeNull();
    expect(calculateUtilizationPercent(30, 120)).toBe(25);
  });

  it("formats money, hours and nullable percentages for ru-RU", () => {
    expect(formatMoneyMinor(123_456, "KZT")).toContain("1 234,56");
    expect(formatHours(90)).toBe("1,5 ч");
    expect(formatPercent(-12.5)).toBe("-12,5 %");
    expect(formatPercent(null)).toBe("—");
  });

  it("uses completed tasks as the zero-denominator Fixed fallback", () => {
    const completed = workItem("item-1", "project-1", {
      statusId: DONE_STATUS_ID,
      remainingEstimateMinutes: 0,
    });
    expect(calculateFixedDeliveryProgress(0, [completed], () => true)).toBe(1);
    expect(calculateFixedDeliveryProgress(0, [], () => true)).toBe(0);
    expect(
      calculateFixedDeliveryProgress(
        60,
        [workItem("item-open", "project-1")],
        () => false,
      ),
    ).toBe(1);
  });

  it("rejects an unsafe Fixed denominator instead of losing integer precision", () => {
    expect(() =>
      calculateFixedDeliveryProgress(
        0,
        [
          workItem("item-max", "project-1", {
            remainingEstimateMinutes: Number.MAX_SAFE_INTEGER,
          }),
          workItem("item-overflow", "project-1", {
            remainingEstimateMinutes: 1,
          }),
        ],
        () => false,
      ),
    ).toThrow(RangeError);
  });
});

describe("buildProjectFinancialSummary", () => {
  it("calculates T&M actual and confirmed forecast while isolating tentative upside", () => {
    const state = financialState({
      projects: [project("project-1")],
      projectBudgets: [budget("budget-1", "project-1")],
      budgetServices: [service("service-1", "budget-1")],
      workItems: [
        workItem("item-project-1", "project-1", {
          budgetServiceId: "service-1",
        }),
      ],
      worklogs: [
        worklog("worklog-1", "project-1", {
          budgetServiceId: "service-1",
          billingModelSnapshot: "TIME_AND_MATERIALS",
          currencyCodeSnapshot: "KZT",
          billableRateMinorPerHourSnapshot: 6_000,
          costRateMinorPerHourSnapshot: 3_000,
        }),
      ],
      resourceBookings: [
        booking("confirmed", "project-1", {
          budgetServiceId: "service-1",
        }),
        booking("tentative", "project-1", {
          budgetServiceId: "service-1",
          totalMinutes: 120,
          status: "TENTATIVE",
        }),
      ],
    });

    const summary = buildProjectFinancialSummary({
      state,
      projectId: "project-1",
      asOf: "2026-07-02",
    });
    const row = summary.serviceRows[0]!;

    expect(row.actualRevenueMinor).toBe(6_000);
    expect(row.actualCostMinor).toBe(3_000);
    expect(row.confirmedFutureMinutes).toBe(180);
    expect(row.forecastRevenueMinor).toBe(24_000);
    expect(row.forecastCostMinor).toBe(12_000);
    expect(row.tentativeFutureMinutes).toBe(72);
    expect(row.tentativeUpsideRevenueMinor).toBe(7_200);
    expect(row.tentativeUpsideCostMinor).toBe(3_600);
    expect(summary.primaryAmounts?.forecastRevenueMinor).toBe(24_000);
    expect(summary.actualUtilizationPercent).toBe(100);
  });

  it("earns a Fixed budget from progress and forecasts its full service budget", () => {
    const state = financialState({
      projects: [project("project-1")],
      projectBudgets: [budget("budget-1", "project-1")],
      budgetServices: [
        service("service-fixed", "budget-1", {
          billingModel: "FIXED",
          budgetMinor: 60_000,
        }),
      ],
      workItems: [
        workItem("item-project-1", "project-1", {
          budgetServiceId: "service-fixed",
          remainingEstimateMinutes: 60,
        }),
      ],
      worklogs: [
        worklog("worklog-fixed", "project-1", {
          budgetServiceId: "service-fixed",
          billingModelSnapshot: "FIXED",
          currencyCodeSnapshot: "KZT",
          costRateMinorPerHourSnapshot: 3_000,
        }),
      ],
    });

    const row = buildProjectFinancialSummary({
      state,
      projectId: "project-1",
      asOf: "2026-07-02",
    }).serviceRows[0]!;

    expect(row.deliveryProgress).toBe(0.5);
    expect(row.actualRevenueMinor).toBe(30_000);
    expect(row.actualCostMinor).toBe(3_000);
    expect(row.forecastRevenueMinor).toBe(60_000);
  });

  it("earns a completed Fixed service with no worklogs or estimates", () => {
    const state = financialState({
      projects: [project("project-1")],
      projectBudgets: [budget("budget-1", "project-1")],
      budgetServices: [
        service("service-fixed", "budget-1", {
          billingModel: "FIXED",
          budgetMinor: 80_000,
        }),
      ],
      workItems: [
        workItem("item-project-1", "project-1", {
          budgetServiceId: "service-fixed",
          statusId: DONE_STATUS_ID,
          completedAt: NOW,
        }),
      ],
    });

    const row = buildProjectFinancialSummary({
      state,
      projectId: "project-1",
      asOf: "2026-07-02",
    }).serviceRows[0]!;

    expect(row.deliveryProgress).toBe(1);
    expect(row.actualRevenueMinor).toBe(80_000);
  });

  it("keeps snapshot actuals stable when the current billing model changes", () => {
    const state = financialState({
      projects: [project("project-1")],
      projectBudgets: [budget("budget-1", "project-1")],
      budgetServices: [
        service("service-mixed", "budget-1", {
          billingModel: "NON_BILLABLE",
          budgetMinor: 100_000,
        }),
      ],
      workItems: [
        workItem("item-project-1", "project-1", {
          budgetServiceId: "service-mixed",
          remainingEstimateMinutes: 60,
        }),
      ],
      worklogs: [
        worklog("worklog-tm", "project-1", {
          budgetServiceId: "service-mixed",
          billingModelSnapshot: "TIME_AND_MATERIALS",
          currencyCodeSnapshot: "KZT",
          billableRateMinorPerHourSnapshot: 10_000,
          costRateMinorPerHourSnapshot: 4_000,
        }),
        worklog("worklog-fixed", "project-1", {
          budgetServiceId: "service-mixed",
          billingModelSnapshot: "FIXED",
          currencyCodeSnapshot: "KZT",
          costRateMinorPerHourSnapshot: 4_000,
        }),
      ],
    });

    const row = buildProjectFinancialSummary({
      state,
      projectId: "project-1",
      asOf: "2026-07-02",
    }).serviceRows[0]!;

    expect(row.deliveryProgress).toBe(0.5);
    expect(row.actualRevenueMinor).toBe(60_000);
    expect(row.actualCostMinor).toBe(8_000);
    expect(row.forecastRevenueMinor).toBe(60_000);
  });

  it("retains archived service actuals but excludes its bookings from forecast", () => {
    const state = financialState({
      projects: [project("project-1")],
      projectBudgets: [budget("budget-1", "project-1")],
      budgetServices: [
        service("service-archived", "budget-1", {
          archivedAt: NOW,
          billingModel: "TIME_AND_MATERIALS",
        }),
      ],
      worklogs: [
        worklog("worklog-archived", "project-1", {
          budgetServiceId: "service-archived",
          billingModelSnapshot: "TIME_AND_MATERIALS",
          currencyCodeSnapshot: "KZT",
          billableRateMinorPerHourSnapshot: 6_000,
          costRateMinorPerHourSnapshot: 3_000,
        }),
      ],
      resourceBookings: [
        booking("booking-archived", "project-1", {
          budgetServiceId: "service-archived",
        }),
      ],
    });

    const summary = buildProjectFinancialSummary({
      state,
      projectId: "project-1",
      asOf: "2026-07-02",
    });
    const row = summary.serviceRows[0]!;

    expect(row.archivedAt).toBe(NOW);
    expect(row.actualRevenueMinor).toBe(6_000);
    expect(row.forecastRevenueMinor).toBe(6_000);
    expect(row.confirmedFutureMinutes).toBe(0);
    expect(summary.unclassified.actualMinutes).toBe(0);
    expect(summary.unclassified.confirmedFutureMinutes).toBe(180);
    expect(summary.actualUtilizationPercent).toBe(100);
  });

  it("reports missing or stale records as unclassified without inventing rates", () => {
    const state = financialState({
      projects: [project("project-1")],
      projectBudgets: [budget("budget-1", "project-1")],
      worklogs: [worklog("worklog-unclassified", "project-1")],
      resourceBookings: [
        booking("booking-unclassified", "project-1"),
        booking("booking-tentative", "project-1", {
          status: "TENTATIVE",
        }),
      ],
    });

    const summary = buildProjectFinancialSummary({
      state,
      projectId: "project-1",
      asOf: "2026-07-02",
    });

    expect(summary.unclassified.actualMinutes).toBe(60);
    expect(summary.unclassified.unpricedActualMinutes).toBe(60);
    expect(summary.unclassified.confirmedFutureMinutes).toBe(180);
    expect(summary.unclassified.tentativeFutureMinutes).toBe(180);
    expect(summary.primaryAmounts?.actualRevenueMinor).toBe(0);
    expect(summary.actualUtilizationPercent).toBe(0);
  });

  it("keeps a foreign archived snapshot in its currency instead of summing it into budget currency", () => {
    const state = financialState({
      projects: [project("project-1")],
      projectBudgets: [budget("budget-1", "project-1", "KZT")],
      budgetServices: [
        service("service-archived", "budget-1", { archivedAt: NOW }),
      ],
      worklogs: [
        worklog("worklog-usd", "project-1", {
          budgetServiceId: "service-archived",
          billingModelSnapshot: "TIME_AND_MATERIALS",
          currencyCodeSnapshot: "USD",
          billableRateMinorPerHourSnapshot: 10_000,
          costRateMinorPerHourSnapshot: 4_000,
        }),
      ],
    });

    const summary = buildProjectFinancialSummary({
      state,
      projectId: "project-1",
      asOf: "2026-07-02",
    });

    expect(summary.amountGroups).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          currencyCode: "KZT",
          actualRevenueMinor: 0,
          actualCostMinor: 0,
        }),
        expect.objectContaining({
          currencyCode: "USD",
          actualRevenueMinor: 10_000,
          actualCostMinor: 4_000,
        }),
      ]),
    );
  });
});

describe("buildFinancialPortfolio", () => {
  it("groups budgeted projects by currency and keeps unbudgeted projects separate", () => {
    const state = financialState({
      projects: [project("kzt"), project("usd"), project("no-budget")],
      projectBudgets: [
        budget("budget-kzt", "kzt", "KZT", 100_000),
        budget("budget-usd", "usd", "USD", 200_000),
      ],
      worklogs: [
        worklog("worklog-unbudgeted", "no-budget", {
          billingModelSnapshot: "TIME_AND_MATERIALS",
          currencyCodeSnapshot: "EUR",
          billableRateMinorPerHourSnapshot: 9_000,
          costRateMinorPerHourSnapshot: 3_000,
        }),
      ],
    });

    const portfolio = buildFinancialPortfolio({
      state,
      asOf: "2026-07-02",
    });

    expect(portfolio.currencyGroups.map((group) => group.currencyCode)).toEqual([
      "KZT",
      "USD",
    ]);
    expect(portfolio.currencyGroups[0]?.budgetMinor).toBe(100_000);
    expect(portfolio.currencyGroups[1]?.budgetMinor).toBe(200_000);
    expect(portfolio.projectSummaries.map((summary) => summary.projectId)).toEqual([
      "kzt",
      "usd",
      "no-budget",
    ]);
    expect(portfolio.unbudgeted.projectIds).toEqual(["no-budget"]);
    expect(portfolio.unbudgeted.amountGroups).toEqual([
      {
        currencyCode: "EUR",
        actualRevenueMinor: 9_000,
        actualCostMinor: 3_000,
      },
    ]);
  });

  it("indexes 100 services and 10k worklogs instead of rescanning every row per service", () => {
    let projectIdReads = 0;
    const services = Array.from({ length: 100 }, (_, index) =>
      service(`service-${index}`, "budget-1", {
        billableRateMinorPerHour: 60,
        costRateMinorPerHour: 0,
      }),
    );
    const worklogs = Array.from({ length: 10_000 }, (_, index) => {
      const value = worklog(`worklog-${index}`, "project-1", {
        budgetServiceId: `service-${index % services.length}`,
        durationMinutes: 1,
        billingModelSnapshot: "TIME_AND_MATERIALS",
        currencyCodeSnapshot: "KZT",
        billableRateMinorPerHourSnapshot: 60,
        costRateMinorPerHourSnapshot: 0,
      });
      Object.defineProperty(value, "projectId", {
        configurable: true,
        enumerable: true,
        get() {
          projectIdReads += 1;
          return "project-1";
        },
      });
      return value;
    });
    const state = financialState({
      projects: [project("project-1")],
      projectBudgets: [budget("budget-1", "project-1")],
      budgetServices: services,
      worklogs,
    });

    const summary = buildProjectFinancialSummary({
      state,
      projectId: "project-1",
      asOf: "2026-07-02",
    });

    expect(summary.serviceRows).toHaveLength(100);
    expect(summary.actualMinutes).toBe(10_000);
    expect(summary.primaryAmounts?.actualRevenueMinor).toBe(10_000);
    // A per-service global filter would cause ~1,000,000 property reads.
    expect(projectIdReads).toBeLessThan(50_000);
  });

  it("fails explicitly instead of silently overflowing project aggregation", () => {
    const state = financialState({
      projects: [project("project-1")],
      projectBudgets: [budget("budget-1", "project-1")],
      budgetServices: [service("service-1", "budget-1")],
      worklogs: [
        worklog("huge", "project-1", {
          budgetServiceId: "service-1",
          durationMinutes: Number.MAX_SAFE_INTEGER,
          billingModelSnapshot: "TIME_AND_MATERIALS",
          currencyCodeSnapshot: "KZT",
          billableRateMinorPerHourSnapshot: 60,
          costRateMinorPerHourSnapshot: 0,
        }),
        worklog("one-more", "project-1", {
          budgetServiceId: "service-1",
          durationMinutes: 1,
          billingModelSnapshot: "TIME_AND_MATERIALS",
          currencyCodeSnapshot: "KZT",
          billableRateMinorPerHourSnapshot: 60,
          costRateMinorPerHourSnapshot: 0,
        }),
      ],
    });

    expect(() =>
      buildProjectFinancialSummary({
        state,
        projectId: "project-1",
        asOf: "2026-07-02",
      }),
    ).toThrow(RangeError);
  });
});
