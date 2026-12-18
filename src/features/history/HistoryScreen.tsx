import { AppShell } from '../../components/AppShell.tsx';
import { Icon } from '../../components/Icon.tsx';
import { workoutProgress } from '../../domain/activeWorkout.ts';
import type { WorkoutSession } from '../../domain/session.ts';
import { routeHref } from '../../navigation/router.ts';
import { BottomNav } from '../shared/BottomNav.tsx';
import { accentOf, formatDate, formatDuration, formatProgress } from '../shared/format.ts';
import { HistoryGate } from '../shared/HistoryGate.tsx';
import { SyncBadge } from '../shared/SyncBadge.tsx';

export function HistoryScreen() {
  return (
    <AppShell title="היסטוריה" bottom={<BottomNav current="history" />}>
      <HistoryGate
        empty={
          <>
            <h2>עוד אין אימונים</h2>
            <p>אחרי שתסיים אימון הוא יופיע כאן, עם כל מה שתיעדת.</p>
          </>
        }
      >
        {(sessions) => (
          <ul className="session-list">
            {sessions.map((session) => (
              <li key={session.id}>
                <SessionCard session={session} />
              </li>
            ))}
          </ul>
        )}
      </HistoryGate>
    </AppShell>
  );
}

function SessionCard({ session }: { session: WorkoutSession }) {
  const { optionalDone } = workoutProgress(session);
  return (
    <a
      className="session-card"
      data-day={accentOf(session.day.label)}
      href={routeHref({ screen: 'session', sessionId: session.id })}
    >
      <span className="day-badge" aria-hidden="true">
        {session.day.label}
      </span>
      <span className="session-card__text">
        <strong>{formatDate(session.localDate)}</strong>
        <span>
          אימון {session.day.label} · {session.day.title}
        </span>
        <small>
          {formatDuration(session.startedAt, session.completedAt)} · {formatProgress(session)}
          {optionalDone > 0 && ` · ועוד ${optionalDone} רשות`}
        </small>
        <SyncBadge sessionId={session.id} />
      </span>
      <Icon name="forward" />
    </a>
  );
}
