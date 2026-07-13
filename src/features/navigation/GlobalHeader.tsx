import Plus from "lucide-react/dist/esm/icons/plus.mjs";
import Search from "lucide-react/dist/esm/icons/search.mjs";
import type { RefObject } from "react";

import { Button } from "../../components/ui/Button";

interface GlobalHeaderProps {
  canCreate: boolean;
  onCreate: () => void;
  onSearchChange: (value: string) => void;
  search: string;
  searchInputRef?: RefObject<HTMLInputElement | null>;
}

export function GlobalHeader({
  canCreate,
  onCreate,
  onSearchChange,
  search,
  searchInputRef,
}: GlobalHeaderProps) {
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
      <Button variant="primary" onClick={onCreate} disabled={!canCreate}>
        <Plus size={16} />
        Создать
      </Button>
    </header>
  );
}
