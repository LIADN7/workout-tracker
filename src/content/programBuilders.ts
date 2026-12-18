import type { SetPrescription } from '../domain/program.ts';

// Small helpers for writing program content as data. They are deliberately the same shape as the
// ones in `abcProgram.ts`, which is released content and stays untouched.

type SetTarget = SetPrescription['target'];

export const reps = (min: number, max = min): SetTarget => ({ kind: 'reps', min, max });
export const qualityReps: SetTarget = { kind: 'quality-reps' };
export const seconds = (value: number): SetTarget => ({ kind: 'duration', seconds: value });

/** Builds `required` sets followed by `optional` ones, all with the same target. */
export function sets(
  required: number,
  target: SetTarget,
  { optional = 0 }: { optional?: number } = {},
): SetPrescription[] {
  return Array.from({ length: required + optional }, (_, index) => ({
    id: `set-${index + 1}`,
    target,
    optional: index + 1 > required,
    drop: false,
  }));
}

type SlotOptions = { optional?: boolean; perSide?: 'side' | 'leg'; notes?: string[] };

/** The slot id is the exercise id: every exercise occurs once per day in the built-in templates. */
export const slot = (
  exerciseId: string,
  prescription: SetPrescription[],
  options: SlotOptions = {},
) => ({
  slotId: exerciseId,
  exerciseId,
  optional: options.optional ?? false,
  perSide: options.perSide ?? 'none',
  notes: options.notes ?? [],
  sets: prescription,
});

export const SUPERSET_REST = { minSeconds: 60, maxSeconds: 90 };

type Slot = ReturnType<typeof slot>;

export const single = (id: string, exercise: Slot) => ({
  id,
  kind: 'single' as const,
  rest: null,
  exercises: [exercise],
});

export const superset = (id: string, first: Slot, second: Slot) => ({
  id,
  kind: 'superset' as const,
  rest: SUPERSET_REST,
  exercises: [first, second],
});
