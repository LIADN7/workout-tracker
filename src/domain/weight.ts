import { MAX_WEIGHT_KG, type Weight } from './common.ts';

export const BODYWEIGHT: Weight = { kind: 'bodyweight' };
export const WEIGHT_STEP_KG = 2.5;

const roundKg = (kg: number) => Math.round(kg * 100) / 100;

/** Zero kilograms is stored as "no added weight", so it can never be confused with missing data. */
export function weightFromKg(kg: number): Weight {
  const rounded = roundKg(kg);
  return rounded > 0 ? { kind: 'external', kg: rounded } : BODYWEIGHT;
}

export type ParsedWeight = { valid: true; weight: Weight | null } | { valid: false };

/** Parses typed input. Empty means "not recorded"; both `.` and `,` are accepted as decimals. */
export function parseWeightInput(text: string): ParsedWeight {
  const normalized = text.trim().replace(',', '.');
  if (normalized === '') return { valid: true, weight: null };
  if (!/^(\d{1,4}(\.\d{0,2})?|\.\d{1,2})$/.test(normalized)) return { valid: false };
  const kg = Number(normalized);
  return kg <= MAX_WEIGHT_KG ? { valid: true, weight: weightFromKg(kg) } : { valid: false };
}

/** Moves a weight by one step. Starts from zero when nothing is recorded, and never goes below it. */
export function stepWeight(weight: Weight | null, direction: 1 | -1): Weight {
  const current = weight?.kind === 'external' ? weight.kg : 0;
  const next = current + direction * WEIGHT_STEP_KG;
  return weightFromKg(Math.min(MAX_WEIGHT_KG, Math.max(0, next)));
}

export function sameWeight(a: Weight | null, b: Weight | null): boolean {
  if (a === null || b === null) return a === b;
  if (a.kind === 'external' && b.kind === 'external') return a.kg === b.kg;
  return a.kind === b.kind;
}
