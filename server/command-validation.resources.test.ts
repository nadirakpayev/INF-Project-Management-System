import { describe, expect, it } from "vitest";

import { createSeedState, SEED_IDS } from "../src/data/seed";
import {
  MAX_CAPACITY_MINUTES_PER_DAY,
  MAX_RESOURCE_BOOKING_SPAN_DAYS,
} from "../src/domain/types";
import {
  ApiInputError,
  validateCommandRequest,
  validateReplacementBody,
} from "./command-validation";

function request(command: Record<string, unknown>) {
  return {
    requestId: "request-resource-validation",
    expectedRevision: 0,
    commands: [command],
  };
}

const createBooking = {
  type: "CREATE_RESOURCE_BOOKING",
  actorId: SEED_IDS.users.alina,
  input: {
    id: "resource-booking-api-validation",
    workspaceId: SEED_IDS.workspace,
    projectId: SEED_IDS.projects.pmSystem,
    userId: SEED_IDS.users.daniyar,
    workItemId: "work-item-pm-3",
    startDate: "2026-07-20",
    endDate: "2026-07-21",
    totalMinutes: 240,
    status: "CONFIRMED",
    notes: "API validation",
  },
} as const;

describe("resource command request validation", () => {
  it("accepts all six resource command contracts", () => {
    const commands: Array<Record<string, unknown>> = [
      createBooking,
      {
        type: "UPDATE_RESOURCE_BOOKING",
        actorId: SEED_IDS.users.alina,
        bookingId: createBooking.input.id,
        input: {
          projectId: SEED_IDS.projects.portal,
          userId: SEED_IDS.users.maria,
          workItemId: null,
          title: "Standalone allocation",
          startDate: "2026-07-22",
          endDate: "2026-07-23",
          totalMinutes: 300,
          status: "TENTATIVE",
          notes: null,
        },
      },
      {
        type: "DELETE_RESOURCE_BOOKING",
        actorId: SEED_IDS.users.alina,
        bookingId: createBooking.input.id,
      },
      {
        type: "CREATE_RESOURCE_ABSENCE",
        actorId: SEED_IDS.users.alina,
        input: {
          id: "resource-absence-api-validation",
          workspaceId: SEED_IDS.workspace,
          userId: SEED_IDS.users.maria,
          kind: "VACATION",
          startDate: "2026-07-24",
          endDate: "2026-07-28",
          unavailableMinutesPerDay: MAX_CAPACITY_MINUTES_PER_DAY,
          notes: "Planned",
        },
      },
      {
        type: "UPDATE_RESOURCE_ABSENCE",
        actorId: SEED_IDS.users.alina,
        absenceId: "resource-absence-api-validation",
        input: {
          userId: SEED_IDS.users.daniyar,
          kind: "DAY_OFF",
          startDate: "2026-07-25",
          endDate: "2026-07-25",
          unavailableMinutesPerDay: null,
          notes: null,
        },
      },
      {
        type: "DELETE_RESOURCE_ABSENCE",
        actorId: SEED_IDS.users.alina,
        absenceId: "resource-absence-api-validation",
      },
    ];

    for (const command of commands) {
      expect(validateCommandRequest(request(command)).commands).toHaveLength(1);
    }
  });

  it("accepts a titled standalone booking and rejects one without a title", () => {
    const standalone = {
      ...createBooking,
      input: {
        ...createBooking.input,
        workItemId: undefined,
        title: "Planning workshop",
      },
    };
    expect(validateCommandRequest(request(standalone)).commands).toHaveLength(1);

    const missingTitle = structuredClone(createBooking) as unknown as Record<
      string,
      unknown
    >;
    const input = missingTitle.input as Record<string, unknown>;
    delete input.workItemId;
    expect(() => validateCommandRequest(request(missingTitle))).toThrow(
      ApiInputError,
    );
  });

  it("rejects unknown fields, malformed dates, enums, and unsafe minute values", () => {
    const invalidInputs: Array<Record<string, unknown>> = [
      { ...createBooking.input, unexpected: true },
      { ...createBooking.input, startDate: "2026-02-30" },
      { ...createBooking.input, status: "DRAFT" },
      {
        ...createBooking.input,
        totalMinutes: Number.MAX_SAFE_INTEGER + 1,
      },
      {
        ...createBooking.input,
        startDate: "2026-07-18",
        endDate: "2026-07-19",
      },
      {
        ...createBooking.input,
        startDate: "2026-01-01",
        endDate: "2028-01-03",
      },
    ];
    for (const input of invalidInputs) {
      expect(() =>
        validateCommandRequest(request({ ...createBooking, input })),
      ).toThrow(ApiInputError);
    }

    expect(() =>
      validateCommandRequest(
        request({
          type: "CREATE_RESOURCE_ABSENCE",
          actorId: SEED_IDS.users.alina,
          input: {
            workspaceId: SEED_IDS.workspace,
            userId: SEED_IDS.users.maria,
            kind: "HOLIDAY",
            startDate: "2026-07-24",
            endDate: "2026-07-24",
            unavailableMinutesPerDay: MAX_CAPACITY_MINUTES_PER_DAY + 1,
          },
        }),
      ),
    ).toThrow(ApiInputError);
    expect(MAX_RESOURCE_BOOKING_SPAN_DAYS).toBe(732);
  });

  it("rejects empty booking and absence update patches", () => {
    for (const command of [
      {
        type: "UPDATE_RESOURCE_BOOKING",
        actorId: SEED_IDS.users.alina,
        bookingId: "resource-booking-product-demo",
        input: {},
      },
      {
        type: "UPDATE_RESOURCE_ABSENCE",
        actorId: SEED_IDS.users.alina,
        absenceId: "resource-absence-olga-partial",
        input: {},
      },
    ]) {
      expect(() => validateCommandRequest(request(command))).toThrow(
        ApiInputError,
      );
    }
  });

  it("requires both resource collections in replacement state", () => {
    const current = createSeedState(new Date("2026-07-14T09:00:00.000Z"));
    expect(validateReplacementBody({ state: current })).toEqual(current);

    for (const key of ["resourceBookings", "resourceAbsences"] as const) {
      const missing = structuredClone(current) as unknown as Record<
        string,
        unknown
      >;
      delete missing[key];
      expect(() => validateReplacementBody({ state: missing })).toThrow(
        ApiInputError,
      );
    }
  });
});
