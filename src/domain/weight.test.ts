import { describe, expect, it } from 'vitest';
import { BODYWEIGHT, parseWeightInput, sameWeight, stepWeight, weightFromKg } from './weight.ts';

describe('weights', () => {
  it.each([
    ['', null],
    ['  ', null],
    ['0', BODYWEIGHT],
    ['0.0', BODYWEIGHT],
    ['40', { kind: 'external', kg: 40 }],
    ['12,5', { kind: 'external', kg: 12.5 }],
    ['7.25', { kind: 'external', kg: 7.25 }],
    ['12.', { kind: 'external', kg: 12 }],
  ])('parses %j', (text, weight) => {
    expect(parseWeightInput(text)).toEqual({ valid: true, weight });
  });

  it.each(['abc', '-5', '1e3', '12.345', '1001', '1 2', '.'])('rejects %j', (text) => {
    expect(parseWeightInput(text)).toEqual({ valid: false });
  });

  it('steps by 2.5 kg and stops at no added weight', () => {
    expect(stepWeight(null, 1)).toEqual({ kind: 'external', kg: 2.5 });
    expect(stepWeight({ kind: 'external', kg: 40 }, -1)).toEqual({ kind: 'external', kg: 37.5 });
    expect(stepWeight({ kind: 'external', kg: 1 }, -1)).toEqual(BODYWEIGHT);
    expect(stepWeight(BODYWEIGHT, -1)).toEqual(BODYWEIGHT);
    expect(stepWeight(weightFromKg(1000), 1)).toEqual({ kind: 'external', kg: 1000 });
  });

  it('never equates missing, zero and recorded weights', () => {
    expect(sameWeight(null, BODYWEIGHT)).toBe(false);
    expect(sameWeight(BODYWEIGHT, weightFromKg(5))).toBe(false);
    expect(sameWeight(weightFromKg(5), weightFromKg(5))).toBe(true);
    expect(sameWeight(null, null)).toBe(true);
  });
});
