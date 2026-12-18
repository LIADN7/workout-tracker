/** Position and size of an item on screen. */
export type Box = { top: number; height: number };

/**
 * Where a dragged item ends up if it is dropped with the pointer at `pointerY`: the number of the
 * other items whose middle lies above the pointer. `boxes` are all items in their current order,
 * the dragged one included; the result is an index in the list without it, which is also its
 * index after the move.
 */
export function dropIndex(boxes: readonly Box[], draggedIndex: number, pointerY: number): number {
  return boxes.filter((box, index) => index !== draggedIndex && box.top + box.height / 2 < pointerY)
    .length;
}

/**
 * Where to draw the drop marker. The dragged item lands in the place of the item that is now at
 * `target`: above it when moving up, below it when moving down.
 */
export function dropMarker(
  index: number,
  draggedIndex: number,
  target: number,
): 'before' | 'after' | null {
  if (index !== target || target === draggedIndex) return null;
  return target < draggedIndex ? 'before' : 'after';
}
