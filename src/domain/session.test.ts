import { describe, expect, it } from 'vitest';
import { buildSession, testId } from '../test/workouts.ts';
import { createId, localDateOf } from './identity.ts';
import {
  canonicalSession,
  decodeSession,
  parseSession,
  serializeSession,
  sessionPath,
  UnsupportedVersionError,
} from './session.ts';

const session = buildSession({
  slots: { 'pec-deck-fly': { kg: 40, reps: [12, 12, null] } },
});

describe('session validation', () => {
  it('round-trips through the stored text, including Hebrew', () => {
    const text = serializeSession(session);
    expect(text).toContain('פרפר לחזה במכונה');
    expect(parseSession(text)).toEqual(session);
  });

  it.each([
    ['an invalid id', { id: 'not-a-uuid' }],
    ['a non-UTC timestamp', { startedAt: '2026-03-10T18:00:00+02:00' }],
    ['an impossible date', { localDate: '2026-02-30' }],
    ['an end before the start', { completedAt: '2020-01-01T00:00:00.000Z' }],
    ['an unknown property', { note: 'x' }],
    ['an empty group list', { groups: [] }],
    ['a missing version', { schemaVersion: null }],
  ])('rejects %s', (_label, change) => {
    expect(() => decodeSession({ ...session, ...change })).toThrow();
  });

  it('distinguishes newer versions from malformed data', () => {
    expect(() => decodeSession({ ...session, schemaVersion: 2 })).toThrow(UnsupportedVersionError);
    expect(() => parseSession('{"broken"')).toThrow('not valid JSON');
  });

  it('never includes the offending value in the error', () => {
    let message = '';
    try {
      decodeSession({ ...session, id: 'secret-value' });
    } catch (error) {
      message = String(error);
    }
    expect(message).toContain('session.id');
    expect(message).not.toContain('secret-value');
  });

  it('rejects nonsensical recorded values', () => {
    const broken = structuredClone(session);
    const set = broken.groups[0]?.exercises[0]?.sets[0];
    if (!set) throw new Error('missing set');
    set.actualReps = -1;
    expect(() => decodeSession(broken)).toThrow('out of range');
    set.actualReps = null;
    set.weightOverride = { kind: 'external', kg: 0 };
    expect(() => decodeSession(broken)).toThrow('above zero');
  });
});

describe('canonical comparison', () => {
  const reorder = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(reorder);
    if (typeof value !== 'object' || value === null) return value;
    return Object.fromEntries(
      Object.entries(value)
        .reverse()
        .map(([key, item]) => [key, reorder(item)]),
    );
  };

  it('ignores key order and whitespace', () => {
    const shuffled = JSON.stringify(reorder(session), null, 7);
    expect(shuffled).not.toBe(JSON.stringify(session));
    expect(canonicalSession(parseSession(shuffled))).toBe(canonicalSession(session));
  });

  it('detects the difference between "not recorded" and zero', () => {
    const changed = structuredClone(session);
    const set = changed.groups[2]?.exercises[0]?.sets[2];
    if (!set) throw new Error('missing set');
    expect(set.actualReps).toBeNull();
    set.actualReps = 0;
    expect(canonicalSession(changed)).not.toBe(canonicalSession(session));
  });
});

describe('identity and paths', () => {
  it('derives a stable remote path from the local start date', () => {
    expect(sessionPath(session)).toBe(`sessions/2026/03/${testId(1)}.json`);
    expect(sessionPath(parseSession(serializeSession(session)))).toBe(sessionPath(session));
  });

  it('creates unique version 4 UUIDs accepted by the schema', () => {
    const ids = Array.from({ length: 200 }, createId);
    expect(new Set(ids).size).toBe(200);
    for (const id of ids) expect(() => decodeSession({ ...session, id })).not.toThrow();
  });

  it('formats local dates across the day boundary', () => {
    const instant = Date.parse('2026-12-31T23:30:00.000Z');
    expect(localDateOf(instant, 'UTC')).toBe('2026-12-31');
    expect(localDateOf(instant, 'Asia/Jerusalem')).toBe('2027-01-01');
    expect(localDateOf(instant, 'America/New_York')).toBe('2026-12-31');
  });
});
