import { DecodeError, isRecord } from './decode.ts';
import {
  decodeSession,
  newestFirst,
  SESSION_SCHEMA_VERSION,
  UnsupportedVersionError,
  type WorkoutSession,
} from './session.ts';

/**
 * Manual backup file of the completed workouts on one device. It is a plain JSON file that the
 * user downloads and keeps; nothing is sent anywhere. It never contains credentials, settings,
 * the active (unfinished) workout or synchronization bookkeeping, only workouts and counts.
 */
export const BACKUP_FORMAT = 'workout-tracker-backup';
export const BACKUP_VERSION = 1;

/** Larger files are refused before they are read; a year of workouts is well below 1 MB. */
export const MAX_BACKUP_BYTES = 20 * 1024 * 1024;

const CONTENTS =
  'Completed workouts stored on this device, including workouts that are not synchronized yet. ' +
  'No access token, no settings and no unfinished workout.';

export type BackupFile = {
  format: typeof BACKUP_FORMAT;
  backupVersion: typeof BACKUP_VERSION;
  /** UTC timestamp of the export. */
  createdAt: string;
  contents: string;
  sessionSchemaVersion: number;
  counts: { sessions: number; notSynchronized: number };
  /** Ids of the workouts that were not confirmed in the repository when the file was made. */
  notSynchronized: string[];
  sessions: WorkoutSession[];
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
  createdAt: string;
}): string {
  // Decoding again guarantees canonical, valid content and drops anything unexpected.
  const sessions = input.sessions.map((session) => decodeSession(session)).sort(newestFirst);
  const notSynchronized = sessions
    .map((session) => session.id)
    .filter((id) => input.notSynchronized.has(id));
  const file: BackupFile = {
    format: BACKUP_FORMAT,
    backupVersion: BACKUP_VERSION,
    createdAt: input.createdAt,
    contents: CONTENTS,
    sessionSchemaVersion: SESSION_SCHEMA_VERSION,
    counts: { sessions: sessions.length, notSynchronized: notSynchronized.length },
    notSynchronized,
    sessions,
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
  };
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
