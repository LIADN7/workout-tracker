import { BackupService } from '../application/backupService.ts';
import { HistoryService } from '../application/historyService.ts';
import { ProgramService } from '../application/programService.ts';
import { RestTimerService } from '../application/restTimerService.ts';
import { WorkoutService } from '../application/workoutService.ts';
import { TokenSession } from '../auth/tokenSession.ts';
import {
  builtInPrograms,
  builtInTemplates,
  DEFAULT_PROGRAM_ID,
  exerciseCatalog,
} from '../content/library.ts';
import { LocalDatabase } from '../data/local/database.ts';
import { IndexedDbPreferenceStore } from '../data/local/indexedDbPreferenceStore.ts';
import { IndexedDbProgramStore } from '../data/local/indexedDbProgramStore.ts';
import { IndexedDbSyncStore } from '../data/local/indexedDbSyncStore.ts';
import { IndexedDbWorkoutStore } from '../data/local/indexedDbWorkoutStore.ts';
import { GitHubStore } from '../data/remote/gitHubStore.ts';
import { legacyPlanOf } from '../domain/workoutPlan.ts';
import type { Services } from '../features/shared/services.ts';
import { WebAudioChime, type Chime } from '../platform/chime.ts';
import { requestPersistentStorage } from '../platform/persistentStorage.ts';
import { createUnloadGuard } from '../platform/unloadGuard.ts';
import { SyncService } from '../sync/syncService.ts';

/** Browser facilities that tests replace. */
export type Platform = {
  database: LocalDatabase;
  chime: Chime;
  now: () => number;
  timeZone: () => string;
  fetch: typeof fetch;
  sleep: (ms: number) => Promise<void>;
};

/** Composition root: the only place where concrete implementations are chosen. */
export function createServices(platform: Partial<Platform> = {}): Services {
  const {
    database = new LocalDatabase(),
    chime = new WebAudioChime(),
    now = () => Date.now(),
    timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    fetch = (input, init) => globalThis.fetch(input, init),
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  } = platform;
  const store = new IndexedDbWorkoutStore(database);
  const preferences = new IndexedDbPreferenceStore(database);
  const history = new HistoryService(store);
  const session = new TokenSession();
  const syncStore = new IndexedDbSyncStore(database);
  const sync = new SyncService({
    store: syncStore,
    remote: new GitHubStore(session, { fetch, now }),
    session,
    onImported: () => history.reload(),
    onProgramsChanged: () => programs.load(),
    now,
    sleep,
  });
  const programStore = new IndexedDbProgramStore(database);
  const programs = new ProgramService({
    store: programStore,
    preferences,
    catalog: exerciseCatalog,
    templates: builtInTemplates,
    defaultProgramId: DEFAULT_PROGRAM_ID,
    now,
    onSaved: () => void sync.programSaved(),
  });
  return {
    catalog: exerciseCatalog,
    programs,
    history,
    workout: new WorkoutService({
      store,
      history,
      catalog: exerciseCatalog,
      legacyPlan: (workout) => legacyPlanOf(workout, builtInPrograms),
      now,
      timeZone,
      protectStorage: () => void requestPersistentStorage(),
      onCompleted: (sessionId) => void sync.workoutCompleted(sessionId),
    }),
    timer: new RestTimerService({
      preferences,
      chime,
      now,
    }),
    sync,
    backup: new BackupService({
      store,
      programs: programStore,
      history,
      notSynchronized: async () =>
        new Set((await syncStore.load()).outbox.map((entry) => entry.sessionId)),
      // Reads the bookkeeping again and uploads the restored workouts if connected.
      onRestored: () => void sync.resumed(),
      onProgramsRestored: () => programs.load(),
      now,
      timeZone,
    }),
    now,
    timeZone,
  };
}

/** Loads persisted state and keeps it current when the user returns to the page. */
export function startServices({ workout, history, timer, sync, programs }: Services): void {
  void history.reload();
  void programs.load();
  void workout.load();
  void timer.load();
  void sync.load();
  window.addEventListener('online', () => void sync.online());

  // Leaving the page while a change is still being written could lose it: ask first.
  const guard = createUnloadGuard();
  const updateGuard = () => guard(workout.hasUnsavedChanges() || timer.pendingWrites.get() > 0);
  workout.state.subscribe(updateGuard);
  timer.pendingWrites.subscribe(updateGuard);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    timer.tick();
    void workout.refresh();
    void history.reload();
    void programs.load();
    void sync.resumed();
  });
}
