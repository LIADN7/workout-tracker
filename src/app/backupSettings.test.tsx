import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createTestServices } from '../test/services.ts';
import { App } from './App.tsx';

type Context = ReturnType<typeof createTestServices>;

/** A device that holds one personal program with `revisions` saved revisions, as a backup. */
async function backupWith(revisions: 1 | 3): Promise<string> {
  const { services } = createTestServices();
  await services.programs.load();
  const id = await services.programs.duplicate('ab', 'לגיבוי');
  if (revisions === 3) {
    await services.programs.rename(id, 'לגיבוי 2');
    await services.programs.setArchived(id, true);
  }
  return (await services.backup.createExport()).content;
}

async function openSettings(context: Context) {
  location.hash = '#/settings';
  const view = render(<App services={context.services} />);
  await act(() =>
    Promise.all([
      context.services.history.reload(),
      context.services.workout.load(),
      context.services.programs.load(),
    ]),
  );
  return view;
}

async function choose(view: ReturnType<typeof render>, content: string) {
  const input = view.container.querySelector<HTMLInputElement>('input[type="file"]')!;
  const file = new File([content], 'backup.json', { type: 'application/json' });
  await act(async () => {
    fireEvent.change(input, { target: { files: [file] } });
  });
}

const summary = () =>
  vi.waitFor(() => {
    const items = [...document.querySelectorAll('.backup__summary li')];
    expect(items.length).toBeGreaterThan(0);
    return items.map((item) => item.textContent);
  });

describe('restoring program revisions from the settings', () => {
  it('speaks of one revision in the singular, before and after', async () => {
    const view = await openSettings(createTestServices());
    const content = await backupWith(1);
    await choose(view, content);
    expect(await summary()).toEqual(['גרסה אחת של תוכנית חדשה: תתווסף למכשיר']);
    fireEvent.click(screen.getByRole('button', { name: 'שחזר גרסה אחת של תוכנית' }));
    expect(await screen.findByText(/שוחזרה גרסה אחת של תוכנית\./)).toBeTruthy();

    // The same file again: the revision is already here.
    await choose(view, content);
    expect(await summary()).toEqual(['גרסה אחת של תוכנית כבר נמצאת במכשיר']);
  });

  it('speaks of several revisions in the plural, and says what is already on the device', async () => {
    const context = createTestServices();
    const view = await openSettings(context);
    const content = await backupWith(3);
    await choose(view, content);
    expect(await summary()).toEqual(['3 גרסאות של תוכניות חדשות: יתווספו למכשיר']);
    fireEvent.click(screen.getByRole('button', { name: 'שחזר 3 גרסאות של תוכניות' }));
    expect(await screen.findByText(/שוחזרו 3 גרסאות של תוכניות\./)).toBeTruthy();

    await choose(view, content);
    expect(await summary()).toEqual(['3 גרסאות של תוכניות כבר נמצאות במכשיר']);
  });
});
