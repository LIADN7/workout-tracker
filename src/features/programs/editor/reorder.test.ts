import { describe, expect, it } from 'vitest';
import { dropIndex, dropMarker, type Box } from './reorder.ts';

/** Four items of 100 px, one below the other: middles at 50, 150, 250 and 350. */
const boxes: Box[] = [0, 100, 200, 300].map((top) => ({ top, height: 100 }));

describe('dropIndex', () => {
  it('keeps an item in place while the pointer stays within its own slot', () => {
    expect(dropIndex(boxes, 1, 120)).toBe(1);
    expect(dropIndex(boxes, 1, 180)).toBe(1);
  });

  it('counts the other items whose middle is above the pointer', () => {
    expect(dropIndex(boxes, 0, 160)).toBe(1);
    expect(dropIndex(boxes, 0, 260)).toBe(2);
    expect(dropIndex(boxes, 0, 900)).toBe(3);
    expect(dropIndex(boxes, 3, -50)).toBe(0);
    expect(dropIndex(boxes, 3, 120)).toBe(1);
  });

  it('works for a list of one', () => {
    expect(dropIndex([{ top: 0, height: 80 }], 0, 500)).toBe(0);
  });
});

describe('dropMarker', () => {
  it('marks the item whose place the dragged one takes', () => {
    // Moving item 0 down to index 2: it lands after the item now at index 2.
    expect(dropMarker(2, 0, 2)).toBe('after');
    // Moving item 3 up to index 1: it lands before the item now at index 1.
    expect(dropMarker(1, 3, 1)).toBe('before');
  });

  it('marks nothing for other items, or when nothing moves', () => {
    expect(dropMarker(1, 0, 2)).toBeNull();
    expect(dropMarker(1, 1, 1)).toBeNull();
    expect(dropMarker(0, 0, 0)).toBeNull();
  });
});
