import { describe, expect, it } from 'vitest';
import { exerciseCatalog } from '../content/library.ts';
import { abTemplate, PROGRAM_ID, revisionOf } from '../test/programs.ts';
import { testId } from '../test/workouts.ts';
import { DecodeError } from './decode.ts';
import {
  canonicalRevision,
  createFirstRevision,
  createNextRevision,
  decodeProgramRevision,
  isProgramPath,
  missingExercises,
  parseRevision,
  parseRevisionPath,
  revisionPath,
  serializeRevision,
  UnsupportedProgramVersionError,
} from './programRevision.ts';

const first = () => revisionOf({ id: 1, revision: 1, parent: null });

describe('program revision envelope', () => {
  it('keeps the schema version of the envelope apart from the revision number', () => {
    const revision = revisionOf({ id: 2, revision: 7, parent: 1 });
    expect(revision.schemaVersion).toBe(1);
    expect(revision.revision).toBe(7);
    expect(revision.program.version).toBe(7);
    expect(revision.program.schemaVersion).toBe(1);
  });

  it('identifies program, revision, parent, origin, archive state and save time', () => {
    const revision = first();
    expect(Object.keys(revision)).toEqual([
      'schemaVersion',
      'programId',
      'revision',
      'revisionId',
      'parentRevisionId',
      'origin',
      'archived',
      'savedAt',
      'program',
    ]);
    expect(revision.parentRevisionId).toBeNull();
    expect(revision.origin).toEqual({ templateId: 'ab', templateVersion: 1 });
  });

  it('round-trips through its file form and is compared by content, not formatting', () => {
    const revision = revisionOf({ id: 2, revision: 2, parent: 1 });
    const text = serializeRevision(revision);
    expect(text.endsWith('\n')).toBe(true);
    expect(parseRevision(text)).toEqual(revision);
    expect(canonicalRevision(parseRevision(JSON.stringify(revision)))).toBe(
      canonicalRevision(revision),
    );
  });

  it.each([
    ['a program id that is not personal', { programId: 'abc' }],
    ['a revision number of zero', { revision: 0 }],
    ['a parent on the first revision', { parentRevisionId: testId(9) }],
    ['its own id as parent', { revision: 2, parentRevisionId: testId(1) }],
    ['no parent after the first revision', { revision: 2 }],
    [
      'content of another program',
      { program: { ...abTemplate, id: 'p-ffffffffffff', version: 1 } },
    ],
    ['content with another version', { program: { ...abTemplate, id: PROGRAM_ID, version: 4 } }],
    ['an unknown property', { extra: true }],
    [
      'a day without exercises',
      {
        program: {
          ...abTemplate,
          id: PROGRAM_ID,
          version: 1,
          days: [{ ...abTemplate.days[0]!, groups: [] }],
        },
      },
    ],
    ['a save time that is not a UTC timestamp', { savedAt: '2026-03-10' }],
  ])('rejects %s', (_name, change) => {
    const candidate = { ...first(), ...change };
    expect(() => decodeProgramRevision(candidate)).toThrow(DecodeError);
  });

  it('reports a newer envelope or content schema as unsupported, not as damaged', () => {
    expect(() => decodeProgramRevision({ ...first(), schemaVersion: 2 })).toThrow(
      UnsupportedProgramVersionError,
    );
    const newerContent = { ...first(), program: { ...first().program, schemaVersion: 2 } };
    expect(() => decodeProgramRevision(newerContent)).toThrow(UnsupportedProgramVersionError);
  });

  it('keeps a revision that names an exercise this version does not know', () => {
    const base = first();
    const day = base.program.days[0]!;
    const group = day.groups[0]!;
    const future = {
      ...base,
      program: {
        ...base.program,
        days: [
          {
            ...day,
            groups: [
              { ...group, exercises: [{ ...group.exercises[0]!, exerciseId: 'future-exercise' }] },
              ...day.groups.slice(1),
            ],
          },
          ...base.program.days.slice(1),
        ],
      },
    };
    const decoded = decodeProgramRevision(future);
    expect(missingExercises(decoded.program, exerciseCatalog)).toEqual(['future-exercise']);
    expect(missingExercises(base.program, exerciseCatalog)).toEqual([]);
  });

  it('refuses text that is not JSON', () => {
    expect(() => parseRevision('{')).toThrow('not valid JSON');
  });
});

describe('revision paths', () => {
  it('are programs/<program id>/<six digit number>.json', () => {
    expect(revisionPath(revisionOf({ id: 1, revision: 1, parent: null }))).toBe(
      'programs/p-0123456789ab/000001.json',
    );
    expect(revisionPath({ programId: PROGRAM_ID, revision: 100_000 })).toBe(
      'programs/p-0123456789ab/100000.json',
    );
  });

  it('are read back to the program and number they name', () => {
    expect(parseRevisionPath('programs/p-0123456789ab/000012.json')).toEqual({
      programId: PROGRAM_ID,
      revision: 12,
    });
  });

  it.each([
    'sessions/2026/03/00000000-0000-4000-8000-000000000001.json',
    'programs/abc/000001.json',
    'programs/p-0123456789ab/1.json',
    'programs/p-0123456789ab/000000.json',
    'programs/p-0123456789ab/000001.txt',
    'programs/p-0123456789ab/sub/000001.json',
    'programs/p-0123456789ab/000001.json/extra',
  ])('do not accept %s', (path) => {
    expect(parseRevisionPath(path)).toBeNull();
  });

  it('are told apart from workout paths', () => {
    expect(isProgramPath('programs/p-0123456789ab/000001.json')).toBe(true);
    expect(isProgramPath('sessions/2026/03/x.json')).toBe(false);
  });
});

describe('creating revisions', () => {
  const content = { ...abTemplate, id: PROGRAM_ID };

  it('starts a program at revision 1 without a parent', () => {
    const revision = createFirstRevision({
      program: content,
      origin: { templateId: 'ab', templateVersion: 1 },
      revisionId: testId(1),
      now: Date.parse('2026-03-10T08:00:00.000Z'),
    });
    expect(revision.revision).toBe(1);
    expect(revision.program.version).toBe(1);
    expect(revision.parentRevisionId).toBeNull();
    expect(revision.savedAt).toBe('2026-03-10T08:00:00.000Z');
  });

  it('continues a revision with the next number, the parent id and the same origin', () => {
    const parent = first();
    const renamed = { ...parent.program, name: { he: 'שם חדש', en: 'שם חדש' } };
    const next = createNextRevision(parent, {
      program: renamed,
      revisionId: testId(2),
      now: Date.parse('2026-03-11T08:00:00.000Z'),
    });
    expect(next.revision).toBe(2);
    expect(next.program.version).toBe(2);
    expect(next.parentRevisionId).toBe(parent.revisionId);
    expect(next.origin).toEqual(parent.origin);
    expect(next.program.name.he).toBe('שם חדש');
    expect(parent.program.name.he).not.toBe('שם חדש');
  });

  it('archives and restores without changing the content', () => {
    const parent = first();
    const archived = createNextRevision(parent, {
      archived: true,
      revisionId: testId(2),
      now: Date.parse('2026-03-11T08:00:00.000Z'),
    });
    expect(archived.archived).toBe(true);
    expect(archived.program.days).toEqual(parent.program.days);
    const restored = createNextRevision(archived, {
      archived: false,
      revisionId: testId(3),
      now: Date.parse('2026-03-12T08:00:00.000Z'),
    });
    expect(restored.archived).toBe(false);
    expect(restored.revision).toBe(3);
  });
});
