import { AppShell } from '../../components/AppShell.tsx';
import { Icon } from '../../components/Icon.tsx';
import { localDateOf } from '../../domain/identity.ts';
import { routeHref } from '../../navigation/router.ts';
import { BottomNav } from '../shared/BottomNav.tsx';
import { formatDaysAgo } from '../shared/format.ts';
import { useObservable, useServices } from '../shared/services.ts';
import { SyncNotice } from '../shared/SyncNotice.tsx';
import { WorkoutStorageNotice } from '../shared/WorkoutStorageNotice.tsx';

/** Manual choice between the workout days of the program. No schedule is enforced. */
export function HomeScreen() {
  const { program, history, now, timeZone } = useServices();
  const historyState = useObservable(history.state);
  const sessions = historyState.status === 'ready' ? historyState.sessions : [];
  const today = localDateOf(now(), timeZone());

  return (
    <AppShell
      title="מעקב אימונים"
      subtitle="איזה אימון עושים היום?"
      bottom={<BottomNav current="home" />}
    >
      <WorkoutStorageNotice />
      <ul className="day-list">
        {program.days.map((day) => {
          const exercises = day.groups.flatMap((group) => group.exercises);
          const last = sessions.find(
            (session) => session.program.id === program.id && session.day.id === day.id,
          );
          return (
            <li key={day.id}>
              <a
                className="day-card"
                data-day={day.id}
                href={routeHref({ screen: 'day', dayId: day.id })}
              >
                <span className="day-badge" aria-hidden="true">
                  {day.label}
                </span>
                <span className="day-card__text">
                  <strong>
                    אימון {day.label} · {day.title}
                  </strong>
                  <span>{day.focus}</span>
                  <small>
                    {exercises.length} תרגילים
                    {last && ` · ${formatDaysAgo(last.localDate, today)}`}
                  </small>
                </span>
                <Icon name="forward" />
              </a>
            </li>
          );
        })}
      </ul>
      <details className="card disclosure">
        <summary>
          דגשים לתוכנית
          <Icon name="chevron" />
        </summary>
        <ul className="plain-list">
          {program.guidance.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </details>
      <SyncNotice />
    </AppShell>
  );
}
