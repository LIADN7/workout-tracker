import { HistoryService } from '../application/historyService.ts';
import { RestTimerService } from '../application/restTimerService.ts';
import { WorkoutService } from '../application/workoutService.ts';
import { abcProgram, exerciseCatalog } from '../content/library.ts';
import { LocalDatabase } from '../data/local/database.ts';
import { IndexedDbPreferenceStore } from '../data/local/indexedDbPreferenceStore.ts';
import { IndexedDbWorkoutStore } from '../data/local/indexedDbWorkoutStore.ts';
import type { Services } from '../features/shared/services.ts';
import { WebAudioChime, type Chime } from '../platform/chime.ts';
import { requestPersistentStorage } from '../platform/persistentStorage.ts';

/** Browser facilities that tests replace. */
export type Platform = {
  database: LocalDatabase;
  chime: Chime;
  now: () => number;
  timeZone: () => string;
};

/** Composition root: the only place where concrete implementations are chosen. */
export function createServices(platform: Partial<Platform> = {}): Services {
  const {
    database = new LocalDatabase(),
    chime = new WebAudioChime(),
    now = () => Date.now(),
    timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone,
  } = platform;
  const store = new IndexedDbWorkoutStore(database);
  const history = new HistoryService(store);
  return {
    program: abcProgram,
    catalog: exerciseCatalog,
    history,
    workout: new WorkoutService({
      store,
      history,
      program: abcProgram,
      catalog: exerciseCatalog,
      now,
      timeZone,
      protectStorage: () => void requestPersistentStorage(),
    }),
    timer: new RestTimerService({
      preferences: new IndexedDbPreferenceStore(database),
      chime,
      now,
    }),
    now,
    timeZone,
  };
}

/** Loads persisted state and keeps it current when the user returns to the page. */
export function startServices({ workout, history, timer }: Services): void {
  void history.reload();
  void workout.load();
  void timer.load();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    timer.tick();
    void workout.refresh();
    void history.reload();
  });
}
