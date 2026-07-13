import { workItemRoutePath } from "../../app/routes";
import type {
  DomainState,
  EntityId,
  Notification,
  User,
  WorkItem,
} from "../../domain/types";

export type NotificationInboxFilter = "ALL" | "UNREAD";
export type NotificationInboxGroupId = "UNREAD" | "TODAY" | "EARLIER";

export interface NotificationInboxItemView {
  actor?: User;
  actorName: string;
  excerpt?: string;
  href?: string;
  isArchived: boolean;
  isUnread: boolean;
  kindLabel: string;
  message: string;
  notification: Notification;
  occurredAtLabel: string;
  workItem?: WorkItem;
  workItemKey?: string;
  workItemTitle: string;
}

export interface NotificationInboxGroup {
  id: NotificationInboxGroupId;
  items: NotificationInboxItemView[];
  title: string;
}

export interface NotificationInboxModel {
  groups: NotificationInboxGroup[];
  items: NotificationInboxItemView[];
  totalCount: number;
  unreadCount: number;
}

interface NotificationInboxLookup {
  commentsById: Map<EntityId, DomainState["comments"][number]>;
  projectsById: Map<EntityId, DomainState["projects"][number]>;
  usersById: Map<EntityId, User>;
  workItemsById: Map<EntityId, WorkItem>;
}

const KIND_COPY: Record<string, { label: string; message: (actor: string) => string }> = {
  MENTION: {
    label: "Упоминание",
    message: (actor) => `${actor} упоминает вас в комментарии`,
  },
  REPLY: {
    label: "Ответ",
    message: (actor) => `${actor}: новый ответ на ваш комментарий`,
  },
  ASSIGNED: {
    label: "Назначение",
    message: (actor) => `${actor} назначает вас исполнителем`,
  },
  WATCHED_COMMENT: {
    label: "Комментарий",
    message: (actor) => `${actor}: новый комментарий в отслеживаемой задаче`,
  },
  WATCHED_STATUS: {
    label: "Статус",
    message: (actor) => `${actor} изменяет статус отслеживаемой задачи`,
  },
};

const FALLBACK_KIND_COPY = {
  label: "Обновление",
  message: (actor: string) => `${actor}: новое обновление задачи`,
};

function dateKey(date: Date): string {
  return [
    String(date.getFullYear()).padStart(4, "0"),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function safeTime(value: string): number {
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : 0;
}

function formatOccurredAt(value: string, now: Date): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Время неизвестно";

  const time = new Intl.DateTimeFormat("ru-RU", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);

  if (dateKey(date) === dateKey(now)) return `Сегодня, ${time}`;

  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function commentExcerpt(body: string | undefined): string | undefined {
  const normalized = body?.replace(/\s+/gu, " ").trim();
  if (!normalized) return undefined;
  return normalized.length > 140 ? `${normalized.slice(0, 139).trimEnd()}…` : normalized;
}

function compareItems(
  left: NotificationInboxItemView,
  right: NotificationInboxItemView,
): number {
  if (left.isUnread !== right.isUnread) return left.isUnread ? -1 : 1;
  const timeDifference =
    safeTime(right.notification.occurredAt) - safeTime(left.notification.occurredAt);
  if (timeDifference !== 0) return timeDifference;
  return left.notification.id.localeCompare(right.notification.id);
}

function buildLookup(state: DomainState): NotificationInboxLookup {
  return {
    commentsById: new Map(state.comments.map((comment) => [comment.id, comment])),
    projectsById: new Map(state.projects.map((project) => [project.id, project])),
    usersById: new Map(state.users.map((user) => [user.id, user])),
    workItemsById: new Map(state.workItems.map((workItem) => [workItem.id, workItem])),
  };
}

function buildItemWithLookup(
  lookup: NotificationInboxLookup,
  notification: Notification,
  now: Date,
): NotificationInboxItemView {
  const actor = lookup.usersById.get(notification.actorId);
  const actorName = actor?.displayName ?? "Неизвестный пользователь";
  const workItem = lookup.workItemsById.get(notification.workItemId);
  const project = workItem ? lookup.projectsById.get(workItem.projectId) : undefined;
  const workItemKey = workItem && project ? `${project.key}-${workItem.sequence}` : undefined;
  const isArchived = Boolean(workItem?.archivedAt || project?.archivedAt);
  const copy = KIND_COPY[String(notification.kind)] ?? FALLBACK_KIND_COPY;
  const sourceComment = notification.sourceCommentId
    ? lookup.commentsById.get(notification.sourceCommentId)
    : undefined;

  return {
    actor,
    actorName,
    excerpt: commentExcerpt(sourceComment?.body),
    href: workItemKey && !isArchived ? workItemRoutePath(workItemKey) : undefined,
    isArchived,
    isUnread: !notification.readAt,
    kindLabel: copy.label,
    message: copy.message(actorName),
    notification,
    occurredAtLabel: formatOccurredAt(notification.occurredAt, now),
    workItem,
    workItemKey,
    workItemTitle: workItem?.title ?? "Задача недоступна",
  };
}

export function buildNotificationInboxItem(
  state: DomainState,
  notification: Notification,
  now = new Date(),
): NotificationInboxItemView {
  return buildItemWithLookup(buildLookup(state), notification, now);
}

export function buildNotificationInboxModel(
  state: DomainState,
  currentUserId: EntityId,
  filter: NotificationInboxFilter,
  now = new Date(),
): NotificationInboxModel {
  const lookup = buildLookup(state);
  const allItems = (state.notifications ?? [])
    .filter((notification) => notification.userId === currentUserId)
    .map((notification) => buildItemWithLookup(lookup, notification, now))
    .sort(compareItems);
  const unreadCount = allItems.filter((item) => item.isUnread).length;
  const items = filter === "UNREAD" ? allItems.filter((item) => item.isUnread) : allItems;

  const unreadItems = items.filter((item) => item.isUnread);
  const readTodayItems = items.filter(
    (item) =>
      !item.isUnread &&
      dateKey(new Date(item.notification.occurredAt)) === dateKey(now),
  );
  const readEarlierItems = items.filter(
    (item) =>
      !item.isUnread &&
      dateKey(new Date(item.notification.occurredAt)) !== dateKey(now),
  );

  const groups: NotificationInboxGroup[] = [
    { id: "UNREAD", title: "Непрочитанные", items: unreadItems },
    { id: "TODAY", title: "Сегодня", items: readTodayItems },
    { id: "EARLIER", title: "Ранее", items: readEarlierItems },
  ].filter((group) => group.items.length > 0) as NotificationInboxGroup[];

  return {
    groups,
    items,
    totalCount: allItems.length,
    unreadCount,
  };
}
