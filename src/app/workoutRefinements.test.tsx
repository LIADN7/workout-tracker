import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { exerciseCatalog } from '../content/library.ts';
import { ExerciseCard } from '../features/workout/ExerciseCard.tsx';
import { ServicesContext } from '../features/shared/services.ts';
import { formatMuscles } from '../features/shared/labels.ts';
import { buildDraft } from '../test/workouts.ts';
import { groupWithNext, setSetCounts } from '../domain/programEditing.ts';
import { createTestServices } from '../test/services.ts';
import { App } from './App.tsx';

afterEach(cleanup);

async function openWorkout() {
  location.hash = '#/';
  const context = createTestServices();
  render(<App services={context.services} />);
  await act(() =>
    Promise.all([
      context.services.history.reload(),
      context.services.workout.load(),
      context.services.sync.load(),
      context.services.timer.load(),
    ]),
  );
  fireEvent.click(await screen.findByRole('link', { name: /אימון A/ }));
  fireEvent.click(await screen.findByRole('button', { name: 'התחל אימון' }));
  await screen.findByRole('button', { name: 'סיום אימון' });
  return context;
}

const card = (name: string) => {
  const element = screen.getByRole('heading', { level: 3, name }).closest('article');
  if (!element) throw new Error(`No card for ${name}`);
  return within(element);
};

describe('muscle information in the active workout', () => {
  it('is collapsed by default and lists primary and secondary muscles when opened', async () => {
    await openWorkout();
    const fly = card('פרפר לחזה במכונה');
    const toggle = fly.getByRole('button', { name: 'שרירים פעילים' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(fly.queryByText('שרירים עיקריים:')).toBeNull();

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    // Pec deck fly: the chest works, the front of the shoulder helps.
    expect(fly.getByText('שרירים עיקריים:').parentElement?.textContent).toContain('חזה');
    expect(fly.getByText('שרירים משניים:').parentElement?.textContent).toContain('כתף קדמית');
  });

  it('opens one panel at a time and closes it again', async () => {
    await openWorkout();
    const fly = card('פרפר לחזה במכונה');
    fireEvent.click(fly.getByRole('button', { name: 'איך מבצעים' }));
    fireEvent.click(fly.getByRole('button', { name: 'שרירים פעילים' }));
    expect(fly.getByRole('button', { name: 'איך מבצעים' }).getAttribute('aria-expanded')).toBe(
      'false',
    );
    expect(fly.getByText('שרירים עיקריים:')).toBeTruthy();
    fireEvent.click(fly.getByRole('button', { name: 'שרירים פעילים' }));
    expect(fly.queryByText('שרירים עיקריים:')).toBeNull();
  });

  it('is offered for every exercise of the catalog, with its own muscles', () => {
    const { services } = createTestServices();
    const template = buildDraft().groups[0]!.exercises[0]!;
    for (const definition of exerciseCatalog.values()) {
      render(
        <ServicesContext.Provider value={services}>
          <ExerciseCard exercise={{ ...template, exerciseId: definition.id }} notes={[]} />
        </ServicesContext.Provider>,
      );
      fireEvent.click(screen.getByRole('button', { name: 'שרירים פעילים' }));
      const primary = screen.getByText('שרירים עיקריים:').parentElement?.textContent ?? '';
      expect(primary, definition.id).toBe(
        `שרירים עיקריים: ${formatMuscles(definition.muscles.primary)}`,
      );
      if (definition.muscles.secondary.length > 0) {
        const secondary = screen.getByText('שרירים משניים:').parentElement?.textContent ?? '';
        expect(secondary, definition.id).toBe(
          `שרירים משניים: ${formatMuscles(definition.muscles.secondary)}`,
        );
      }
      cleanup();
    }
  });

  it('lists the quadriceps among the secondary muscles of the deadlift', () => {
    expect(exerciseCatalog.get('barbell-deadlift')?.muscles.secondary).toContain('quads');
  });
});

describe('rest timer in its collapsed bar', () => {
  it('resets to the chosen duration without opening the options', async () => {
    const { services, clock } = await openWorkout();
    fireEvent.click(screen.getByRole('button', { name: 'אפשרויות טיימר' }));
    fireEvent.click(screen.getByRole('button', { name: 'התחל מנוחה של 2:00' }));
    fireEvent.click(screen.getByRole('button', { name: 'אפשרויות טיימר' }));
    expect(
      screen.getByRole('button', { name: 'אפשרויות טיימר' }).getAttribute('aria-expanded'),
    ).toBe('false');
    clock.now += 45_000;
    act(() => services.timer.tick());
    expect(screen.getByRole('timer').textContent).toBe('1:15');
    expect(screen.getByRole('button', { name: 'השהה טיימר' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'אפס טיימר' }));

    // The same semantics as the reset in the options: stopped, at the selected duration.
    expect(screen.getByRole('timer').textContent).toBe('2:00');
    expect(screen.getByRole('button', { name: 'התחל טיימר' })).toBeTruthy();
    expect(services.timer.state.get().timer.restSeconds).toBe(120);
    // The other controls of the bar are still there.
    for (const name of ['הפחת 15 שניות', 'הוסף 15 שניות', 'התחל טיימר', 'אפשרויות טיימר']) {
      expect(screen.getByRole('button', { name })).toBeTruthy();
    }
  });

  it('stops a paused timer as well, and keeps mute as it was', async () => {
    const { services, clock } = await openWorkout();
    fireEvent.click(screen.getByRole('button', { name: 'אפשרויות טיימר' }));
    fireEvent.click(screen.getByRole('button', { name: 'השתק' }));
    fireEvent.click(screen.getByRole('button', { name: 'אפשרויות טיימר' }));
    fireEvent.click(screen.getByRole('button', { name: 'התחל טיימר' }));
    clock.now += 10_000;
    act(() => services.timer.tick());
    fireEvent.click(screen.getByRole('button', { name: 'השהה טיימר' }));
    expect(services.timer.state.get().timer.status).toBe('paused');

    fireEvent.click(screen.getByRole('button', { name: 'אפס טיימר' }));
    expect(services.timer.state.get().timer.status).toBe('idle');
    expect(services.timer.state.get().muted).toBe(true);
  });
});

describe('a superset of three exercises in the active workout', () => {
  it('shows three cards, each with its own muscles, and independent set counts', async () => {
    location.hash = '#/';
    const context = createTestServices();
    const { programs, workout, history, sync, timer } = context.services;
    await programs.load();
    // AB day A: the single pull-up exercise joined with the superset after it makes three.
    const programId = await programs.duplicate('ab', 'סופר־סט משולש');
    const head = programs.personal(programId)!.head;
    const joined = groupWithNext(head.program, 'a', 'a2');
    const fewerSets = setSetCounts(joined, 'a', 'seated-cable-row', { required: 2, optional: 0 });
    await programs.save(programId, fewerSets, head.revisionId);
    await programs.activate(programId);

    render(<App services={context.services} />);
    await act(() =>
      Promise.all([history.reload(), workout.load(), sync.load(), timer.load(), programs.load()]),
    );
    fireEvent.click(await screen.findByRole('link', { name: /אימון A/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'התחל אימון' }));
    await screen.findByRole('button', { name: 'סיום אימון' });

    const group = screen.getByText('שלושת התרגילים ברצף, ואז מנוחה של', { exact: false });
    const section = group.closest('section')!;
    const names = within(section)
      .getAllByRole('heading', { level: 3 })
      .map((heading) => heading.textContent);
    expect(names).toEqual(['מתח / פולי עליון', 'לחיצת כתפיים עם משקולות', 'חתירה בישיבה']);

    // Different numbers of sets in one group are fine, and every card has its muscles.
    const setCounts = names.map(
      (name) => card(name!).getAllByRole('button', { name: /^סט \d/ }).length,
    );
    expect(setCounts).toEqual([4, 3, 2]);
    for (const name of names) {
      const own = card(name!);
      fireEvent.click(own.getByRole('button', { name: 'שרירים פעילים' }));
      expect(own.getByText('שרירים עיקריים:')).toBeTruthy();
    }
  });
});
