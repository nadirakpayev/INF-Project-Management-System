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

import type { EntityId, IsoDate, WorkItem } from "../../domain/types";
import { getDroppedSchedule } from "./capacity-model";

export interface ResourceDragAnchor {
  date: IsoDate;
  userId: EntityId;
}

export interface ResourceDragTaskData {
  sourceAnchor?: ResourceDragAnchor;
  workItemId: EntityId;
  workItemKey: string;
  workItemTitle: string;
}

export interface ResourceDropDayData {
  date: IsoDate;
  dateLabel: string;
  userId: EntityId;
  userName: string;
}

export interface ResourceDropSchedule {
  assigneeId: EntityId;
  dueDate: IsoDate;
  startDate: IsoDate;
}

export const RESOURCE_SCREEN_READER_INSTRUCTIONS: ScreenReaderInstructions = {
  draggable:
    "Чтобы перенести задачу, нажмите пробел или Enter. Стрелками влево и вправо выберите дату, стрелками вверх и вниз — сотрудника. Нажмите пробел или Enter ещё раз, чтобы подтвердить перенос, либо Escape, чтобы отменить.",
};

function getDragTaskData(active: Active): ResourceDragTaskData | undefined {
  return active.data.current as ResourceDragTaskData | undefined;
}

function getDropDayData(over: Over | null): ResourceDropDayData | undefined {
  return over?.data.current as ResourceDropDayData | undefined;
}

function announcedTask(active: Active): string {
  const task = getDragTaskData(active);
  return task?.workItemKey ? `Задача ${task.workItemKey}` : "Задача";
}

function announcedTarget(over: Over | null): string | undefined {
  const target = getDropDayData(over);
  return target ? `${target.userName}, ${target.dateLabel}` : undefined;
}

function announcementSentence(value: string): string {
  return /[.!?]$/.test(value) ? value : `${value}.`;
}

export const RESOURCE_ANNOUNCEMENTS: Announcements = {
  onDragStart({ active }) {
    return `${announcedTask(active)} захвачена. Выберите сотрудника и дату.`;
  },
  onDragOver({ active, over }) {
    const target = announcedTarget(over);
    return target
      ? announcementSentence(`${announcedTask(active)}: выбрано ${target}`)
      : `${announcedTask(active)} находится вне доступного плана.`;
  },
  onDragEnd({ active, over }) {
    const task = getDragTaskData(active);
    const drop = getDropDayData(over);
    if (
      task?.sourceAnchor &&
      drop?.userId === task.sourceAnchor.userId &&
      drop.date === task.sourceAnchor.date
    ) {
      return `${announcedTask(active)} осталась без изменений.`;
    }
    const target = announcedTarget(over);
    return target
      ? announcementSentence(`${announcedTask(active)} перенесена: ${target}`)
      : `${announcedTask(active)} не перенесена.`;
  },
  onDragCancel({ active }) {
    return `${announcedTask(active)}: перенос отменён.`;
  },
};

export const resourceCollisionDetection: CollisionDetection = (args) => {
  const pointerCollisions = pointerWithin(args);
  if (args.pointerCoordinates !== null) return pointerCollisions;

  const dragData = getDragTaskData(args.active);
  const initialRect = args.active.rect.current.initial;
  if (
    args.pointerCoordinates === null &&
    dragData?.sourceAnchor &&
    initialRect
  ) {
    const sourceAnchor = dragData.sourceAnchor;
    const source = args.droppableContainers.find((container) => {
      const data = container.data.current as ResourceDropDayData | undefined;
      return (
        data?.userId === sourceAnchor.userId && data.date === sourceAnchor.date
      );
    });
    const sourceRect = source
      ? args.droppableRects.get(source.id)
      : undefined;
    if (source && sourceRect) {
      const translatedAnchor = {
        x:
          sourceRect.left +
          sourceRect.width / 2 +
          args.collisionRect.left -
          initialRect.left,
        y:
          sourceRect.top +
          sourceRect.height / 2 +
          args.collisionRect.top -
          initialRect.top,
      };
      const target = args.droppableContainers.find((container) => {
        const rect = args.droppableRects.get(container.id);
        return Boolean(
          rect &&
            translatedAnchor.x >= rect.left &&
            translatedAnchor.x <= rect.right &&
            translatedAnchor.y >= rect.top &&
            translatedAnchor.y <= rect.bottom,
        );
      });
      if (!target) return [];
      return [
        {
          id: target.id,
          data: { droppableContainer: target, value: 0 },
        },
      ];
    }
  }

  return closestCenter(args);
};

export const resourceKeyboardCoordinates: KeyboardCoordinateGetter = (
  event,
  { context, currentCoordinates },
) => {
  if (
    event.code !== "ArrowLeft" &&
    event.code !== "ArrowRight" &&
    event.code !== "ArrowUp" &&
    event.code !== "ArrowDown"
  ) {
    return undefined;
  }

  const currentOver = context.over;
  const collisionRect = context.collisionRect;
  if (!currentOver || !collisionRect) return undefined;

  const targets = context.droppableContainers
    .getEnabled()
    .flatMap((container) => {
      const data = container.data.current as ResourceDropDayData | undefined;
      const rect = context.droppableRects.get(container.id);
      return data && rect ? [{ container, data, rect }] : [];
    });
  const current = targets.find(
    (target) => target.container.id === currentOver.id,
  );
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
  const direction =
    event.code === "ArrowRight" || event.code === "ArrowDown" ? 1 : -1;
  const target = ordered[currentIndex + direction];
  if (!target) return undefined;

  const activeData = context.active
    ? getDragTaskData(context.active)
    : undefined;
  if (activeData?.sourceAnchor) {
    return {
      x: currentCoordinates.x + target.rect.left - current.rect.left,
      y: currentCoordinates.y + target.rect.top - current.rect.top,
    };
  }

  const currentCenter = {
    x: collisionRect.left + collisionRect.width / 2,
    y: collisionRect.top + collisionRect.height / 2,
  };
  const targetCenter = {
    x: target.rect.left + target.rect.width / 2,
    y: target.rect.top + target.rect.height / 2,
  };
  return {
    x: currentCoordinates.x + targetCenter.x - currentCenter.x,
    y: currentCoordinates.y + targetCenter.y - currentCenter.y,
  };
};

export function getResourceDropSchedule(
  workItem: WorkItem,
  userId: EntityId,
  date: IsoDate,
  sourceAnchor?: ResourceDragAnchor,
): ResourceDropSchedule | undefined {
  if (sourceAnchor?.userId === userId && sourceAnchor.date === date) {
    return undefined;
  }
  const schedule = getDroppedSchedule(workItem, date);
  if (
    workItem.planningBucket === "ACTIVE" &&
    workItem.assigneeId === userId &&
    workItem.startDate === schedule.startDate &&
    workItem.dueDate === schedule.dueDate
  ) {
    return undefined;
  }
  return { assigneeId: userId, ...schedule };
}
