import { DecodeError, isRecord } from './decode.ts';
import {
  decodeProgramRevision,
  PROGRAM_REVISION_SCHEMA_VERSION,
  UnsupportedProgramVersionError,
  type ProgramRevision,
} from './programRevision.ts';
import {
  decodeSession,
  newestFirst,
  SESSION_SCHEMA_VERSION,
  UnsupportedVersionError,
  type WorkoutSession,
} from './session.ts';

/**
 * Manual backup file of the completed workouts and the personal programs on one device. It is a
 * plain JSON file that the user downloads and keeps; nothing is sent anywhere. It never contains
 * credentials, settings, the active (unfinished) workout, editor drafts, the choice of the active
 * program or synchronization bookkeeping, only workouts, program revisions and counts.
 *
 * Version 1 held workouts only and is still read. Version 2 adds `programs`.
 */
export const BACKUP_FORMAT = 'workout-tracker-backup';
export const BACKUP_VERSION = 2;

/** Larger files are refused before they are read; a year of workouts is well below 1 MB. */
export const MAX_BACKUP_BYTES = 20 * 1024 * 1024;

const CONTENTS =
  'Completed workouts and personal program revisions stored on this device, including those that ' +
  'are not synchronized yet. No access token, no settings, no unfinished workout and no draft.';

export type BackupFile = {
  format: typeof BACKUP_FORMAT;
  backupVersion: typeof BACKUP_VERSION;
  /** UTC timestamp of the export. */
  createdAt: string;
  contents: string;
  sessionSchemaVersion: number;
  programRevisionSchemaVersion: number;
  counts: {
    sessions: number;
    notSynchronized: number;
    /** Programs and revisions in the file, and revisions not confirmed in the repository. */
    programs: number;
    programRevisions: number;
    programRevisionsNotSynchronized: number;
  };
  /** Ids of the workouts that were not confirmed in the repository when the file was made. */
  notSynchronized: string[];
  sessions: WorkoutSession[];
  /** Ids of the program revisions that were not confirmed in the repository. */
  programRevisionsNotSynchronized: string[];
  /** Every revision of every personal program, oldest first, so that each history is complete. */
  programs: ProgramRevision[];
};

/** The file is not a backup of this app, or is damaged as a whole. */
export class BackupFormatError extends Error {
  constructor(readonly reason: 'not-json' | 'not-a-backup' | 'newer-version') {
    super(`Not a usable backup file: ${reason}.`);
    this.name = 'BackupFormatError';
  }
}

export function createBackup(input: {
  sessions: readonly WorkoutSession[];
  notSynchronized: ReadonlySet<string>;
  /** Revisions to keep. Revisions that were set aside after a conflict are not part of it. */
  programs?: readonly ProgramRevision[];
  programsNotSynchronized?: ReadonlySet<string>;
  createdAt: string;
}): string {
  // Decoding again guarantees canonical, valid content and drops anything unexpected.
  const sessions = input.sessions.map((session) => decodeSession(session)).sort(newestFirst);
  const notSynchronized = sessions
    .map((session) => session.id)
    .filter((id) => input.notSynchronized.has(id));
  const programs = (input.programs ?? [])
    .map((revision) => decodeProgramRevision(revision))
    .sort((a, b) => a.programId.localeCompare(b.programId) || a.revision - b.revision);
  const programsNotSynchronized = programs
    .map((revision) => revision.revisionId)
    .filter((id) => input.programsNotSynchronized?.has(id));
  const file: BackupFile = {
    format: BACKUP_FORMAT,
    backupVersion: BACKUP_VERSION,
    createdAt: input.createdAt,
    contents: CONTENTS,
    sessionSchemaVersion: SESSION_SCHEMA_VERSION,
    programRevisionSchemaVersion: PROGRAM_REVISION_SCHEMA_VERSION,
    counts: {
      sessions: sessions.length,
      notSynchronized: notSynchronized.length,
      programs: new Set(programs.map((revision) => revision.programId)).size,
      programRevisions: programs.length,
      programRevisionsNotSynchronized: programsNotSynchronized.length,
    },
    notSynchronized,
    sessions,
    programRevisionsNotSynchronized: programsNotSynchronized,
    programs,
  };
  return `${JSON.stringify(file, null, 2)}\n`;
}

export const backupFileName = (localDate: string): string =>
  `workout-tracker-backup-${localDate}.json`;

export type ParsedBackup = {
  createdAt: string | null;
  /** Valid workouts in file order. The same id may occur more than once in a damaged file. */
  sessions: WorkoutSession[];
  /** Entries that are not valid workouts. They are reported and never stored. */
  invalid: number;
  /** Workouts written by a newer version of the app. */
  unsupported: number;
  /** Program revisions in file order; the same id may occur more than once in a damaged file. */
  revisions: ProgramRevision[];
  invalidRevisions: number;
  unsupportedRevisions: number;
};

/**
 * Reads a backup file. The envelope must be valid; each workout is validated on its own, so one
 * damaged entry does not make the others unusable.
 */
export function parseBackup(text: string): ParsedBackup {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new BackupFormatError('not-json');
  }
  if (!isRecord(value) || value['format'] !== BACKUP_FORMAT) {
    throw new BackupFormatError('not-a-backup');
  }
  const version = value['backupVersion'];
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new BackupFormatError('not-a-backup');
  }
  if (version > BACKUP_VERSION) throw new BackupFormatError('newer-version');
  const entries = value['sessions'];
  if (!Array.isArray(entries)) throw new BackupFormatError('not-a-backup');

  const result: ParsedBackup = {
    createdAt: typeof value['createdAt'] === 'string' ? value['createdAt'] : null,
    sessions: [],
    invalid: 0,
    unsupported: 0,
    revisions: [],
    invalidRevisions: 0,
    unsupportedRevisions: 0,
  };
  // Version 1 has no programs. In version 2 the list is part of the envelope.
  const revisionEntries = version >= 2 ? value['programs'] : [];
  if (!Array.isArray(revisionEntries)) throw new BackupFormatError('not-a-backup');
  for (const entry of revisionEntries) {
    try {
      result.revisions.push(decodeProgramRevision(entry));
    } catch (error) {
      if (error instanceof UnsupportedProgramVersionError) result.unsupportedRevisions += 1;
      else if (error instanceof DecodeError) result.invalidRevisions += 1;
      else throw error;
    }
  }
  for (const entry of entries) {
    try {
      result.sessions.push(decodeSession(entry));
    } catch (error) {
      if (error instanceof UnsupportedVersionError) result.unsupported += 1;
      else if (error instanceof DecodeError) result.invalid += 1;
      else throw error;
    }
  }
  return result;
}
