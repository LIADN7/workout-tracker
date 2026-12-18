import { AppShell } from '../../components/AppShell.tsx';
import { Icon } from '../../components/Icon.tsx';
import { localDateOf } from '../../domain/identity.ts';
import { templateDerivativeId } from '../../domain/programRevision.ts';
import { routeHref } from '../../navigation/router.ts';
import { BottomNav } from '../shared/BottomNav.tsx';
import { accentOf, formatDaysAgo } from '../shared/format.ts';
import { useObservable, useServices } from '../shared/services.ts';
import { SyncNotice } from '../shared/SyncNotice.tsx';
import { WorkoutStorageNotice } from '../shared/WorkoutStorageNotice.tsx';

const SELECTION_ISSUE_TEXT = {
  missing: 'התוכנית שבחרת לא נמצאה במכשיר הזה. מוצגת תוכנית ABC.',
  archived: 'התוכנית שבחרת נמצאת בארכיון. מוצגת תוכנית ABC.',
  'needs-newer-app': 'התוכנית שבחרת דורשת גרסה חדשה יותר של האפליקציה. מוצגת תוכנית ABC.',
} as const;

/** Manual choice between the workout days of the program. No schedule is enforced. */
export function HomeScreen() {
  const { programs, history, now, timeZone } = useServices();
  const { active, selectionIssue } = useObservable(programs.state);
  const { program } = active;
  const historyState = useObservable(history.state);
  const sessions = historyState.status === 'ready' ? historyState.sessions : [];
  const today = localDateOf(now(), timeZone());
  // A template and its personalized version are one program to the user: workouts done with either
  // count for "last done".
  const sameProgram = new Set([
    program.id,
    templateDerivativeId(program.id),
    programs.templateOf(program.id)?.program.id,
  ]);

  return (
    <AppShell
      title="מעקב אימונים"
      subtitle="איזה אימון עושים היום?"
      bottom={<BottomNav current="home" />}
    >
      <WorkoutStorageNotice />
      <section className="card active-program" aria-labelledby="active-program-label">
        <div>
          <p className="group-label" id="active-program-label">
            התוכנית הפעילה
          </p>
          <h2>{program.name.he}</h2>
        </div>
        <a className="button" href={routeHref({ screen: 'programs' })}>
          החלף תוכנית
        </a>
      </section>
      {selectionIssue !== null && (
        <p className="notice" role="status">
          {SELECTION_ISSUE_TEXT[selectionIssue]}
        </p>
      )}
      <ul className="day-list">
        {program.days.map((day) => {
          const exercises = day.groups.flatMap((group) => group.exercises);
          const last = sessions.find(
            (session) => sameProgram.has(session.program.id) && session.day.id === day.id,
          );
          return (
            <li key={day.id}>
              <a
                className="day-card"
                data-day={accentOf(day.label)}
                href={routeHref({ screen: 'day', dayId: day.id })}
              >
                <span className="day-badge" aria-hidden="true">
                  {day.label}
                </span>
                <span className="day-card__text">
                  <strong>
                    אימון {day.label} · {day.title}
                  </strong>
                  {day.focus !== '' && <span>{day.focus}</span>}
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
