import { backupFileName, createBackup, parseBackup } from '../domain/backup.ts';
import { localDateOf } from '../domain/identity.ts';
import type { RestoreOutcome, WorkoutStore } from '../domain/ports.ts';
import { canonicalSession, type WorkoutSession } from '../domain/session.ts';
import type { HistoryService } from './historyService.ts';

export type BackupExport = {
  fileName: string;
  content: string;
  sessions: number;
  notSynchronized: number;
  /** Local records that failed validation and are therefore not in the file. */
  unreadable: number;
};

/** What a backup file would add, computed without changing anything. */
export type RestorePreview = {
  createdAt: string | null;
  sessions: readonly WorkoutSession[];
  added: number;
  identical: number;
  conflicts: number;
  invalid: number;
  unsupported: number;
};

type Dependencies = {
  store: Pick<WorkoutStore, 'listSessions' | 'restoreSessions'>;
  history: HistoryService;
  /** Ids of the workouts that are not confirmed in the repository. */
  notSynchronized: () => Promise<ReadonlySet<string>>;
  /** Restored workouts were stored: the synchronization bookkeeping must be read again. */
  onRestored: () => void;
  now: () => number;
  timeZone: () => string;
};

/** Manual export and import of completed workouts as a JSON file. Purely local. */
export class BackupService {
  constructor(private readonly deps: Dependencies) {}

  async createExport(): Promise<BackupExport> {
    const { store, now, timeZone } = this.deps;
    const [{ sessions, unreadable }, pending] = await Promise.all([
      store.listSessions(),
      this.deps.notSynchronized(),
    ]);
    const notSynchronized = sessions.filter((session) => pending.has(session.id)).length;
    const at = now();
    return {
      fileName: backupFileName(localDateOf(at, timeZone())),
      content: createBackup({
        sessions,
        notSynchronized: pending,
        createdAt: new Date(at).toISOString(),
      }),
      sessions: sessions.length,
      notSynchronized,
      unreadable,
    };
  }

  /** Validates a file and compares it with this device. Throws `BackupFormatError`. */
  async preview(text: string): Promise<RestorePreview> {
    const parsed = parseBackup(text);
    const { sessions: local } = await this.deps.store.listSessions();
    const known = new Map(local.map((session) => [session.id, canonicalSession(session)]));
    const preview: RestorePreview = {
      createdAt: parsed.createdAt,
      sessions: parsed.sessions,
      added: 0,
      identical: 0,
      conflicts: 0,
      invalid: parsed.invalid,
      unsupported: parsed.unsupported,
    };
    for (const session of parsed.sessions) {
      const content = canonicalSession(session);
      const existing = known.get(session.id);
      if (existing === undefined) {
        preview.added += 1;
        known.set(session.id, content);
      } else if (existing === content) {
        preview.identical += 1;
      } else {
        preview.conflicts += 1;
      }
    }
    return preview;
  }

  /** Adds the workouts of a preview that this device does not hold. Never replaces any. */
  async restore(preview: RestorePreview): Promise<RestoreOutcome> {
    const outcome = await this.deps.store.restoreSessions(preview.sessions);
    if (outcome.added.length > 0) {
      await this.deps.history.reload();
      this.deps.onRestored();
    }
    return outcome;
  }
}
