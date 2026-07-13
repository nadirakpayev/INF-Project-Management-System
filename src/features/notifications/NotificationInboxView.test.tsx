import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createSeedState } from "../../data/seed";
import type { DomainState, Notification } from "../../domain/types";
import { NotificationInboxView } from "./NotificationInboxView";

const NOW = new Date("2026-07-14T12:00:00.000Z");

afterEach(cleanup);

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

function buildState(): DomainState {
  const seed = createSeedState(NOW);
  const recipient = seed.users[0]!;
  return {
    ...seed,
    notifications: [
      notificationFixture(seed, {
        id: "notification-mention",
        occurredAt: "2026-07-14T10:00:00.000Z",
        userId: recipient.id,
        kind: "MENTION",
      }),
      notificationFixture(seed, {
        id: "notification-assigned",
        occurredAt: "2026-07-13T09:00:00.000Z",
        userId: recipient.id,
        kind: "ASSIGNED",
        readAt: "2026-07-13T10:00:00.000Z",
      }),
    ],
  };
}

describe("NotificationInboxView", () => {
  it("renders summary and deep links, intercepting only an ordinary click", () => {
    const state = buildState();
    const currentUserId = state.users[0]!.id;
    const onOpenWorkItem = vi.fn();
    const view = render(
      <NotificationInboxView
        currentUserId={currentUserId}
        state={state}
        onOpenWorkItem={onOpenWorkItem}
        onSetRead={vi.fn()}
        onMarkAllRead={vi.fn()}
      />,
    );

    expect(screen.getByRole("heading", { level: 1, name: "Входящие" })).toBeVisible();
    expect(screen.getByText("1 непрочитанное")).toBeVisible();

    const link = view.container.querySelector<HTMLAnchorElement>(
      ".notification-inbox-item__content",
    )!;
    expect(link).toHaveAttribute("href", expect.stringMatching(/^\/browse\/.+-\d+$/));

    fireEvent.click(link);
    expect(onOpenWorkItem).toHaveBeenCalledWith(state.workItems[0]!.id);

    onOpenWorkItem.mockClear();
    link.addEventListener(
      "click",
      (event) => {
        event.preventDefault();
      },
      { once: true },
    );
    fireEvent.click(link, { ctrlKey: true });
    expect(onOpenWorkItem).not.toHaveBeenCalled();
  });

  it("filters unread notifications and exposes read actions", () => {
    const state = buildState();
    const onSetRead = vi.fn();
    const onMarkAllRead = vi.fn();
    render(
      <NotificationInboxView
        currentUserId={state.users[0]!.id}
        state={state}
        onOpenWorkItem={vi.fn()}
        onSetRead={onSetRead}
        onMarkAllRead={onMarkAllRead}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /отметить как прочитанное/i }));
    expect(onSetRead).toHaveBeenCalledWith("notification-mention", true);

    fireEvent.click(screen.getByRole("button", { name: /отметить как непрочитанное/i }));
    expect(onSetRead).toHaveBeenCalledWith("notification-assigned", false);

    fireEvent.click(screen.getByRole("button", { name: /отметить всё прочитанным/i }));
    expect(onMarkAllRead).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByRole("tab", { name: /непрочитанные/i }));
    expect(screen.getByText(/упоминает вас/i)).toBeVisible();
    expect(screen.queryByText(/назначает вас исполнителем/i)).not.toBeInTheDocument();
  });

  it("shows specific empty states for an empty inbox and an empty unread filter", () => {
    const emptyState = { ...buildState(), notifications: [] };
    const emptyView = render(
      <NotificationInboxView
        currentUserId={emptyState.users[0]!.id}
        state={emptyState}
        onOpenWorkItem={vi.fn()}
        onSetRead={vi.fn()}
        onMarkAllRead={vi.fn()}
      />,
    );
    expect(screen.getByRole("heading", { level: 2, name: "Пока ничего нет" })).toBeVisible();
    expect(screen.getByRole("button", { name: /отметить всё прочитанным/i })).toBeDisabled();
    emptyView.unmount();

    const readState = buildState();
    readState.notifications = readState.notifications?.map((notification) => ({
      ...notification,
      readAt: notification.readAt ?? "2026-07-14T11:00:00.000Z",
    }));
    render(
      <NotificationInboxView
        currentUserId={readState.users[0]!.id}
        state={readState}
        onOpenWorkItem={vi.fn()}
        onSetRead={vi.fn()}
        onMarkAllRead={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("tab", { name: /непрочитанные/i }));
    expect(screen.getByRole("heading", { level: 2, name: "Всё прочитано" })).toBeVisible();
  });

  it("supports keyboard navigation between inbox filters", async () => {
    const state = buildState();
    render(
      <NotificationInboxView
        currentUserId={state.users[0]!.id}
        state={state}
        onOpenWorkItem={vi.fn()}
        onSetRead={vi.fn()}
        onMarkAllRead={vi.fn()}
      />,
    );

    const allTab = screen.getByRole("tab", { name: /^Все/ });
    const unreadTab = screen.getByRole("tab", { name: /Непрочитанные/ });
    allTab.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(unreadTab).toHaveFocus();
    expect(unreadTab).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByText(/назначает вас исполнителем/i)).not.toBeInTheDocument();

    await userEvent.keyboard("{Home}");
    expect(allTab).toHaveFocus();
    expect(allTab).toHaveAttribute("aria-selected", "true");
  });
});
