import CalendarClock from "lucide-react/dist/esm/icons/calendar-clock.mjs";
import CalendarX from "lucide-react/dist/esm/icons/calendar-x.mjs";
import CircleDashed from "lucide-react/dist/esm/icons/circle-dashed.mjs";
import Sun from "lucide-react/dist/esm/icons/sun.mjs";

import type { EntityId } from "../../domain/types";
import { WorkItemList } from "./WorkItemList";
import type { WorkItemView } from "./view-model";

interface MyWorkViewProps {
  canEdit: boolean;
  onOpenItem: (id: EntityId) => void;
  onToggleBucket: (id: EntityId) => void;
  today: string;
  views: WorkItemView[];
}

function isDone(view: WorkItemView): boolean {
  return view.status.category === "DONE";
}

export function MyWorkView({
  canEdit,
  onOpenItem,
  onToggleBucket,
  today,
  views,
}: MyWorkViewProps) {
  const overdue = views.filter(
    (view) => view.item.dueDate && view.item.dueDate < today && !isDone(view),
  );
  const dueToday = views.filter(
    (view) => view.item.dueDate === today && !isDone(view),
  );
  const withoutDate = views.filter(
    (view) => !view.item.dueDate && !isDone(view),
  );
  const upcoming = views.filter(
    (view) => view.item.dueDate && view.item.dueDate > today && !isDone(view),
  );

  const groups = [
    {
      icon: <CalendarX size={19} />,
      id: "overdue",
      title: "Просрочено",
      views: overdue,
    },
    { icon: <Sun size={19} />, id: "today", title: "Сегодня", views: dueToday },
    {
      icon: <CalendarClock size={19} />,
      id: "upcoming",
      title: "Дальше",
      views: upcoming,
    },
    {
      icon: <CircleDashed size={19} />,
      id: "without-date",
      title: "Без срока",
      views: withoutDate,
    },
  ];

  return (
    <div className="my-work-page">
      <header className="section-heading">
        <div>
          <h1>Моя работа</h1>
          <p>Все активные задачи, назначенные на вас.</p>
        </div>
        <span>{views.filter((view) => !isDone(view)).length} открытых</span>
      </header>

      {groups.map((group) => (
        <section className="my-work-group" key={group.id}>
          <header>
            <span>{group.icon}</span>
            <h2>{group.title}</h2>
            <strong>{group.views.length}</strong>
          </header>
          {group.views.length > 0 ? (
            <WorkItemList
              canEdit={canEdit}
              views={group.views}
              onOpenItem={onOpenItem}
              onToggleBucket={onToggleBucket}
            />
          ) : (
            <p className="my-work-group__empty">Здесь все спокойно.</p>
          )}
        </section>
      ))}
    </div>
  );
}
