import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TEST_TOKEN } from '../test/fakeGitHub.ts';
import { createTestServices } from '../test/services.ts';
import { App } from './App.tsx';

type Context = ReturnType<typeof createTestServices>;

async function loaded(options: Parameters<typeof createTestServices>[0] = {}) {
  const context = createTestServices(options);
  const { history, workout, sync, programs } = context.services;
  await Promise.all([history.reload(), workout.load(), sync.load(), programs.load()]);
  return context;
}

async function connect(context: Context) {
  expect(await context.services.sync.connect(TEST_TOKEN)).toBeNull();
  await vi.waitFor(() => expect(context.services.sync.state.get().syncing).toBe(false));
  await vi.waitFor(() => expect(context.services.sync.state.get().connection).toBe('connected'));
  await context.services.programs.load();
}

function show(context: Context, hash: string) {
  location.hash = hash;
  render(<App services={context.services} />);
}

const click = async (name: string | RegExp, role: 'button' | 'link' = 'button') =>
  fireEvent.click(await screen.findByRole(role, { name }));

describe('program synchronization on screen', () => {
  it('shows where a program is stored, with proof only', async () => {
    const device = await loaded();
    const programId = await device.services.programs.duplicate('ab', 'מצב סנכרון');
    show(device, `#/programs/${programId}`);
    expect(await screen.findByText('רק במכשיר הזה')).toBeTruthy();

    await act(() => connect(device));
    expect(await screen.findByText('מסונכרנת')).toBeTruthy();
    expect(screen.queryByText('רק במכשיר הזה')).toBeNull();
  });

  it('says that a revision is waiting while connected, and says so on the home screen', async () => {
    const device = await loaded();
    await act(() => connect(device));
    // Refused once, so that it stays waiting instead of being uploaded at once.
    device.gitHub.faults.push({ method: 'PUT', fault: { status: 500 } });
    const programId = await device.services.programs.duplicate('ab', 'ממתינה');
    await vi.waitFor(() => expect(device.services.sync.state.get().problem).not.toBeNull());
    show(device, '#/');
    expect(await screen.findByText(/גרסה אחת של תוכנית ממתינה לסנכרון/)).toBeTruthy();
    expect(programId).toBeTruthy();
    // Ends the automatic retry that the refused upload scheduled.
    device.services.sync.disconnect();
  });

  describe('when another device changed the program first', () => {
    async function conflict() {
      const a = await loaded();
      const b = await loaded({ gitHub: a.gitHub });
      const programId = await a.services.programs.duplicate('ab', 'משותפת');
      await connect(a);
      await connect(b);
      await b.services.sync.sync();
      await vi.waitFor(() => expect(b.services.sync.state.get().syncing).toBe(false));
      await b.services.programs.load();
      a.services.sync.disconnect();
      b.services.sync.disconnect();

      await a.services.programs.rename(programId, 'השם שלי');
      await b.services.programs.rename(programId, 'השם של מכשיר ב');
      await connect(b);
      await connect(a);
      await a.services.sync.sync();
      await vi.waitFor(() => expect(a.services.sync.state.get().syncing).toBe(false));
      await a.services.programs.load();
      return { a, b, programId };
    }

    it('explains the conflict, keeps the local version visible and offers to keep it as a new program', async () => {
      const { a, programId } = await conflict();
      show(a, `#/programs/${programId}`);
      expect(await screen.findByRole('heading', { level: 1, name: 'השם של מכשיר ב' })).toBeTruthy();
      const alert = screen.getByText(/התנגשות עם המאגר\./).closest('[role="alert"]') as HTMLElement;
      expect(within(alert).getByText(/לא דרסו כלום/)).toBeTruthy();
      expect(screen.getAllByText('התנגשות עם המאגר').length).toBeGreaterThan(0);

      // The user's own version can be looked at without leaving.
      fireEvent.click(within(alert).getByText('הצג את הגרסה שלי'));
      expect(within(alert).getAllByText(/אימון A · פלג גוף עליון/).length).toBeGreaterThan(0);
      // Both versions are on the screen at once: no id may be used twice.
      const ids = [...document.querySelectorAll('[id]')].map((element) => element.id);
      expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);

      await click('שמור את הגרסה שלי כתוכנית חדשה');
      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByText(/שום קובץ במאגר לא ישתנה/)).toBeTruthy();
      fireEvent.click(within(dialog).getByRole('button', { name: 'שמור כתוכנית חדשה' }));

      expect(
        await screen.findByRole('heading', { level: 1, name: 'השם שלי (העתק מקומי)' }),
      ).toBeTruthy();
      expect(a.services.programs.personal(programId)!.conflict).toBeNull();
      expect(a.services.programs.state.get().personal).toHaveLength(2);
    });

    it('lists the program under what needs attention in the settings', async () => {
      const { a, programId } = await conflict();
      show(a, '#/settings');
      const section = (await screen.findByRole('heading', { name: 'דורש תשומת לב' })).closest(
        'section',
      ) as HTMLElement;
      const link = within(section).getByRole('link', { name: /התוכנית השם של מכשיר ב/ });
      expect(link.getAttribute('href')).toBe(`#/programs/${programId}`);
      expect(within(section).getByText(/לא דרסו כלום/)).toBeTruthy();
    });

    it('is cleared on the home screen once the user has decided', async () => {
      const { a, programId } = await conflict();
      show(a, '#/');
      expect(await screen.findByText('תוכנית אחת דורשת תשומת לב')).toBeTruthy();
      await act(async () => {
        await a.services.programs.keepLocalVersion(programId);
        await a.services.sync.sync();
      });
      await vi.waitFor(() => expect(screen.queryByText('תוכנית אחת דורשת תשומת לב')).toBeNull());
    });
  });
});
