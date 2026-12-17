import { abcProgram, exerciseCatalog } from '../content/library.ts';
import {
  completeWorkout,
  recordSetDetails,
  setExerciseWeight,
  startWorkout,
  toggleSet,
} from '../domain/activeWorkout.ts';
import type { Weight } from '../domain/common.ts';
import { findDay } from '../domain/program.ts';
import type { ActiveWorkout, WorkoutSession } from '../domain/session.ts';

// Synthetic workouts for tests. They never represent real training data.

export const testId = (n: number): string =>
  `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const START = Date.parse('2026-03-10T16:00:00.000Z');
const MINUTE = 60_000;

export function buildDraft(
  options: {
    id?: string;
    day?: string;
    now?: number;
    timeZone?: string;
    suggestedWeights?: ReadonlyMap<string, Weight>;
  } = {},
): ActiveWorkout {
  const day = findDay(abcProgram, options.day ?? 'a');
  if (!day) throw new Error('Unknown test day.');
  return startWorkout({
    id: options.id ?? testId(1),
    program: abcProgram,
    day,
    catalog: exerciseCatalog,
    now: options.now ?? START,
    timeZone: options.timeZone ?? 'Asia/Jerusalem',
    suggestedWeights: options.suggestedWeights ?? new Map(),
  });
}

export type SlotRecords = Record<
  string,
  { kg?: number; reps?: (number | null)[]; completed?: number }
>;

/** A completed workout with the given records per slot; everything else stays unrecorded. */
export function buildSession(
  options: {
    id?: string;
    day?: string;
    now?: number;
    minutes?: number;
    slots?: SlotRecords;
  } = {},
): WorkoutSession {
  const now = options.now ?? START;
  let draft = buildDraft(options);
  for (const [slotId, record] of Object.entries(options.slots ?? {})) {
    if (record.kg !== undefined) {
      draft = setExerciseWeight(draft, slotId, { kind: 'external', kg: record.kg });
    }
    for (let set = 1; set <= (record.completed ?? record.reps?.length ?? 3); set += 1) {
      draft = toggleSet(draft, slotId, `set-${set}`);
      const actualReps = record.reps?.[set - 1] ?? null;
      draft = recordSetDetails(draft, slotId, `set-${set}`, { actualReps });
    }
  }
  return completeWorkout(draft, now + (options.minutes ?? 50) * MINUTE);
}
