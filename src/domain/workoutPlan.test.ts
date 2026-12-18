import { describe, expect, it } from 'vitest';
import { abcProgram, builtInPrograms } from '../content/library.ts';
import { buildDraft } from '../test/workouts.ts';
import { decodeWorkoutPlan, legacyPlanOf, planOf } from './workoutPlan.ts';
import { findDay } from './program.ts';

describe('workout plan', () => {
  it('copies the rest advice and the notes of the started day', () => {
    const day = findDay(abcProgram, 'a')!;
    const plan = planOf(day, null);
    expect(plan.revisionId).toBeNull();
    expect(plan.groups.map((group) => group.id)).toEqual(['a1', 'a2', 'a3', 'a4']);
    expect(plan.groups[1]?.rest).toEqual({ minSeconds: 60, maxSeconds: 90 });
    expect(plan.groups[3]?.exercises[0]?.notes).toEqual(['בסט האחרון הפחת משקל מיד והמשך בשליטה.']);
  });

  it('is a validated record that survives JSON storage', () => {
    const plan = planOf(findDay(abcProgram, 'b')!, '00000000-0000-4000-8000-000000000001');
    expect(decodeWorkoutPlan(JSON.parse(JSON.stringify(plan)))).toEqual(plan);
    expect(() => decodeWorkoutPlan({ ...plan, extra: 1 })).toThrow('unknown');
    expect(() => decodeWorkoutPlan({ ...plan, revisionId: 'not-an-id' })).toThrow();
  });

  it('is a snapshot: later edits of the program do not reach it', () => {
    const program = structuredClone(abcProgram);
    const plan = planOf(findDay(program, 'a')!, null);
    const before = JSON.stringify(plan);
    program.days[0]!.groups[1]!.rest = { minSeconds: 5, maxSeconds: 6 };
    program.days[0]!.groups[3]!.exercises[0]!.notes = ['שונה'];
    expect(JSON.stringify(plan)).toBe(before);
  });

  describe('for a workout stored before plans existed', () => {
    it('is recovered for the released ABC program, by id and version', () => {
      const draft = buildDraft({ day: 'a' });
      const plan = legacyPlanOf(draft, builtInPrograms);
      expect(plan).toEqual(planOf(findDay(abcProgram, 'a')!, null));
    });

    it('is not guessed for another version, another program or another day', () => {
      const draft = buildDraft();
      expect(
        legacyPlanOf({ ...draft, program: { ...draft.program, version: 2 } }, builtInPrograms),
      ).toBeNull();
      expect(
        legacyPlanOf(
          { ...draft, program: { ...draft.program, id: 'p-0123456789ab' } },
          builtInPrograms,
        ),
      ).toBeNull();
      expect(
        legacyPlanOf({ ...draft, day: { ...draft.day, id: 'zzz' } }, builtInPrograms),
      ).toBeNull();
    });
  });
});
