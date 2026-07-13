import Bell from "lucide-react/dist/esm/icons/bell.mjs";
import Plus from "lucide-react/dist/esm/icons/plus.mjs";
import Search from "lucide-react/dist/esm/icons/search.mjs";
import type { MouseEvent, RefObject } from "react";

import { sectionRoutePath, shouldHandleClientNavigation } from "../../app/routes";
import { Button } from "../../components/ui/Button";

interface GlobalHeaderProps {
  canCreate: boolean;
  onCreate: () => void;
  onOpenInbox: () => void;
  onSearchChange: (value: string) => void;
  search: string;
  searchInputRef?: RefObject<HTMLInputElement | null>;
  unreadCount?: number;
}

export function GlobalHeader({
  canCreate,
  onCreate,
  onOpenInbox,
  onSearchChange,
  search,
  searchInputRef,
  unreadCount = 0,
}: GlobalHeaderProps) {
  function handleInboxClick(event: MouseEvent<HTMLAnchorElement>) {
    if (!shouldHandleClientNavigation(event)) return;
    event.preventDefault();
    onOpenInbox();
  }

  return (
    <header className="global-page-header">
      <div className="global-page-header__brand">Inf Project</div>
      <label className="global-search">
        <span className="sr-only">Поиск проектов и задач</span>
        <Search size={17} strokeWidth={1.8} aria-hidden="true" />
        <input
          ref={searchInputRef}
          name="global-search"
          type="search"
          value={search}
          placeholder="Поиск проектов и задач…"
          onChange={(event) => onSearchChange(event.target.value)}
        />
        <kbd>/</kbd>
      </label>
      <div className="global-page-header__actions">
        <a
          className="global-inbox-link"
          href={sectionRoutePath("INBOX")}
          aria-label={
            unreadCount > 0
              ? `Открыть входящие: ${unreadCount} непрочитанных уведомлений`
              : "Открыть входящие"
          }
          title="Входящие"
          onClick={handleInboxClick}
        >
          <Bell size={18} />
          {unreadCount > 0 ? (
            <span className="navigation-unread-badge global-inbox-link__badge">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          ) : null}
        </a>
        <Button variant="primary" onClick={onCreate} disabled={!canCreate}>
          <Plus size={16} />
          Создать
        </Button>
      </div>
    </header>
  );
}
