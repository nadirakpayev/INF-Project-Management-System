import { describe, expect, it } from "vitest";

import { boardKeyboardCoordinates } from "./board-dnd";

function rect(left: number) {
  return {
    bottom: 500,
    height: 300,
    left,
    right: left + 240,
    top: 200,
    width: 240,
  };
}

function column(id: string) {
  return {
    data: { current: undefined },
    disabled: false,
    id,
    key: id,
    node: { current: null },
    rect: { current: null },
  };
}

describe("board drag coordinates", () => {
  it("перемещает keyboard drag ровно в соседнюю колонку", () => {
    const first = column("status:todo");
    const second = column("status:progress");
    const coordinates = boardKeyboardCoordinates(
      new KeyboardEvent("keydown", { code: "ArrowRight" }),
      {
        active: "work-item-1",
        currentCoordinates: { x: 20, y: 230 },
        context: {
          droppableContainers: { getEnabled: () => [first, second] },
          droppableRects: new Map([
            [first.id, rect(10)],
            [second.id, rect(270)],
          ]),
          over: { data: first.data, id: first.id, rect: rect(10) },
        } as never,
      },
    );

    expect(coordinates).toEqual({ x: 280, y: 230 });
  });

  it("не выходит за край доски и игнорирует вертикальные стрелки", () => {
    const only = column("status:todo");
    const context = {
      active: "work-item-1",
      currentCoordinates: { x: 20, y: 230 },
      context: {
        droppableContainers: { getEnabled: () => [only] },
        droppableRects: new Map([[only.id, rect(10)]]),
        over: { data: only.data, id: only.id, rect: rect(10) },
      } as never,
    };

    expect(
      boardKeyboardCoordinates(
        new KeyboardEvent("keydown", { code: "ArrowLeft" }),
        context,
      ),
    ).toBeUndefined();
    expect(
      boardKeyboardCoordinates(
        new KeyboardEvent("keydown", { code: "ArrowDown" }),
        context,
      ),
    ).toBeUndefined();
  });
});
