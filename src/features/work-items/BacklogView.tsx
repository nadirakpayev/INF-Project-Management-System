import Inbox from "lucide-react/dist/esm/icons/inbox.mjs";
import Plus from "lucide-react/dist/esm/icons/plus.mjs";

import { Button } from "../../components/ui/Button";
import type { EntityId } from "../../domain/types";
import { WorkItemList } from "./WorkItemList";
import type { WorkItemSelectionProps } from "./WorkItemList";
import type { WorkItemView } from "./view-model";

export interface BacklogViewProps {
  canCreate: boolean;
  canEdit: boolean;
  onCreate: () => void;
  onOpenItem: (workItemId: EntityId) => void;
  onToggleBucket: (workItemId: EntityId) => void;
  preserveOrder?: boolean;
  selection?: WorkItemSelectionProps;
  selectedItemId?: EntityId;
  views: WorkItemView[];
}

export function BacklogView({
  canCreate,
  canEdit,
  onCreate,
  onOpenItem,
  onToggleBucket,
  preserveOrder,
  selection,
  selectedItemId,
  views,
}: BacklogViewProps) {
  return (
    <section className="backlog-view" aria-labelledby="backlog-heading">
      <header className="backlog-view__header">
        <div>
          <span className="backlog-view__eyebrow">
            <Inbox size={15} aria-hidden="true" />
            Очередь планирования
          </span>
          <h2 id="backlog-heading">Бэклог</h2>
          <p>
            Здесь работа ожидает планирования. Перенос в активную работу не меняет
            workflow-статус.
          </p>
        </div>
        <div className="backlog-view__actions">
          <span>{views.length} элементов</span>
          <Button variant="primary" onClick={onCreate} disabled={!canCreate}>
            <Plus size={16} aria-hidden="true" />
            Добавить в бэклог
          </Button>
        </div>
      </header>

      <WorkItemList
        canEdit={canEdit}
        emptyTitle="Бэклог пуст"
        views={views}
        selectedItemId={selectedItemId}
        preserveOrder={preserveOrder}
        selection={selection}
        onOpenItem={onOpenItem}
        onToggleBucket={onToggleBucket}
      />
    </section>
  );
}
