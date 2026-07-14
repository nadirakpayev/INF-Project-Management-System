import { describe, expect, it } from "vitest";

import { createSeedState, SEED_IDS } from "../data/seed";
import { applyDomainCommand, type CommandExecutionContext } from "./commands";
import { DomainError } from "./errors";
import { assertDomainStateIntegrity } from "./invariants";
import {
  getActivityWorkItemId,
  getCapacityResourceBookings,
} from "./selectors";
import {
  MAX_RESOURCE_ABSENCES_PER_WORKSPACE,
  MAX_RESOURCE_BOOKING_SPAN_DAYS,
  MAX_RESOURCE_BOOKINGS_PER_WORKSPACE,
  type DomainState,
  type ResourceAbsence,
  type ResourceBooking,
} from "./types";

const fixedNow = "2026-07-14T12:00:00.000Z";

function seed(): DomainState {
  return createSeedState(new Date("2026-07-14T09:00:00.000Z"));
}

function context(): CommandExecutionContext {
  let counter = 0;
  return {
    now: () => fixedNow,
    createId: (prefix) => `${prefix}-resource-test-${++counter}`,
  };
}

function expectDomainCode(action: () => unknown, code: DomainError["code"]): void {
  try {
    action();
    throw new Error("Expected DomainError");
  } catch (error) {
    expect(error).toBeInstanceOf(DomainError);
    expect((error as DomainError).code).toBe(code);
  }
}

const standaloneBookingInput = {
  id: "resource-booking-standalone-test",
  workspaceId: SEED_IDS.workspace,
  projectId: SEED_IDS.projects.pmSystem,
  userId: SEED_IDS.users.maria,
  title: "  Cross-project workshop  ",
  startDate: "2026-07-20",
  endDate: "2026-07-21",
  totalMinutes: 480,
  notes: "  Prepare the agenda  ",
} as const;

describe("resource booking commands", () => {
  it("creates, updates, excludes tentative capacity, no-ops, and deletes with activity", () => {
    const ctx = context();
    const original = seed();
    const created = applyDomainCommand(
      original,
      {
        type: "CREATE_RESOURCE_BOOKING",
        actorId: SEED_IDS.users.alina,
        input: standaloneBookingInput,
      },
      ctx,
    );

    expect(
      created.resourceBookings.find(
        (booking) => booking.id === standaloneBookingInput.id,
      ),
    ).toMatchObject({
      title: "Cross-project workshop",
      notes: "Prepare the agenda",
      status: "CONFIRMED",
      createdAt: fixedNow,
      updatedAt: fixedNow,
    });
    expect(created.activityEvents.at(-1)).toMatchObject({
      entityType: "RESOURCE_BOOKING",
      entityId: standaloneBookingInput.id,
      eventType: "RESOURCE_BOOKING_CREATED",
    });

    const noOp = applyDomainCommand(
      created,
      {
        type: "UPDATE_RESOURCE_BOOKING",
        actorId: SEED_IDS.users.alina,
        bookingId: standaloneBookingInput.id,
        input: { status: "CONFIRMED", totalMinutes: 480 },
      },
      ctx,
    );
    expect(noOp).toBe(created);

    const tentative = applyDomainCommand(
      noOp,
      {
        type: "UPDATE_RESOURCE_BOOKING",
        actorId: SEED_IDS.users.alina,
        bookingId: standaloneBookingInput.id,
        input: { status: "TENTATIVE", totalMinutes: 360, notes: null },
      },
      ctx,
    );
    expect(
      tentative.resourceBookings.find(
        (booking) => booking.id === standaloneBookingInput.id,
      ),
    ).toMatchObject({ status: "TENTATIVE", totalMinutes: 360 });
    expect(
      tentative.resourceBookings.find(
        (booking) => booking.id === standaloneBookingInput.id,
      ),
    ).not.toHaveProperty("notes");
    expect(
      getCapacityResourceBookings(
        tentative,
        SEED_IDS.workspace,
        SEED_IDS.users.maria,
      ).some((booking) => booking.id === standaloneBookingInput.id),
    ).toBe(false);

    const deleted = applyDomainCommand(
      tentative,
      {
        type: "DELETE_RESOURCE_BOOKING",
        actorId: SEED_IDS.users.alina,
        bookingId: standaloneBookingInput.id,
      },
      ctx,
    );
    expect(
      deleted.resourceBookings.some(
        (booking) => booking.id === standaloneBookingInput.id,
      ),
    ).toBe(false);
    expect(deleted.activityEvents.at(-1)).toMatchObject({
      entityType: "RESOURCE_BOOKING",
      eventType: "RESOURCE_BOOKING_DELETED",
    });
  });

  it("allows multiple bookings per task and resolves booking activity to the task", () => {
    const ctx = context();
    let state = seed();
    for (const [id, startDate] of [
      ["resource-booking-extra-a", "2026-07-20"],
      ["resource-booking-extra-b", "2026-07-22"],
    ] as const) {
      state = applyDomainCommand(
        state,
        {
          type: "CREATE_RESOURCE_BOOKING",
          actorId: SEED_IDS.users.alina,
          input: {
            id,
            workspaceId: SEED_IDS.workspace,
            projectId: SEED_IDS.projects.pmSystem,
            userId: SEED_IDS.users.daniyar,
            workItemId: "work-item-pm-3",
            startDate,
            endDate: startDate,
            totalMinutes: 120,
            status: "CONFIRMED",
          },
        },
        ctx,
      );
    }

    expect(
      state.resourceBookings.filter(
        (booking) => booking.workItemId === "work-item-pm-3",
      ).length,
    ).toBeGreaterThanOrEqual(3);
    expect(getActivityWorkItemId(state, state.activityEvents.at(-1)!)).toBe(
      "work-item-pm-3",
    );
  });

  it("rejects invalid links, missing standalone title, unsafe minutes, and forbidden actors", () => {
    const state = seed();
    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "CREATE_RESOURCE_BOOKING",
          actorId: SEED_IDS.users.alina,
          input: {
            ...standaloneBookingInput,
            id: "resource-booking-cross-project",
            projectId: SEED_IDS.projects.portal,
            workItemId: "work-item-pm-3",
          },
        }),
      "INVALID_INPUT",
    );
    for (const [id, startDate, endDate] of [
      ["resource-booking-weekend", "2026-07-18", "2026-07-19"],
      ["resource-booking-too-long", "2026-01-01", "2028-01-03"],
    ] as const) {
      expectDomainCode(
        () =>
          applyDomainCommand(state, {
            type: "CREATE_RESOURCE_BOOKING",
            actorId: SEED_IDS.users.alina,
            input: {
              ...standaloneBookingInput,
              id,
              startDate,
              endDate,
            },
          }),
        "INVALID_DATE_RANGE",
      );
    }
    expect(MAX_RESOURCE_BOOKING_SPAN_DAYS).toBe(732);
    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "CREATE_RESOURCE_BOOKING",
          actorId: SEED_IDS.users.alina,
          input: {
            ...standaloneBookingInput,
            id: "resource-booking-no-title",
            title: "   ",
          },
        }),
      "INVALID_INPUT",
    );
    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "CREATE_RESOURCE_BOOKING",
          actorId: SEED_IDS.users.alina,
          input: {
            ...standaloneBookingInput,
            id: "resource-booking-unsafe",
            totalMinutes: Number.MAX_SAFE_INTEGER + 1,
          },
        }),
      "INVALID_INPUT",
    );
    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "CREATE_RESOURCE_BOOKING",
          actorId: SEED_IDS.users.olga,
          input: standaloneBookingInput,
        }),
      "FORBIDDEN",
    );
    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "CREATE_RESOURCE_BOOKING",
          actorId: SEED_IDS.users.alina,
          input: {
            ...standaloneBookingInput,
            id: "resource-booking-viewer",
            userId: SEED_IDS.users.olga,
          },
        }),
      "INVALID_INPUT",
    );

    const inactive = structuredClone(state);
    inactive.users.find((user) => user.id === SEED_IDS.users.maria)!.status =
      "INACTIVE";
    expectDomainCode(
      () =>
        applyDomainCommand(inactive, {
          type: "CREATE_RESOURCE_BOOKING",
          actorId: SEED_IDS.users.alina,
          input: standaloneBookingInput,
        }),
      "INVALID_INPUT",
    );
  });

  it("enforces the per-workspace booking limit", () => {
    const state = seed();
    const template = state.resourceBookings[0];
    state.resourceBookings = Array.from(
      { length: MAX_RESOURCE_BOOKINGS_PER_WORKSPACE },
      (_, index): ResourceBooking => ({
        ...template,
        id: `resource-booking-limit-${index}`,
      }),
    );

    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "CREATE_RESOURCE_BOOKING",
          actorId: SEED_IDS.users.alina,
          input: standaloneBookingInput,
        }),
      "INVALID_INPUT",
    );
  });

  it("keeps resource bookings in completed projects read-only", () => {
    const state = seed();
    const project = state.projects.find(
      (candidate) => candidate.id === SEED_IDS.projects.pmSystem,
    )!;
    project.status = "COMPLETED";
    const existing = state.resourceBookings.find(
      (booking) => booking.projectId === project.id,
    )!;

    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "CREATE_RESOURCE_BOOKING",
          actorId: SEED_IDS.users.alina,
          input: standaloneBookingInput,
        }),
      "INVALID_INPUT",
    );
    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "UPDATE_RESOURCE_BOOKING",
          actorId: SEED_IDS.users.alina,
          bookingId: existing.id,
          input: { totalMinutes: existing.totalMinutes + 1 },
        }),
      "INVALID_INPUT",
    );
    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "UPDATE_RESOURCE_BOOKING",
          actorId: SEED_IDS.users.alina,
          bookingId: existing.id,
          input: {
            projectId: SEED_IDS.projects.portal,
            workItemId: null,
            title: "Attempted recovery",
          },
        }),
      "INVALID_INPUT",
    );
    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "DELETE_RESOURCE_BOOKING",
          actorId: SEED_IDS.users.alina,
          bookingId: existing.id,
        }),
      "INVALID_INPUT",
    );
  });

  it("moves every linked booking with a task tree and leaves unrelated bookings unchanged", () => {
    const ctx = context();
    let state = applyDomainCommand(
      seed(),
      {
        type: "CREATE_RESOURCE_BOOKING",
        actorId: SEED_IDS.users.alina,
        input: {
          id: "resource-booking-extra-move",
          workspaceId: SEED_IDS.workspace,
          projectId: SEED_IDS.projects.pmSystem,
          userId: SEED_IDS.users.daniyar,
          workItemId: "work-item-pm-3",
          startDate: "2026-07-20",
          endDate: "2026-07-20",
          totalMinutes: 60,
        },
      },
      ctx,
    );
    const unrelated = state.resourceBookings.find(
      (booking) => booking.workItemId === "work-item-portal-3",
    )!;

    state = applyDomainCommand(
      state,
      {
        type: "MOVE_WORK_ITEM",
        actorId: SEED_IDS.users.alina,
        workItemId: "work-item-pm-3",
        input: {
          projectId: SEED_IDS.projects.portal,
          typeId: SEED_IDS.types.bug,
          statusId: SEED_IDS.statuses.inProgress,
          parentId: "work-item-portal-1",
        },
      },
      ctx,
    );

    const movedTaskIds = new Set(["work-item-pm-3", "work-item-pm-4"]);
    const movedBookings = state.resourceBookings.filter(
      (booking) => booking.workItemId && movedTaskIds.has(booking.workItemId),
    );
    expect(movedBookings.length).toBeGreaterThanOrEqual(3);
    expect(
      movedBookings.every(
        (booking) => booking.projectId === SEED_IDS.projects.portal,
      ),
    ).toBe(true);
    expect(
      state.resourceBookings.find((booking) => booking.id === unrelated.id),
    ).toEqual(unrelated);
    expect(
      state.activityEvents.filter(
        (event) =>
          event.eventType === "RESOURCE_BOOKING_UPDATED" &&
          event.metadata?.reason === "WORK_ITEM_MOVED",
      ),
    ).toHaveLength(movedBookings.length);
    expect(state.activityEvents.at(-1)?.eventType).toBe("WORK_ITEM_MOVED");
    expect(() => assertDomainStateIntegrity(state)).not.toThrow();
  });

  it("requires resource-management permission when MOVE changes linked bookings", () => {
    expectDomainCode(
      () =>
        applyDomainCommand(seed(), {
          type: "MOVE_WORK_ITEM",
          actorId: SEED_IDS.users.daniyar,
          workItemId: "work-item-pm-3",
          input: {
            projectId: SEED_IDS.projects.portal,
            typeId: SEED_IDS.types.bug,
            statusId: SEED_IDS.statuses.inProgress,
            parentId: "work-item-portal-1",
          },
        }),
      "FORBIDDEN",
    );
  });

  it("does not move linked resource history out of a completed project", () => {
    const state = seed();
    state.projects.find(
      (project) => project.id === SEED_IDS.projects.pmSystem,
    )!.status = "COMPLETED";

    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "MOVE_WORK_ITEM",
          actorId: SEED_IDS.users.alina,
          workItemId: "work-item-pm-3",
          input: {
            projectId: SEED_IDS.projects.portal,
            typeId: SEED_IDS.types.bug,
            statusId: SEED_IDS.statuses.inProgress,
            parentId: "work-item-portal-1",
          },
        }),
      "INVALID_INPUT",
    );
  });
});

describe("resource absence commands and integrity", () => {
  it("creates, no-ops, updates, and deletes an absence with activity", () => {
    const ctx = context();
    const created = applyDomainCommand(
      seed(),
      {
        type: "CREATE_RESOURCE_ABSENCE",
        actorId: SEED_IDS.users.alina,
        input: {
          id: "resource-absence-test",
          workspaceId: SEED_IDS.workspace,
          userId: SEED_IDS.users.daniyar,
          kind: "DAY_OFF",
          startDate: "2026-07-25",
          endDate: "2026-07-25",
          unavailableMinutesPerDay: 240,
          notes: "  Personal appointment  ",
        },
      },
      ctx,
    );
    expect(created.resourceAbsences.at(-1)).toMatchObject({
      id: "resource-absence-test",
      notes: "Personal appointment",
    });

    const noOp = applyDomainCommand(
      created,
      {
        type: "UPDATE_RESOURCE_ABSENCE",
        actorId: SEED_IDS.users.alina,
        absenceId: "resource-absence-test",
        input: { kind: "DAY_OFF", unavailableMinutesPerDay: 240 },
      },
      ctx,
    );
    expect(noOp).toBe(created);

    const updated = applyDomainCommand(
      noOp,
      {
        type: "UPDATE_RESOURCE_ABSENCE",
        actorId: SEED_IDS.users.alina,
        absenceId: "resource-absence-test",
        input: {
          kind: "VACATION",
          endDate: "2026-07-27",
          unavailableMinutesPerDay: null,
          notes: null,
        },
      },
      ctx,
    );
    expect(updated.resourceAbsences.at(-1)).toMatchObject({
      kind: "VACATION",
      endDate: "2026-07-27",
    });
    expect(updated.resourceAbsences.at(-1)).not.toHaveProperty(
      "unavailableMinutesPerDay",
    );

    const deleted = applyDomainCommand(
      updated,
      {
        type: "DELETE_RESOURCE_ABSENCE",
        actorId: SEED_IDS.users.alina,
        absenceId: "resource-absence-test",
      },
      ctx,
    );
    expect(
      deleted.resourceAbsences.some(
        (absence) => absence.id === "resource-absence-test",
      ),
    ).toBe(false);
    expect(deleted.activityEvents.at(-1)?.eventType).toBe(
      "RESOURCE_ABSENCE_DELETED",
    );
  });

  it("does not assign new resource records to viewers but retains history", () => {
    const state = seed();
    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "CREATE_RESOURCE_ABSENCE",
          actorId: SEED_IDS.users.alina,
          input: {
            id: "resource-absence-viewer",
            workspaceId: SEED_IDS.workspace,
            userId: SEED_IDS.users.olga,
            kind: "DAY_OFF",
            startDate: "2026-07-25",
            endDate: "2026-07-25",
          },
        }),
      "INVALID_INPUT",
    );

    const historical = state.resourceAbsences.find(
      (absence) => absence.userId === SEED_IDS.users.olga,
    )!;
    const updated = applyDomainCommand(state, {
      type: "UPDATE_RESOURCE_ABSENCE",
      actorId: SEED_IDS.users.alina,
      absenceId: historical.id,
      input: { notes: "Historical record remains maintainable" },
    });
    expect(
      updated.resourceAbsences.find((absence) => absence.id === historical.id)
        ?.notes,
    ).toBe("Historical record remains maintainable");
  });

  it("enforces absence bounds, permissions, and collection limit", () => {
    const state = seed();
    const invalidInput = {
      id: "resource-absence-invalid",
      workspaceId: SEED_IDS.workspace,
      userId: SEED_IDS.users.daniyar,
      kind: "OTHER" as const,
      startDate: "2026-07-25",
      endDate: "2026-07-25",
      unavailableMinutesPerDay: 1_441,
    };
    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "CREATE_RESOURCE_ABSENCE",
          actorId: SEED_IDS.users.alina,
          input: invalidInput,
        }),
      "INVALID_INPUT",
    );
    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "CREATE_RESOURCE_ABSENCE",
          actorId: SEED_IDS.users.daniyar,
          input: { ...invalidInput, unavailableMinutesPerDay: 240 },
        }),
      "FORBIDDEN",
    );

    const limited = seed();
    const template = limited.resourceAbsences[0];
    limited.resourceAbsences = Array.from(
      { length: MAX_RESOURCE_ABSENCES_PER_WORKSPACE },
      (_, index): ResourceAbsence => ({
        ...template,
        id: `resource-absence-limit-${index}`,
      }),
    );
    expectDomainCode(
      () =>
        applyDomainCommand(limited, {
          type: "CREATE_RESOURCE_ABSENCE",
          actorId: SEED_IDS.users.alina,
          input: { ...invalidInput, unavailableMinutesPerDay: 240 },
        }),
      "INVALID_INPUT",
    );
  });

  it("rejects corrupted resource links and unsafe persisted minute values", () => {
    const mismatchedTask = seed();
    mismatchedTask.resourceBookings[0].projectId = SEED_IDS.projects.portal;
    expectDomainCode(
      () => assertDomainStateIntegrity(mismatchedTask),
      "CORRUPTED_STATE",
    );

    const missingMember = seed();
    missingMember.resourceAbsences[0].userId = "missing-user";
    expectDomainCode(
      () => assertDomainStateIntegrity(missingMember),
      "CORRUPTED_STATE",
    );

    const unsafeMinutes = seed();
    unsafeMinutes.resourceBookings[0].totalMinutes =
      Number.MAX_SAFE_INTEGER + 1;
    expectDomainCode(
      () => assertDomainStateIntegrity(unsafeMinutes),
      "INVALID_INPUT",
    );
  });
});
