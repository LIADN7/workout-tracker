import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useReorder } from './useReorder.ts';

const announced: string[] = [];

function List({ initial = ['a', 'b', 'c', 'd'] }: { initial?: string[] }) {
  const [ids, setIds] = useState(initial);
  const { listRef, drag, handleProps } = useReorder({
    ids,
    announce: (message) => announced.push(message),
    onMove: (id, to) =>
      setIds((current) => {
        const next = current.filter((item) => item !== id);
        next.splice(to, 0, id);
        return next;
      }),
  });
  return (
    <ol ref={listRef} data-testid="list">
      {ids.map((id) => (
        <li key={id} data-reorder-id={id} data-dragging={drag?.id === id ? 'true' : undefined}>
          <button type="button" aria-label={`ידית ${id}`} {...handleProps(id)} />
        </li>
      ))}
    </ol>
  );
}

const order = () =>
  [...screen.getByTestId('list').children].map(
    (item) => (item as HTMLElement).dataset['reorderId'],
  );
const handle = (id: string) => screen.getByRole('button', { name: `ידית ${id}` });
const move = (id: string, init: Partial<PointerEventInit> & { clientY: number }) =>
  fireEvent.pointerMove(handle(id), { pointerId: 1, pointerType: 'mouse', ...init });

describe('useReorder', () => {
  beforeEach(() => {
    announced.length = 0;
    // Four items of 100 px, one below the other, in whatever order they are drawn.
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      const index = this.parentElement ? [...this.parentElement.children].indexOf(this) : 0;
      return { top: index * 100, height: 100, bottom: index * 100 + 100 } as DOMRect;
    });
  });
  afterEach(() => vi.restoreAllMocks());

  it('moves an item to where the pointer is released', () => {
    render(<List />);
    fireEvent.pointerDown(handle('a'), {
      pointerId: 1,
      pointerType: 'mouse',
      button: 0,
      clientY: 50,
    });
    move('a', { clientY: 260 });
    fireEvent.pointerUp(handle('a'), { pointerId: 1, pointerType: 'mouse', clientY: 260 });
    expect(order()).toEqual(['b', 'c', 'a', 'd']);
    expect(announced).toEqual(['הועבר למקום 3 מתוך 4']);
  });

  it('moves up as well, and to the very ends', () => {
    render(<List />);
    fireEvent.pointerDown(handle('d'), { pointerId: 1, pointerType: 'touch', clientY: 350 });
    move('d', { pointerType: 'touch', clientY: -300 });
    fireEvent.pointerUp(handle('d'), { pointerId: 1, pointerType: 'touch', clientY: -300 });
    expect(order()).toEqual(['d', 'a', 'b', 'c']);
  });

  it('shows what is being dragged and changes nothing until the pointer is released', () => {
    render(<List />);
    fireEvent.pointerDown(handle('b'), {
      pointerId: 1,
      pointerType: 'mouse',
      button: 0,
      clientY: 150,
    });
    move('b', { clientY: 350 });
    expect(
      screen
        .getByTestId('list')
        .querySelector('[data-dragging="true"]')
        ?.getAttribute('data-reorder-id'),
    ).toBe('b');
    expect(order()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('leaves everything alone when the pointer is released where it started, or the drag is cancelled', () => {
    render(<List />);
    fireEvent.pointerDown(handle('b'), {
      pointerId: 1,
      pointerType: 'mouse',
      button: 0,
      clientY: 150,
    });
    move('b', { clientY: 170 });
    fireEvent.pointerUp(handle('b'), { pointerId: 1, pointerType: 'mouse', clientY: 170 });
    expect(order()).toEqual(['a', 'b', 'c', 'd']);

    fireEvent.pointerDown(handle('b'), {
      pointerId: 1,
      pointerType: 'mouse',
      button: 0,
      clientY: 150,
    });
    move('b', { clientY: 350 });
    fireEvent.pointerCancel(handle('b'), { pointerId: 1 });
    fireEvent.pointerUp(handle('b'), { pointerId: 1, pointerType: 'mouse', clientY: 350 });
    expect(order()).toEqual(['a', 'b', 'c', 'd']);

    fireEvent.pointerDown(handle('b'), {
      pointerId: 1,
      pointerType: 'mouse',
      button: 0,
      clientY: 150,
    });
    move('b', { clientY: 350 });
    fireEvent.keyDown(handle('b'), { key: 'Escape' });
    fireEvent.pointerUp(handle('b'), { pointerId: 1, pointerType: 'mouse', clientY: 350 });
    expect(order()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('does not start a drag with the secondary mouse button', () => {
    render(<List />);
    fireEvent.pointerDown(handle('a'), {
      pointerId: 1,
      pointerType: 'mouse',
      button: 2,
      clientY: 50,
    });
    move('a', { clientY: 350 });
    fireEvent.pointerUp(handle('a'), { pointerId: 1, pointerType: 'mouse', clientY: 350 });
    expect(order()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('ignores the movements of another pointer during a drag', () => {
    render(<List />);
    fireEvent.pointerDown(handle('a'), { pointerId: 1, pointerType: 'touch', clientY: 50 });
    move('a', { pointerId: 1, pointerType: 'touch', clientY: 60 });
    // A second finger travels far and lifts: neither may count as the drag's position.
    move('a', { pointerId: 2, pointerType: 'touch', clientY: 350 });
    fireEvent.pointerUp(handle('a'), { pointerId: 2, pointerType: 'touch', clientY: 350 });
    expect(handle('a').closest('li')?.dataset['dragging']).toBe('true');
    fireEvent.pointerUp(handle('a'), { pointerId: 1, pointerType: 'touch', clientY: 60 });
    expect(order()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('moves with the arrow keys as well, and stops at the ends', () => {
    render(<List />);
    fireEvent.keyDown(handle('b'), { key: 'ArrowDown' });
    expect(order()).toEqual(['a', 'c', 'b', 'd']);
    fireEvent.keyDown(handle('a'), { key: 'ArrowUp' });
    expect(order()).toEqual(['a', 'c', 'b', 'd']);
    fireEvent.keyDown(handle('d'), { key: 'ArrowDown' });
    expect(order()).toEqual(['a', 'c', 'b', 'd']);
    expect(announced).toEqual(['הועבר למקום 3 מתוך 4']);
  });

  it('gives the focus back to the handle after an arrow key moved the item', async () => {
    render(<List />);
    handle('b').focus();
    fireEvent.keyDown(handle('b'), { key: 'ArrowDown' });
    // Browsers drop the focus when a moved element is re-inserted: simulate that.
    handle('b').blur();
    expect(document.activeElement).toBe(document.body);
    await vi.waitFor(() => expect(document.activeElement).toBe(handle('b')));
  });

  it('scrolls the page while the pointer rests near the top or bottom edge of the screen', async () => {
    const scrollBy = vi.spyOn(window, 'scrollBy').mockImplementation(() => undefined);
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(600);
    render(<List />);
    fireEvent.pointerDown(handle('a'), { pointerId: 1, pointerType: 'touch', clientY: 50 });
    move('a', { pointerType: 'touch', clientY: 580 });
    await vi.waitFor(() => expect(scrollBy).toHaveBeenCalled());
    expect(scrollBy).toHaveBeenCalledWith(0, expect.any(Number));
    expect(scrollBy.mock.calls.every(([, y]) => y > 0)).toBe(true);
    fireEvent.pointerCancel(handle('a'), { pointerId: 1 });
  });
});
