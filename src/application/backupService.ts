import { backupFileName, createBackup, parseBackup } from '../domain/backup.ts';
import { localDateOf } from '../domain/identity.ts';
import type { ProgramStore, RestoreOutcome, WorkoutStore } from '../domain/ports.ts';
import { planProgramRestore, type ProgramRestoreOutcome } from '../domain/programRestore.ts';
import type { ProgramRevision } from '../domain/programRevision.ts';
import { canonicalSession, type WorkoutSession } from '../domain/session.ts';
import type { HistoryService } from './historyService.ts';

export type BackupExport = {
  fileName: string;
  content: string;
  sessions: number;
  notSynchronized: number;
  /** Local records that failed validation and are therefore not in the file. */
  unreadable: number;
  programs: number;
  programRevisions: number;
  programRevisionsNotSynchronized: number;
};

/** What a restore did: the workouts, and the program revisions under `programs`. */
export type BackupRestoreOutcome = RestoreOutcome & { programs: ProgramRestoreOutcome };

/** What a backup file would add, computed without changing anything. */
export type RestorePreview = {
  createdAt: string | null;
  sessions: readonly WorkoutSession[];
  added: number;
  identical: number;
  conflicts: number;
  invalid: number;
  unsupported: number;
  /** Personal program revisions: what would be added, and what would stay as it is. */
  revisions: readonly ProgramRevision[];
  programs: ProgramRestoreOutcome;
  invalidRevisions: number;
  unsupportedRevisions: number;
};

type Dependencies = {
  store: Pick<WorkoutStore, 'listSessions' | 'restoreSessions'>;
  programs: Pick<ProgramStore, 'load' | 'restoreRevisions'>;
  history: HistoryService;
  /** Ids of the workouts that are not confirmed in the repository. */
  notSynchronized: () => Promise<ReadonlySet<string>>;
  /** Restored workouts or revisions were stored: the synchronization bookkeeping is read again. */
  onRestored: () => void;
  /** Restored program revisions were stored: the programs on screen are read again. */
  onProgramsRestored: () => Promise<void>;
  now: () => number;
  timeZone: () => string;
};

/** Manual export and import of completed workouts as a JSON file. Purely local. */
export class BackupService {
  constructor(private readonly deps: Dependencies) {}

  async createExport(): Promise<BackupExport> {
    const { store, now, timeZone } = this.deps;
    const [{ sessions, unreadable }, pending, programSnapshot] = await Promise.all([
      store.listSessions(),
      this.deps.notSynchronized(),
      this.deps.programs.load(),
    ]);
    const { revisions: programStates, unreadable: unreadablePrograms } = programSnapshot;
    // A revision that was set aside after a conflict lives on in the program made from it.
    const kept = programStates.filter(({ forkedTo }) => forkedTo === null);
    const programsPending = new Set(
      kept.filter(({ confirmed }) => !confirmed).map(({ revision }) => revision.revisionId),
    );
    const notSynchronized = sessions.filter((session) => pending.has(session.id)).length;
    const at = now();
    return {
      fileName: backupFileName(localDateOf(at, timeZone())),
      content: createBackup({
        sessions,
        notSynchronized: pending,
        programs: kept.map(({ revision }) => revision),
        programsNotSynchronized: programsPending,
        createdAt: new Date(at).toISOString(),
      }),
      sessions: sessions.length,
      notSynchronized,
      unreadable: unreadable + unreadablePrograms,
      programs: new Set(kept.map(({ revision }) => revision.programId)).size,
      programRevisions: kept.length,
      programRevisionsNotSynchronized: programsPending.size,
    };
  }

  /** Validates a file and compares it with this device. Throws `BackupFormatError`. */
  async preview(text: string): Promise<RestorePreview> {
    const parsed = parseBackup(text);
    const [{ sessions: local }, { revisions: storedPrograms }] = await Promise.all([
      this.deps.store.listSessions(),
      this.deps.programs.load(),
    ]);
    const { added, identical, conflicts, unlinked } = planProgramRestore(
      storedPrograms.map(({ revision }) => revision),
      parsed.revisions,
    );
    const known = new Map(local.map((session) => [session.id, canonicalSession(session)]));
    const preview: RestorePreview = {
      createdAt: parsed.createdAt,
      sessions: parsed.sessions,
      added: 0,
      identical: 0,
      conflicts: 0,
      invalid: parsed.invalid,
      unsupported: parsed.unsupported,
      revisions: parsed.revisions,
      programs: { added, identical, conflicts, unlinked },
      invalidRevisions: parsed.invalidRevisions,
      unsupportedRevisions: parsed.unsupportedRevisions,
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

  /**
   * Adds the workouts and program revisions of a preview that this device does not hold. Never
   * replaces or deletes any. Restored content is queued for synchronization, not marked as
   * synchronized.
   */
  async restore(preview: RestorePreview): Promise<BackupRestoreOutcome> {
    // Each step finishes its own bookkeeping, so a failure of the second leaves the first complete.
    const sessions = await this.deps.store.restoreSessions(preview.sessions);
    if (sessions.added.length > 0) {
      await this.deps.history.reload();
      this.deps.onRestored();
    }
    const programs = await this.deps.programs.restoreRevisions(preview.revisions);
    if (programs.added > 0) {
      await this.deps.onProgramsRestored();
      this.deps.onRestored();
    }
    return { ...sessions, programs };
  }
}
