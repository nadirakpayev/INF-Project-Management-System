import AtSign from "lucide-react/dist/esm/icons/at-sign.mjs";
import Bell from "lucide-react/dist/esm/icons/bell.mjs";
import BellOff from "lucide-react/dist/esm/icons/bell-off.mjs";
import Check from "lucide-react/dist/esm/icons/check.mjs";
import Mail from "lucide-react/dist/esm/icons/mail.mjs";
import MessageCircle from "lucide-react/dist/esm/icons/message-circle.mjs";
import Reply from "lucide-react/dist/esm/icons/reply.mjs";
import RefreshCcw from "lucide-react/dist/esm/icons/refresh-ccw.mjs";
import UserRoundPlus from "lucide-react/dist/esm/icons/user-round-plus.mjs";
import type { KeyboardEvent, MouseEvent, ReactNode } from "react";
import { useId, useMemo, useState } from "react";

import { shouldHandleClientNavigation } from "../../app/routes";
import { Avatar } from "../../components/ui/Avatar";
import { Button } from "../../components/ui/Button";
import type { DomainState, EntityId, Notification } from "../../domain/types";
import {
  buildNotificationInboxModel,
  type NotificationInboxFilter,
  type NotificationInboxItemView,
} from "./notification-view-model";
import "./notifications.css";

export interface NotificationInboxViewProps {
  currentUserId: EntityId;
  onMarkAllRead: () => void | Promise<unknown>;
  onOpenWorkItem: (workItemId: EntityId) => void;
  onSetRead: (notificationId: EntityId, read: boolean) => void | Promise<unknown>;
  state: DomainState;
}

function notificationIcon(kind: Notification["kind"]): ReactNode {
  if (kind === "MENTION") return <AtSign aria-hidden="true" />;
  if (kind === "REPLY") return <Reply aria-hidden="true" />;
  if (kind === "ASSIGNED") return <UserRoundPlus aria-hidden="true" />;
  if (kind === "WATCHED_COMMENT") return <MessageCircle aria-hidden="true" />;
  if (kind === "WATCHED_STATUS") return <RefreshCcw aria-hidden="true" />;
  return <Bell aria-hidden="true" />;
}

function formatCount(count: number, noun: "уведомление" | "непрочитанное"): string {
  const mod100 = count % 100;
  const mod10 = count % 10;
  if (mod100 >= 11 && mod100 <= 14) return `${count} ${noun === "уведомление" ? "уведомлений" : "непрочитанных"}`;
  if (mod10 === 1) return `${count} ${noun}`;
  if (mod10 >= 2 && mod10 <= 4) return `${count} ${noun === "уведомление" ? "уведомления" : "непрочитанных"}`;
  return `${count} ${noun === "уведомление" ? "уведомлений" : "непрочитанных"}`;
}

interface NotificationRowProps {
  item: NotificationInboxItemView;
  onOpenWorkItem: (workItemId: EntityId) => void;
  onSetRead: (notificationId: EntityId, read: boolean) => void | Promise<unknown>;
}

function NotificationRow({ item, onOpenWorkItem, onSetRead }: NotificationRowProps) {
  const markAsRead = item.isUnread;
  const markAction = markAsRead ? "Отметить как прочитанное" : "Отметить как непрочитанное";
  const content = (
    <>
      <span className="notification-inbox-item__message">{item.message}</span>
      <span className="notification-inbox-item__task">
        {item.workItemKey ? <strong>{item.workItemKey}</strong> : null}
        <span>{item.workItemTitle}</span>
        {item.isArchived ? <em>В архиве</em> : null}
      </span>
      {item.excerpt ? (
        <span className="notification-inbox-item__excerpt">«{item.excerpt}»</span>
      ) : null}
      <span className="notification-inbox-item__meta">
        <span>{item.kindLabel}</span>
        <span aria-hidden="true">·</span>
        <time dateTime={item.notification.occurredAt}>{item.occurredAtLabel}</time>
      </span>
    </>
  );

  return (
    <article
      className="notification-inbox-item"
      data-kind={item.notification.kind}
      data-unread={item.isUnread}
    >
      <span className="notification-inbox-item__actor">
        <Avatar name={item.actorName} size="md" />
        <span className="notification-inbox-item__kind-icon">
          {notificationIcon(item.notification.kind)}
        </span>
      </span>

      {item.href && item.workItem ? (
        <a
          className="notification-inbox-item__content"
          href={item.href}
          onClick={(event: MouseEvent<HTMLAnchorElement>) => {
            if (!shouldHandleClientNavigation(event)) return;
            event.preventDefault();
            onOpenWorkItem(item.workItem!.id);
          }}
        >
          {content}
        </a>
      ) : (
        <span className="notification-inbox-item__content" aria-disabled="true">
          {content}
        </span>
      )}

      <button
        className="notification-inbox-item__read-action"
        type="button"
        aria-label={`${markAction}: ${item.workItemKey ?? item.workItemTitle}`}
        title={markAction}
        onClick={() => void onSetRead(item.notification.id, markAsRead)}
      >
        {markAsRead ? <Check aria-hidden="true" /> : <Mail aria-hidden="true" />}
      </button>
    </article>
  );
}

export function NotificationInboxView({
  currentUserId,
  onMarkAllRead,
  onOpenWorkItem,
  onSetRead,
  state,
}: NotificationInboxViewProps) {
  const [filter, setFilter] = useState<NotificationInboxFilter>("ALL");
  const id = useId();
  const model = useMemo(
    () => buildNotificationInboxModel(state, currentUserId, filter),
    [currentUserId, filter, state],
  );
  const allTabId = `${id}-all-tab`;
  const unreadTabId = `${id}-unread-tab`;
  const panelId = `${id}-panel`;
  const isUnreadFilter = filter === "UNREAD";

  function handleFilterKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const nextFilter =
      event.key === "Home"
        ? "ALL"
        : event.key === "End"
          ? "UNREAD"
          : filter === "ALL"
            ? "UNREAD"
            : "ALL";
    setFilter(nextFilter);
    const targetId = nextFilter === "ALL" ? allTabId : unreadTabId;
    document.getElementById(targetId)?.focus();
  }

  return (
    <section className="notification-inbox-page" aria-labelledby={`${id}-heading`}>
      <header className="notification-inbox-header">
        <div>
          <span className="notification-inbox-header__eyebrow">
            <Bell aria-hidden="true" />
            Совместная работа
          </span>
          <h1 id={`${id}-heading`}>Входящие</h1>
          <p>Упоминания, ответы и изменения в задачах, за которыми вы следите.</p>
        </div>
        <div className="notification-inbox-header__summary" aria-live="polite">
          <strong>
            {model.unreadCount > 0
              ? formatCount(model.unreadCount, "непрочитанное")
              : "Всё прочитано"}
          </strong>
          <span>{formatCount(model.totalCount, "уведомление")} всего</span>
        </div>
      </header>

      <div className="notification-inbox-toolbar">
        <div className="notification-inbox-tabs" role="tablist" aria-label="Фильтр входящих">
          <button
            id={allTabId}
            type="button"
            role="tab"
            aria-controls={panelId}
            aria-selected={!isUnreadFilter}
            tabIndex={isUnreadFilter ? -1 : 0}
            onKeyDown={handleFilterKeyDown}
            onClick={() => setFilter("ALL")}
          >
            Все <span>{model.totalCount}</span>
          </button>
          <button
            id={unreadTabId}
            type="button"
            role="tab"
            aria-controls={panelId}
            aria-selected={isUnreadFilter}
            tabIndex={isUnreadFilter ? 0 : -1}
            onKeyDown={handleFilterKeyDown}
            onClick={() => setFilter("UNREAD")}
          >
            Непрочитанные <span>{model.unreadCount}</span>
          </button>
        </div>

        <Button
          disabled={model.unreadCount === 0}
          size="sm"
          variant="ghost"
          onClick={() => void onMarkAllRead()}
        >
          <Check size={15} aria-hidden="true" />
          Отметить всё прочитанным
        </Button>
      </div>

      <div
        id={panelId}
        className="notification-inbox-content"
        role="tabpanel"
        aria-labelledby={isUnreadFilter ? unreadTabId : allTabId}
      >
        {model.items.length > 0 ? (
          model.groups.map((group) => (
            <section
              className="notification-inbox-group"
              aria-labelledby={`${id}-${group.id.toLocaleLowerCase()}-heading`}
              key={group.id}
            >
              <header>
                <h2 id={`${id}-${group.id.toLocaleLowerCase()}-heading`}>{group.title}</h2>
                <span>{group.items.length}</span>
              </header>
              <div className="notification-inbox-list">
                {group.items.map((item) => (
                  <NotificationRow
                    item={item}
                    key={item.notification.id}
                    onOpenWorkItem={onOpenWorkItem}
                    onSetRead={onSetRead}
                  />
                ))}
              </div>
            </section>
          ))
        ) : (
          <div className="notification-inbox-empty">
            {isUnreadFilter ? <Check aria-hidden="true" /> : <BellOff aria-hidden="true" />}
            <h2>{isUnreadFilter ? "Всё прочитано" : "Пока ничего нет"}</h2>
            <p>
              {isUnreadFilter
                ? "Новые упоминания, ответы и изменения появятся здесь."
                : "Здесь появятся упоминания, ответы и события отслеживаемых задач."}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
