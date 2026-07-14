import { afterEach, describe, expect, it } from "vitest";

import { createSeedState, SEED_IDS } from "../src/data/seed";
import { buildApp } from "./app";
import { InMemorySharedStateStore } from "./shared-state-store";

const apps: ReturnType<typeof buildApp>[] = [];

function createTestApp() {
  const seed = createSeedState(new Date("2026-07-14T09:00:00.000Z"));
  const store = new InMemorySharedStateStore(seed);
  const app = buildApp({ store });
  apps.push(app);
  return { app, seed, store };
}

afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
});

describe("release 0.12 shared-state API", () => {
  it("persists a saved view and its per-user favorite in one revision", async () => {
    const { app } = createTestApp();
    const response = await app.inject({
      method: "POST",
      url: "/api/commands",
      payload: {
        requestId: "release-012-saved-view",
        expectedRevision: 0,
        commands: [
          {
            type: "CREATE_SAVED_VIEW",
            actorId: SEED_IDS.users.alina,
            input: {
              id: "saved-view-api-integration",
              workspaceId: SEED_IDS.workspace,
              name: "Активные задачи",
              visibility: "SHARED",
              location: { type: "WORKSPACE" },
              query: {
                match: "ALL",
                conditions: [
                  {
                    field: "PLANNING_BUCKET",
                    operator: "IS",
                    value: "ACTIVE",
                  },
                ],
              },
              sort: [{ field: "UPDATED_AT", direction: "DESC" }],
            },
          },
          {
            type: "SET_SAVED_VIEW_FAVORITE",
            actorId: SEED_IDS.users.alina,
            viewId: "saved-view-api-integration",
            favorite: true,
          },
        ],
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      revision: 1,
      state: {
        savedWorkItemViews: [
          {
            id: "saved-view-api-integration",
            ownerId: SEED_IDS.users.alina,
          },
        ],
        savedViewFavorites: [
          {
            viewId: "saved-view-api-integration",
            userId: SEED_IDS.users.alina,
          },
        ],
      },
    });
  });

  it("rejects a bulk batch atomically when one workflow transition is unavailable", async () => {
    const { app, seed, store } = createTestApp();
    const response = await app.inject({
      method: "POST",
      url: "/api/commands",
      payload: {
        requestId: "release-012-invalid-bulk",
        expectedRevision: 0,
        commands: [
          {
            type: "BULK_UPDATE_WORK_ITEMS",
            actorId: SEED_IDS.users.alina,
            workItemIds: ["work-item-pm-3", "work-item-pm-4"],
            input: { statusId: SEED_IDS.statuses.review, priority: "LOW" },
          },
        ],
      },
    });

    expect(response.statusCode).toBe(422);
    const current = await store.read();
    expect(current.revision).toBe(0);
    for (const id of ["work-item-pm-3", "work-item-pm-4"]) {
      expect(current.state.workItems.find((item) => item.id === id)).toEqual(
        seed.workItems.find((item) => item.id === id),
      );
    }
  });

  it("applies a valid bulk command in one revision with per-item activity", async () => {
    const { app, seed } = createTestApp();
    const response = await app.inject({
      method: "POST",
      url: "/api/commands",
      payload: {
        requestId: "release-012-valid-bulk",
        expectedRevision: 0,
        commands: [
          {
            type: "BULK_UPDATE_WORK_ITEMS",
            actorId: SEED_IDS.users.alina,
            workItemIds: ["work-item-pm-3", "work-item-portal-3"],
            input: { statusId: SEED_IDS.statuses.done, priority: "LOW" },
          },
        ],
      },
    });

    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.revision).toBe(1);
    expect(
      body.state.workItems
        .filter((item: { id: string }) =>
          ["work-item-pm-3", "work-item-portal-3"].includes(item.id),
        )
        .map((item: { priority: string; statusId: string }) => ({
          priority: item.priority,
          statusId: item.statusId,
        })),
    ).toEqual([
      { priority: "LOW", statusId: SEED_IDS.statuses.done },
      { priority: "LOW", statusId: SEED_IDS.statuses.done },
    ]);
    expect(body.state.activityEvents).toHaveLength(
      seed.activityEvents.length + 2,
    );
  });
});
