import { describe, expect, it } from 'vitest';
import { buildSession, START, testId } from '../test/workouts.ts';
import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  BackupFormatError,
  backupFileName,
  createBackup,
  parseBackup,
} from './backup.ts';
import { SESSION_SCHEMA_VERSION } from './session.ts';

const first = buildSession({
  id: testId(1),
  day: 'a',
  slots: { 'machine-chest-press': { kg: 40 } },
});
const second = buildSession({ id: testId(2), day: 'c', now: START + 86_400_000 });
const createdAt = '2026-03-12T10:00:00.000Z';

const backupOf = (notSynchronized: string[] = []) =>
  createBackup({ sessions: [first, second], notSynchronized: new Set(notSynchronized), createdAt });

describe('backup files', () => {
  it('state their format, versions and contents explicitly', () => {
    const file = JSON.parse(backupOf([testId(2)])) as Record<string, unknown>;
    expect(file).toMatchObject({
      format: BACKUP_FORMAT,
      backupVersion: BACKUP_VERSION,
      sessionSchemaVersion: SESSION_SCHEMA_VERSION,
      createdAt,
      counts: { sessions: 2, notSynchronized: 1 },
      notSynchronized: [testId(2)],
    });
    expect(file['contents']).toMatch(/No access token/);
  });

  it('keep every workout with its stable id and exact content, newest first', () => {
    expect(parseBackup(backupOf()).sessions).toEqual([second, first]);
  });

  it('contain nothing but the documented fields', () => {
    expect(Object.keys(JSON.parse(backupOf()) as object).sort()).toEqual(
      [
        'backupVersion',
        'contents',
        'counts',
        'createdAt',
        'format',
        'notSynchronized',
        'programRevisionSchemaVersion',
        'programRevisionsNotSynchronized',
        'programs',
        'sessionSchemaVersion',
        'sessions',
      ].sort(),
    );
  });

  it('are named by the local date', () => {
    expect(backupFileName('2026-03-12')).toBe('workout-tracker-backup-2026-03-12.json');
  });
});

describe('reading a backup', () => {
  const reason = (text: string) => {
    try {
      parseBackup(text);
      return null;
    } catch (error) {
      return error instanceof BackupFormatError ? error.reason : error;
    }
  };

  it('refuses anything that is not a backup of this app', () => {
    expect(reason('not json')).toBe('not-json');
    expect(reason('[]')).toBe('not-a-backup');
    expect(reason(JSON.stringify({ format: 'other', backupVersion: 1, sessions: [] }))).toBe(
      'not-a-backup',
    );
    expect(reason(JSON.stringify({ format: BACKUP_FORMAT, backupVersion: 1 }))).toBe(
      'not-a-backup',
    );
    expect(reason(JSON.stringify({ format: BACKUP_FORMAT, sessions: [] }))).toBe('not-a-backup');
  });

  it('refuses a file from a newer version instead of guessing', () => {
    const file = { format: BACKUP_FORMAT, backupVersion: BACKUP_VERSION + 1, sessions: [] };
    expect(reason(JSON.stringify(file))).toBe('newer-version');
  });

  it('skips and counts damaged or newer workouts but keeps the valid ones', () => {
    const file = JSON.parse(backupOf()) as { sessions: unknown[] };
    file.sessions.push({ ...first, id: 'not-a-uuid' }, { ...first, schemaVersion: 99 }, 'text');
    const parsed = parseBackup(JSON.stringify(file));
    expect(parsed.sessions).toEqual([second, first]);
    expect(parsed).toMatchObject({ invalid: 2, unsupported: 1, createdAt });
  });

  it('accepts a backup regardless of formatting', () => {
    const compact = JSON.stringify(JSON.parse(backupOf()));
    expect(parseBackup(compact).sessions).toEqual([second, first]);
  });
});
