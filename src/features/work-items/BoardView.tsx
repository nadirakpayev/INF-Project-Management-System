import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import Plus from "lucide-react/dist/esm/icons/plus.mjs";
import { useState } from "react";

import { IconButton } from "../../components/ui/IconButton";
import { VisualSelect } from "../../components/ui/VisualSelect";
import type { BoardColumn, EntityId, PlanningBucket } from "../../domain/types";
import { WorkItemCard } from "./WorkItemCard";
import type { WorkItemView } from "./view-model";

export interface BoardMoveDestination {
  planningBucket: PlanningBucket;
  statusId?: EntityId;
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
  selectedItemId,
}: {
  canEdit: boolean;
  column: ColumnView;
  onCreate: () => void;
  onOpenItem: (id: EntityId) => void;
  selectedItemId?: EntityId;
}) {
  const { isOver, setNodeRef } = useDroppable({ id: column.id });

  return (
    <section
      ref={setNodeRef}
      className="board-column"
      data-over={isOver}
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
          disabled={!canEdit}
        >
          <Plus size={16} />
        </IconButton>
      </header>
      <div className="board-column__items">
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
            disabled={!canEdit}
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
  onCreateInColumn,
  onMove,
  onOpenItem,
  selectedItemId,
  views,
}: BoardViewProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );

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
      planningBucket: "ACTIVE",
      statusId: column.mappedStatusIds[0],
    };
  }

  function handleDragEnd(event: DragEndEvent) {
    if (!event.over || !canEdit) {
      return;
    }
    const destinationColumn = columnViews.find(
      (column) => column.id === event.over?.id,
    );
    if (!destinationColumn) {
      return;
    }
    onMove(String(event.active.id), destinationFor(destinationColumn));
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

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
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
