import type { PerSide, SetTarget } from './common.ts';
import { DecodeError } from './decode.ts';
import { isTargetCompatible, type Exercise, type ExerciseCatalog } from './exercise.ts';
import { createShortId } from './identity.ts';
import {
  createProgram,
  MAX_GROUP_EXERCISES,
  type ExerciseGroup,
  type PlannedExercise,
  type SetPrescription,
  type WorkoutDay,
  type WorkoutProgram,
} from './program.ts';

// Pure editing rules of a personal program. Every function returns a new program and never
// mutates its input. An operation that cannot be applied (an unknown id, a move past the end, a
// target that does not fit the exercise) returns the program it was given, so callers can compare
// by identity to see whether anything changed. The decoder keeps the invariants; the functions
// here keep a program valid while it is edited, except that a day may be empty until it is saved.

export const MAX_DAYS = 12;
export const MAX_SETS = 20;
/** A workout stores at most this many groups, so a day with more could be saved but not started. */
export const MAX_GROUPS = 50;
export const NEW_DAY_TITLE = 'יום חדש';
/** The note of a drop set in the original program; it is added and removed with the setting. */
export const DROP_SET_NOTE = 'בסט האחרון הפחת משקל מיד והמשך בשליטה.';
/** Rest recommended after a new superset, the same as in the original program. */
export const SUPERSET_REST = { minSeconds: 60, maxSeconds: 90 } as const;

export type IdKind = 'd' | 'g' | 's';
export type IdFactory = (kind: IdKind) => string;
export const randomIds: IdFactory = (kind) => createShortId(kind);

const DAY_LABELS = 'ABCDEFGHIJKL';

function unique(kind: IdKind, taken: ReadonlySet<string>, ids: IdFactory): string {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const id = ids(kind);
    if (!taken.has(id)) return id;
  }
  throw new Error('Could not generate a unique identifier.');
}

const slotsOf = (day: WorkoutDay): string[] =>
  day.groups.flatMap((group) => group.exercises.map((exercise) => exercise.slotId));

/** Letters follow the order of the days, so removing a day does not leave a gap. */
const relabel = (days: WorkoutDay[]): WorkoutDay[] =>
  days.map((day, index) => ({ ...day, label: DAY_LABELS[index] ?? String(index + 1) }));

function updateDay(
  program: WorkoutProgram,
  dayId: string,
  update: (day: WorkoutDay) => WorkoutDay,
): WorkoutProgram {
  const day = program.days.find((candidate) => candidate.id === dayId);
  if (!day) return program;
  const changed = update(day);
  if (changed === day) return program;
  return { ...program, days: program.days.map((item) => (item === day ? changed : item)) };
}

function updateGroups(
  program: WorkoutProgram,
  dayId: string,
  update: (groups: ExerciseGroup[], day: WorkoutDay) => ExerciseGroup[],
): WorkoutProgram {
  return updateDay(program, dayId, (day) => {
    const groups = update(day.groups, day);
    return groups === day.groups ? day : { ...day, groups };
  });
}

type Position = { group: ExerciseGroup; groupIndex: number; exercise: PlannedExercise };

function locate(day: WorkoutDay, slotId: string): Position | null {
  for (const [groupIndex, group] of day.groups.entries()) {
    const exercise = group.exercises.find((item) => item.slotId === slotId);
    if (exercise) return { group, groupIndex, exercise };
  }
  return null;
}

/** Rewrites one exercise; the rest of its group stays. */
function updateExercise(
  program: WorkoutProgram,
  dayId: string,
  slotId: string,
  update: (exercise: PlannedExercise, group: ExerciseGroup) => PlannedExercise,
): WorkoutProgram {
  return updateGroups(program, dayId, (groups) => {
    let changed = false;
    const next = groups.map((group) => {
      if (!group.exercises.some((exercise) => exercise.slotId === slotId)) return group;
      const exercises = group.exercises.map((exercise) => {
        if (exercise.slotId !== slotId) return exercise;
        const updated = update(exercise, group);
        changed ||= updated !== exercise;
        return updated;
      });
      return { ...group, exercises };
    });
    return changed ? next : groups;
  });
}

// Prescriptions ----------------------------------------------------------------------------------

export const DEFAULT_REPS: SetTarget = { kind: 'reps', min: 8, max: 12 };
export const DEFAULT_HOLD: SetTarget = { kind: 'duration', seconds: 45 };

export const defaultTarget = (exercise: Pick<Exercise, 'measure'>): SetTarget =>
  exercise.measure === 'duration' ? DEFAULT_HOLD : DEFAULT_REPS;

/** `required` sets followed by `optional` ones, all with one target. Ids are the positions. */
export function buildSets(
  required: number,
  optional: number,
  target: SetTarget,
  dropOnLast: boolean,
): SetPrescription[] {
  return Array.from({ length: required + optional }, (_, index) => {
    const position = index + 1;
    return {
      id: `set-${position}`,
      target,
      optional: position > required,
      drop: dropOnLast && position === required,
    };
  });
}

export const requiredSets = (exercise: Pick<PlannedExercise, 'sets'>): number =>
  exercise.sets.filter((set) => !set.optional).length;

function newExercise(exercise: Exercise, slotId: string): PlannedExercise {
  return {
    slotId,
    exerciseId: exercise.id,
    optional: false,
    perSide: 'none',
    notes: [],
    sets: buildSets(3, 0, defaultTarget(exercise), false),
  };
}

// Days -------------------------------------------------------------------------------------------

export function setProgramName(program: WorkoutProgram, name: string): WorkoutProgram {
  const text = name.trim().slice(0, 200);
  if (text === '' || (text === program.name.he && text === program.name.en)) return program;
  return { ...program, name: { he: text, en: text } };
}

export function addDay(program: WorkoutProgram, ids: IdFactory = randomIds): WorkoutProgram {
  if (program.days.length >= MAX_DAYS) return program;
  const taken = new Set(program.days.map((day) => day.id));
  const day: WorkoutDay = {
    id: unique('d', taken, ids),
    label: '',
    title: NEW_DAY_TITLE,
    focus: '',
    guidance: [],
    groups: [],
  };
  return { ...program, days: relabel([...program.days, day]) };
}

export function removeDay(program: WorkoutProgram, dayId: string): WorkoutProgram {
  if (program.days.length <= 1 || !program.days.some((day) => day.id === dayId)) return program;
  return { ...program, days: relabel(program.days.filter((day) => day.id !== dayId)) };
}

export function setDayDetails(
  program: WorkoutProgram,
  dayId: string,
  details: { title?: string; focus?: string },
): WorkoutProgram {
  return updateDay(program, dayId, (day) => {
    const title = details.title === undefined ? day.title : details.title.trim().slice(0, 100);
    const focus = details.focus === undefined ? day.focus : details.focus.trim().slice(0, 200);
    // A day needs a title: it is stored with every workout.
    if (title === '' || (title === day.title && focus === day.focus)) return day;
    return { ...day, title, focus };
  });
}

// Exercises --------------------------------------------------------------------------------------

/** Appends the exercise to the day as a single exercise with a standard prescription. */
export function addExercise(
  program: WorkoutProgram,
  dayId: string,
  exercise: Exercise,
  ids: IdFactory = randomIds,
): WorkoutProgram {
  return updateDay(program, dayId, (day) => {
    if (day.groups.length >= MAX_GROUPS) return day;
    const groupId = unique('g', new Set(day.groups.map((group) => group.id)), ids);
    const slotId = unique('s', new Set(slotsOf(day)), ids);
    const group: ExerciseGroup = {
      id: groupId,
      kind: 'single',
      rest: null,
      exercises: [newExercise(exercise, slotId)],
    };
    return { ...day, groups: [...day.groups, group] };
  });
}

/**
 * Removes an exercise. A group that is left with one exercise stops being a superset, and an empty
 * group disappears.
 */
export function removeExercise(
  program: WorkoutProgram,
  dayId: string,
  slotId: string,
): WorkoutProgram {
  return updateGroups(program, dayId, (groups) => {
    if (!groups.some((group) => group.exercises.some((item) => item.slotId === slotId))) {
      return groups;
    }
    return groups.flatMap((group): ExerciseGroup[] => {
      if (!group.exercises.some((item) => item.slotId === slotId)) return [group];
      const exercises = group.exercises.filter((item) => item.slotId !== slotId);
      if (exercises.length === 0) return [];
      return [
        exercises.length === 1
          ? { ...group, kind: 'single', rest: null, exercises }
          : { ...group, exercises },
      ];
    });
  });
}

/**
 * Puts another exercise in the place of one. The new exercise gets a new slot id, so nothing that
 * was recorded for the old one can be mistaken for it. The number of sets and which ones are
 * optional stay; the target stays only if it fits the new exercise (seconds for held exercises,
 * repetitions for the others). Notes and the per-side setting belonged to the old exercise.
 */
export function replaceExercise(
  program: WorkoutProgram,
  dayId: string,
  slotId: string,
  replacement: Exercise,
  ids: IdFactory = randomIds,
): WorkoutProgram {
  const day = program.days.find((candidate) => candidate.id === dayId);
  const position = day && locate(day, slotId);
  if (!day || !position || position.exercise.exerciseId === replacement.id) return program;

  const taken = new Set(slotsOf(day));
  const newSlot = unique('s', taken, ids);
  return updateGroups(program, dayId, (groups) =>
    groups.map((group) => {
      if (group !== position.group) return group;
      const exercises = group.exercises.map((item) => {
        if (item.slotId !== slotId) return item;
        const fits = item.sets.every((set) => isTargetCompatible(replacement, set.target));
        const target = fits ? null : defaultTarget(replacement);
        const keepsDrop = group.kind === 'drop-set' && replacement.measure === 'reps';
        return {
          slotId: newSlot,
          exerciseId: replacement.id,
          optional: item.optional,
          perSide: 'none' as const,
          notes: keepsDrop ? item.notes.filter((note) => note === DROP_SET_NOTE) : [],
          sets: item.sets.map((set) => ({
            ...set,
            target: target ?? set.target,
            drop: keepsDrop && set.drop,
          })),
        };
      });
      const dropSet = group.kind === 'drop-set' && replacement.measure === 'duration';
      return { ...group, kind: dropSet ? ('single' as const) : group.kind, exercises };
    }),
  );
}

// Order and grouping -----------------------------------------------------------------------------

const clamp = (value: number, length: number): number => Math.max(0, Math.min(value, length - 1));

/** Moves a whole group (a single exercise, a superset or a drop set) to a new position. */
export function moveGroup(
  program: WorkoutProgram,
  dayId: string,
  groupId: string,
  toIndex: number,
): WorkoutProgram {
  return updateGroups(program, dayId, (groups) => {
    const from = groups.findIndex((group) => group.id === groupId);
    const to = clamp(toIndex, groups.length);
    if (from < 0 || from === to) return groups;
    const next = [...groups];
    const [moved] = next.splice(from, 1);
    if (!moved) return groups;
    next.splice(to, 0, moved);
    return next;
  });
}

/** Moves the exercise of a superset within its group. */
export function moveExerciseInGroup(
  program: WorkoutProgram,
  dayId: string,
  groupId: string,
  slotId: string,
  toIndex: number,
): WorkoutProgram {
  return updateGroups(program, dayId, (groups) => {
    const group = groups.find((candidate) => candidate.id === groupId);
    const from = group?.exercises.findIndex((item) => item.slotId === slotId) ?? -1;
    if (!group || from < 0) return groups;
    const to = clamp(toIndex, group.exercises.length);
    if (from === to) return groups;
    const exercises = [...group.exercises];
    const [moved] = exercises.splice(from, 1);
    if (!moved) return groups;
    exercises.splice(to, 0, moved);
    return groups.map((item) => (item === group ? { ...group, exercises } : item));
  });
}

/** A group that may take part in a superset: a drop set is never nested into another group. */
const joinable = (group: ExerciseGroup): boolean => group.kind !== 'drop-set';

const supersetRest = (...groups: ExerciseGroup[]) =>
  groups.find((group) => group.rest !== null)?.rest ?? { ...SUPERSET_REST };

/** Whether the group can be joined with the group after it (together at most three exercises). */
export function canJoinWithNext(day: WorkoutDay, groupId: string): boolean {
  const index = day.groups.findIndex((group) => group.id === groupId);
  const first = day.groups[index];
  const second = day.groups[index + 1];
  return (
    first !== undefined &&
    second !== undefined &&
    joinable(first) &&
    joinable(second) &&
    first.exercises.length + second.exercises.length <= MAX_GROUP_EXERCISES
  );
}

/**
 * Joins a group with the group after it into one superset of two or three exercises, in their
 * order. Any muscles may be combined. The joined group keeps the id of the first. A drop set is
 * never nested into another group.
 */
export function groupWithNext(
  program: WorkoutProgram,
  dayId: string,
  groupId: string,
): WorkoutProgram {
  return updateGroups(program, dayId, (groups, day) => {
    if (!canJoinWithNext(day, groupId)) return groups;
    const index = groups.findIndex((group) => group.id === groupId);
    const first = groups[index];
    const second = groups[index + 1];
    if (!first || !second) return groups;
    const joined: ExerciseGroup = {
      id: first.id,
      kind: 'superset',
      rest: supersetRest(first, second),
      exercises: [...first.exercises, ...second.exercises],
    };
    return [...groups.slice(0, index), joined, ...groups.slice(index + 2)];
  });
}

/** Whether another exercise fits into the group: it has room and is not a drop set. */
export const canTakeExercise = (group: ExerciseGroup): boolean =>
  joinable(group) && group.exercises.length < MAX_GROUP_EXERCISES;

/** The superset a group becomes when it takes one more exercise. */
const withExercise = (group: ExerciseGroup, exercise: PlannedExercise): ExerciseGroup => ({
  ...group,
  kind: 'superset',
  rest: supersetRest(group),
  exercises: [...group.exercises, exercise],
});

/**
 * Adds an exercise of the catalog to the end of a group. A single exercise becomes a superset of
 * two, a superset of two one of three. The existing exercises are not touched.
 */
export function addExerciseToGroup(
  program: WorkoutProgram,
  dayId: string,
  groupId: string,
  exercise: Exercise,
  ids: IdFactory = randomIds,
): WorkoutProgram {
  return updateGroups(program, dayId, (groups, day) => {
    const group = groups.find((candidate) => candidate.id === groupId);
    if (!group || !canTakeExercise(group)) return groups;
    const slotId = unique('s', new Set(slotsOf(day)), ids);
    return groups.map((item) =>
      item === group ? withExercise(group, newExercise(exercise, slotId)) : item,
    );
  });
}

/**
 * Whether the exercise can be moved into the group: another group that has room and is not a drop
 * set, from a group that is not a drop set either.
 */
export function canMoveToGroup(day: WorkoutDay, slotId: string, targetGroupId: string): boolean {
  const source = locate(day, slotId);
  const target = day.groups.find((group) => group.id === targetGroupId);
  return (
    source !== null &&
    target !== undefined &&
    source.group !== target &&
    joinable(source.group) &&
    canTakeExercise(target)
  );
}

/**
 * Moves an existing exercise, with its slot id and settings, to the end of another group. The group
 * it leaves keeps its other exercises; one that is left with a single exercise becomes a single
 * exercise block, and an empty one disappears.
 */
export function moveExerciseToGroup(
  program: WorkoutProgram,
  dayId: string,
  slotId: string,
  targetGroupId: string,
): WorkoutProgram {
  return updateGroups(program, dayId, (groups, day) => {
    if (!canMoveToGroup(day, slotId, targetGroupId)) return groups;
    const moved = locate(day, slotId)?.exercise;
    if (!moved) return groups;
    return groups.flatMap((group): ExerciseGroup[] => {
      if (group.id === targetGroupId) return [withExercise(group, moved)];
      if (!group.exercises.some((item) => item.slotId === slotId)) return [group];
      const remaining = group.exercises.filter((item) => item.slotId !== slotId);
      if (remaining.length === 0) return [];
      return [
        remaining.length === 1
          ? { ...group, kind: 'single', rest: null, exercises: remaining }
          : { ...group, exercises: remaining },
      ];
    });
  });
}

/**
 * Takes an exercise out of a superset and makes it a single exercise block right after the group.
 * Nothing is deleted: the exercise keeps its slot id and settings. A superset left with one
 * exercise becomes a single exercise block as well.
 */
export function extractExercise(
  program: WorkoutProgram,
  dayId: string,
  slotId: string,
  ids: IdFactory = randomIds,
): WorkoutProgram {
  return updateGroups(program, dayId, (groups) => {
    const group = groups.find((candidate) =>
      candidate.exercises.some((item) => item.slotId === slotId),
    );
    const exercise = group?.exercises.find((item) => item.slotId === slotId);
    if (!group || !exercise || group.kind !== 'superset') return groups;
    if (groups.length >= MAX_GROUPS) return groups;
    const remaining = group.exercises.filter((item) => item.slotId !== slotId);
    const single: ExerciseGroup = {
      id: unique('g', new Set(groups.map((item) => item.id)), ids),
      kind: 'single',
      rest: null,
      exercises: [exercise],
    };
    return groups.flatMap((item): ExerciseGroup[] => {
      if (item !== group) return [item];
      const left: ExerciseGroup =
        remaining.length === 1
          ? { ...group, kind: 'single', rest: null, exercises: remaining }
          : { ...group, exercises: remaining };
      return [left, single];
    });
  });
}

/** Splits a superset of two or three exercises into single exercises in the same order. The first keeps the group id. */
export function ungroup(
  program: WorkoutProgram,
  dayId: string,
  groupId: string,
  ids: IdFactory = randomIds,
): WorkoutProgram {
  return updateGroups(program, dayId, (groups) => {
    const group = groups.find((candidate) => candidate.id === groupId);
    if (!group || group.kind !== 'superset') return groups;
    if (groups.length - 1 + group.exercises.length > MAX_GROUPS) return groups;
    const taken = new Set(groups.map((item) => item.id));
    const singles = group.exercises.map((exercise, index): ExerciseGroup => {
      const id = index === 0 ? group.id : unique('g', taken, ids);
      taken.add(id);
      return { id, kind: 'single', rest: null, exercises: [exercise] };
    });
    return groups.flatMap((item) => (item === group ? singles : [item]));
  });
}

// Prescription of one exercise -------------------------------------------------------------------

/** Number of required and optional sets. Positions keep their ids; new sets copy the target. */
export function setSetCounts(
  program: WorkoutProgram,
  dayId: string,
  slotId: string,
  counts: { required: number; optional: number },
): WorkoutProgram {
  const required = Math.trunc(counts.required);
  const optional = Math.trunc(counts.optional);
  if (required < 1 || optional < 0 || required + optional > MAX_SETS) return program;
  return updateExercise(program, dayId, slotId, (exercise, group) => {
    const target = exercise.sets[0]?.target;
    if (!target) return exercise;
    if (required === requiredSets(exercise) && required + optional === exercise.sets.length) {
      return exercise;
    }
    return { ...exercise, sets: buildSets(required, optional, target, group.kind === 'drop-set') };
  });
}

const validTarget = (target: SetTarget): boolean => {
  switch (target.kind) {
    case 'reps':
      return (
        Number.isInteger(target.min) &&
        Number.isInteger(target.max) &&
        target.min >= 1 &&
        target.max <= 1000 &&
        target.min <= target.max
      );
    case 'duration':
      return Number.isInteger(target.seconds) && target.seconds >= 1 && target.seconds <= 3600;
    case 'quality-reps':
      return true;
  }
};

/** One target for every set. Only a target that fits the exercise is accepted. */
export function setTarget(
  program: WorkoutProgram,
  dayId: string,
  slotId: string,
  target: SetTarget,
  catalog: ExerciseCatalog,
): WorkoutProgram {
  return updateExercise(program, dayId, slotId, (exercise) => {
    const definition = catalog.get(exercise.exerciseId);
    if (!definition || !isTargetCompatible(definition, target) || !validTarget(target)) {
      return exercise;
    }
    const same = exercise.sets.every(
      (set) => JSON.stringify(set.target) === JSON.stringify(target),
    );
    return same
      ? exercise
      : { ...exercise, sets: exercise.sets.map((set) => ({ ...set, target })) };
  });
}

export function setExerciseOptional(
  program: WorkoutProgram,
  dayId: string,
  slotId: string,
  optional: boolean,
): WorkoutProgram {
  return updateExercise(program, dayId, slotId, (exercise) =>
    exercise.optional === optional ? exercise : { ...exercise, optional },
  );
}

export function setPerSide(
  program: WorkoutProgram,
  dayId: string,
  slotId: string,
  perSide: PerSide,
): WorkoutProgram {
  return updateExercise(program, dayId, slotId, (exercise) =>
    exercise.perSide === perSide ? exercise : { ...exercise, perSide },
  );
}

/**
 * Turns the drop on the last required set on or off. A drop set is a group of one exercise; it is
 * never part of a superset, and only repetitions (not holds) can be continued with less weight.
 */
export function setDropSet(
  program: WorkoutProgram,
  dayId: string,
  slotId: string,
  enabled: boolean,
  catalog: ExerciseCatalog,
): WorkoutProgram {
  return updateGroups(program, dayId, (groups) => {
    const group = groups.find((candidate) =>
      candidate.exercises.some((item) => item.slotId === slotId),
    );
    const exercise = group?.exercises[0];
    if (!group || !exercise || group.exercises.length !== 1) return groups;
    if (enabled === (group.kind === 'drop-set')) return groups;
    if (enabled && catalog.get(exercise.exerciseId)?.measure !== 'reps') return groups;

    const required = requiredSets(exercise);
    const changed: PlannedExercise = {
      ...exercise,
      sets: exercise.sets.map((set, index) => ({
        ...set,
        drop: enabled && index + 1 === required,
      })),
      notes: enabled
        ? [...exercise.notes.filter((note) => note !== DROP_SET_NOTE), DROP_SET_NOTE]
        : exercise.notes.filter((note) => note !== DROP_SET_NOTE),
    };
    const kind: ExerciseGroup['kind'] = enabled ? 'drop-set' : 'single';
    return groups.map((item) => (item === group ? { ...group, kind, exercises: [changed] } : item));
  });
}

// Validation -------------------------------------------------------------------------------------

export type ProgramProblem =
  | { kind: 'empty-day'; dayId: string }
  | { kind: 'too-many-groups'; dayId: string }
  | { kind: 'invalid'; reason: string };

/** What stops a program from being saved. An empty list means it can be saved. */
export function programProblems(
  program: WorkoutProgram,
  catalog: ExerciseCatalog,
): ProgramProblem[] {
  const problems: ProgramProblem[] = program.days.flatMap((day): ProgramProblem[] =>
    day.groups.length === 0
      ? [{ kind: 'empty-day', dayId: day.id }]
      : day.groups.length > MAX_GROUPS
        ? [{ kind: 'too-many-groups', dayId: day.id }]
        : [],
  );
  if (problems.length > 0) return problems;
  try {
    createProgram(program, catalog);
    return [];
  } catch (error) {
    if (error instanceof DecodeError) return [{ kind: 'invalid', reason: error.message }];
    throw error;
  }
}
