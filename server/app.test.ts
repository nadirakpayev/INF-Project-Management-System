import { afterEach, describe, expect, it } from "vitest";

import { createSeedState, SEED_IDS } from "../src/data/seed";
import type { DomainState } from "../src/domain/types";
import { buildApp } from "./app";
import {
  InMemorySharedStateStore,
  type SharedStateSnapshot,
} from "./shared-state-store";

const apps: ReturnType<typeof buildApp>[] = [];

function createTestApp(allowSharedStateReplace = false) {
  const seed = createSeedState(new Date("2026-07-13T12:00:00.000Z"));
  const store = new InMemorySharedStateStore(seed);
  const app = buildApp({ store, allowSharedStateReplace });
  apps.push(app);
  return { app, seed, store };
}

function updateTitleRequest(
  requestId: string,
  expectedRevision: number,
  title: string,
) {
  return {
    requestId,
    expectedRevision,
    commands: [
      {
        type: "UPDATE_WORK_ITEM",
        actorId: SEED_IDS.users.alina,
        workItemId: "work-item-pm-2",
        input: { title },
      },
    ],
  };
}

afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
});

describe("shared-state API", () => {
  it("separates liveness, readiness, and shared state", async () => {
    const { app, seed } = createTestApp();

    const live = await app.inject({ method: "GET", url: "/api/health/live" });
    const ready = await app.inject({ method: "GET", url: "/api/health/ready" });
    const state = await app.inject({ method: "GET", url: "/api/state" });

    expect(live.statusCode).toBe(200);
    expect(live.json()).toEqual({ status: "live" });
    expect(ready.statusCode).toBe(200);
    expect(ready.json()).toEqual({ status: "ready" });
    expect(state.statusCode).toBe(200);
    expect(state.json()).toMatchObject({
      revision: 0,
      state: { schemaVersion: seed.schemaVersion },
      capabilities: { replaceState: false },
    });
  });

  it("adds defensive HTTP response headers", async () => {
    const { app } = createTestApp();

    const response = await app.inject({
      method: "GET",
      url: "/api/state",
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["x-frame-options"]).toBe("SAMEORIGIN");
    expect(response.headers["referrer-policy"]).toBe("no-referrer");
    expect(response.headers["cross-origin-resource-policy"]).toBe(
      "same-origin",
    );
  });

  it("keeps malformed Content-Type variants from bypassing input validation", async () => {
    const { app, store } = createTestApp();

    for (const [suffix, contentType] of [
      ["leading-space", " application/json"],
      ["tab", "application/json\t;charset=utf-8"],
    ] as const) {
      const response = await app.inject({
        method: "POST",
        url: "/api/commands",
        headers: { "content-type": contentType },
        payload: JSON.stringify(
          updateTitleRequest(`request-content-type-${suffix}`, 0, "Title"),
        ),
      });

      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({
        error: { code: "INVALID_CONTENT_TYPE" },
      });
    }

    const snapshot = await store.read();
    expect(snapshot.revision).toBe(0);
  });

  it("limits API traffic per client while keeping health checks available", async () => {
    const seed = createSeedState(new Date("2026-07-13T12:00:00.000Z"));
    const app = buildApp({
      store: new InMemorySharedStateStore(seed),
      rateLimitMax: 2,
      rateLimitWindowMs: 60_000,
    });
    apps.push(app);

    const first = await app.inject({ method: "GET", url: "/api/state" });
    const second = await app.inject({ method: "GET", url: "/api/state" });
    const limited = await app.inject({ method: "GET", url: "/api/state" });
    const healthChecks = await Promise.all(
      Array.from({ length: 4 }, () =>
        app.inject({ method: "GET", url: "/api/health/live" }),
      ),
    );

    expect(first.statusCode).toBe(200);
    expect(second.statusCode).toBe(200);
    expect(limited.statusCode).toBe(429);
    expect(limited.headers["retry-after"]).toBeDefined();
    expect(limited.json()).toEqual({
      error: {
        code: "RATE_LIMIT_EXCEEDED",
        message: "Слишком много запросов. Повторите попытку позже.",
      },
    });
    expect(healthChecks.every((response) => response.statusCode === 200)).toBe(
      true,
    );
  });

  it("uses the original client IP behind the two PREPROD proxies", async () => {
    const seed = createSeedState(new Date("2026-07-13T12:00:00.000Z"));
    const app = buildApp({
      store: new InMemorySharedStateStore(seed),
      rateLimitMax: 1,
      rateLimitWindowMs: 60_000,
      trustedProxyHops: 2,
    });
    apps.push(app);
    const requestFrom = (clientIp: string) =>
      app.inject({
        method: "GET",
        url: "/api/state",
        remoteAddress: "172.18.0.3",
        headers: {
          "x-forwarded-for": `${clientIp}, 10.0.0.244`,
        },
      });

    const firstClient = await requestFrom("10.0.0.11");
    const secondClient = await requestFrom("10.0.0.12");
    const repeatedFirstClient = await requestFrom("10.0.0.11");

    expect(firstClient.statusCode).toBe(200);
    expect(secondClient.statusCode).toBe(200);
    expect(repeatedFirstClient.statusCode).toBe(429);
  });

  it("does not trust forwarded addresses from a public direct peer", async () => {
    const seed = createSeedState(new Date("2026-07-13T12:00:00.000Z"));
    const app = buildApp({
      store: new InMemorySharedStateStore(seed),
      rateLimitMax: 1,
      rateLimitWindowMs: 60_000,
      trustedProxyHops: 2,
    });
    apps.push(app);

    const first = await app.inject({
      method: "GET",
      url: "/api/state",
      remoteAddress: "203.0.113.10",
      headers: { "x-forwarded-for": "10.0.0.11" },
    });
    const second = await app.inject({
      method: "GET",
      url: "/api/state",
      remoteAddress: "203.0.113.10",
      headers: { "x-forwarded-for": "10.0.0.12" },
    });

    expect(first.statusCode).toBe(200);
    expect(second.statusCode).toBe(429);
  });

  it("applies a command batch atomically and increments the revision once", async () => {
    const { app } = createTestApp();
    const response = await app.inject({
      method: "POST",
      url: "/api/commands",
      payload: updateTitleRequest("request-update-1", 0, "Общее название"),
    });

    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.revision).toBe(1);
    expect(
      body.state.workItems.find(
        (item: { id: string }) => item.id === "work-item-pm-2",
      ).title,
    ).toBe("Общее название");
  });

  it("uses one actor for a batch but restores the shared user anchor", async () => {
    const { app, seed } = createTestApp();
    const response = await app.inject({
      method: "POST",
      url: "/api/commands",
      payload: {
        requestId: "request-comment-batch",
        expectedRevision: 0,
        commands: [
          {
            type: "ADD_COMMENT",
            actorId: SEED_IDS.users.daniyar,
            workItemId: "work-item-pm-2",
            body: "Первый комментарий",
            commentId: "comment-preprod-1",
          },
          {
            type: "ADD_COMMENT",
            actorId: SEED_IDS.users.daniyar,
            workItemId: "work-item-pm-2",
            body: "Второй комментарий",
            commentId: "comment-preprod-2",
          },
        ],
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      revision: 1,
      state: { currentUserId: seed.currentUserId },
    });
    expect(response.json().state.comments).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "comment-preprod-1" }),
        expect.objectContaining({ id: "comment-preprod-2" }),
      ]),
    );
  });

  it("accepts MOVE_WORK_ITEM and preserves the previous task key", async () => {
    const { app } = createTestApp();
    const response = await app.inject({
      method: "POST",
      url: "/api/commands",
      payload: {
        requestId: "request-move-work-item",
        expectedRevision: 0,
        commands: [
          {
            type: "MOVE_WORK_ITEM",
            actorId: SEED_IDS.users.alina,
            workItemId: "work-item-pm-4",
            input: {
              projectId: SEED_IDS.projects.mobile,
              typeId: SEED_IDS.types.task,
              statusId: SEED_IDS.statuses.todo,
            },
          },
        ],
      },
    });

    expect(response.statusCode).toBe(200);
    expect(
      response
        .json()
        .state.workItems.find(
          (item: { id: string }) => item.id === "work-item-pm-4",
        ),
    ).toMatchObject({
      projectId: SEED_IDS.projects.mobile,
      sequence: 3,
      previousKeys: ["PM-4"],
    });
  });

  it("accepts a reply with a semantic user mention", async () => {
    const { app, seed } = createTestApp();
    const maria = seed.users.find(
      (user) => user.id === SEED_IDS.users.maria,
    )!;
    const token = `@${maria.displayName}`;
    const body = `${token}, посмотрите, пожалуйста.`;
    const response = await app.inject({
      method: "POST",
      url: "/api/commands",
      payload: {
        requestId: "request-comment-reply-mention",
        expectedRevision: 0,
        commands: [
          {
            type: "ADD_COMMENT",
            actorId: SEED_IDS.users.daniyar,
            workItemId: "work-item-pm-2",
            body: "Нужна проверка.",
            commentId: "comment-api-root",
          },
          {
            type: "ADD_COMMENT",
            actorId: SEED_IDS.users.daniyar,
            workItemId: "work-item-pm-2",
            body,
            commentId: "comment-api-reply",
            parentCommentId: "comment-api-root",
            mentions: [
              {
                userId: maria.id,
                start: 0,
                end: token.length,
              },
            ],
          },
        ],
      },
    });

    expect(response.statusCode).toBe(200);
    expect(
      response
        .json()
        .state.comments.find(
          (comment: { id: string }) => comment.id === "comment-api-reply",
        ),
    ).toMatchObject({
      parentCommentId: "comment-api-root",
      mentions: [{ userId: maria.id, start: 0, end: token.length }],
    });
    expect(response.json().state.notifications).toEqual([
      expect.objectContaining({
        userId: maria.id,
        actorId: SEED_IDS.users.daniyar,
        workItemId: "work-item-pm-2",
        kind: "MENTION",
        sourceCommentId: "comment-api-reply",
      }),
    ]);
  });

  it("supports viewer watch, idempotent replay, watched comment and self-read", async () => {
    const { app } = createTestApp();
    const watchPayload = {
      requestId: "request-watch-api",
      expectedRevision: 0,
      commands: [
        {
          type: "WATCH_WORK_ITEM",
          actorId: SEED_IDS.users.olga,
          workItemId: "work-item-pm-2",
        },
      ],
    };
    const watched = await app.inject({
      method: "POST",
      url: "/api/commands",
      payload: watchPayload,
    });
    const replay = await app.inject({
      method: "POST",
      url: "/api/commands",
      payload: watchPayload,
    });
    expect(watched.statusCode).toBe(200);
    expect(replay.headers["idempotency-replayed"]).toBe("true");
    expect(
      replay
        .json()
        .state.workItems.find(
          (item: { id: string }) => item.id === "work-item-pm-2",
        ).watcherIds,
    ).toEqual([SEED_IDS.users.olga]);

    const commented = await app.inject({
      method: "POST",
      url: "/api/commands",
      payload: {
        requestId: "request-watched-comment-api",
        expectedRevision: 1,
        commands: [
          {
            type: "ADD_COMMENT",
            actorId: SEED_IDS.users.alina,
            workItemId: "work-item-pm-2",
            body: "Обновление для наблюдателя",
            commentId: "comment-watched-api",
          },
        ],
      },
    });
    expect(commented.statusCode).toBe(200);
    const notification = commented.json().state.notifications[0];
    expect(notification).toMatchObject({
      userId: SEED_IDS.users.olga,
      kind: "WATCHED_COMMENT",
      sourceCommentId: "comment-watched-api",
    });

    const read = await app.inject({
      method: "POST",
      url: "/api/commands",
      payload: {
        requestId: "request-read-notification-api",
        expectedRevision: 2,
        commands: [
          {
            type: "SET_NOTIFICATION_READ",
            actorId: SEED_IDS.users.olga,
            notificationId: notification.id,
            read: true,
          },
        ],
      },
    });
    expect(read.statusCode).toBe(200);
    expect(read.json().state.notifications[0].readAt).toEqual(expect.any(String));

    const forbidden = await app.inject({
      method: "POST",
      url: "/api/commands",
      payload: {
        requestId: "request-read-foreign-notification-api",
        expectedRevision: 3,
        commands: [
          {
            type: "SET_NOTIFICATION_READ",
            actorId: SEED_IDS.users.maria,
            notificationId: notification.id,
            read: false,
          },
        ],
      },
    });
    expect(forbidden.statusCode).toBe(403);
    expect(forbidden.json().error.code).toBe("FORBIDDEN");
  });

  it("returns the current snapshot without applying a duplicate request", async () => {
    const { app } = createTestApp();
    const firstRequest = updateTitleRequest("request-idempotent", 0, "Первое изменение");

    const first = await app.inject({
      method: "POST",
      url: "/api/commands",
      payload: firstRequest,
    });
    await app.inject({
      method: "POST",
      url: "/api/commands",
      payload: updateTitleRequest("request-next", 1, "Второе изменение"),
    });
    const replay = await app.inject({
      method: "POST",
      url: "/api/commands",
      payload: firstRequest,
    });
    const current = await app.inject({ method: "GET", url: "/api/state" });

    expect(first.json().revision).toBe(1);
    expect(replay.statusCode).toBe(200);
    expect(replay.headers["idempotency-replayed"]).toBe("true");
    expect(replay.json().revision).toBe(2);
    expect(current.json().revision).toBe(2);
    expect(replay.json().state).toEqual(current.json().state);
  });

  it("returns the current snapshot for an optimistic concurrency conflict", async () => {
    const { app } = createTestApp();
    await app.inject({
      method: "POST",
      url: "/api/commands",
      payload: updateTitleRequest("request-winner", 0, "Победившее изменение"),
    });

    const conflict = await app.inject({
      method: "POST",
      url: "/api/commands",
      payload: updateTitleRequest("request-stale", 0, "Устаревшее изменение"),
    });

    expect(conflict.statusCode).toBe(409);
    expect(conflict.json()).toMatchObject({
      error: { code: "REVISION_CONFLICT" },
      revision: 1,
      capabilities: { replaceState: false },
    });
  });

  it("rejects reuse of a requestId for a different request", async () => {
    const { app } = createTestApp();
    await app.inject({
      method: "POST",
      url: "/api/commands",
      payload: updateTitleRequest("request-reused", 0, "Первое изменение"),
    });
    const reused = await app.inject({
      method: "POST",
      url: "/api/commands",
      payload: updateTitleRequest("request-reused", 1, "Другое изменение"),
    });

    expect(reused.statusCode).toBe(409);
    expect(reused.json().error.code).toBe("IDEMPOTENCY_KEY_REUSED");
  });

  it.each([
    {
      name: "an empty batch",
      payload: { requestId: "request-empty", expectedRevision: 0, commands: [] },
    },
    {
      name: "SET_CURRENT_USER",
      payload: {
        requestId: "request-local-preference",
        expectedRevision: 0,
        commands: [{ type: "SET_CURRENT_USER", userId: SEED_IDS.users.alina }],
      },
    },
    {
      name: "mixed actors",
      payload: {
        requestId: "request-mixed-actors",
        expectedRevision: 0,
        commands: [
          {
            type: "ADD_COMMENT",
            actorId: SEED_IDS.users.alina,
            workItemId: "work-item-pm-2",
            body: "Комментарий 1",
          },
          {
            type: "ADD_COMMENT",
            actorId: SEED_IDS.users.daniyar,
            workItemId: "work-item-pm-2",
            body: "Комментарий 2",
          },
        ],
      },
    },
    {
      name: "a malformed command",
      payload: {
        requestId: "request-malformed",
        expectedRevision: 0,
        commands: [
          {
            type: "UPDATE_WORK_ITEM",
            actorId: SEED_IDS.users.alina,
            workItemId: "work-item-pm-2",
            input: { title: 42 },
          },
        ],
      },
    },
    {
      name: "a malformed MOVE_WORK_ITEM input",
      payload: {
        requestId: "request-malformed-move",
        expectedRevision: 0,
        commands: [
          {
            type: "MOVE_WORK_ITEM",
            actorId: SEED_IDS.users.alina,
            workItemId: "work-item-pm-4",
            input: {
              projectId: SEED_IDS.projects.mobile,
              typeId: SEED_IDS.types.task,
            },
          },
        ],
      },
    },
    {
      name: "a malformed comment mention",
      payload: {
        requestId: "request-malformed-mention",
        expectedRevision: 0,
        commands: [
          {
            type: "ADD_COMMENT",
            actorId: SEED_IDS.users.daniyar,
            workItemId: "work-item-pm-2",
            body: "@Мария Орлова",
            mentions: [
              {
                userId: SEED_IDS.users.maria,
                start: "0",
                end: 13,
              },
            ],
          },
        ],
      },
    },
    {
      name: "a malformed notification read flag",
      payload: {
        requestId: "request-malformed-notification-read",
        expectedRevision: 0,
        commands: [
          {
            type: "SET_NOTIFICATION_READ",
            actorId: SEED_IDS.users.olga,
            notificationId: "notification-1",
            read: "yes",
          },
        ],
      },
    },
  ])("rejects $name before mutation", async ({ payload }) => {
    const { app } = createTestApp();
    const response = await app.inject({
      method: "POST",
      url: "/api/commands",
      payload,
    });
    const state = await app.inject({ method: "GET", url: "/api/state" });

    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe("INVALID_REQUEST");
    expect(state.json().revision).toBe(0);
  });

  it("maps a domain error to a client response", async () => {
    const { app } = createTestApp();
    const request = updateTitleRequest("request-missing", 0, "Название");
    request.commands[0].workItemId = "missing-work-item";

    const response = await app.inject({
      method: "POST",
      url: "/api/commands",
      payload: request,
    });

    expect(response.statusCode).toBe(404);
    expect(response.json().error.code).toBe("NOT_FOUND");
  });

  it("keeps shared state replacement disabled by default", async () => {
    const { app, seed } = createTestApp();
    const response = await app.inject({
      method: "PUT",
      url: "/api/state",
      payload: { state: seed },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json().error.code).toBe("SHARED_STATE_REPLACE_DISABLED");
  });

  it("replaces a valid state only when the capability is enabled", async () => {
    const { app, seed } = createTestApp(true);
    const replacement: DomainState = {
      ...seed,
      projects: seed.projects.map((project) =>
        project.id === SEED_IDS.projects.pmSystem
          ? { ...project, name: "PREPROD проект" }
          : project,
      ),
    };

    const response = await app.inject({
      method: "PUT",
      url: "/api/state",
      payload: { state: replacement },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      revision: 1,
      capabilities: { replaceState: true },
    });
  });

  it("does not expose unexpected error details", async () => {
    class FailingStore extends InMemorySharedStateStore {
      async read(): Promise<SharedStateSnapshot> {
        throw new Error("postgres://secret-user:secret-password@database/internal");
      }
    }

    const store = new FailingStore(createSeedState());
    const app = buildApp({ store });
    apps.push(app);
    const response = await app.inject({ method: "GET", url: "/api/state" });

    expect(response.statusCode).toBe(500);
    expect(response.body).not.toContain("secret-user");
    expect(response.json()).toEqual({
      error: {
        code: "INTERNAL_ERROR",
        message: "Внутренняя ошибка сервера.",
      },
    });
  });
});
