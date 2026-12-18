import type { TokenProblem, TokenSession } from '../auth/tokenSession.ts';
import { Observable } from '../application/observable.ts';
import { DecodeError } from '../domain/decode.ts';
import { RemoteError, type RemoteErrorKind, type RemoteStore } from '../domain/remote.ts';
import {
  canonicalSession,
  parseSession,
  serializeSession,
  sessionPath,
  UnsupportedVersionError,
  type WorkoutSession,
} from '../domain/session.ts';
import { conflictedWork, resolveLineage } from '../domain/programLineage.ts';
import {
  canonicalRevision,
  isProgramPath,
  parseRevision,
  revisionPath,
  serializeRevision,
  UnsupportedProgramVersionError,
  type ProgramRevision,
} from '../domain/programRevision.ts';
import type { KnownFile, OutboxEntry, SyncStore } from '../domain/sync.ts';
import { backoffMs } from './backoff.ts';

/** Pause between two writes, as GitHub asks of clients that create content. */
const WRITE_INTERVAL_MS = 1000;
const PARALLEL_READS = 5;
/** Returning to the app triggers a sync, but not more often than this. */
const MIN_REFRESH_MS = 60_000;
/** A listing may briefly lag behind a write, so a fresh file is not reported as removed. */
const LISTING_LAG_MS = 10 * 60_000;

export type SyncProblem = RemoteErrorKind | 'local-storage';

export type SyncState = {
  connection: 'disconnected' | 'connecting' | 'connected';
  syncing: boolean;
  /** Why the last attempt failed. `write` means that reading works but saving does not. */
  problem: { kind: SyncProblem; during: 'connect' | 'read' | 'write' } | null;
  /** When the next automatic attempt is due; `null` if none is planned. */
  retryAt: number | null;
  lastSyncAt: string | null;
  /** Whether `outbox` is known. Until then nothing may be presented as synchronized. */
  loaded: boolean;
  /** Workouts that are not confirmed in the repository, by id. */
  outbox: ReadonlyMap<string, OutboxEntry>;
  /**
   * Workouts that the repository is known to hold exactly, by id. Only these may be shown as
   * synchronized: a workout in neither set (for example one that reached the history before the
   * bookkeeping was read again) is treated as not synchronized.
   */
  confirmed: ReadonlySet<string>;
  /** Repository files that this version cannot use. */
  unusableFiles: readonly KnownFile[];
  /** Personal program revisions that will be uploaded as soon as that is possible. */
  programsWaiting: number;
  /** Programs with device-only work that needs a decision: a conflict, or a refused upload. */
  programsNeedingAttention: number;
};

type Dependencies = {
  store: SyncStore;
  remote: RemoteStore;
  session: TokenSession;
  /** Called after workouts from other devices were added locally. */
  onImported: () => Promise<void>;
  /** Called after program revisions were added, uploaded or confirmed. */
  onProgramsChanged: () => Promise<void>;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
};

/**
 * Keeps local workouts and the repository in step while the app is open. Every workout is stored
 * locally first; this service only ever adds files remotely and workouts locally. Nothing is
 * overwritten or deleted on either side, so every step can be repeated safely after an
 * interruption at any point.
 */
export class SyncService {
  readonly state = new Observable<SyncState>({
    connection: 'disconnected',
    syncing: false,
    problem: null,
    retryAt: null,
    lastSyncAt: null,
    loaded: false,
    outbox: new Map(),
    confirmed: new Set(),
    unusableFiles: [],
    programsWaiting: 0,
    programsNeedingAttention: 0,
  });
  #connection: AbortController | null = null;
  #running: Promise<void> | null = null;
  #again = false;
  #failures = 0;
  #retryTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly deps: Dependencies) {}

  /** Loads the bookkeeping. Works without any connection. */
  async load(): Promise<void> {
    try {
      const [{ outbox, files, lastSyncAt }, { revisions }] = await Promise.all([
        this.deps.store.load(),
        this.deps.store.loadPrograms(),
      ]);
      const programs = summarize(revisions);
      const { problem } = this.state.get();
      this.#patch({
        loaded: true,
        // Storage works again.
        problem: problem?.kind === 'local-storage' ? null : problem,
        outbox: new Map(outbox.map((entry) => [entry.sessionId, entry])),
        confirmed: new Set(
          files.flatMap(({ status, sessionId }) =>
            status === 'imported' && sessionId !== null ? [sessionId] : [],
          ),
        ),
        unusableFiles: files.filter(
          ({ status }) => status === 'malformed' || status === 'unsupported',
        ),
        lastSyncAt,
        programsWaiting: programs.waiting,
        programsNeedingAttention: programs.attention,
      });
    } catch {
      this.#patch({ loaded: false, problem: { kind: 'local-storage', during: 'read' } });
    }
  }

  /**
   * Validates a token against the repository and keeps it in memory only if it works. Returns a
   * problem with the text itself; everything else is reported through `state`.
   */
  async connect(token: string): Promise<TokenProblem | null> {
    this.disconnect();
    const problem = this.deps.session.open(token);
    if (problem) return problem;

    const connection = new AbortController();
    this.#connection = connection;
    this.#patch({ connection: 'connecting' });
    try {
      await this.deps.remote.check(connection.signal);
      if (connection.signal.aborted) return null;
      this.#patch({ connection: 'connected' });
      void this.sync();
    } catch (error) {
      if (!connection.signal.aborted) this.#end({ kind: kindOf(error), during: 'connect' });
    }
    return null;
  }

  /** Forgets the token and stops all network activity. Local data stays as it is. */
  disconnect(): void {
    this.#end(null);
  }

  /** A workout was completed: show it as pending and upload it if possible. */
  async workoutCompleted(sessionId: string): Promise<void> {
    const outbox = new Map(this.state.get().outbox).set(sessionId, { sessionId, issue: null });
    this.#patch({ outbox });
    await this.load();
    await this.#syncUnlessWaiting();
  }

  /** A program revision was saved: upload it if possible. */
  async programSaved(): Promise<void> {
    await this.load();
    await this.#syncUnlessWaiting();
  }

  /** Tries a program revision with an issue once more, at the user's request. */
  async retryRevision(revisionId: string): Promise<void> {
    await this.deps.store.setRevisionIssue(revisionId, null);
    await this.load();
    await this.sync();
  }

  /** The network is back. */
  async online(): Promise<void> {
    await this.#syncUnlessWaiting();
  }

  /** The app is visible again; another tab may have completed a workout meanwhile. */
  async resumed(): Promise<void> {
    await this.load();
    const { lastSyncAt, outbox } = this.state.get();
    const age = this.deps.now() - (lastSyncAt ? Date.parse(lastSyncAt) : 0);
    const pending =
      [...outbox.values()].some((entry) => entry.issue === null) ||
      this.state.get().programsWaiting > 0;
    if (pending || age >= MIN_REFRESH_MS) await this.#syncUnlessWaiting();
  }

  /** Synchronizes now. Calls during a run are merged into one further run. */
  sync(): Promise<void> {
    if (this.#running) {
      this.#again = true;
      return this.#running;
    }
    const connection = this.#connection;
    if (!connection || this.state.get().connection !== 'connected') return Promise.resolve();
    this.#running = this.#run(connection.signal).finally(() => {
      this.#running = null;
      // The request arrived while a run of an earlier, now closed connection was ending.
      if (this.#again) return this.sync();
      return undefined;
    });
    return this.#running;
  }

  /** Tries a workout with an issue once more, at the user's request. */
  async retry(sessionId: string): Promise<void> {
    await this.deps.store.setIssue(sessionId, null);
    await this.load();
    await this.sync();
  }

  /** Automatic triggers respect a waiting time that the server asked for. */
  async #syncUnlessWaiting(): Promise<void> {
    const { problem, retryAt } = this.state.get();
    const waiting = problem?.kind === 'rate-limited' && (retryAt ?? 0) > this.deps.now();
    // A missing permission does not fix itself; only an explicit request tries again.
    const blocked = problem !== null && problem.kind !== 'local-storage' && retryAt === null;
    if (!waiting && !blocked) await this.sync();
  }

  async #run(signal: AbortSignal): Promise<void> {
    this.#cancelRetry();
    this.#patch({ syncing: true, problem: null });
    let during: 'read' | 'write' = 'write';
    try {
      do {
        this.#again = false;
        during = 'write';
        await this.#push(signal);
        during = 'read';
        await this.#pull(signal);
        await this.load();
        signal.throwIfAborted();
      } while (this.#again);
      this.#failures = 0;
    } catch (error) {
      if (!signal.aborted) {
        this.#again = false;
        await this.#fail(error, during);
      }
    } finally {
      if (this.#connection?.signal === signal) this.#patch({ syncing: false });
    }
  }

  // Upload ------------------------------------------------------------------

  /**
   * Uploads waiting workouts and then waiting program revisions, one request at a time with a
   * pause between writes, so that nothing is ever written concurrently.
   */
  async #push(signal: AbortSignal): Promise<void> {
    const writes = await this.#pushWorkouts(signal);
    await this.#pushRevisions(signal, writes);
  }

  async #pushWorkouts(signal: AbortSignal): Promise<number> {
    const { store, sleep } = this.deps;
    const { outbox } = await store.load();
    const sessions: WorkoutSession[] = [];
    for (const { sessionId, issue } of outbox) {
      const session = issue === null ? await store.readSession(sessionId) : null;
      if (session) sessions.push(session);
    }
    sessions.sort((a, b) => a.startedAt.localeCompare(b.startedAt));

    for (const [index, session] of sessions.entries()) {
      if (index > 0) await sleep(WRITE_INTERVAL_MS);
      signal.throwIfAborted();
      await this.#upload(session, signal);
      await this.load();
    }
    return sessions.length;
  }

  /**
   * One revision at a time. Which one is next is decided afresh after every upload: a revision is
   * uploaded only when its parent is in the repository, and never while an earlier revision of its
   * program is in conflict, so the repository can never hold a chain with a gap or a fork made by
   * this app.
   */
  async #pushRevisions(signal: AbortSignal, alreadyWritten: number): Promise<void> {
    const { store, sleep } = this.deps;
    const tried = new Set<string>();
    let written = alreadyWritten;
    for (;;) {
      const { revisions } = await store.loadPrograms();
      const next = [...new Set(revisions.map(({ revision }) => revision.programId))]
        .flatMap((programId) => {
          const lineage = resolveLineage(programId, revisions);
          return lineage.next ? [lineage.next] : [];
        })
        .filter(({ revisionId }) => !tried.has(revisionId))
        .sort(
          (a, b) => a.savedAt.localeCompare(b.savedAt) || a.revisionId.localeCompare(b.revisionId),
        )[0];
      if (!next) return;
      tried.add(next.revisionId);
      if (written > 0) await sleep(WRITE_INTERVAL_MS);
      signal.throwIfAborted();
      await this.#uploadRevision(next, signal);
      written += 1;
      await this.load();
      await this.deps.onProgramsChanged();
    }
  }

  async #uploadRevision(revision: ProgramRevision, signal: AbortSignal): Promise<void> {
    const { remote, store } = this.deps;
    const path = revisionPath(revision);
    try {
      const sha = await remote.create(path, serializeRevision(revision), signal);
      await store.confirmRevision(revision.revisionId, { path, sha }, this.#timestamp());
    } catch (error) {
      if (!(error instanceof RemoteError)) throw error;
      if (error.kind !== 'conflict' && error.kind !== 'rejected') throw error;
      // As with workouts, only the stored content tells an earlier attempt whose answer was lost
      // from a different revision that holds this number.
      const existing = await remote.find(path, signal);
      if (existing === null) {
        if (error.kind === 'conflict') throw new RemoteError('server');
        await store.setRevisionIssue(revision.revisionId, 'rejected');
      } else if (isSameRevision(existing.content, revision)) {
        await store.confirmRevision(
          revision.revisionId,
          { path, sha: existing.sha },
          this.#timestamp(),
        );
      } else {
        await store.setRevisionIssue(revision.revisionId, 'conflict');
      }
    }
  }

  async #upload(session: WorkoutSession, signal: AbortSignal): Promise<void> {
    const { remote, store } = this.deps;
    const path = sessionPath(session);
    try {
      const sha = await remote.create(path, serializeSession(session), signal);
      await store.confirm(session.id, { path, sha }, this.#timestamp());
    } catch (error) {
      if (!(error instanceof RemoteError)) throw error;
      if (error.kind !== 'conflict' && error.kind !== 'rejected') throw error;
      // The refusal does not say why. Only the stored content can tell an earlier successful
      // attempt, whose response was lost, from a genuine conflict.
      const existing = await remote.find(path, signal);
      if (existing === null) {
        // 409 without a file means that the branch moved: a temporary condition.
        if (error.kind === 'conflict') throw new RemoteError('server');
        await store.setIssue(session.id, 'rejected');
      } else if (isSameWorkout(existing.content, session)) {
        await store.confirm(session.id, { path, sha: existing.sha }, this.#timestamp());
      } else {
        await store.setIssue(session.id, 'conflict');
      }
    }
  }

  // Download ----------------------------------------------------------------

  async #pull(signal: AbortSignal): Promise<void> {
    const { remote, store, now } = this.deps;
    const { files: known, etag } = await store.load();
    const listing = await remote.list(etag, signal);
    if (listing === null) {
      await store.finishPull({ etag, at: this.#timestamp(), removed: [] });
      return;
    }

    const knownByPath = new Map(known.map((file) => [file.path, file]));
    const changed = listing.files.filter(({ path, sha }) => knownByPath.get(path)?.sha !== sha);
    let added = false;
    let programsAdded = false;
    try {
      for (let start = 0; start < changed.length; start += PARALLEL_READS) {
        const batch = changed.slice(start, start + PARALLEL_READS);
        const results = await Promise.all(
          batch.map(async (file) => ({ file, content: await this.#read(file, signal) })),
        );
        for (const { file, content } of results) {
          signal.throwIfAborted();
          if (typeof content === 'string') {
            await store.recordUnusable(file, content, this.#timestamp());
          } else if ('revision' in content) {
            const result = await store.importRevision(content.revision, file, this.#timestamp());
            programsAdded ||= result === 'added';
          } else if (
            (await store.importSession(content.session, file, this.#timestamp())) === 'added'
          ) {
            added = true;
          }
        }
      }
    } finally {
      if (added) await this.deps.onImported();
      if (programsAdded) await this.deps.onProgramsChanged();
    }

    const listed = new Set(listing.files.map((file) => file.path));
    const missing = known.filter(({ path }) => !listed.has(path));
    const removed = missing.filter(
      ({ confirmedAt }) => now() - Date.parse(confirmedAt) > LISTING_LAG_MS,
    );
    // The ETag is kept only once everything behind it is processed; otherwise the next pull must
    // receive the full listing again.
    const complete = removed.length === missing.length;
    await store.finishPull({
      etag: complete ? listing.etag : null,
      at: this.#timestamp(),
      removed,
    });
  }

  /** Remote content is untrusted: it is validated completely before anything is stored. */
  async #read(
    file: { path: string; sha: string },
    signal: AbortSignal,
  ): Promise<
    { session: WorkoutSession } | { revision: ProgramRevision } | 'malformed' | 'unsupported'
  > {
    try {
      const text = await this.deps.remote.read(file, signal);
      if (isProgramPath(file.path)) {
        // A revision is accepted only at the path its own content names.
        const revision = parseRevision(text);
        return revisionPath(revision) === file.path ? { revision } : 'malformed';
      }
      const session = parseSession(text);
      return sessionPath(session) === file.path ? { session } : 'malformed';
    } catch (error) {
      if (error instanceof UnsupportedVersionError) return 'unsupported';
      if (error instanceof UnsupportedProgramVersionError) return 'unsupported';
      if (error instanceof DecodeError) return 'malformed';
      throw error;
    }
  }

  // State -------------------------------------------------------------------

  async #fail(error: unknown, during: 'read' | 'write'): Promise<void> {
    await this.load();
    const kind = kindOf(error);
    if (kind === 'unauthorized') {
      this.#end({ kind, during });
      return;
    }
    const transient = error instanceof RemoteError && error.transient;
    let retryAt: number | null = null;
    if (transient) {
      this.#failures += 1;
      const now = this.deps.now();
      retryAt = Math.max(error.retryAt ?? 0, now + backoffMs(this.#failures));
      this.#retryTimer = setTimeout(() => void this.sync(), retryAt - now);
    }
    this.#patch({ problem: { kind, during }, retryAt });
  }

  #end(problem: SyncState['problem']): void {
    this.#connection?.abort(new Error('Disconnected.'));
    this.#connection = null;
    this.deps.session.close();
    this.#cancelRetry();
    this.#failures = 0;
    this.#patch({ connection: 'disconnected', syncing: false, problem });
  }

  #cancelRetry(): void {
    if (this.#retryTimer !== null) clearTimeout(this.#retryTimer);
    this.#retryTimer = null;
    this.#patch({ retryAt: null });
  }

  #timestamp(): string {
    return new Date(this.deps.now()).toISOString();
  }

  #patch(change: Partial<SyncState>): void {
    this.state.set({ ...this.state.get(), ...change });
  }
}

/** Anything that is not a remote error came from the local database. */
const kindOf = (error: unknown): SyncProblem =>
  error instanceof RemoteError ? error.kind : 'local-storage';

/** Counts, for the whole device, what program synchronization still has to do. */
function summarize(revisions: Parameters<typeof resolveLineage>[1]): {
  waiting: number;
  attention: number;
} {
  let waiting = 0;
  let attention = 0;
  for (const programId of new Set(revisions.map(({ revision }) => revision.programId))) {
    const lineage = resolveLineage(programId, revisions);
    const held = lineage.tailIssue?.revisions.length ?? 0;
    waiting += lineage.unconfirmed.length - held;
    if (lineage.tailIssue !== null || conflictedWork(lineage) !== null) attention += 1;
  }
  return { waiting, attention };
}

function isSameRevision(content: string | null, revision: ProgramRevision): boolean {
  try {
    return (
      content !== null && canonicalRevision(parseRevision(content)) === canonicalRevision(revision)
    );
  } catch {
    return false;
  }
}

function isSameWorkout(content: string | null, session: WorkoutSession): boolean {
  try {
    return (
      content !== null && canonicalSession(parseSession(content)) === canonicalSession(session)
    );
  } catch {
    return false;
  }
}
