import { decodeSlug, decodeUtcTimestamp, decodeUuid } from './common.ts';
import {
  boolean,
  DecodeError,
  isRecord,
  literal,
  nullable,
  number,
  object,
  refine,
  string,
  type Infer,
} from './decode.ts';
import type { ExerciseCatalog } from './exercise.ts';
import { decodeWorkoutProgram, PROGRAM_SCHEMA_VERSION, type WorkoutProgram } from './program.ts';

/**
 * A personal program is stored as a chain of immutable revisions. Every explicit save creates one
 * more; none is ever changed or deleted. This file defines one revision as it is stored on the
 * device and as a file in the data repository.
 *
 * Three different numbers are kept apart on purpose:
 * - `schemaVersion` of the envelope (this format) and `program.schemaVersion` (the content format)
 *   change only when the formats change;
 * - `revision` counts the saves of one program and is the `version` of its content.
 */
export const PROGRAM_REVISION_SCHEMA_VERSION = 1;

/** Personal programs are told apart from the built-in templates by this prefix. */
export const PERSONAL_PROGRAM_ID = /^p-[0-9a-f]{12}$/;

export const MAX_REVISION = 100_000;

/**
 * The personal program that holds a user's edits of a built-in template. Editing a template never
 * changes it: the edits are saved as revisions of this program, which every device derives in the
 * same way, so that one template has one personalized version and no copy is made per edit or per
 * device. A device that never customized the template simply has no program with this id. The
 * result must never change, because stored and synchronized programs carry it (a test pins it).
 */
export function templateDerivativeId(templateId: string): string {
  // Two 32-bit FNV-1a hashes with different offsets give the 48 bits of a personal program id.
  const hash = (offset: number): string => {
    let value = offset;
    for (let index = 0; index < templateId.length; index += 1) {
      value = Math.imul(value ^ templateId.charCodeAt(index), 16_777_619) >>> 0;
    }
    return value.toString(16).padStart(8, '0');
  };
  return `p-${hash(0x811c9dc5)}${hash(0x9747b28c).slice(0, 4)}`;
}

const decodeOrigin = object({
  /** The built-in template that this program was duplicated from. */
  templateId: decodeSlug,
  templateVersion: number({ min: 1, max: MAX_REVISION, integer: true }),
});

const decodeProgramRevisionV1 = refine(
  object({
    schemaVersion: literal(PROGRAM_REVISION_SCHEMA_VERSION),
    programId: string({ pattern: PERSONAL_PROGRAM_ID }),
    revision: number({ min: 1, max: MAX_REVISION, integer: true }),
    /** Identity of this save. Two devices that edit offline create different ids for one number. */
    revisionId: decodeUuid,
    /** The save this one continues. `null` only for the first revision. */
    parentRevisionId: nullable(decodeUuid),
    origin: nullable(decodeOrigin),
    /** An archived program is hidden but kept; restoring it is another revision. */
    archived: boolean,
    savedAt: decodeUtcTimestamp,
    program: decodeWorkoutProgram,
  }),
  (value) => {
    if (value.program.id !== value.programId) return 'has content of another program';
    if (value.program.version !== value.revision) return 'has content with another version';
    if ((value.revision === 1) !== (value.parentRevisionId === null)) {
      return 'has a parent that does not fit its number';
    }
    if (value.parentRevisionId === value.revisionId) return 'is its own parent';
    if (value.program.days.some((day) => day.groups.length === 0)) {
      return 'has a day without exercises';
    }
    return null;
  },
);

export type ProgramRevision = Infer<typeof decodeProgramRevisionV1>;
export type ProgramOrigin = Infer<typeof decodeOrigin>;

/** The file was written by a newer app version: valid, but not readable here. */
export class UnsupportedProgramVersionError extends Error {
  constructor() {
    super('Unsupported program revision schema version.');
    this.name = 'UnsupportedProgramVersionError';
  }
}

const isNewer = (version: unknown, supported: number): boolean =>
  typeof version === 'number' && version > supported;

/**
 * Validates an untrusted revision. Whether its exercises exist in this version of the catalog is
 * a separate question (`missingExercises`): a revision that refers to a newer exercise is still
 * stored, so that nothing is lost and the chain stays complete.
 */
export function decodeProgramRevision(value: unknown): ProgramRevision {
  if (isRecord(value)) {
    const program = value['program'];
    if (
      isNewer(value['schemaVersion'], PROGRAM_REVISION_SCHEMA_VERSION) ||
      (isRecord(program) && isNewer(program['schemaVersion'], PROGRAM_SCHEMA_VERSION))
    ) {
      throw new UnsupportedProgramVersionError();
    }
  }
  return decodeProgramRevisionV1(value, 'revision');
}

/** Text form that is equal exactly when two revisions hold the same content. */
export const canonicalRevision = (revision: ProgramRevision): string =>
  JSON.stringify(decodeProgramRevision(revision));

/** File content stored in the data repository. */
export const serializeRevision = (revision: ProgramRevision): string =>
  `${JSON.stringify(decodeProgramRevision(revision), null, 2)}\n`;

export function parseRevision(text: string): ProgramRevision {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new DecodeError('revision', 'is not valid JSON');
  }
  return decodeProgramRevision(value);
}

/** Remote path of a revision. Depends only on immutable fields, so every retry targets one file. */
export const revisionPath = (revision: Pick<ProgramRevision, 'programId' | 'revision'>): string =>
  `programs/${revision.programId}/${String(revision.revision).padStart(6, '0')}.json`;

export const isProgramPath = (path: string): boolean => path.startsWith('programs/');

/** The exercise ids of a program that this catalog does not know (written by a newer app). */
export function missingExercises(program: WorkoutProgram, catalog: ExerciseCatalog): string[] {
  const missing = new Set<string>();
  for (const day of program.days) {
    for (const group of day.groups) {
      for (const { exerciseId } of group.exercises) {
        if (!catalog.has(exerciseId)) missing.add(exerciseId);
      }
    }
  }
  return [...missing].sort();
}

type NewRevision = {
  program: WorkoutProgram;
  revisionId: string;
  now: number;
};

/** Revision 1 of a program. `program` must already carry the personal id and version 1. */
export function createFirstRevision(
  input: NewRevision & { origin: ProgramOrigin | null },
): ProgramRevision {
  return decodeProgramRevision({
    schemaVersion: PROGRAM_REVISION_SCHEMA_VERSION,
    programId: input.program.id,
    revision: 1,
    revisionId: input.revisionId,
    parentRevisionId: null,
    origin: input.origin,
    archived: false,
    savedAt: new Date(input.now).toISOString(),
    program: { ...input.program, version: 1 },
  });
}

/** The revision that follows `parent`. Content, archive state or both may change. */
export function createNextRevision(
  parent: ProgramRevision,
  change: Partial<Pick<NewRevision, 'program'>> & {
    revisionId: string;
    now: number;
    archived?: boolean;
  },
): ProgramRevision {
  const revision = parent.revision + 1;
  return decodeProgramRevision({
    schemaVersion: PROGRAM_REVISION_SCHEMA_VERSION,
    programId: parent.programId,
    revision,
    revisionId: change.revisionId,
    parentRevisionId: parent.revisionId,
    origin: parent.origin,
    archived: change.archived ?? parent.archived,
    savedAt: new Date(change.now).toISOString(),
    program: { ...(change.program ?? parent.program), id: parent.programId, version: revision },
  });
}
