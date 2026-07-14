import {
  closestCenter,
  pointerWithin,
  type CollisionDetection,
  type KeyboardCoordinateGetter,
  type ScreenReaderInstructions,
} from "@dnd-kit/core";

export const BOARD_SCREEN_READER_INSTRUCTIONS: ScreenReaderInstructions = {
  draggable:
    "Чтобы переместить задачу, нажмите Пробел или Enter. Стрелками влево и вправо выберите колонку. Нажмите Пробел или Enter, чтобы завершить перенос, или Escape, чтобы отменить.",
};

export const boardCollisionDetection: CollisionDetection = (args) =>
  args.pointerCoordinates === null ? closestCenter(args) : pointerWithin(args);

export const boardKeyboardCoordinates: KeyboardCoordinateGetter = (
  event,
  { context, currentCoordinates },
) => {
  if (event.code !== "ArrowLeft" && event.code !== "ArrowRight") {
    return undefined;
  }

  const currentOver = context.over;
  if (!currentOver) return undefined;

  const columns = context.droppableContainers
    .getEnabled()
    .flatMap((container) => {
      const rect = context.droppableRects.get(container.id);
      return rect ? [{ container, rect }] : [];
    })
    .toSorted((left, right) => left.rect.left - right.rect.left);
  const currentIndex = columns.findIndex(
    (column) => column.container.id === currentOver.id,
  );
  if (currentIndex < 0) return undefined;

  const direction = event.code === "ArrowRight" ? 1 : -1;
  const current = columns[currentIndex];
  const target = columns[currentIndex + direction];
  if (!current || !target) return undefined;

  return {
    x: currentCoordinates.x + target.rect.left - current.rect.left,
    y: currentCoordinates.y + target.rect.top - current.rect.top,
  };
};
