import { builtInPrograms } from '../content/library.ts';
import type { WorkoutProgram } from '../domain/program.ts';
import type { RevisionState } from '../domain/programLineage.ts';
import {
  decodeProgramRevision,
  PROGRAM_REVISION_SCHEMA_VERSION,
  type ProgramRevision,
} from '../domain/programRevision.ts';
import { testId } from './workouts.ts';

// Synthetic personal programs for tests.

export const PROGRAM_ID = 'p-0123456789ab';
export const OTHER_PROGRAM_ID = 'p-ba9876543210';

/** The AB template, which has two days and supersets: a convenient starting content. */
export const abTemplate = builtInPrograms[1] as WorkoutProgram;

export const savedAtOf = (minutes: number): string =>
  new Date(Date.parse('2026-03-10T08:00:00.000Z') + minutes * 60_000).toISOString();

type RevisionOptions = {
  programId?: string;
  revision: number;
  /** Number that stands for the revision id, so that tests can name revisions. */
  id: number;
  /** Number of the parent's id; `null` for revision 1. */
  parent: number | null;
  minutes?: number;
  name?: string;
  archived?: boolean;
  program?: WorkoutProgram;
};

export function revisionOf(options: RevisionOptions): ProgramRevision {
  const programId = options.programId ?? PROGRAM_ID;
  const content = options.program ?? abTemplate;
  return decodeProgramRevision({
    schemaVersion: PROGRAM_REVISION_SCHEMA_VERSION,
    programId,
    revision: options.revision,
    revisionId: testId(options.id),
    parentRevisionId: options.parent === null ? null : testId(options.parent),
    origin: { templateId: 'ab', templateVersion: 1 },
    archived: options.archived ?? false,
    savedAt: savedAtOf(options.minutes ?? options.id),
    program: {
      ...content,
      id: programId,
      version: options.revision,
      name: options.name ? { he: options.name, en: options.name } : content.name,
    },
  });
}

export const stateOf = (
  revision: ProgramRevision,
  state: Partial<Omit<RevisionState, 'revision'>> = {},
): RevisionState => ({ revision, confirmed: false, issue: null, forkedTo: null, ...state });
