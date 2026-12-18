import { describe, expect, it } from 'vitest';
import { builtInPrograms, exerciseCatalog } from '../content/library.ts';
import { abTemplate } from '../test/programs.ts';
import {
  addDay,
  addExercise,
  DROP_SET_NOTE,
  groupWithNext,
  MAX_DAYS,
  MAX_GROUPS,
  moveExerciseInGroup,
  moveGroup,
  NEW_DAY_TITLE,
  programProblems,
  removeDay,
  removeExercise,
  replaceExercise,
  setDayDetails,
  setDropSet,
  setExerciseOptional,
  setPerSide,
  setProgramName,
  setSetCounts,
  setTarget,
  ungroup,
  type IdFactory,
} from './programEditing.ts';
import { createProgram, type ExerciseGroup, type WorkoutProgram } from './program.ts';

const catalog = exerciseCatalog;
const exercise = (id: string) => {
  const found = catalog.get(id);
  if (!found) throw new Error(id);
  return found;
};

/** Predictable ids: `s-00000001`, `g-00000002`, … */
function sequence(): IdFactory {
  let counter = 0;
  return (kind) => `${kind}-${String((counter += 1)).padStart(8, '0')}`;
}

const program = (): WorkoutProgram => structuredClone(abTemplate);
const dayA = (value: WorkoutProgram) => value.days.find((day) => day.id === 'a')!;
const groupOf = (value: WorkoutProgram, dayId: string, groupId: string): ExerciseGroup =>
  value.days.find((day) => day.id === dayId)!.groups.find((group) => group.id === groupId)!;
const order = (value: WorkoutProgram, dayId = 'a') =>
  value.days
    .find((day) => day.id === dayId)!
    .groups.map((group) => group.exercises.map((item) => item.exerciseId).join('+'));

describe('program editing', () => {
  it('never changes the program it is given', () => {
    const original = program();
    const snapshot = structuredClone(original);
    const ids = sequence();
    let edited = addDay(original, ids);
    edited = addExercise(edited, 'a', exercise('push-up'), ids);
    edited = replaceExercise(edited, 'a', 'machine-chest-press', exercise('push-up'), ids);
    edited = moveGroup(edited, 'a', 'a1', 3);
    edited = groupWithNext(edited, 'a', 'a4');
    edited = removeExercise(edited, 'a', 'seated-cable-row');
    edited = setSetCounts(edited, 'a', 'dumbbell-lateral-raise', { required: 5, optional: 1 });
    expect(edited).not.toEqual(original);
    expect(original).toEqual(snapshot);
  });

  it('returns the very same program when nothing can be done', () => {
    const value = program();
    expect(removeExercise(value, 'a', 'nothing')).toBe(value);
    expect(removeExercise(value, 'zzz', 'machine-chest-press')).toBe(value);
    expect(moveGroup(value, 'a', 'a1', 0)).toBe(value);
    expect(moveGroup(value, 'a', 'unknown', 2)).toBe(value);
    expect(groupWithNext(value, 'a', 'a5')).toBe(value);
    expect(ungroup(value, 'a', 'a1')).toBe(value);
    expect(
      replaceExercise(value, 'a', 'machine-chest-press', exercise('machine-chest-press')),
    ).toBe(value);
    expect(setProgramName(value, '  ')).toBe(value);
    expect(setExerciseOptional(value, 'a', 'machine-chest-press', false)).toBe(value);
  });

  describe('days', () => {
    it('adds a day with the next letter, a title and no exercises yet', () => {
      const added = addDay(program(), sequence());
      const day = added.days.at(-1)!;
      expect(added.days.map((item) => item.label)).toEqual(['A', 'B', 'C']);
      expect(day).toMatchObject({ id: 'd-00000001', title: NEW_DAY_TITLE, groups: [] });
    });

    it('keeps the letters in order when a day is removed, and keeps the last day', () => {
      const ids = sequence();
      const three = addDay(program(), ids);
      const withoutFirst = removeDay(three, 'a');
      expect(withoutFirst.days.map((day) => [day.id, day.label])).toEqual([
        ['b', 'A'],
        ['d-00000001', 'B'],
      ]);
      const single = removeDay(removeDay(withoutFirst, 'b'), 'd-00000001');
      expect(single.days).toHaveLength(1);
    });

    it('stops at the largest number of days', () => {
      let value = program();
      const ids = sequence();
      for (let index = 0; index < 30; index += 1) value = addDay(value, ids);
      expect(value.days).toHaveLength(MAX_DAYS);
    });

    it('renames a day, trims the title and never leaves it empty', () => {
      const renamed = setDayDetails(program(), 'a', { title: '  חזה וכתפיים  ', focus: 'דחיפה' });
      expect(dayA(renamed)).toMatchObject({ title: 'חזה וכתפיים', focus: 'דחיפה', label: 'A' });
      const same = program();
      expect(setDayDetails(same, 'a', { title: '   ' })).toBe(same);
    });

    it('renames the program in both languages and refuses an empty name', () => {
      const renamed = setProgramName(program(), ' התוכנית שלי ');
      expect(renamed.name).toEqual({ he: 'התוכנית שלי', en: 'התוכנית שלי' });
    });
  });

  describe('adding and removing exercises', () => {
    it('adds a single exercise with three sets of 8–12, or a 45 second hold', () => {
      const ids = sequence();
      const added = addExercise(program(), 'a', exercise('push-up'), ids);
      const group = dayA(added).groups.at(-1)!;
      expect(group).toMatchObject({ id: 'g-00000001', kind: 'single', rest: null });
      const planned = group.exercises[0]!;
      expect(planned.slotId).toBe('s-00000002');
      expect(planned.sets.map((set) => set.target)).toEqual(
        Array(3).fill({ kind: 'reps', min: 8, max: 12 }),
      );
      const held = addExercise(added, 'a', exercise('side-plank'), ids);
      expect(dayA(held).groups.at(-1)!.exercises[0]!.sets[0]!.target).toEqual({
        kind: 'duration',
        seconds: 45,
      });
    });

    it('gives every repeated instance of an exercise its own slot', () => {
      const ids = sequence();
      let value = program();
      for (let count = 0; count < 3; count += 1) {
        value = addExercise(value, 'a', exercise('machine-chest-press'), ids);
      }
      const slots = dayA(value)
        .groups.flatMap((group) => group.exercises)
        .filter((item) => item.exerciseId === 'machine-chest-press')
        .map((item) => item.slotId);
      expect(slots).toHaveLength(4);
      expect(new Set(slots).size).toBe(4);
    });

    it('survives an id that is already taken', () => {
      const ids: IdFactory = (() => {
        const queue = ['s-00000001', 'g-00000001', 's-00000001', 's-00000002'];
        return () => queue.shift() ?? 'x-0';
      })();
      const base = addExercise(program(), 'a', exercise('push-up'), () => 's-00000001');
      const again = addExercise(base, 'a', exercise('push-up'), ids);
      const slots = dayA(again).groups.flatMap((group) =>
        group.exercises.map((item) => item.slotId),
      );
      expect(new Set(slots).size).toBe(slots.length);
    });

    it('removes a single exercise together with its group', () => {
      const removed = removeExercise(program(), 'a', 'pull-up-or-lat-pulldown');
      expect(order(removed)).not.toContain('pull-up-or-lat-pulldown');
      expect(dayA(removed).groups).toHaveLength(4);
    });

    it('turns a superset that loses one exercise into a single exercise', () => {
      const removed = removeExercise(program(), 'a', 'seated-cable-row');
      const group = groupOf(removed, 'a', 'a3');
      expect(group).toMatchObject({ kind: 'single', rest: null });
      expect(group.exercises.map((item) => item.exerciseId)).toEqual(['dumbbell-shoulder-press']);
    });

    it('keeps a larger superset a superset when one exercise goes', () => {
      const value = program();
      const group = groupOf(value, 'a', 'a3');
      group.exercises.push({
        ...structuredClone(groupOf(value, 'a', 'a4').exercises[0]!),
        slotId: 'third',
      });
      const removed = removeExercise(value, 'a', 'seated-cable-row');
      expect(groupOf(removed, 'a', 'a3')).toMatchObject({ kind: 'superset' });
      expect(groupOf(removed, 'a', 'a3').exercises).toHaveLength(2);
    });
  });

  describe('replacing an exercise', () => {
    it('gives the replacement a new slot and keeps the sets and the optional flags', () => {
      const original = program();
      const before = groupOf(original, 'a', 'a1').exercises[0]!;
      expect(before.sets.map((set) => set.optional)).toEqual([false, false, false, true]);
      const replaced = replaceExercise(
        original,
        'a',
        'machine-chest-press',
        exercise('dumbbell-bench-press'),
        sequence(),
      );
      const after = groupOf(replaced, 'a', 'a1').exercises[0]!;
      expect(after.exerciseId).toBe('dumbbell-bench-press');
      expect(after.slotId).toBe('s-00000001');
      expect(after.slotId).not.toBe(before.slotId);
      expect(after.sets).toEqual(before.sets);
      expect(order(replaced)[0]).toBe('dumbbell-bench-press');
    });

    it('keeps a repetition target for another repetition exercise and drops notes and sides', () => {
      const value = program();
      const planned = groupOf(value, 'b', 'b1').exercises[0]!;
      planned.notes = ['הערה של התרגיל הקודם'];
      planned.perSide = 'leg';
      const replaced = replaceExercise(value, 'b', 'dumbbell-squat', exercise('barbell-squat'));
      const after = groupOf(replaced, 'b', 'b1').exercises[0]!;
      expect(after.notes).toEqual([]);
      expect(after.perSide).toBe('none');
      expect(after.sets[0]!.target).toEqual({ kind: 'reps', min: 10, max: 12 });
    });

    it('respects the difference between repetitions and held time, both ways', () => {
      const toHold = replaceExercise(program(), 'a', 'machine-chest-press', exercise('side-plank'));
      const hold = groupOf(toHold, 'a', 'a1').exercises[0]!;
      expect(hold.sets.map((set) => set.target)).toEqual(
        Array(4).fill({ kind: 'duration', seconds: 45 }),
      );
      expect(hold.sets.map((set) => set.optional)).toEqual([false, false, false, true]);

      const back = replaceExercise(program(), 'b', 'forearm-plank', exercise('push-up'));
      const reps = groupOf(back, 'b', 'b6').exercises[0]!;
      expect(reps.sets.every((set) => set.target.kind === 'reps')).toBe(true);
      expect(reps.optional).toBe(true);
      expect(() => createProgram(back, catalog)).not.toThrow();
    });

    it('can replace one exercise of a superset without touching the other', () => {
      const replaced = replaceExercise(
        program(),
        'a',
        'seated-cable-row',
        exercise('t-bar-row'),
        sequence(),
      );
      const group = groupOf(replaced, 'a', 'a3');
      expect(group.kind).toBe('superset');
      expect(group.exercises.map((item) => item.exerciseId)).toEqual([
        'dumbbell-shoulder-press',
        't-bar-row',
      ]);
      expect(group.exercises[0]!.slotId).toBe('dumbbell-shoulder-press');
    });

    it('keeps a drop set only while the new exercise is counted in repetitions', () => {
      const value = program();
      const dropped = setDropSet(value, 'a', 'cable-rope-triceps-pushdown', true, catalog);
      const slot = groupOf(dropped, 'a', 'a5');
      expect(slot.kind).toBe('superset'); // not a single exercise: nothing happens
      expect(dropped).toBe(value);

      const single = setDropSet(program(), 'a', 'machine-chest-press', true, catalog);
      const toReps = replaceExercise(single, 'a', 'machine-chest-press', exercise('push-up'));
      expect(groupOf(toReps, 'a', 'a1')).toMatchObject({ kind: 'drop-set' });
      expect(groupOf(toReps, 'a', 'a1').exercises[0]!.sets.filter((set) => set.drop)).toHaveLength(
        1,
      );

      const toHold = replaceExercise(single, 'a', 'machine-chest-press', exercise('side-plank'));
      expect(groupOf(toHold, 'a', 'a1').kind).toBe('single');
      expect(groupOf(toHold, 'a', 'a1').exercises[0]!.sets.some((set) => set.drop)).toBe(false);
    });
  });

  describe('order', () => {
    it('moves a single exercise and a whole superset', () => {
      const moved = moveGroup(program(), 'a', 'a1', 2);
      expect(order(moved)).toEqual([
        'pull-up-or-lat-pulldown',
        'dumbbell-shoulder-press+seated-cable-row',
        'machine-chest-press',
        'dumbbell-lateral-raise',
        'cable-rope-triceps-pushdown+dumbbell-hammer-curl',
      ]);
      const superset = moveGroup(program(), 'a', 'a3', 0);
      expect(order(superset)[0]).toBe('dumbbell-shoulder-press+seated-cable-row');
      expect(groupOf(superset, 'a', 'a3').exercises).toHaveLength(2);
    });

    it('limits a move to the ends of the list', () => {
      expect(order(moveGroup(program(), 'a', 'a1', 99)).at(-1)).toBe('machine-chest-press');
      expect(order(moveGroup(program(), 'a', 'a5', -4))[0]).toContain(
        'cable-rope-triceps-pushdown',
      );
    });

    it('moves an exercise within its superset only', () => {
      const moved = moveExerciseInGroup(program(), 'a', 'a3', 'seated-cable-row', 0);
      expect(groupOf(moved, 'a', 'a3').exercises.map((item) => item.exerciseId)).toEqual([
        'seated-cable-row',
        'dumbbell-shoulder-press',
      ]);
      expect(order(moved)).toHaveLength(5);
      expect(moveExerciseInGroup(program(), 'a', 'a3', 'unknown', 0)).toEqual(program());
    });
  });

  describe('supersets', () => {
    it('joins two adjacent single exercises, whatever muscles they train', () => {
      const joined = groupWithNext(program(), 'a', 'a1');
      // Chest and back: no anatomical restriction.
      expect(order(joined)[0]).toBe('machine-chest-press+pull-up-or-lat-pulldown');
      expect(groupOf(joined, 'a', 'a1')).toMatchObject({
        kind: 'superset',
        rest: { minSeconds: 60, maxSeconds: 90 },
      });
      expect(dayA(joined).groups).toHaveLength(4);
      expect(() => createProgram(joined, catalog)).not.toThrow();
    });

    it('joins two exercises of the same muscle group as well', () => {
      const ids = sequence();
      let value = addExercise(program(), 'a', exercise('dumbbell-fly'), ids);
      value = addExercise(value, 'a', exercise('cable-crossover'), ids);
      const last = dayA(value).groups.at(-2)!;
      const joined = groupWithNext(value, 'a', last.id);
      expect(order(joined).at(-1)).toBe('dumbbell-fly+cable-crossover');
    });

    it('does not nest an existing superset into another group', () => {
      const value = program();
      expect(groupWithNext(value, 'a', 'a2')).toBe(value); // the next group is a superset
    });

    it('refuses to join with a superset or a drop set, and at the end of the day', () => {
      const withDrop = setDropSet(program(), 'a', 'dumbbell-lateral-raise', true, catalog);
      expect(groupOf(withDrop, 'a', 'a4').kind).toBe('drop-set');
      expect(groupWithNext(withDrop, 'a', 'a4')).toBe(withDrop);
      expect(groupWithNext(withDrop, 'a', 'a2')).toBe(withDrop); // next is a superset
      expect(groupWithNext(withDrop, 'a', 'a5')).toBe(withDrop); // nothing after it
      const beforeDrop = groupWithNext(withDrop, 'a', 'a3');
      expect(beforeDrop).toBe(withDrop); // a3 is a superset itself
    });

    it('splits a superset into single exercises in the same place and order', () => {
      const split = ungroup(program(), 'a', 'a3', sequence());
      expect(order(split)).toEqual([
        'machine-chest-press',
        'pull-up-or-lat-pulldown',
        'dumbbell-shoulder-press',
        'seated-cable-row',
        'dumbbell-lateral-raise',
        'cable-rope-triceps-pushdown+dumbbell-hammer-curl',
      ]);
      expect(groupOf(split, 'a', 'a3').exercises[0]!.exerciseId).toBe('dumbbell-shoulder-press');
      expect(
        dayA(split).groups.every((group) => group.kind !== 'single' || group.rest === null),
      ).toBe(true);
    });

    it('keeps every exercise of a larger superset when it is split or reordered', () => {
      const value = program();
      const third = structuredClone(groupOf(value, 'a', 'a4').exercises[0]!);
      third.slotId = 'extra';
      groupOf(value, 'a', 'a3').exercises.push(third);
      expect(() => createProgram(value, catalog)).not.toThrow();
      const split = ungroup(value, 'a', 'a3', sequence());
      expect(dayA(split).groups.flatMap((group) => group.exercises)).toHaveLength(
        dayA(value).groups.flatMap((group) => group.exercises).length,
      );
      const reordered = moveExerciseInGroup(value, 'a', 'a3', 'extra', 0);
      expect(groupOf(reordered, 'a', 'a3').exercises).toHaveLength(3);
    });
  });

  describe('prescriptions', () => {
    it('changes the number of required and optional sets, keeping set ids by position', () => {
      const changed = setSetCounts(program(), 'a', 'machine-chest-press', {
        required: 4,
        optional: 2,
      });
      const sets = groupOf(changed, 'a', 'a1').exercises[0]!.sets;
      expect(sets.map((set) => [set.id, set.optional])).toEqual([
        ['set-1', false],
        ['set-2', false],
        ['set-3', false],
        ['set-4', false],
        ['set-5', true],
        ['set-6', true],
      ]);
      expect(sets.every((set) => set.target.kind === 'reps')).toBe(true);
    });

    it('refuses impossible counts', () => {
      const value = program();
      expect(setSetCounts(value, 'a', 'machine-chest-press', { required: 0, optional: 0 })).toBe(
        value,
      );
      expect(setSetCounts(value, 'a', 'machine-chest-press', { required: 15, optional: 6 })).toBe(
        value,
      );
      expect(setSetCounts(value, 'a', 'machine-chest-press', { required: 3, optional: 1 })).toBe(
        value,
      );
    });

    it('sets one target for all sets, if it fits the exercise', () => {
      const changed = setTarget(
        program(),
        'a',
        'machine-chest-press',
        { kind: 'reps', min: 5, max: 8 },
        catalog,
      );
      expect(groupOf(changed, 'a', 'a1').exercises[0]!.sets.map((set) => set.target)).toEqual(
        Array(4).fill({ kind: 'reps', min: 5, max: 8 }),
      );
      const quality = setTarget(
        program(),
        'a',
        'machine-chest-press',
        { kind: 'quality-reps' },
        catalog,
      );
      expect(groupOf(quality, 'a', 'a1').exercises[0]!.sets[0]!.target.kind).toBe('quality-reps');
    });

    it('refuses a target of the wrong kind or an impossible range', () => {
      const value = program();
      const set = (slot: string, target: Parameters<typeof setTarget>[3], day = 'a') =>
        setTarget(value, day, slot, target, catalog);
      expect(set('machine-chest-press', { kind: 'duration', seconds: 30 })).toBe(value);
      expect(set('forearm-plank', { kind: 'reps', min: 8, max: 12 }, 'b')).toBe(value);
      expect(set('machine-chest-press', { kind: 'reps', min: 12, max: 8 })).toBe(value);
      expect(set('machine-chest-press', { kind: 'reps', min: 0, max: 8 })).toBe(value);
      expect(set('forearm-plank', { kind: 'duration', seconds: 0 }, 'b')).toBe(value);
      expect(set('forearm-plank', { kind: 'duration', seconds: 60 }, 'b')).not.toBe(value);
    });

    it('marks an exercise as optional and sets the side of a one-sided exercise', () => {
      const optional = setExerciseOptional(program(), 'a', 'machine-chest-press', true);
      expect(groupOf(optional, 'a', 'a1').exercises[0]!.optional).toBe(true);
      const sided = setPerSide(program(), 'b', 'dumbbell-squat', 'leg');
      expect(groupOf(sided, 'b', 'b1').exercises[0]!.perSide).toBe('leg');
    });

    it('configures a drop set on the last required set, with its note, and takes it back', () => {
      const on = setDropSet(program(), 'a', 'machine-chest-press', true, catalog);
      const group = groupOf(on, 'a', 'a1');
      expect(group.kind).toBe('drop-set');
      expect(group.exercises[0]!.sets.map((set) => set.drop)).toEqual([false, false, true, false]);
      expect(group.exercises[0]!.notes).toEqual([DROP_SET_NOTE]);
      expect(() => createProgram(on, catalog)).not.toThrow();

      const more = setSetCounts(on, 'a', 'machine-chest-press', { required: 4, optional: 1 });
      expect(groupOf(more, 'a', 'a1').exercises[0]!.sets.map((set) => set.drop)).toEqual([
        false,
        false,
        false,
        true,
        false,
      ]);

      const off = setDropSet(on, 'a', 'machine-chest-press', false, catalog);
      expect(groupOf(off, 'a', 'a1').kind).toBe('single');
      expect(groupOf(off, 'a', 'a1').exercises[0]!.sets.some((set) => set.drop)).toBe(false);
      expect(groupOf(off, 'a', 'a1').exercises[0]!.notes).toEqual([]);
    });

    it('keeps a drop set separate from supersets and from held exercises', () => {
      const value = program();
      expect(setDropSet(value, 'a', 'seated-cable-row', true, catalog)).toBe(value);
      expect(setDropSet(value, 'b', 'forearm-plank', true, catalog)).toBe(value);
      const drop = setDropSet(value, 'a', 'machine-chest-press', true, catalog);
      expect(groupWithNext(drop, 'a', 'a1')).toBe(drop);
    });
  });

  describe('what can be saved', () => {
    it('accepts every built-in template as it is', () => {
      for (const template of builtInPrograms) {
        expect(programProblems(structuredClone(template), catalog)).toEqual([]);
      }
    });

    it('does not accept a day without exercises, and says which', () => {
      const value = addDay(program(), sequence());
      expect(programProblems(value, catalog)).toEqual([{ kind: 'empty-day', dayId: 'd-00000001' }]);
      const filled = addExercise(value, 'd-00000001', exercise('push-up'), sequence());
      expect(programProblems(filled, catalog)).toEqual([]);
    });

    it('stops adding at the number of groups a workout can hold', () => {
      const ids = sequence();
      let value = program();
      const dayId = dayA(value).id;
      while (dayA(value).groups.length < MAX_GROUPS) {
        value = addExercise(value, dayId, exercise('push-up'), ids);
      }
      expect(programProblems(value, catalog)).toEqual([]);
      expect(addExercise(value, dayId, exercise('push-up'), ids)).toEqual(value);
    });

    it('does not take apart a superset when its parts would not fit', () => {
      const ids = sequence();
      let value = program();
      const dayId = dayA(value).id;
      value = groupWithNext(value, dayId, dayA(value).groups[0]!.id);
      while (dayA(value).groups.length < MAX_GROUPS) {
        value = addExercise(value, dayId, exercise('push-up'), ids);
      }
      const superset = dayA(value).groups.find((group) => group.kind === 'superset')!;
      expect(ungroup(value, dayId, superset.id, ids)).toEqual(value);
    });

    it('names the day that has more groups than a workout can hold', () => {
      const value = program();
      const day = dayA(value);
      const template = day.groups[0]!;
      while (day.groups.length <= MAX_GROUPS) {
        day.groups.push({ ...structuredClone(template), id: `extra-${day.groups.length}` });
      }
      expect(programProblems(value, catalog)).toEqual([{ kind: 'too-many-groups', dayId: day.id }]);
    });

    it('reports content that the decoder rejects', () => {
      const value = program();
      value.days[0]!.title = 'x'.repeat(101);
      const [problem] = programProblems(value, catalog);
      expect(problem?.kind).toBe('invalid');
    });
  });
});
