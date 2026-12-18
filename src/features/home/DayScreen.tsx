import { useState } from 'react';
import { AppShell } from '../../components/AppShell.tsx';
import { lastWeights } from '../../domain/performance.ts';
import type { WorkoutDay } from '../../domain/program.ts';
import { navigate, routeHref } from '../../navigation/router.ts';
import { accentOf, formatPrescription, formatWeight, GROUP_LABEL } from '../shared/format.ts';
import { useActiveProgram, useObservable, useServices } from '../shared/services.ts';
import { WorkoutStorageNotice } from '../shared/WorkoutStorageNotice.tsx';

/** Overview of one workout day before starting it. */
export function DayScreen({ day }: { day: WorkoutDay }) {
  const { catalog, history } = useServices();
  const historyState = useObservable(history.state);
  const weights = lastWeights(historyState.status === 'ready' ? historyState.sessions : []);

  return (
    <AppShell
      title={`אימון ${day.label} · ${day.title}`}
      subtitle={day.focus === '' ? undefined : day.focus}
      back={{ href: routeHref({ screen: 'home' }), label: 'חזרה לבחירת אימון' }}
      bottom={<StartBar dayId={day.id} />}
    >
      <WorkoutStorageNotice />
      {day.guidance.length > 0 && (
        <ul className="notice plain-list">
          {day.guidance.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
      <ol className="overview" data-day={accentOf(day.label)}>
        {day.groups.map((group) => (
          <li key={group.id} className="card overview__group">
            <p className="group-label">{GROUP_LABEL[group.kind]}</p>
            {group.exercises.map((planned) => {
              const weight = weights.get(planned.exerciseId);
              return (
                <div key={planned.slotId} className="overview__exercise">
                  <h2>
                    {catalog.get(planned.exerciseId)?.name.he}
                    {planned.optional && <span className="tag">רשות</span>}
                  </h2>
                  <p>
                    {formatPrescription(planned)}
                    {weight && ` · בפעם הקודמת ${formatWeight(weight)}`}
                  </p>
                </div>
              );
            })}
          </li>
        ))}
      </ol>
    </AppShell>
  );
}

/** Starts the workout, or leads back to the one that is still in progress. */
function StartBar({ dayId }: { dayId: string }) {
  const { workout } = useServices();
  const active = useActiveProgram();
  const state = useObservable(workout.state);
  const [failed, setFailed] = useState(false);

  if (state.status === 'active') {
    return (
      <div className="action-bar">
        <p>אימון {state.workout.day.label} עדיין פעיל. סיים או מחק אותו לפני שמתחילים חדש.</p>
        <a className="button button--primary" href={routeHref({ screen: 'workout' })}>
          המשך אימון {state.workout.day.label}
        </a>
      </div>
    );
  }

  const start = async () => {
    setFailed(false);
    try {
      await workout.start(active, dayId);
      navigate({ screen: 'workout' });
    } catch {
      setFailed(true);
    }
  };

  return (
    <div className="action-bar">
      {failed && <p role="alert">לא הצלחנו לשמור את האימון במכשיר. נסה שוב.</p>}
      <button
        type="button"
        className="button button--primary"
        disabled={state.status !== 'none'}
        onClick={() => void start()}
      >
        התחל אימון
      </button>
    </div>
  );
}
