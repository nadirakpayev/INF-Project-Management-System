import { describe, expect, it } from "vitest";

import { MAX_MONEY_MINOR_UNITS } from "../src/domain/types";
import { ApiInputError, validateCommandRequest } from "./command-validation";

const actorId = "user-alina";

function request(commands: unknown[]) {
  return { requestId: "release-015-validation", expectedRevision: 0, commands };
}

describe("release 0.15 remote command validation", () => {
  it("accepts every public finance command contract", () => {
    const commands = [
      {
        type: "CREATE_CLIENT_COMPANY",
        actorId,
        input: { id: "client-1", workspaceId: "workspace-1", name: "Acme" },
      },
      {
        type: "UPDATE_CLIENT_COMPANY",
        actorId,
        clientCompanyId: "client-1",
        input: { name: "Acme Group" },
      },
      {
        type: "ARCHIVE_CLIENT_COMPANY",
        actorId,
        clientCompanyId: "client-1",
      },
      {
        type: "UPSERT_PROJECT_BUDGET",
        actorId,
        input: {
          id: "budget-1",
          projectId: "project-1",
          clientCompanyId: null,
          currencyCode: "KZT",
          budgetMinor: 1_000_000,
        },
      },
      {
        type: "CREATE_BUDGET_SERVICE",
        actorId,
        input: {
          id: "service-1",
          projectBudgetId: "budget-1",
          name: "Development",
          billingModel: "TIME_AND_MATERIALS",
          budgetMinor: 500_000,
          billableRateMinorPerHour: 25_000,
          costRateMinorPerHour: 12_000,
        },
      },
      {
        type: "UPDATE_BUDGET_SERVICE",
        actorId,
        budgetServiceId: "service-1",
        input: {
          billingModel: "NON_BILLABLE",
          budgetMinor: null,
          billableRateMinorPerHour: null,
          costRateMinorPerHour: 15_000,
        },
      },
      {
        type: "ARCHIVE_BUDGET_SERVICE",
        actorId,
        budgetServiceId: "service-1",
      },
      {
        type: "ASSIGN_WORK_ITEM_BUDGET_SERVICE",
        actorId,
        workItemId: "work-item-1",
        budgetServiceId: "service-1",
      },
      {
        type: "ASSIGN_RESOURCE_BOOKING_BUDGET_SERVICE",
        actorId,
        bookingId: "booking-1",
        budgetServiceId: null,
      },
    ];

    expect(validateCommandRequest(request(commands)).commands).toEqual(commands);
  });

  it("rejects unsupported currency, unsafe money and malformed nullable assignments", () => {
    expect(() =>
      validateCommandRequest(
        request([
          {
            type: "UPSERT_PROJECT_BUDGET",
            actorId,
            input: {
              projectId: "project-1",
              currencyCode: "GBP",
              budgetMinor: 1,
            },
          },
        ]),
      ),
    ).toThrow(ApiInputError);

    expect(() =>
      validateCommandRequest(
        request([
          {
            type: "UPSERT_PROJECT_BUDGET",
            actorId,
            input: {
              projectId: "project-1",
              currencyCode: "KZT",
              budgetMinor: MAX_MONEY_MINOR_UNITS + 1,
            },
          },
        ]),
      ),
    ).toThrow(ApiInputError);

    expect(() =>
      validateCommandRequest(
        request([
          {
            type: "ASSIGN_WORK_ITEM_BUDGET_SERVICE",
            actorId,
            workItemId: "work-item-1",
          },
        ]),
      ),
    ).toThrow(ApiInputError);
  });

  it("accepts finance classification on resource create/update payloads", () => {
    const commands = [
      {
        type: "CREATE_RESOURCE_BOOKING",
        actorId,
        input: {
          workspaceId: "workspace-1",
          projectId: "project-1",
          userId: "user-1",
          title: "Capacity",
          budgetServiceId: "service-1",
          startDate: "2026-07-14",
          endDate: "2026-07-14",
          totalMinutes: 60,
        },
      },
      {
        type: "UPDATE_RESOURCE_BOOKING",
        actorId,
        bookingId: "booking-1",
        input: { budgetServiceId: null },
      },
    ];

    expect(validateCommandRequest(request(commands)).commands).toEqual(commands);
  });
});
