import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import type { DragEndEvent } from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useId, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";
import CheckSquare2 from "lucide-react/dist/esm/icons/check-square-2.mjs";
import GripVertical from "lucide-react/dist/esm/icons/grip-vertical.mjs";
import ListChecks from "lucide-react/dist/esm/icons/list-checks.mjs";
import Pencil from "lucide-react/dist/esm/icons/pencil.mjs";
import Plus from "lucide-react/dist/esm/icons/plus.mjs";
import Trash2 from "lucide-react/dist/esm/icons/trash-2.mjs";
import X from "lucide-react/dist/esm/icons/x.mjs";

import { Button } from "../../components/ui/Button";
import { IconButton } from "../../components/ui/IconButton";
import { Modal } from "../../components/ui/Modal";
import { TextField } from "../../components/ui/TextField";
import type {
  EntityId,
  User,
  WorkItemChecklist,
  WorkItemChecklistItem,
} from "../../domain/types";
import {
  getChecklistProgress,
  moveChecklistItem,
  sortChecklistItems,
} from "./collaboration-model";

export interface CreateChecklistInput {
  title: string;
}

export interface CreateChecklistItemInput {
  checklistId: EntityId;
  text: string;
}

export interface UpdateChecklistItemInput {
  completed?: boolean;
  text?: string;
}

export interface WorkItemChecklistsSectionProps {
  canEdit: boolean;
  checklists: readonly WorkItemChecklist[];
  currentUserId: EntityId;
  items: readonly WorkItemChecklistItem[];
  onCreateChecklist: (input: CreateChecklistInput) => void | Promise<unknown>;
  onCreateItem: (input: CreateChecklistItemInput) => void | Promise<unknown>;
  onDeleteChecklist: (checklistId: EntityId) => void | Promise<unknown>;
  onDeleteItem: (itemId: EntityId) => void | Promise<unknown>;
  onReorderItems: (
    checklistId: EntityId,
    orderedItemIds: EntityId[],
  ) => void | Promise<unknown>;
  onUpdateChecklist: (
    checklistId: EntityId,
    input: CreateChecklistInput,
  ) => void | Promise<unknown>;
  onUpdateItem: (
    itemId: EntityId,
    input: UpdateChecklistItemInput,
  ) => void | Promise<unknown>;
  users: readonly User[];
}

interface SortableChecklistRowProps {
  canEdit: boolean;
  item: WorkItemChecklistItem;
  keyboardGrabbed: boolean;
  onDelete: () => void;
  onKeyboardAction: (
    action: "CANCEL" | "END" | "START" | "TOGGLE" | "UP" | "DOWN",
  ) => void;
  onToggle: () => void;
  onUpdateText: (text: string) => void;
  usersById: ReadonlyMap<EntityId, User>;
}

function SortableChecklistRow({
  canEdit,
  item,
  keyboardGrabbed,
  onDelete,
  onKeyboardAction,
  onToggle,
  onUpdateText,
  usersById,
}: SortableChecklistRowProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(item.text);
  const {
    attributes,
    isDragging,
    listeners,
    setNodeRef,
    transform,
    transition,
  } = useSortable({ id: item.id, disabled: !canEdit });
  const completedBy = item.completedById
    ? usersById.get(item.completedById)?.displayName
    : undefined;

  function save(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    if (text !== item.text) onUpdateText(text);
    setEditing(false);
  }

  return (
    <li
      ref={setNodeRef}
      className="checklist-item"
      data-dragging={isDragging || undefined}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      {canEdit ? (
        <button
          className="checklist-item__handle"
          type="button"
          aria-label={`Изменить порядок: ${item.text}`}
          {...attributes}
          {...listeners}
          aria-pressed={keyboardGrabbed}
          onKeyDown={(event: KeyboardEvent<HTMLButtonElement>) => {
            const key = event.key;
            const action =
              key === " " ||
              key === "Enter" ||
              key === "Space" ||
              key === "Spacebar"
                ? "TOGGLE"
                : key === "ArrowUp"
                  ? "UP"
                  : key === "ArrowDown"
                    ? "DOWN"
                    : key === "Home"
                      ? "START"
                      : key === "End"
                        ? "END"
                        : key === "Escape"
                          ? "CANCEL"
                          : undefined;
            if (!action) return;
            event.preventDefault();
            onKeyboardAction(action);
          }}
        >
          <GripVertical size={15} aria-hidden="true" />
        </button>
      ) : null}
      <input
        className="checklist-item__checkbox"
        type="checkbox"
        aria-label={`Отметить пункт «${item.text}» выполненным`}
        checked={Boolean(item.completedAt)}
        disabled={!canEdit}
        onChange={onToggle}
      />
      {editing ? (
        <form className="checklist-item__edit" onSubmit={save}>
          <label className="sr-only" htmlFor={`checklist-item-${item.id}`}>
            Текст пункта
          </label>
          <input
            autoFocus
            id={`checklist-item-${item.id}`}
            className="ui-field__input"
            value={draft}
            maxLength={500}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                setDraft(item.text);
                setEditing(false);
              }
            }}
          />
          <Button size="sm" variant="primary" type="submit">
            Сохранить
          </Button>
          <IconButton
            label="Отменить изменение"
            size="sm"
            onClick={() => {
              setDraft(item.text);
              setEditing(false);
            }}
          >
            <X size={14} />
          </IconButton>
        </form>
      ) : (
        <div className="checklist-item__copy">
          <span>{item.text}</span>
          {item.completedAt ? (
            <small>
              Выполнено{completedBy ? ` · ${completedBy}` : ""}
            </small>
          ) : null}
        </div>
      )}
      {canEdit && !editing ? (
        <div className="checklist-item__actions">
          <IconButton
            label={`Изменить пункт «${item.text}»`}
            size="sm"
            onClick={() => setEditing(true)}
          >
            <Pencil size={14} />
          </IconButton>
          <IconButton
            label={`Удалить пункт «${item.text}»`}
            size="sm"
            variant="danger"
            onClick={onDelete}
          >
            <Trash2 size={14} />
          </IconButton>
        </div>
      ) : null}
    </li>
  );
}

interface ChecklistCardProps
  extends Omit<
    WorkItemChecklistsSectionProps,
    "checklists" | "currentUserId" | "onCreateChecklist"
  > {
  checklist: WorkItemChecklist;
}

function ChecklistCard({
  canEdit,
  checklist,
  items,
  onCreateItem,
  onDeleteChecklist,
  onDeleteItem,
  onReorderItems,
  onUpdateChecklist,
  onUpdateItem,
  users,
}: ChecklistCardProps) {
  const [adding, setAdding] = useState(false);
  const [itemDraft, setItemDraft] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [titleDraft, setTitleDraft] = useState(checklist.title);
  const [deleteConfirmationOpen, setDeleteConfirmationOpen] = useState(false);
  const [deletePending, setDeletePending] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const baseItems = sortChecklistItems(
    items.filter((item) => item.checklistId === checklist.id),
  );
  const [keyboardGrabbedId, setKeyboardGrabbedId] = useState<EntityId>();
  const [keyboardOrder, setKeyboardOrder] = useState<EntityId[]>();
  const [reorderAnnouncement, setReorderAnnouncement] = useState("");
  const itemsById = new Map(baseItems.map((item) => [item.id, item]));
  const renderedItems = (keyboardOrder ?? baseItems.map((item) => item.id))
    .map((itemId) => itemsById.get(itemId))
    .filter((item): item is WorkItemChecklistItem => Boolean(item));
  const progress = getChecklistProgress(baseItems);
  const usersById = new Map(users.map((user) => [user.id, user]));
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );

  function createItem(event: FormEvent) {
    event.preventDefault();
    const text = itemDraft.trim();
    if (!text) return;
    void onCreateItem({ checklistId: checklist.id, text });
    setItemDraft("");
    setAdding(false);
  }

  function renameChecklist(event: FormEvent) {
    event.preventDefault();
    const title = titleDraft.trim();
    if (!title) return;
    if (title !== checklist.title) void onUpdateChecklist(checklist.id, { title });
    setRenaming(false);
  }

  function requestChecklistDeletion() {
    if (baseItems.length === 0) {
      void onDeleteChecklist(checklist.id);
      return;
    }

    setDeleteError("");
    setDeleteConfirmationOpen(true);
  }

  async function confirmChecklistDeletion() {
    setDeletePending(true);
    setDeleteError("");
    try {
      const result = await onDeleteChecklist(checklist.id);
      if (result === false) {
        setDeleteError("Не удалось удалить чек-лист. Попробуйте ещё раз.");
        return;
      }
      setDeleteConfirmationOpen(false);
    } catch {
      setDeleteError("Не удалось удалить чек-лист. Попробуйте ещё раз.");
    } finally {
      setDeletePending(false);
    }
  }

  function handleDragEnd(event: DragEndEvent) {
    if (!event.over || event.active.id === event.over.id) return;
    const orderedIds = moveChecklistItem(
      baseItems.map((item) => item.id),
      String(event.active.id),
      String(event.over.id),
    );
    void onReorderItems(checklist.id, orderedIds);
  }

  function handleKeyboardAction(
    item: WorkItemChecklistItem,
    action: "CANCEL" | "END" | "START" | "TOGGLE" | "UP" | "DOWN",
  ) {
    if (action === "TOGGLE" && !keyboardGrabbedId) {
      setKeyboardGrabbedId(item.id);
      setKeyboardOrder(baseItems.map((candidate) => candidate.id));
      setReorderAnnouncement(
        `Пункт «${item.text}» поднят. Используйте стрелки, Home или End, затем пробел или Enter для сохранения.`,
      );
      return;
    }
    if (keyboardGrabbedId !== item.id) return;
    if (action === "CANCEL") {
      setKeyboardGrabbedId(undefined);
      setKeyboardOrder(undefined);
      setReorderAnnouncement(`Перемещение пункта «${item.text}» отменено.`);
      return;
    }
    if (action === "TOGGLE") {
      const nextOrder = keyboardOrder ?? baseItems.map((candidate) => candidate.id);
      void onReorderItems(checklist.id, nextOrder);
      setKeyboardGrabbedId(undefined);
      setKeyboardOrder(undefined);
      setReorderAnnouncement(`Новый порядок пункта «${item.text}» сохранён.`);
      return;
    }

    const current = keyboardOrder ?? baseItems.map((candidate) => candidate.id);
    const currentIndex = current.indexOf(item.id);
    const targetIndex =
      action === "START"
        ? 0
        : action === "END"
          ? current.length - 1
          : currentIndex + (action === "UP" ? -1 : 1);
    const boundedIndex = Math.max(0, Math.min(targetIndex, current.length - 1));
    if (boundedIndex === currentIndex) return;
    const next = moveChecklistItem(current, item.id, current[boundedIndex]!);
    setKeyboardOrder(next);
    setReorderAnnouncement(
      `Пункт «${item.text}»: позиция ${boundedIndex + 1} из ${current.length}.`,
    );
  }

  return (
    <article className="checklist-card">
      <header className="checklist-card__header">
        {renaming ? (
          <form className="checklist-card__rename" onSubmit={renameChecklist}>
            <label className="sr-only" htmlFor={`checklist-title-${checklist.id}`}>
              Название чек-листа
            </label>
            <input
              autoFocus
              id={`checklist-title-${checklist.id}`}
              className="ui-field__input"
              value={titleDraft}
              maxLength={120}
              onChange={(event) => setTitleDraft(event.target.value)}
            />
            <Button size="sm" variant="primary" type="submit">
              Сохранить
            </Button>
          </form>
        ) : (
          <div>
            <h4>{checklist.title}</h4>
            <span>
              {progress.completed} из {progress.total} выполнено
            </span>
          </div>
        )}
        {canEdit && !renaming ? (
          <div className="checklist-card__actions">
            <IconButton
              label={`Переименовать чек-лист «${checklist.title}»`}
              size="sm"
              onClick={() => setRenaming(true)}
            >
              <Pencil size={14} />
            </IconButton>
            <IconButton
              label={`Удалить чек-лист «${checklist.title}»`}
              size="sm"
              variant="danger"
              onClick={requestChecklistDeletion}
            >
              <Trash2 size={14} />
            </IconButton>
          </div>
        ) : null}
      </header>
      <div className="checklist-card__progress-copy">
        <progress
          max={Math.max(progress.total, 1)}
          value={progress.completed}
          aria-label={`Прогресс чек-листа «${checklist.title}»`}
        />
        <strong>{progress.percent}%</strong>
      </div>

      <DndContext
        collisionDetection={closestCenter}
        sensors={sensors}
        onDragEnd={handleDragEnd}
      >
        <SortableContext
          items={renderedItems.map((item) => item.id)}
          strategy={verticalListSortingStrategy}
        >
          <ul className="checklist-card__items">
            {renderedItems.map((item) => (
              <SortableChecklistRow
                key={item.id}
                canEdit={canEdit}
                item={item}
                keyboardGrabbed={keyboardGrabbedId === item.id}
                usersById={usersById}
                onDelete={() => void onDeleteItem(item.id)}
                onKeyboardAction={(action) => handleKeyboardAction(item, action)}
                onToggle={() =>
                  void onUpdateItem(item.id, {
                    completed: !item.completedAt,
                  })
                }
                onUpdateText={(text) => void onUpdateItem(item.id, { text })}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      <p className="sr-only" aria-live="assertive">
        {reorderAnnouncement}
      </p>

      {adding ? (
        <form className="checklist-card__add" onSubmit={createItem}>
          <label className="sr-only" htmlFor={`new-checklist-item-${checklist.id}`}>
            Новый пункт
          </label>
          <input
            autoFocus
            id={`new-checklist-item-${checklist.id}`}
            className="ui-field__input"
            placeholder="Добавьте пункт"
            value={itemDraft}
            maxLength={500}
            onChange={(event) => setItemDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                setItemDraft("");
                setAdding(false);
              }
            }}
          />
          <Button size="sm" variant="primary" type="submit">
            Добавить
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setItemDraft("");
              setAdding(false);
            }}
          >
            Отмена
          </Button>
        </form>
      ) : canEdit ? (
        <Button
          className="checklist-card__add-trigger"
          size="sm"
          variant="ghost"
          onClick={() => setAdding(true)}
        >
          <Plus size={14} />
          Добавить пункт
        </Button>
      ) : null}

      <Modal
        open={deleteConfirmationOpen}
        size="sm"
        title={`Удалить чек-лист «${checklist.title}»?`}
        description="Это действие нельзя отменить."
        onDismiss={() => {
          if (!deletePending) setDeleteConfirmationOpen(false);
        }}
        footer={
          <>
            <Button
              disabled={deletePending}
              onClick={() => setDeleteConfirmationOpen(false)}
            >
              Отмена
            </Button>
            <Button
              loading={deletePending}
              variant="danger"
              onClick={() => void confirmChecklistDeletion()}
            >
              Удалить чек-лист
            </Button>
          </>
        }
      >
        <p>
          Вместе с чек-листом будут удалены все его пункты ({baseItems.length}).
        </p>
        {deleteError ? <p role="alert">{deleteError}</p> : null}
      </Modal>
    </article>
  );
}

export function WorkItemChecklistsSection({
  canEdit,
  checklists,
  currentUserId,
  items,
  onCreateChecklist,
  onCreateItem,
  onDeleteChecklist,
  onDeleteItem,
  onReorderItems,
  onUpdateChecklist,
  onUpdateItem,
  users,
}: WorkItemChecklistsSectionProps) {
  const titleId = useId();
  const [creating, setCreating] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");

  function createChecklist(event: FormEvent) {
    event.preventDefault();
    const title = titleDraft.trim();
    if (!title) return;
    void onCreateChecklist({ title });
    setTitleDraft("");
    setCreating(false);
  }

  return (
    <section
      className="collaboration-section"
      aria-labelledby={titleId}
      data-current-user-id={currentUserId}
    >
      <header className="collaboration-section__header">
        <div className="collaboration-section__heading">
          <span className="collaboration-section__icon" aria-hidden="true">
            <ListChecks size={17} />
          </span>
          <div>
            <h3 id={titleId}>Чек-листы</h3>
            <p>Короткие шаги внутри задачи</p>
          </div>
        </div>
        {canEdit && !creating ? (
          <Button size="sm" onClick={() => setCreating(true)}>
            <Plus size={14} />
            Добавить чек-лист
          </Button>
        ) : null}
      </header>

      {creating ? (
        <form className="checklist-create" onSubmit={createChecklist}>
          <TextField
            autoFocus
            label="Название чек-листа"
            placeholder="Например, Перед выпуском"
            maxLength={120}
            required
            value={titleDraft}
            onChange={(event) => setTitleDraft(event.target.value)}
          />
          <div>
            <Button type="submit" variant="primary">
              Создать
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setTitleDraft("");
                setCreating(false);
              }}
            >
              Отмена
            </Button>
          </div>
        </form>
      ) : null}

      {checklists.length > 0 ? (
        <div className="checklist-stack">
          {checklists
            .toSorted((left, right) => left.createdAt.localeCompare(right.createdAt))
            .map((checklist) => (
              <ChecklistCard
                key={checklist.id}
                canEdit={canEdit}
                checklist={checklist}
                items={items}
                onCreateItem={onCreateItem}
                onDeleteChecklist={onDeleteChecklist}
                onDeleteItem={onDeleteItem}
                onReorderItems={onReorderItems}
                onUpdateChecklist={onUpdateChecklist}
                onUpdateItem={onUpdateItem}
                users={users}
              />
            ))}
        </div>
      ) : !creating ? (
        <div className="collaboration-empty" role="status">
          <CheckSquare2 size={20} aria-hidden="true" />
          <div>
            <strong>Чек-листов пока нет</strong>
            <p>Соберите критерии готовности или шаги проверки в одном месте.</p>
          </div>
        </div>
      ) : null}
    </section>
  );
}
