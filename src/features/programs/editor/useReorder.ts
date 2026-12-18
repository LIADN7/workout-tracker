import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { dropIndex } from './reorder.ts';

type Options = {
  /** Ids of the items in their current order. */
  ids: readonly string[];
  /** Called once when a drag ends elsewhere than it started, or an arrow key moves an item. */
  onMove: (id: string, toIndex: number) => void;
  /** Told in words what happened, for a live region. */
  announce: (message: string) => void;
};

export type DragState = { id: string; target: number; offset: number } | null;

export type HandleProps = ReturnType<ReturnType<typeof useReorder>['handleProps']>;

const EDGE = 72;
const SCROLL_STEP = 14;

/**
 * Drag-and-drop for a vertical list, with Pointer Events. Only the handle starts a drag and only
 * the handle has `touch-action: none`, so touching anywhere else scrolls the page as usual. The
 * same handle moves the item with the arrow keys. Items are the direct children of the element
 * that receives `listRef`, each marked `data-reorder-id`.
 */
export function useReorder({ ids, onMove, announce }: Options) {
  const listRef = useRef<HTMLOListElement | null>(null);
  const [drag, setDrag] = useState<DragState>(null);
  const session = useRef<{
    id: string;
    pointerId: number;
    startY: number;
    startScroll: number;
    pointerY: number;
  } | null>(null);
  const latest = useRef({ ids, onMove, announce });
  useEffect(() => {
    latest.current = { ids, onMove, announce };
  });

  const measure = useCallback((): { index: number; target: number; offset: number } | null => {
    const current = session.current;
    const list = listRef.current;
    if (!current || !list) return null;
    const index = latest.current.ids.indexOf(current.id);
    const boxes = [...list.children]
      .filter((child) => child instanceof HTMLElement && child.dataset['reorderId'] !== undefined)
      .map((child) => child.getBoundingClientRect());
    if (index < 0 || boxes.length !== latest.current.ids.length) return null;
    return {
      index,
      target: dropIndex(boxes, index, current.pointerY),
      offset: current.pointerY - current.startY + (window.scrollY - current.startScroll),
    };
  }, []);

  const stop = useCallback(() => {
    session.current = null;
    setDrag(null);
  }, []);

  // While a drag lasts, keep scrolling if the pointer rests near an edge of the screen.
  const dragging = drag !== null;
  useEffect(() => {
    if (!dragging) return;
    let handle = 0;
    const loop = () => {
      const current = session.current;
      if (current) {
        if (current.pointerY < EDGE) window.scrollBy(0, -SCROLL_STEP);
        else if (current.pointerY > window.innerHeight - EDGE) window.scrollBy(0, SCROLL_STEP);
        const measured = measure();
        if (measured) setDrag({ id: current.id, target: measured.target, offset: measured.offset });
      }
      handle = requestAnimationFrame(loop);
    };
    handle = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(handle);
  }, [dragging, measure]);

  const finish = useCallback(() => {
    const current = session.current;
    const measured = measure();
    stop();
    if (!current || !measured || measured.target === measured.index) return;
    latest.current.onMove(current.id, measured.target);
    latest.current.announce(`הועבר למקום ${measured.target + 1} מתוך ${latest.current.ids.length}`);
  }, [measure, stop]);

  const handleProps = (id: string) => ({
    'data-reorder-handle': id,
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      // A mouse drags with its main button; touch and pen have no buttons to tell apart.
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (session.current) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture?.(event.pointerId);
      session.current = {
        id,
        pointerId: event.pointerId,
        startY: event.clientY,
        startScroll: window.scrollY,
        pointerY: event.clientY,
      };
      const measured = measure();
      setDrag({ id, target: measured?.target ?? 0, offset: 0 });
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const current = session.current;
      if (!current || event.pointerId !== current.pointerId) return;
      current.pointerY = event.clientY;
      const measured = measure();
      if (measured) setDrag({ id: current.id, target: measured.target, offset: measured.offset });
    },
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      if (session.current?.pointerId === event.pointerId) finish();
    },
    onPointerCancel: () => stop(),
    onLostPointerCapture: () => {
      if (session.current) stop();
    },
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if (event.key === 'Escape' && session.current) {
        stop();
        return;
      }
      if ((event.key !== 'ArrowUp' && event.key !== 'ArrowDown') || session.current) return;
      const index = latest.current.ids.indexOf(id);
      const to = event.key === 'ArrowUp' ? index - 1 : index + 1;
      if (index < 0 || to < 0 || to >= latest.current.ids.length) return;
      event.preventDefault();
      latest.current.onMove(id, to);
      latest.current.announce(`הועבר למקום ${to + 1} מתוך ${latest.current.ids.length}`);
      // Moving the item moves its element, which can drop the focus: give it back to the handle.
      requestAnimationFrame(() =>
        listRef.current
          ?.querySelector<HTMLElement>(`[data-reorder-handle="${id}"]`)
          ?.focus({ preventScroll: true }),
      );
    },
  });

  return { listRef, drag, handleProps };
}
