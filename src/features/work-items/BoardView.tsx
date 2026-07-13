import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import LockKeyhole from "lucide-react/dist/esm/icons/lock-keyhole.mjs";
import Plus from "lucide-react/dist/esm/icons/plus.mjs";
import { useState } from "react";

import { IconButton } from "../../components/ui/IconButton";
import { VisualSelect } from "../../components/ui/VisualSelect";
import type { BoardColumn, EntityId, PlanningBucket } from "../../domain/types";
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
    useSensor(KeyboardSensor),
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

  const [mobileColumnId, setMobileColumnId] = useState(columnViews[2]?.id ?? columnViews[0].id);
  const effectiveMobileColumnId = columnViews.some(
    (column) => column.id === mobileColumnId,
  )
    ? mobileColumnId
    : columnViews[0].id;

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
        sensors={sensors}
        collisionDetection={closestCenter}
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
