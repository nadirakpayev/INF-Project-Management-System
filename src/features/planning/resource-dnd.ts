import {
  closestCenter,
  pointerWithin,
  type Active,
  type Announcements,
  type CollisionDetection,
  type KeyboardCoordinateGetter,
  type Over,
  type ScreenReaderInstructions,
} from "@dnd-kit/core";

import type {
  EntityId,
  IsoDate,
  ResourceBooking,
} from "../../domain/types";
import { addWorkingDays, getWorkingDates } from "./capacity-model";

export type ResourceDragData =
  | {
      kind: "POOL";
      workItemId: EntityId;
      workItemKey: string;
      title: string;
      remainingMinutes: number;
      durationWorkingDays: number;
      projectId: EntityId;
    }
  | {
      kind: "BOOKING";
      action: "MOVE" | "RESIZE_START" | "RESIZE_END";
      bookingId: EntityId;
      label: string;
      sourceDate: IsoDate;
      sourceUserId: EntityId;
    };

export interface ResourceDropDayData {
  date: IsoDate;
  dateLabel: string;
  userId: EntityId;
  userName: string;
}

export type ResourceDropMutation =
  | {
      kind: "CREATE";
      workItemId: EntityId;
      projectId: EntityId;
      userId: EntityId;
      startDate: IsoDate;
      endDate: IsoDate;
      totalMinutes: number;
    }
  | {
      kind: "UPDATE";
      bookingId: EntityId;
      input: {
        userId?: EntityId;
        startDate?: IsoDate;
        endDate?: IsoDate;
      };
    };

export const RESOURCE_SCREEN_READER_INSTRUCTIONS: ScreenReaderInstructions = {
  draggable:
    "Нажмите пробел или Enter, выберите сотрудника и дату стрелками, затем подтвердите пробелом или Enter. Escape отменяет перенос.",
};

function dragData(active: Active): ResourceDragData | undefined {
  return active.data.current as ResourceDragData | undefined;
}

function dropData(over: Over | null): ResourceDropDayData | undefined {
  return over?.data.current as ResourceDropDayData | undefined;
}

function dragLabel(active: Active): string {
  const data = dragData(active);
  return data?.kind === "POOL"
    ? `Задача ${data.workItemKey}`
    : data?.label ?? "Бронирование";
}

export const RESOURCE_ANNOUNCEMENTS: Announcements = {
  onDragStart({ active }) {
    return `${dragLabel(active)} захвачена. Выберите сотрудника и дату.`;
  },
  onDragOver({ active, over }) {
    const target = dropData(over);
    return target
      ? `${dragLabel(active)}: ${target.userName}, ${target.dateLabel}.`
      : `${dragLabel(active)} находится вне плана.`;
  },
  onDragEnd({ active, over }) {
    const target = dropData(over);
    return target
      ? `${dragLabel(active)}: выбран ${target.userName}, ${target.dateLabel}.`
      : `${dragLabel(active)} не изменена.`;
  },
  onDragCancel({ active }) {
    return `${dragLabel(active)}: перенос отменён.`;
  },
};

export const resourceCollisionDetection: CollisionDetection = (args) => {
  const collisions = pointerWithin(args);
  return args.pointerCoordinates !== null ? collisions : closestCenter(args);
};

export const resourceKeyboardCoordinates: KeyboardCoordinateGetter = (
  event,
  { context, currentCoordinates },
) => {
  if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.code)) {
    return undefined;
  }
  const currentOver = context.over;
  const collisionRect = context.collisionRect;
  if (!currentOver || !collisionRect) return undefined;
  const targets = context.droppableContainers.getEnabled().flatMap((container) => {
    const data = container.data.current as ResourceDropDayData | undefined;
    const rect = context.droppableRects.get(container.id);
    return data && rect ? [{ container, data, rect }] : [];
  });
  const current = targets.find((target) => target.container.id === currentOver.id);
  if (!current) return undefined;
  const horizontal = event.code === "ArrowLeft" || event.code === "ArrowRight";
  const ordered = targets
    .filter((target) =>
      horizontal
        ? target.data.userId === current.data.userId
        : target.data.date === current.data.date,
    )
    .toSorted((left, right) =>
      horizontal
        ? left.data.date.localeCompare(right.data.date)
        : left.rect.top - right.rect.top,
    );
  const currentIndex = ordered.findIndex(
    (target) => target.container.id === current.container.id,
  );
  const direction = event.code === "ArrowRight" || event.code === "ArrowDown" ? 1 : -1;
  const target = ordered[currentIndex + direction];
  if (!target) return undefined;
  const collisionCenter = {
    x: collisionRect.left + collisionRect.width / 2,
    y: collisionRect.top + collisionRect.height / 2,
  };
  const targetCenter = {
    x: target.rect.left + target.rect.width / 2,
    y: target.rect.top + target.rect.height / 2,
  };
  return {
    // Keyboard coordinates are the active-node translation, not the current
    // droppable coordinates. Align the active collision rect with the target
    // center so the very first arrow press leaves the source cell as well.
    x: currentCoordinates.x + targetCenter.x - collisionCenter.x,
    y: currentCoordinates.y + targetCenter.y - collisionCenter.y,
  };
};

export function getResourceDropMutation(
  drag: ResourceDragData,
  drop: ResourceDropDayData,
  booking?: ResourceBooking,
): ResourceDropMutation | undefined {
  if (drag.kind === "POOL") {
    if (drag.remainingMinutes <= 0) return undefined;
    return {
      kind: "CREATE",
      workItemId: drag.workItemId,
      projectId: drag.projectId,
      userId: drop.userId,
      startDate: drop.date,
      endDate: addWorkingDays(drop.date, Math.max(1, drag.durationWorkingDays) - 1),
      totalMinutes: drag.remainingMinutes,
    };
  }
  if (!booking || booking.id !== drag.bookingId) return undefined;
  if (drag.action === "MOVE") {
    if (booking.userId === drop.userId && booking.startDate === drop.date) {
      return undefined;
    }
    const duration = Math.max(
      getWorkingDates(booking.startDate, booking.endDate).length,
      1,
    );
    return {
      kind: "UPDATE",
      bookingId: booking.id,
      input: {
        userId: drop.userId,
        startDate: drop.date,
        endDate: addWorkingDays(drop.date, duration - 1),
      },
    };
  }
  if (drop.userId !== booking.userId) return undefined;
  if (drag.action === "RESIZE_START") {
    if (drop.date === booking.startDate || drop.date > booking.endDate) return undefined;
    return {
      kind: "UPDATE",
      bookingId: booking.id,
      input: { startDate: drop.date },
    };
  }
  if (drop.date === booking.endDate || drop.date < booking.startDate) return undefined;
  return {
    kind: "UPDATE",
    bookingId: booking.id,
    input: { endDate: drop.date },
  };
}
