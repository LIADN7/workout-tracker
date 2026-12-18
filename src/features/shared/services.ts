import { createContext, useContext, useSyncExternalStore } from 'react';
import type { BackupService } from '../../application/backupService.ts';
import type { HistoryService } from '../../application/historyService.ts';
import type { Observable } from '../../application/observable.ts';
import type { ActiveProgram, ProgramService } from '../../application/programService.ts';
import type { RestTimerService } from '../../application/restTimerService.ts';
import type { WorkoutService } from '../../application/workoutService.ts';
import type { ExerciseCatalog } from '../../domain/exercise.ts';
import type { SyncService } from '../../sync/syncService.ts';

/** Everything a screen may use. Created once by the composition root and replaced in tests. */
export type Services = {
  catalog: ExerciseCatalog;
  programs: ProgramService;
  workout: WorkoutService;
  history: HistoryService;
  timer: RestTimerService;
  sync: SyncService;
  backup: BackupService;
  now: () => number;
  timeZone: () => string;
};

export const ServicesContext = createContext<Services | null>(null);

export function useServices(): Services {
  const services = useContext(ServicesContext);
  if (!services) throw new Error('ServicesContext is missing.');
  return services;
}

export const useObservable = <T>(observable: Observable<T>): T =>
  useSyncExternalStore(observable.subscribe, observable.get);

/** The program that workouts start from on this device. */
export function useActiveProgram(): ActiveProgram {
  const { programs } = useServices();
  return useObservable(programs.state).active;
}
