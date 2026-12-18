import { AppShell } from '../../components/AppShell.tsx';
import {
  effectiveWeight,
  type ExercisePerformance,
  type SetPerformance,
  type WorkoutSession,
} from '../../domain/session.ts';
import { routeHref } from '../../navigation/router.ts';
import { BottomNav } from '../shared/BottomNav.tsx';
import {
  accentOf,
  formatDate,
  formatDuration,
  formatPrescription,
  formatProgress,
  formatTime,
  formatWeight,
  GROUP_LABEL,
} from '../shared/format.ts';
import { HistoryGate } from '../shared/HistoryGate.tsx';
import { SyncBadge } from '../shared/SyncBadge.tsx';

const BACK = { href: routeHref({ screen: 'history' }), label: 'חזרה להיסטוריה' };
const NOT_FOUND = (
  <>
    <h2>האימון לא נמצא</h2>
    <p>אם הוא נשמר במכשיר אחר, התחבר בהגדרות כדי לסנכרן אותו לכאן.</p>
  </>
);

/** Read-only record of one completed workout, rendered from its own snapshot. */
export function SessionScreen({ sessionId }: { sessionId: string }) {
  return (
    <AppShell title="סיכום אימון" back={BACK} bottom={<BottomNav current="history" />}>
      <HistoryGate empty={NOT_FOUND}>
        {(sessions) => {
          const session = sessions.find((item) => item.id === sessionId);
          return session ? (
            <SessionView session={session} />
          ) : (
            <div className="empty">{NOT_FOUND}</div>
          );
        }}
      </HistoryGate>
    </AppShell>
  );
}

function SessionView({ session }: { session: WorkoutSession }) {
  return (
    <div className="session" data-day={accentOf(session.day.label)}>
      <section className="card session__summary" aria-labelledby="session-title">
        <span className="day-badge" aria-hidden="true">
          {session.day.label}
        </span>
        <div>
          <h2 id="session-title">
            אימון {session.day.label} · {session.day.title}
          </h2>
          <p>
            {formatDate(session.localDate)}, התחלה ב־
            {formatTime(session.startedAt, session.timeZone)}
          </p>
          <p>
            משך: {formatDuration(session.startedAt, session.completedAt)} ·{' '}
            {formatProgress(session)}
          </p>
          <SyncBadge sessionId={session.id} />
        </div>
      </section>
      {session.groups.map((group) => (
        <section key={group.id} className="card">
          <p className="group-label">{GROUP_LABEL[group.kind]}</p>
          {group.exercises.map((exercise) => (
            <ExerciseRecord key={exercise.slotId} exercise={exercise} />
          ))}
        </section>
      ))}
    </div>
  );
}

function ExerciseRecord({ exercise }: { exercise: ExercisePerformance }) {
  const performed = exercise.sets.some((set) => set.completed);
  return (
    <div className="record">
      <h3>
        {exercise.name.he}
        {exercise.optional && <span className="tag">רשות</span>}
      </h3>
      <p className="record__plan">תוכנן: {formatPrescription(exercise)}</p>
      {exercise.skipped || !performed ? (
        <p className="record__none">{exercise.skipped ? 'דולג' : 'לא בוצע'}</p>
      ) : (
        <ol className="record__sets">
          {exercise.sets.map((set, index) => (
            <li key={set.id} data-completed={set.completed}>
              <strong>סט {index + 1}</strong>
              <span>{describeSet(exercise, set)}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** States explicitly what was not recorded instead of showing zeros. */
function describeSet(exercise: ExercisePerformance, set: SetPerformance): string {
  if (!set.completed) return set.optional ? 'לא בוצע (רשות)' : 'לא בוצע';
  const timed = set.target.kind === 'duration';
  const amount = timed ? set.actualSeconds : set.actualReps;
  const weight = effectiveWeight(exercise, set);
  const parts = [
    // A timed exercise without weight is normal, so its absence is not worth mentioning.
    timed && weight === null ? null : formatWeight(weight),
    amount === null
      ? timed
        ? 'הושלם'
        : 'חזרות לא נרשמו'
      : `${amount} ${timed ? 'שניות' : 'חזרות'}`,
  ];
  if (set.dropWeight !== null || set.dropReps !== null) {
    const drop = [
      set.dropWeight && formatWeight(set.dropWeight),
      set.dropReps !== null && `${set.dropReps} חזרות`,
    ];
    parts.push(`דרופ: ${drop.filter(Boolean).join(', ')}`);
  } else if (set.drop) {
    parts.push('פרטי הדרופ לא נרשמו');
  }
  return parts.filter((part) => part !== null).join(' · ');
}
