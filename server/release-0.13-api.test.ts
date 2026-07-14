import { afterEach, describe, expect, it } from "vitest";

import { createSeedState, SEED_IDS } from "../src/data/seed";
import { buildApp } from "./app";
import { InMemorySharedStateStore } from "./shared-state-store";

const apps: ReturnType<typeof buildApp>[] = [];

function createTestApp() {
  const seed = createSeedState(new Date("2026-07-01T09:00:00.000Z"));
  const store = new InMemorySharedStateStore(seed);
  const app = buildApp({ store });
  apps.push(app);
  return { app, seed, store };
}

afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
});

describe("release 0.13 resource API", () => {
  it("persists a booking and absence atomically in one revision", async () => {
    const { app, seed, store } = createTestApp();
    const response = await app.inject({
      method: "POST",
      url: "/api/commands",
      payload: {
        requestId: "release-013-create-resources",
        expectedRevision: 0,
        commands: [
          {
            type: "CREATE_RESOURCE_BOOKING",
            actorId: SEED_IDS.users.alina,
            input: {
              id: "resource-booking-api-integration",
              workspaceId: SEED_IDS.workspace,
              projectId: SEED_IDS.projects.pmSystem,
              userId: SEED_IDS.users.daniyar,
              workItemId: "work-item-pm-3",
              startDate: "2026-07-20",
              endDate: "2026-07-21",
              totalMinutes: 240,
              status: "TENTATIVE",
              notes: "Awaiting confirmation",
            },
          },
          {
            type: "CREATE_RESOURCE_ABSENCE",
            actorId: SEED_IDS.users.alina,
            input: {
              id: "resource-absence-api-integration",
              workspaceId: SEED_IDS.workspace,
              userId: SEED_IDS.users.maria,
              kind: "VACATION",
              startDate: "2026-07-24",
              endDate: "2026-07-28",
            },
          },
        ],
      },
    });

    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.revision).toBe(1);
    expect(body.state.resourceBookings).toHaveLength(
      seed.resourceBookings.length + 1,
    );
    expect(body.state.resourceBookings.at(-1)).toMatchObject({
      id: "resource-booking-api-integration",
      status: "TENTATIVE",
    });
    expect(body.state.resourceAbsences).toHaveLength(
      seed.resourceAbsences.length + 1,
    );
    expect(
      body.state.activityEvents.slice(-2).map(
        (event: { eventType: string }) => event.eventType,
      ),
    ).toEqual(["RESOURCE_BOOKING_CREATED", "RESOURCE_ABSENCE_CREATED"]);

    const persisted = await store.read();
    expect(persisted.revision).toBe(1);
    expect(
      persisted.state.resourceBookings.some(
        (booking) => booking.id === "resource-booking-api-integration",
      ),
    ).toBe(true);
    expect(
      persisted.state.resourceAbsences.some(
        (absence) => absence.id === "resource-absence-api-integration",
      ),
    ).toBe(true);
  });

  it("updates and deletes resource records through the generic command endpoint", async () => {
    const { app, store } = createTestApp();
    const first = await app.inject({
      method: "POST",
      url: "/api/commands",
      payload: {
        requestId: "release-013-resource-update-delete",
        expectedRevision: 0,
        commands: [
          {
            type: "UPDATE_RESOURCE_BOOKING",
            actorId: SEED_IDS.users.alina,
            bookingId: "resource-booking-product-demo",
            input: { status: "CONFIRMED", totalMinutes: 480 },
          },
          {
            type: "DELETE_RESOURCE_ABSENCE",
            actorId: SEED_IDS.users.alina,
            absenceId: "resource-absence-olga-partial",
          },
        ],
      },
    });

    expect(first.statusCode, JSON.stringify(first.json())).toBe(200);
    expect(first.json()).toMatchObject({
      revision: 1,
      state: {
        resourceBookings: expect.arrayContaining([
          expect.objectContaining({
            id: "resource-booking-product-demo",
            status: "CONFIRMED",
            totalMinutes: 480,
          }),
        ]),
      },
    });
    expect(
      first
        .json()
        .state.resourceAbsences.some(
          (absence: { id: string }) =>
            absence.id === "resource-absence-olga-partial",
        ),
    ).toBe(false);

    const second = await app.inject({
      method: "POST",
      url: "/api/commands",
      payload: {
        requestId: "release-013-resource-delete-booking",
        expectedRevision: 1,
        commands: [
          {
            type: "DELETE_RESOURCE_BOOKING",
            actorId: SEED_IDS.users.alina,
            bookingId: "resource-booking-product-demo",
          },
        ],
      },
    });
    expect(second.statusCode).toBe(200);
    expect(second.json().revision).toBe(2);
    expect(
      (await store.read()).state.resourceBookings.some(
        (booking) => booking.id === "resource-booking-product-demo",
      ),
    ).toBe(false);
  });

  it("rolls back the whole batch when a linked task belongs to another project", async () => {
    const { app, seed, store } = createTestApp();
    const response = await app.inject({
      method: "POST",
      url: "/api/commands",
      payload: {
        requestId: "release-013-invalid-resource-batch",
        expectedRevision: 0,
        commands: [
          {
            type: "CREATE_RESOURCE_ABSENCE",
            actorId: SEED_IDS.users.alina,
            input: {
              id: "resource-absence-must-rollback",
              workspaceId: SEED_IDS.workspace,
              userId: SEED_IDS.users.maria,
              kind: "DAY_OFF",
              startDate: "2026-07-24",
              endDate: "2026-07-24",
            },
          },
          {
            type: "CREATE_RESOURCE_BOOKING",
            actorId: SEED_IDS.users.alina,
            input: {
              id: "resource-booking-invalid-link",
              workspaceId: SEED_IDS.workspace,
              projectId: SEED_IDS.projects.portal,
              userId: SEED_IDS.users.daniyar,
              workItemId: "work-item-pm-3",
              startDate: "2026-07-20",
              endDate: "2026-07-20",
              totalMinutes: 120,
            },
          },
        ],
      },
    });

    expect(response.statusCode).toBe(422);
    expect(response.json()).toMatchObject({ error: { code: "INVALID_INPUT" } });
    const persisted = await store.read();
    expect(persisted.revision).toBe(0);
    expect(persisted.state.resourceBookings).toEqual(seed.resourceBookings);
    expect(persisted.state.resourceAbsences).toEqual(seed.resourceAbsences);
  });
});
