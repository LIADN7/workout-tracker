import type { WorkoutProgram } from '../../domain/program.ts';

/** `2 אימונים · 9 תרגילים` */
export function describeProgram(program: WorkoutProgram): string {
  const days = program.days.length;
  const exercises = program.days.reduce(
    (sum, day) => sum + day.groups.reduce((count, group) => count + group.exercises.length, 0),
    0,
  );
  return `${days === 1 ? 'אימון אחד' : `${days} אימונים`} · ${
    exercises === 1 ? 'תרגיל אחד' : `${exercises} תרגילים`
  }`;
}
