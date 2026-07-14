import { describe, expect, it } from "vitest";

import type { ResourceBooking } from "../../domain/types";
import {
  RESOURCE_ANNOUNCEMENTS,
  RESOURCE_SCREEN_READER_INSTRUCTIONS,
  getResourceDropMutation,
  resourceCollisionDetection,
  resourceKeyboardCoordinates,
  type ResourceDragData,
  type ResourceDropDayData,
} from "./resource-dnd";

const booking: ResourceBooking = {
  id: "booking-1",
  createdAt: "2026-07-13T09:00:00.000Z",
  updatedAt: "2026-07-13T09:00:00.000Z",
  workspaceId: "workspace-1",
  projectId: "project-1",
  userId: "user-1",
  workItemId: "item-1",
  startDate: "2026-07-13",
  endDate: "2026-07-15",
  totalMinutes: 900,
  status: "TENTATIVE",
};

const monday: ResourceDropDayData = {
  date: "2026-07-13",
  dateLabel: "13 июля 2026 г.",
  userId: "user-1",
  userName: "Данияр Ким",
};

function rect(left: number, top: number, width = 100, height = 50) {
  return {
    bottom: top + height,
    height,
    left,
    right: left + width,
    top,
    width,
  };
}

function dropContainer(id: string, data: ResourceDropDayData) {
  return {
    data: { current: data },
    disabled: false,
    id,
    key: id,
    node: { current: null },
    rect: { current: null },
  };
}

function bookingDrag(
  action: "MOVE" | "RESIZE_START" | "RESIZE_END",
): ResourceDragData {
  return {
    kind: "BOOKING",
    action,
    bookingId: booking.id,
    label: "PM-1",
    sourceDate: action === "RESIZE_END" ? booking.endDate : booking.startDate,
    sourceUserId: booking.userId,
  };
}

describe("resource drag mutations", () => {
  it("создаёт бронирование из полного остатка pool и сохраняет рабочую длительность", () => {
    expect(
      getResourceDropMutation(
        {
          kind: "POOL",
          workItemId: "item-2",
          workItemKey: "PM-2",
          title: "Подготовить релиз",
          remainingMinutes: 601,
          durationWorkingDays: 3,
          projectId: "project-1",
        },
        { ...monday, date: "2026-07-17" },
      ),
    ).toEqual({
      kind: "CREATE",
      workItemId: "item-2",
      projectId: "project-1",
      userId: "user-1",
      startDate: "2026-07-17",
      endDate: "2026-07-21",
      totalMinutes: 601,
    });
  });

  it("переносит бронирование другому участнику без изменения длительности и объёма", () => {
    expect(
      getResourceDropMutation(
        bookingDrag("MOVE"),
        {
          date: "2026-07-17",
          dateLabel: "17 июля 2026 г.",
          userId: "user-2",
          userName: "Мария Волкова",
        },
        booking,
      ),
    ).toEqual({
      kind: "UPDATE",
      bookingId: booking.id,
      input: {
        userId: "user-2",
        startDate: "2026-07-17",
        endDate: "2026-07-21",
      },
    });
  });

  it("изменяет начало и окончание только у того же участника", () => {
    expect(
      getResourceDropMutation(
        bookingDrag("RESIZE_START"),
        { ...monday, date: "2026-07-14" },
        booking,
      ),
    ).toEqual({
      kind: "UPDATE",
      bookingId: booking.id,
      input: { startDate: "2026-07-14" },
    });
    expect(
      getResourceDropMutation(
        bookingDrag("RESIZE_END"),
        { ...monday, date: "2026-07-17" },
        booking,
      ),
    ).toEqual({
      kind: "UPDATE",
      bookingId: booking.id,
      input: { endDate: "2026-07-17" },
    });
    expect(
      getResourceDropMutation(
        bookingDrag("RESIZE_END"),
        { ...monday, userId: "user-2" },
        booking,
      ),
    ).toBeUndefined();
  });

  it("не создаёт команду для noop, неверной границы, нулевого pool и отсутствующей цели", () => {
    expect(getResourceDropMutation(bookingDrag("MOVE"), monday, booking))
      .toBeUndefined();
    expect(
      getResourceDropMutation(
        bookingDrag("RESIZE_START"),
        { ...monday, date: "2026-07-16" },
        booking,
      ),
    ).toBeUndefined();
    expect(
      getResourceDropMutation(
        {
          kind: "POOL",
          workItemId: "item-2",
          workItemKey: "PM-2",
          title: "Подготовить релиз",
          remainingMinutes: 0,
          durationWorkingDays: 1,
          projectId: "project-1",
        },
        monday,
      ),
    ).toBeUndefined();
    expect(getResourceDropMutation(bookingDrag("MOVE"), monday))
      .toBeUndefined();
  });

  it("озвучивает пользовательские названия без внутренних id", () => {
    const active = {
      id: "resource-booking:booking-1:MOVE",
      data: { current: bookingDrag("MOVE") },
    };
    const over = {
      id: "resource-day:user-2:2026-07-17",
      data: {
        current: {
          date: "2026-07-17",
          dateLabel: "17 июля 2026 г.",
          userId: "user-2",
          userName: "Мария Волкова",
        },
      },
    };
    const message = RESOURCE_ANNOUNCEMENTS.onDragEnd({
      active: active as never,
      over: over as never,
    });

    expect(message).toContain("PM-1");
    expect(message).toContain("Мария Волкова");
    expect(message).not.toContain("booking-1");
    expect(RESOURCE_SCREEN_READER_INSTRUCTIONS.draggable).toContain("стрелками");
  });

  it("выбирает pointer target и не подменяет drop за пределами сетки", () => {
    const first = dropContainer("day-1", monday);
    const second = dropContainer("day-2", {
      ...monday,
      date: "2026-07-14",
      dateLabel: "14 июля 2026 г.",
    });
    const firstRect = rect(0, 0);
    const secondRect = rect(100, 0);
    const args = {
      active: {
        data: { current: bookingDrag("MOVE") },
        id: "resource-booking:booking-1:MOVE",
        rect: { current: { initial: firstRect, translated: null } },
      },
      collisionRect: firstRect,
      droppableContainers: [first, second],
      droppableRects: new Map([
        [first.id, firstRect],
        [second.id, secondRect],
      ]),
    };

    expect(
      resourceCollisionDetection({
        ...args,
        pointerCoordinates: { x: 150, y: 25 },
      } as never)[0]?.id,
    ).toBe(second.id);
    expect(
      resourceCollisionDetection({
        ...args,
        pointerCoordinates: { x: 350, y: 25 },
      } as never),
    ).toEqual([]);
    expect(
      resourceCollisionDetection({
        ...args,
        pointerCoordinates: null,
      } as never)[0]?.id,
    ).toBe(first.id);
  });

  it("перемещает keyboard drag ровно на соседний день", () => {
    const first = dropContainer("day-1", monday);
    const second = dropContainer("day-2", {
      ...monday,
      date: "2026-07-14",
      dateLabel: "14 июля 2026 г.",
    });
    const firstRect = rect(0, 0);
    const secondRect = rect(100, 0);
    const active = {
      data: { current: bookingDrag("MOVE") },
      id: "resource-booking:booking-1:MOVE",
      rect: { current: { initial: firstRect, translated: null } },
    };

    expect(
      resourceKeyboardCoordinates(
        new KeyboardEvent("keydown", { code: "ArrowRight" }),
        {
          context: {
            active,
            collisionRect: firstRect,
            droppableContainers: { getEnabled: () => [first, second] },
            droppableRects: new Map([
              [first.id, firstRect],
              [second.id, secondRect],
            ]),
            over: { data: first.data, id: first.id, rect: firstRect },
          } as never,
          currentCoordinates: { x: 0, y: 0 },
          active: active.id,
        },
      ),
    ).toEqual({ x: 100, y: 0 });
  });

  it("первой стрелкой выравнивает смещённый active rect сразу с соседним днём", () => {
    const first = dropContainer("day-1", monday);
    const second = dropContainer("day-2", {
      ...monday,
      date: "2026-07-14",
      dateLabel: "14 июля 2026 г.",
    });
    const firstRect = rect(500, 100);
    const secondRect = rect(600, 100);
    const activeRect = rect(100, 300);
    const active = {
      data: { current: bookingDrag("MOVE") },
      id: "resource-booking:booking-1:MOVE",
      rect: { current: { initial: activeRect, translated: null } },
    };

    expect(
      resourceKeyboardCoordinates(
        new KeyboardEvent("keydown", { code: "ArrowRight" }),
        {
          context: {
            active,
            collisionRect: activeRect,
            droppableContainers: { getEnabled: () => [first, second] },
            droppableRects: new Map([
              [first.id, firstRect],
              [second.id, secondRect],
            ]),
            over: { data: first.data, id: first.id, rect: firstRect },
          } as never,
          currentCoordinates: { x: 0, y: 0 },
          active: active.id,
        },
      ),
    ).toEqual({ x: 500, y: -200 });
  });

  it("первой вертикальной стрелкой выравнивает active rect со следующим участником", () => {
    const first = dropContainer("day-user-1", monday);
    const second = dropContainer("day-user-2", {
      ...monday,
      userId: "user-2",
      userName: "Мария Волкова",
    });
    const firstRect = rect(500, 100);
    const secondRect = rect(500, 200);
    const activeRect = rect(100, 300);
    const active = {
      data: { current: bookingDrag("MOVE") },
      id: "resource-booking:booking-1:MOVE",
      rect: { current: { initial: activeRect, translated: null } },
    };

    expect(
      resourceKeyboardCoordinates(
        new KeyboardEvent("keydown", { code: "ArrowDown" }),
        {
          context: {
            active,
            collisionRect: activeRect,
            droppableContainers: { getEnabled: () => [first, second] },
            droppableRects: new Map([
              [first.id, firstRect],
              [second.id, secondRect],
            ]),
            over: { data: first.data, id: first.id, rect: firstRect },
          } as never,
          currentCoordinates: { x: 0, y: 0 },
          active: active.id,
        },
      ),
    ).toEqual({ x: 400, y: -100 });
  });
});
