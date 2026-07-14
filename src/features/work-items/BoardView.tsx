import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import LockKeyhole from "lucide-react/dist/esm/icons/lock-keyhole.mjs";
import Plus from "lucide-react/dist/esm/icons/plus.mjs";
import { useState } from "react";

import { IconButton } from "../../components/ui/IconButton";
import { VisualSelect } from "../../components/ui/VisualSelect";
import type { BoardColumn, EntityId, PlanningBucket } from "../../domain/types";
import {
  BOARD_SCREEN_READER_INSTRUCTIONS,
  boardCollisionDetection,
  boardKeyboardCoordinates,
} from "./board-dnd";
import { WorkItemCard } from "./WorkItemCard";
import type { WorkItemView } from "./view-model";

export interface BoardMoveDestination {
  columnName?: string;
  planningBucket: PlanningBucket;
  statusId?: EntityId;
  statusIds?: EntityId[];
}

export interface BoardMoveValidation {
  allowed: boolean;
  reason?: string;
  state: "ALLOWED" | "BLOCKED" | "CURRENT";
}

interface ColumnView {
  id: string;
  mappedStatusIds: EntityId[];
  name: string;
  views: WorkItemView[];
}

interface BoardViewProps {
  canEdit: boolean;
  columns: BoardColumn[];
  onCreateInColumn: (destination: BoardMoveDestination) => void;
  getMoveValidation: (
    workItemId: EntityId,
    destination: BoardMoveDestination,
  ) => BoardMoveValidation;
  onInvalidMove?: (reason: string) => void;
  onMove: (workItemId: EntityId, destination: BoardMoveDestination) => void;
  onOpenItem: (workItemId: EntityId) => void;
  selectedItemId?: EntityId;
  views: WorkItemView[];
}

function DroppableColumn({
  canEdit,
  column,
  onCreate,
  onOpenItem,
  dropState,
  selectedItemId,
}: {
  canEdit: boolean;
  column: ColumnView;
  onCreate: () => void;
  onOpenItem: (id: EntityId) => void;
  selectedItemId?: EntityId;
  dropState?: BoardMoveValidation["state"];
}) {
  const { isOver, setNodeRef } = useDroppable({ id: column.id });

  return (
    <section
      ref={setNodeRef}
      className="board-column"
      data-over={isOver}
      data-drop-state={dropState}
      aria-label={`${column.name}: ${column.views.length}`}
    >
      <header className="board-column__header">
        <div>
          <h2>{column.name}</h2>
          <span>{column.views.length}</span>
        </div>
        <IconButton
          label={`Создать в колонке «${column.name}»`}
          size="sm"
          onClick={onCreate}
          disabled={!canEdit || column.mappedStatusIds.length === 0}
        >
          <Plus size={16} />
        </IconButton>
      </header>
      <div className="board-column__items">
        {dropState === "BLOCKED" && isOver ? (
          <div className="board-column__blocked" aria-hidden="true">
            <LockKeyhole size={15} />
            Переход недоступен
          </div>
        ) : null}
        {column.views.map((view) => (
          <WorkItemCard
            key={view.item.id}
            view={view}
            disabled={!canEdit}
            selected={view.item.id === selectedItemId}
            onOpen={onOpenItem}
          />
        ))}
        {column.views.length === 0 ? (
          <button
            className="board-column__empty"
            type="button"
            onClick={onCreate}
            disabled={!canEdit || column.mappedStatusIds.length === 0}
          >
            Здесь пока нет задач
            {canEdit ? <span>Создать первую</span> : null}
          </button>
        ) : null}
      </div>
    </section>
  );
}

export function BoardView({
  canEdit,
  columns,
  getMoveValidation,
  onCreateInColumn,
  onInvalidMove,
  onMove,
  onOpenItem,
  selectedItemId,
  views,
}: BoardViewProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: boardKeyboardCoordinates,
      scrollBehavior: "auto",
    }),
  );
  const [activeItemId, setActiveItemId] = useState<EntityId>();
  const [moveFeedback, setMoveFeedback] = useState<string>();

  const orderedColumns = columns.toSorted((left, right) => left.order - right.order);
  const columnViews: ColumnView[] = orderedColumns.map((column) => ({
    id: `status:${column.id}`,
    mappedStatusIds: column.mappedStatusIds,
    name: column.name,
    views: views.filter(
      (view) =>
        view.item.planningBucket === "ACTIVE" &&
        column.mappedStatusIds.includes(view.item.statusId),
    ),
  }));

  const [mobileColumnId, setMobileColumnId] = useState(
    columnViews[2]?.id ?? columnViews[0]?.id ?? "",
  );
  const effectiveMobileColumnId =
    columnViews.find((column) => column.id === mobileColumnId)?.id ??
    columnViews[2]?.id ??
    columnViews[0]?.id ??
    "";

  function destinationFor(column: ColumnView): BoardMoveDestination {
    return {
      columnName: column.name,
      planningBucket: "ACTIVE",
      statusId: column.mappedStatusIds[0],
      statusIds: column.mappedStatusIds,
    };
  }

  function handleDragStart(event: DragStartEvent) {
    setActiveItemId(String(event.active.id));
    setMoveFeedback(undefined);
  }

  function handleDragEnd(event: DragEndEvent) {
    if (!event.over || !canEdit) {
      setActiveItemId(undefined);
      return;
    }
    const destinationColumn = columnViews.find(
      (column) => column.id === event.over?.id,
    );
    if (!destinationColumn) {
      setActiveItemId(undefined);
      return;
    }
    const itemId = String(event.active.id);
    const destination = destinationFor(destinationColumn);
    const validation = getMoveValidation(itemId, destination);
    setActiveItemId(undefined);
    if (!validation.allowed) {
      const reason =
        validation.reason ?? "Этот переход недоступен из текущего статуса.";
      setMoveFeedback(reason);
      onInvalidMove?.(reason);
      return;
    }
    setMoveFeedback(undefined);
    onMove(itemId, destination);
  }

  function itemAnnouncementLabel(id: UniqueIdentifier) {
    const itemId = String(id);
    const view = views.find((candidate) => candidate.item.id === itemId);
    return view ? `${view.key} «${view.item.title}»` : itemId;
  }

  function columnForDropTarget(id: UniqueIdentifier) {
    return columnViews.find((column) => column.id === String(id));
  }

  const announcements: Announcements = {
    onDragStart({ active }) {
      return `Задача ${itemAnnouncementLabel(active.id)} выбрана для перемещения.`;
    },
    onDragOver({ active, over }) {
      const itemLabel = itemAnnouncementLabel(active.id);
      if (!over) return `Задача ${itemLabel} находится вне колонок доски.`;

      const column = columnForDropTarget(over.id);
      if (!column) return `Для задачи ${itemLabel} не выбрана колонка назначения.`;

      const validation = getMoveValidation(
        String(active.id),
        destinationFor(column),
      );
      if (!validation.allowed) {
        return `Колонка «${column.name}»: переход недоступен. ${
          validation.reason ?? "Выберите другую колонку."
        }`;
      }
      if (validation.state === "CURRENT") {
        return `Задача ${itemLabel} уже находится в колонке «${column.name}».`;
      }
      return `Задачу ${itemLabel} можно переместить в колонку «${column.name}».`;
    },
    onDragEnd({ active, over }) {
      const itemLabel = itemAnnouncementLabel(active.id);
      if (!over) return `Перемещение задачи ${itemLabel} не выполнено.`;

      const column = columnForDropTarget(over.id);
      if (!column) return `Перемещение задачи ${itemLabel} не выполнено.`;

      const validation = getMoveValidation(
        String(active.id),
        destinationFor(column),
      );
      if (!validation.allowed) {
        return `Задача ${itemLabel} не перемещена. ${
          validation.reason ?? "Переход недоступен."
        }`;
      }
      if (validation.state === "CURRENT") {
        return `Задача ${itemLabel} осталась в колонке «${column.name}».`;
      }
      return `Задача ${itemLabel} перемещена в колонку «${column.name}».`;
    },
    onDragCancel({ active }) {
      return `Перемещение задачи ${itemAnnouncementLabel(active.id)} отменено.`;
    },
  };

  if (columnViews.length === 0) {
    return (
      <div className="board-view">
        <div className="board-view__empty" role="status">
          <h2>Доска пока не настроена</h2>
          <p>Добавьте хотя бы одну колонку и свяжите её со статусом workflow.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="board-view">
      <VisualSelect
        ariaLabel="Колонка доски"
        className="mobile-column-switcher"
        hideLabel
        label="Колонка доски"
        name="mobile-board-column"
        onChange={setMobileColumnId}
        options={columnViews.map((column) => ({
          label: column.name,
          meta: column.views.length,
          value: column.id,
        }))}
        value={effectiveMobileColumnId}
        variant="compact"
      />
      <p className="board-mobile-status-hint">
        На мобильном перенос отключён. Откройте задачу и измените поле «Статус».
      </p>

      {moveFeedback ? (
        <div className="board-move-feedback" role="alert">
          <LockKeyhole size={15} aria-hidden="true" />
          <span>{moveFeedback}</span>
          <button type="button" onClick={() => setMoveFeedback(undefined)}>
            Понятно
          </button>
        </div>
      ) : null}

      <DndContext
        accessibility={{
          announcements,
          screenReaderInstructions: BOARD_SCREEN_READER_INSTRUCTIONS,
        }}
        sensors={sensors}
        collisionDetection={boardCollisionDetection}
        onDragStart={handleDragStart}
        onDragCancel={() => setActiveItemId(undefined)}
        onDragEnd={handleDragEnd}
      >
        <div className="board-grid">
          {columnViews.map((column) => (
            <div
              className="board-grid__slot"
              data-mobile-active={column.id === effectiveMobileColumnId}
              key={column.id}
            >
              <DroppableColumn
                canEdit={canEdit}
                column={column}
                dropState={
                  activeItemId
                    ? getMoveValidation(
                        activeItemId,
                        destinationFor(column),
                      ).state
                    : undefined
                }
                selectedItemId={selectedItemId}
                onCreate={() => onCreateInColumn(destinationFor(column))}
                onOpenItem={onOpenItem}
              />
            </div>
          ))}
        </div>
      </DndContext>
    </div>
  );
}
