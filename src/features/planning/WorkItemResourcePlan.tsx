import CalendarRange from "lucide-react/dist/esm/icons/calendar-range.mjs";

import { projectRoutePath } from "../../app/routes";
import { Avatar } from "../../components/ui/Avatar";
import { Badge } from "../../components/ui/Badge";
import type {
  Project,
  ResourceBooking,
  User,
  WorkItem,
} from "../../domain/types";
import { formatDuration } from "../time/time-format";
import { getWorkItemEstimate } from "./capacity-model";
import "./resource-planning.css";

export function WorkItemResourcePlan({
  bookings,
  item,
  project,
  users,
}: {
  bookings: ResourceBooking[];
  item: WorkItem;
  project: Project;
  users: User[];
}) {
  const confirmed = bookings
    .filter((booking) => booking.status === "CONFIRMED")
    .reduce((total, booking) => total + booking.totalMinutes, 0);
  const tentative = bookings
    .filter((booking) => booking.status === "TENTATIVE")
    .reduce((total, booking) => total + booking.totalMinutes, 0);
  const estimate = getWorkItemEstimate(item);
  const remainder =
    estimate === undefined
      ? undefined
      : Math.max(0, estimate - confirmed - tentative);
  const planAnchor = bookings[0]?.startDate ?? item.startDate;

  return (
    <section className="task-resource-plan" aria-labelledby="task-resource-plan-title">
      <header>
        <div>
          <h3 id="task-resource-plan-title">План ресурсов</h3>
          <p>
            {formatDuration(confirmed)} подтверждено
            {tentative > 0 ? ` · ${formatDuration(tentative)} предварительно` : ""}
            {remainder !== undefined ? ` · ${formatDuration(remainder)} не распределено` : ""}
          </p>
        </div>
        <a
          href={`${projectRoutePath(project.key, "WORKLOAD")}${planAnchor ? `?rweek=${encodeURIComponent(planAnchor)}` : ""}`}
        >
          Открыть план
        </a>
      </header>
      {bookings.length > 0 ? (
        <div className="task-resource-plan__list">
          {bookings
            .toSorted((left, right) =>
              left.startDate.localeCompare(right.startDate) ||
              left.createdAt.localeCompare(right.createdAt),
            )
            .map((booking) => {
              const user = users.find((candidate) => candidate.id === booking.userId);
              return (
                <article key={booking.id}>
                  {user ? <Avatar name={user.displayName} size="sm" /> : null}
                  <div>
                    <strong>{user?.displayName ?? "Участник"}</strong>
                    <span>
                      <CalendarRange size={13} aria-hidden="true" />
                      {booking.startDate} — {booking.endDate} · {formatDuration(booking.totalMinutes)}
                    </span>
                  </div>
                  <Badge tone={booking.status === "CONFIRMED" ? "success" : "warning"}>
                    {booking.status === "CONFIRMED" ? "Подтверждённое" : "Предварительное"}
                  </Badge>
                </article>
              );
            })}
        </div>
      ) : (
        <p className="task-resource-plan__empty">
          Бронирований пока нет. Нераспределённая оценка доступна в пуле планировщика.
        </p>
      )}
    </section>
  );
}
