import type { WorkoutStore } from '../domain/ports.ts';
import { newestFirst, type WorkoutSession } from '../domain/session.ts';
import { Observable } from './observable.ts';

export type HistoryState =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'ready'; sessions: readonly WorkoutSession[]; unreadable: number };

/** Completed workouts on this device, newest first. */
export class HistoryService {
  readonly state = new Observable<HistoryState>({ status: 'loading' });

  constructor(private readonly store: Pick<WorkoutStore, 'listSessions'>) {}

  async reload(): Promise<void> {
    try {
      this.state.set({ status: 'ready', ...(await this.store.listSessions()) });
    } catch {
      // Keep showing what is already loaded; only an initial failure leaves nothing to show.
      if (this.state.get().status !== 'ready') this.state.set({ status: 'failed' });
    }
  }

  get sessions(): readonly WorkoutSession[] {
    const state = this.state.get();
    return state.status === 'ready' ? state.sessions : [];
  }

  /** Shows a workout that was just completed without waiting for a reload. */
  add(session: WorkoutSession): void {
    const state = this.state.get();
    if (state.status !== 'ready') {
      // Showing only this workout would look as if the earlier ones were gone.
      void this.reload();
      return;
    }
    const others = state.sessions.filter((item) => item.id !== session.id);
    this.state.set({ ...state, sessions: [...others, session].sort(newestFirst) });
  }
}
