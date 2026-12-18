import { workoutProgress } from '../../domain/activeWorkout.ts';
import type { GroupKind, PerSide, SetTarget, Weight } from '../../domain/common.ts';
import type { ExercisePerformance } from '../../domain/session.ts';

// Hebrew presentation of domain values. Numeric expressions are wrapped in Unicode isolates so
// that ranges such as 8–12 keep their order inside right-to-left text.

const ltr = (text: string) => `⁦${text}⁩`;

const SIDE_LABEL: Record<PerSide, string> = { none: '', side: ' לכל צד', leg: ' לכל רגל' };

const range = (min: number, max: number) => ltr(min === max ? `${min}` : `${min}–${max}`);

export function formatTarget(target: SetTarget, perSide: PerSide = 'none'): string {
  switch (target.kind) {
    case 'reps':
      return `${range(target.min, target.max)} חזרות${SIDE_LABEL[perSide]}`;
    case 'quality-reps':
      return 'חזרות איכותיות';
    case 'duration':
      return `${target.seconds} שניות`;
  }
}

/** Very short form for the set buttons, e.g. `8–12` or `45 שנ׳`. */
export function formatTargetShort(target: SetTarget): string {
  switch (target.kind) {
    case 'reps':
      return range(target.min, target.max);
    case 'quality-reps':
      return 'איכות';
    case 'duration':
      return `${target.seconds} שנ׳`;
  }
}

/** Full prescription, e.g. `3–4 סטים × 8–12 חזרות לכל צד`. */
export function formatPrescription(exercise: {
  sets: { optional: boolean; target: SetTarget }[];
  perSide: PerSide;
}): string {
  const required = exercise.sets.filter((set) => !set.optional).length;
  const target = exercise.sets[0]?.target;
  if (!target) return '';
  return `${range(required, exercise.sets.length)} סטים × ${formatTarget(target, exercise.perSide)}`;
}

export const formatKg = (kg: number): string => `${kg} ק״ג`;

export function formatWeight(weight: Weight | null): string {
  if (weight === null) return 'משקל לא נרשם';
  return weight.kind === 'external' ? formatKg(weight.kg) : 'ללא תוספת משקל';
}

/** Text shown inside a weight field. Zero stands for "no added weight", empty for "unrecorded". */
export function weightInputText(weight: Weight | null): string {
  if (weight === null) return '';
  return weight.kind === 'external' ? String(weight.kg) : '0';
}

/**
 * The colour family of a workout day. Programs can have any days, so it follows the letter of the
 * day (A, B, C, then around again) instead of an id that only the built-in program has.
 */
export const accentOf = (label: string): 'a' | 'b' | 'c' =>
  (['a', 'b', 'c'] as const)[(((label.charCodeAt(0) - 65) % 3) + 3) % 3] ?? 'a';

export const GROUP_LABEL: Record<GroupKind, string> = {
  single: 'תרגיל יחיד',
  superset: 'סופר־סט',
  'drop-set': 'דרופ־סט',
};

/** Text sign for a change; the minus sign keeps its place in right-to-left text. */
export const formatDelta = (delta: number): string =>
  ltr(delta > 0 ? `+${delta}` : `${delta}`.replace('-', '−'));

/** Formats a `YYYY-MM-DD` calendar date without shifting it through any time zone. */
export function formatDate(localDate: string, style: 'long' | 'short' = 'long'): string {
  return new Intl.DateTimeFormat('he-IL', {
    timeZone: 'UTC',
    day: 'numeric',
    month: style === 'long' ? 'long' : 'numeric',
    ...(style === 'long' ? { weekday: 'long', year: 'numeric' } : { year: '2-digit' }),
  }).format(Date.parse(`${localDate}T00:00:00.000Z`));
}

export function formatTime(utcTimestamp: string, timeZone: string): string {
  const inZone = (zone: string) =>
    new Intl.DateTimeFormat('he-IL', { timeZone: zone, hour: '2-digit', minute: '2-digit' }).format(
      Date.parse(utcTimestamp),
    );
  try {
    return inZone(timeZone);
  } catch {
    // The zone was stored by another device and is unknown to this browser.
    return `${inZone('UTC')} (UTC)`;
  }
}

export function formatDuration(startedAt: string, completedAt: string): string {
  const minutes = Math.round((Date.parse(completedAt) - Date.parse(startedAt)) / 60_000);
  if (minutes < 1) return 'פחות מדקה';
  if (minutes === 1) return 'דקה אחת';
  if (minutes < 60) return `${minutes} דקות`;
  const rest = String(minutes % 60).padStart(2, '0');
  return `${ltr(`${Math.floor(minutes / 60)}:${rest}`)} שעות`;
}

/** `m:ss` countdown text. */
export const formatClock = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** Calendar days between two `YYYY-MM-DD` dates, in words. */
export function formatDaysAgo(localDate: string, today: string): string {
  const days = Math.round((Date.parse(today) - Date.parse(localDate)) / 86_400_000);
  if (days <= 0) return 'היום';
  if (days === 1) return 'אתמול';
  if (days === 2) return 'לפני יומיים';
  return days <= 30 ? `לפני ${days} ימים` : formatDate(localDate, 'short');
}

/** One-line summary of what was recorded, e.g. `40 ק״ג · 3 סטים · 12, 12, 10 חזרות`. */
export function summarizePerformance(exercise: ExercisePerformance, weight: Weight | null): string {
  const performed = exercise.sets.filter((set) => set.completed);
  const parts = [
    weight ? formatWeight(weight) : null,
    performed.length === 1 ? 'סט אחד' : `${performed.length} סטים`,
  ];
  const amounts = performed.map((set) => set.actualReps ?? set.actualSeconds);
  if (amounts.length > 0 && amounts.every((amount) => amount !== null)) {
    const unit = performed[0]?.target.kind === 'duration' ? 'שניות' : 'חזרות';
    parts.push(`${amounts.join(', ')} ${unit}`);
  }
  return parts.filter((part) => part !== null).join(' · ');
}

/** Required progress in words, e.g. `5 מתוך 15 סטים`. */
export function formatProgress(workout: Parameters<typeof workoutProgress>[0]): string {
  const { requiredDone, requiredTotal } = workoutProgress(workout);
  return `${requiredDone} מתוך ${requiredTotal} סטים`;
}
