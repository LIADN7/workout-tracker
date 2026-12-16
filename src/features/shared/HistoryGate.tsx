import type { ReactNode } from 'react';
import type { WorkoutSession } from '../../domain/session.ts';
import { useObservable, useServices } from './services.ts';

type HistoryGateProps = {
  empty: ReactNode;
  children: (sessions: readonly WorkoutSession[]) => ReactNode;
};

/** Loading, failure, unreadable-record and empty states shared by every history-based screen. */
export function HistoryGate({ empty, children }: HistoryGateProps) {
  const { history } = useServices();
  const state = useObservable(history.state);

  if (state.status === 'loading') return <p role="status">טוען אימונים…</p>;
  if (state.status === 'failed') {
    return (
      <div className="notice notice--error" role="alert">
        <p>לא הצלחנו לקרוא את האימונים השמורים במכשיר. שום דבר לא נמחק.</p>
        <button type="button" className="button" onClick={() => void history.reload()}>
          נסה שוב
        </button>
      </div>
    );
  }
  return (
    <>
      {state.unreadable > 0 && (
        <p className="notice notice--error" role="alert">
          {state.unreadable === 1 ? 'אימון אחד' : `${state.unreadable} אימונים`} במכשיר לא ניתן
          להציג בגרסה הזו. הנתונים לא נמחקו.
        </p>
      )}
      {state.sessions.length === 0 ? (
        <div className="empty">{empty}</div>
      ) : (
        children(state.sessions)
      )}
    </>
  );
}
