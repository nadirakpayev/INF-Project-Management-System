import { describe, expect, it } from "vitest";

import { createSeedState } from "../../data/seed";
import type { DomainState, Notification, NotificationKind } from "../../domain/types";
import {
  buildNotificationInboxItem,
  buildNotificationInboxModel,
} from "./notification-view-model";

const NOW = new Date("2026-07-14T12:00:00.000Z");

function notificationFixture(
  state: DomainState,
  overrides: Partial<Notification> & Pick<Notification, "id" | "occurredAt">,
): Notification {
  const { id, occurredAt, ...rest } = overrides;
  const recipient = state.users[0]!;
  const actor = state.users.find((user) => user.id !== recipient.id)!;
  const workItem = state.workItems[0]!;
  return {
    id,
    createdAt: occurredAt,
    updatedAt: occurredAt,
    occurredAt,
    userId: recipient.id,
    actorId: actor.id,
    workItemId: workItem.id,
    kind: "MENTION",
    ...rest,
  };
}

describe("notification inbox view model", () => {
  it("isolates the current user, sorts unread first and builds chronological groups", () => {
    const seed = createSeedState(NOW);
    const recipient = seed.users[0]!;
    const otherRecipient = seed.users[1]!;
    const notifications = [
      notificationFixture(seed, {
        id: "notification-read-old",
        occurredAt: "2026-07-11T08:00:00.000Z",
        readAt: "2026-07-11T09:00:00.000Z",
      }),
      notificationFixture(seed, {
        id: "notification-unread-old",
        occurredAt: "2026-07-12T08:00:00.000Z",
        kind: "WATCHED_STATUS",
      }),
      notificationFixture(seed, {
        id: "notification-read-today",
        occurredAt: "2026-07-14T09:00:00.000Z",
        readAt: "2026-07-14T09:30:00.000Z",
        kind: "ASSIGNED",
      }),
      notificationFixture(seed, {
        id: "notification-unread-new",
        occurredAt: "2026-07-14T10:00:00.000Z",
        kind: "REPLY",
      }),
      notificationFixture(seed, {
        id: "notification-for-another-user",
        occurredAt: "2026-07-14T11:00:00.000Z",
        userId: otherRecipient.id,
      }),
    ];
    const state = { ...seed, notifications };

    const model = buildNotificationInboxModel(state, recipient.id, "ALL", NOW);

    expect(model.totalCount).toBe(4);
    expect(model.unreadCount).toBe(2);
    expect(model.items.map((item) => item.notification.id)).toEqual([
      "notification-unread-new",
      "notification-unread-old",
      "notification-read-today",
      "notification-read-old",
    ]);
    expect(model.groups.map((group) => group.id)).toEqual([
      "UNREAD",
      "TODAY",
      "EARLIER",
    ]);
    expect(model.groups[0]?.items).toHaveLength(2);

    const unreadModel = buildNotificationInboxModel(
      state,
      recipient.id,
      "UNREAD",
      NOW,
    );
    expect(unreadModel.items.every((item) => item.isUnread)).toBe(true);
    expect(unreadModel.groups.map((group) => group.id)).toEqual(["UNREAD"]);
  });

  it("builds a current-key deep link and a safe fallback for an unknown kind", () => {
    const seed = createSeedState(NOW);
    const sourceComment = seed.comments[0]!;
    const originalItem = seed.workItems.find(
      (workItem) => workItem.id === sourceComment.workItemId,
    )!;
    const targetProject = seed.projects.find(
      (project) => project.id !== originalItem.projectId,
    )!;
    const movedItem = { ...originalItem, projectId: targetProject.id, sequence: 91 };
    const state = {
      ...seed,
      workItems: seed.workItems.map((workItem) =>
        workItem.id === movedItem.id ? movedItem : workItem,
      ),
    };
    const notification = notificationFixture(state, {
      id: "notification-moved-item",
      occurredAt: "2026-07-14T10:00:00.000Z",
      workItemId: movedItem.id,
      sourceCommentId: sourceComment.id,
      kind: "UNKNOWN_KIND" as NotificationKind,
    });

    const item = buildNotificationInboxItem(state, notification, NOW);

    expect(item.workItemKey).toBe(`${targetProject.key}-91`);
    expect(item.href).toBe(`/browse/${targetProject.key}-91`);
    expect(item.kindLabel).toBe("Обновление");
    expect(item.message).toMatch(/новое обновление задачи/i);
    expect(item.excerpt).toBe(sourceComment.body);
  });

  it("keeps an orphan notification visible without creating a broken link", () => {
    const state = createSeedState(NOW);
    const notification = notificationFixture(state, {
      id: "notification-orphan",
      occurredAt: "2026-07-14T10:00:00.000Z",
      workItemId: "missing-work-item",
    });

    const item = buildNotificationInboxItem(state, notification, NOW);

    expect(item.href).toBeUndefined();
    expect(item.workItemTitle).toBe("Задача недоступна");
  });

  it("keeps an archived task visible without presenting a broken action", () => {
    const seed = createSeedState(NOW);
    const archivedItem = { ...seed.workItems[0]!, archivedAt: NOW.toISOString() };
    const state = {
      ...seed,
      workItems: seed.workItems.map((item) =>
        item.id === archivedItem.id ? archivedItem : item,
      ),
    };
    const notification = notificationFixture(state, {
      id: "notification-archived",
      occurredAt: "2026-07-14T10:00:00.000Z",
      workItemId: archivedItem.id,
    });

    const item = buildNotificationInboxItem(state, notification, NOW);

    expect(item.isArchived).toBe(true);
    expect(item.href).toBeUndefined();
    expect(item.workItemKey).toBeDefined();
  });
});
