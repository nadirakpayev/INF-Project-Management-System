import Plus from "lucide-react/dist/esm/icons/plus.mjs";
import Settings2 from "lucide-react/dist/esm/icons/settings-2.mjs";
import Save from "lucide-react/dist/esm/icons/save.mjs";
import Star from "lucide-react/dist/esm/icons/star.mjs";
import Trash2 from "lucide-react/dist/esm/icons/trash-2.mjs";
import UserRound from "lucide-react/dist/esm/icons/user-round.mjs";
import Users from "lucide-react/dist/esm/icons/users.mjs";
import { useState } from "react";
import type { KeyboardEvent } from "react";

import { Button } from "../../components/ui/Button";
import { IconButton } from "../../components/ui/IconButton";
import type { EntityId, SavedWorkItemView } from "../../domain/types";
import "./release-0.12.css";

export interface SavedViewsBarProps {
  activeViewId?: EntityId;
  allItemsLabel?: string;
  canCreate?: boolean;
  canDeleteView?: (view: SavedWorkItemView) => boolean;
  canSaveCurrent?: boolean;
  favoriteViewIds: ReadonlySet<EntityId>;
  isCurrentViewDirty?: boolean;
  isSaving?: boolean;
  onCreateView: () => void;
  onDeleteView: (viewId: EntityId) => boolean | void | Promise<boolean | void>;
  onEditView?: (viewId: EntityId) => void;
  onSaveCurrent: () => void;
  onSelectView: (viewId: EntityId | undefined) => void;
  onToggleFavorite: (viewId: EntityId, favorite: boolean) => void;
  views: readonly SavedWorkItemView[];
}

export function SavedViewsBar({
  activeViewId,
  allItemsLabel = "Все задачи",
  canCreate = true,
  canDeleteView = () => true,
  canSaveCurrent = true,
  favoriteViewIds,
  isCurrentViewDirty = false,
  isSaving = false,
  onCreateView,
  onDeleteView,
  onEditView,
  onSaveCurrent,
  onSelectView,
  onToggleFavorite,
  views,
}: SavedViewsBarProps) {
  const [pendingDeleteId, setPendingDeleteId] = useState<EntityId>();
  const [deleting, setDeleting] = useState(false);
  const orderedViews = views.toSorted((left, right) => {
    const favoriteDifference =
      Number(favoriteViewIds.has(right.id)) -
      Number(favoriteViewIds.has(left.id));
    if (favoriteDifference !== 0) return favoriteDifference;
    return left.name.localeCompare(right.name, "ru");
  });
  const activeView = views.find((view) => view.id === activeViewId);
  const pendingDeleteView = views.find((view) => view.id === pendingDeleteId);
  const baseViewActive = !activeView;

  function handleTabKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    const tabs = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>("[role='tab']"),
    );
    const current = (event.target as HTMLElement).closest<HTMLButtonElement>(
      "[role='tab']",
    );
    const currentIndex = current ? tabs.indexOf(current) : -1;
    if (currentIndex < 0 || tabs.length === 0) return;
    event.preventDefault();
    const nextIndex =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? tabs.length - 1
          : (currentIndex + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) %
            tabs.length;
    tabs[nextIndex]?.focus();
  }

  async function confirmDelete() {
    if (!pendingDeleteId || deleting) return;
    setDeleting(true);
    try {
      const result = await onDeleteView(pendingDeleteId);
      if (result !== false) {
        setPendingDeleteId(undefined);
      }
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section className="saved-views-bar" aria-label="Сохранённые представления">
      <div
        className="saved-views-bar__rail"
        role="tablist"
        aria-label="Представления задач"
        onKeyDown={handleTabKeyDown}
      >
        <button
          className="saved-views-bar__view"
          type="button"
          role="tab"
          aria-selected={baseViewActive}
          data-active={baseViewActive}
          tabIndex={baseViewActive ? 0 : -1}
          onClick={() => onSelectView(undefined)}
        >
          {allItemsLabel}
        </button>

        {orderedViews.map((view) => {
          const favorite = favoriteViewIds.has(view.id);
          const visibilityLabel =
            view.visibility === "SHARED" ? "Общее представление" : "Личное представление";
          return (
            <div
              className="saved-views-bar__view-shell"
              key={view.id}
              data-active={view.id === activeViewId}
              data-favorite={favorite || undefined}
              data-visibility={view.visibility.toLowerCase()}
            >
              <button
                className="saved-views-bar__view"
                type="button"
                role="tab"
                aria-selected={view.id === activeViewId}
                tabIndex={view.id === activeViewId ? 0 : -1}
                title={`${view.name} · ${visibilityLabel}`}
                onClick={() => onSelectView(view.id)}
              >
                {view.visibility === "SHARED" ? (
                  <Users size={14} aria-hidden="true" />
                ) : (
                  <UserRound size={14} aria-hidden="true" />
                )}
                <span>{view.name}</span>
              </button>
              <IconButton
                className="saved-views-bar__favorite"
                label={
                  favorite
                    ? `Убрать «${view.name}» из избранного`
                    : `Добавить «${view.name}» в избранное`
                }
                size="sm"
                variant="ghost"
                data-active={favorite || undefined}
                aria-pressed={favorite}
                onClick={() => onToggleFavorite(view.id, !favorite)}
              >
                <Star size={13} fill={favorite ? "currentColor" : "none"} />
              </IconButton>
            </div>
          );
        })}
      </div>

      <div className="saved-views-bar__actions">
        {activeView && canDeleteView(activeView) && onEditView ? (
          <IconButton
            label={`Настроить представление «${activeView.name}»`}
            size="sm"
            variant="ghost"
            onClick={() => onEditView(activeView.id)}
          >
            <Settings2 size={15} />
          </IconButton>
        ) : null}
        {activeView && canDeleteView(activeView) ? (
          <IconButton
            label={`Удалить представление «${activeView.name}»`}
            size="sm"
            variant="ghost"
            onClick={() => setPendingDeleteId(activeView.id)}
          >
            <Trash2 size={15} />
          </IconButton>
        ) : null}
        <Button
          size="sm"
          variant="ghost"
          disabled={!canSaveCurrent || !isCurrentViewDirty}
          loading={isSaving}
          onClick={onSaveCurrent}
        >
          <Save size={14} aria-hidden="true" />
          Сохранить
        </Button>
        <Button size="sm" variant="secondary" disabled={!canCreate} onClick={onCreateView}>
          <Plus size={14} aria-hidden="true" />
          Новое представление
        </Button>
      </div>

      {pendingDeleteView ? (
        <div
          className="saved-views-bar__delete-confirmation"
          role="alertdialog"
          aria-label={`Удалить представление «${pendingDeleteView.name}»?`}
          aria-describedby="saved-view-delete-description"
        >
          <p id="saved-view-delete-description">
            Представление «{pendingDeleteView.name}» будет удалено для всех, у кого оно доступно.
          </p>
          <div>
            <Button
              autoFocus
              size="sm"
              variant="ghost"
              disabled={deleting}
              onClick={() => setPendingDeleteId(undefined)}
            >
              Отмена
            </Button>
            <Button size="sm" variant="danger" loading={deleting} onClick={confirmDelete}>
              Удалить
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
