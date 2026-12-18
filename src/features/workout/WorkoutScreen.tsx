import { useState, type MouseEvent } from 'react';
import type { SaveStatus } from '../../application/workoutService.ts';
import { AppShell } from '../../components/AppShell.tsx';
import { ConfirmDialog } from '../../components/ConfirmDialog.tsx';
import { workoutProgress } from '../../domain/activeWorkout.ts';
import { StaleDraftError } from '../../domain/ports.ts';
import type { ActiveWorkout } from '../../domain/session.ts';
import type { WorkoutPlan } from '../../domain/workoutPlan.ts';
import { navigate, routeHref } from '../../navigation/router.ts';
import { BottomNav } from '../shared/BottomNav.tsx';
import { accentOf, formatProgress, GROUP_LABEL } from '../shared/format.ts';
import { useObservable, useServices } from '../shared/services.ts';
import { WorkoutStorageNotice } from '../shared/WorkoutStorageNotice.tsx';
import { ExerciseCard } from './ExerciseCard.tsx';
import { TimerDock } from './TimerDock.tsx';

const HOME = { href: routeHref({ screen: 'home' }), label: 'חזרה למסך הראשי' };

export function WorkoutScreen() {
  const { workout } = useServices();
  const state = useObservable(workout.state);

  if (state.status !== 'active') {
    return (
      <AppShell title="אימון פעיל" back={HOME} bottom={<BottomNav current="home" />}>
        <WorkoutStorageNotice />
        {state.status === 'none' && (
          <div className="empty">
            <h2>אין אימון פעיל</h2>
            <p>בחר אימון כדי להתחיל.</p>
            <a className="button button--primary" href={HOME.href}>
              בחירת אימון
            </a>
          </div>
        )}
      </AppShell>
    );
  }
  return <ActiveWorkoutView workout={state.workout} plan={state.plan} save={state.save} />;
}

/** Shown only once storage confirms it; a save that takes a moment shows its progress. */
const SAVE_TEXT: Record<SaveStatus, string> = {
  saved: 'נשמר במכשיר',
  saving: 'שומר…',
  failed: 'לא נשמר',
};

function ActiveWorkoutView(props: {
  workout: ActiveWorkout;
  plan: WorkoutPlan | null;
  save: SaveStatus;
}) {
  const { workout, plan, save } = props;
  const { workout: workoutService } = useServices();
  const [dialog, setDialog] = useState<'finish' | 'discard' | null>(null);
  const progress = workoutProgress(workout);
  const accent = accentOf(workout.day.label);

  // Leaving waits for the last change to be stored. If it cannot be, the screen stays, with its
  // error, so that the change is not silently left behind.
  const leave = (event: MouseEvent) => {
    if (save === 'saved') return;
    event.preventDefault();
    void workoutService.flush().then((saved) => {
      if (saved) navigate({ screen: 'home' });
    });
  };

  return (
    <AppShell
      title={`אימון ${workout.day.label} · ${workout.day.title}`}
      back={{ ...HOME, onClick: leave }}
      headerExtra={
        <div className="header-progress" data-day={accent}>
          <progress
            max={progress.requiredTotal}
            value={progress.requiredDone}
            aria-label="התקדמות האימון"
          />
          <p>
            {formatProgress(workout)}
            {progress.optionalDone > 0 && ` · ועוד ${progress.optionalDone} רשות`}
          </p>
          <p className="save-status" data-state={save}>
            {SAVE_TEXT[save]}
          </p>
        </div>
      }
      bottom={<TimerDock />}
    >
      <div className="workout" data-day={accent}>
        {save === 'failed' && (
          <div className="notice notice--error" role="alert">
            <strong>השינוי האחרון לא נשמר במכשיר.</strong> אל תסגור את הדף. נסה לסמן שוב, ואם זה
            חוזר בדוק שיש מקום פנוי במכשיר.
          </div>
        )}
        {workout.groups.map((group, index) => {
          // Everything the workout needs from its program comes from the copy made at the start.
          const planned = plan?.groups.find((candidate) => candidate.id === group.id);
          return (
            <section
              key={group.id}
              className="card workout-group"
              data-kind={group.kind}
              aria-labelledby={`group-${group.id}`}
            >
              <h2 className="group-label" id={`group-${group.id}`}>
                {index + 1} · {GROUP_LABEL[group.kind]}
              </h2>
              {planned?.rest && <RestHint rest={planned.rest} count={group.exercises.length} />}
              {group.exercises.map((exercise) => (
                <ExerciseCard
                  key={exercise.slotId}
                  exercise={exercise}
                  notes={
                    planned?.exercises.find((item) => item.slotId === exercise.slotId)?.notes ?? []
                  }
                />
              ))}
            </section>
          );
        })}
        <div className="workout__end">
          <button
            type="button"
            className="button button--primary"
            onClick={() => setDialog('finish')}
          >
            סיום אימון
          </button>
          <button
            type="button"
            className="text-button text-button--danger"
            onClick={() => setDialog('discard')}
          >
            מחיקת האימון
          </button>
        </div>
      </div>

      {dialog === 'finish' && <FinishDialog workout={workout} onClose={() => setDialog(null)} />}
      {dialog === 'discard' && <DiscardDialog onClose={() => setDialog(null)} />}
    </AppShell>
  );
}

function RestHint({
  rest,
  count,
}: {
  rest: { minSeconds: number; maxSeconds: number };
  count: number;
}) {
  return (
    <p className="workout-group__rest">
      {count === 2 ? 'שני התרגילים ברצף' : count === 3 ? 'שלושת התרגילים ברצף' : 'התרגילים ברצף'},
      ואז מנוחה של {`⁦${rest.minSeconds}–${rest.maxSeconds}⁩`} שניות
    </p>
  );
}

type DialogStatus = 'idle' | 'saving' | 'failed' | 'changed-elsewhere';

const failureOf = (error: unknown): DialogStatus =>
  error instanceof StaleDraftError ? 'changed-elsewhere' : 'failed';

const CHANGED_ELSEWHERE = (
  <p role="alert">האימון השתנה בחלון אחר, ומוצג עכשיו המצב העדכני. בדוק אותו ונסה שוב.</p>
);

function DiscardDialog({ onClose }: { onClose: () => void }) {
  const { workout: service } = useServices();
  const [status, setStatus] = useState<DialogStatus>('idle');

  const discard = async () => {
    setStatus('saving');
    try {
      await service.discard();
      navigate({ screen: 'home' }, { replace: true });
    } catch (error) {
      setStatus(failureOf(error));
    }
  };

  return (
    <ConfirmDialog
      title="למחוק את האימון הפעיל?"
      confirmLabel="מחק אימון"
      cancelLabel="המשך להתאמן"
      tone="danger"
      busy={status === 'saving'}
      onConfirm={() => void discard()}
      onCancel={onClose}
    >
      <p>כל מה שסימנת באימון הזה יימחק ולא יופיע בהיסטוריה.</p>
      {status === 'changed-elsewhere' && CHANGED_ELSEWHERE}
      {status === 'failed' && <p role="alert">המחיקה נכשלה והאימון עדיין פעיל. אפשר לנסות שוב.</p>}
    </ConfirmDialog>
  );
}

function FinishDialog({ workout, onClose }: { workout: ActiveWorkout; onClose: () => void }) {
  const { workout: service } = useServices();
  const [status, setStatus] = useState<DialogStatus>('idle');
  const { requiredDone, requiredTotal, optionalDone } = workoutProgress(workout);
  const missing = requiredTotal - requiredDone;

  const finish = async () => {
    setStatus('saving');
    try {
      const session = await service.finish();
      navigate({ screen: 'session', sessionId: session.id }, { replace: true });
    } catch (error) {
      setStatus(failureOf(error));
    }
  };

  return (
    <ConfirmDialog
      title={missing > 0 ? 'לסיים לפני שהכול הושלם?' : 'סיימת את האימון?'}
      confirmLabel={missing > 0 ? 'סיים בכל זאת' : 'סיים ושמור'}
      cancelLabel="חזרה לאימון"
      busy={status === 'saving'}
      onConfirm={() => void finish()}
      onCancel={onClose}
    >
      {requiredDone + optionalDone === 0 ? (
        <p>לא סומן אף סט. האימון יישמר בהיסטוריה כאימון ריק. אפשר גם לחזור ולמחוק אותו.</p>
      ) : missing > 0 ? (
        <p>
          {missing === 1 ? 'סט אחד עדיין לא סומן' : `${missing} סטים עדיין לא סומנו`}. הם יישמרו
          כסטים שלא בוצעו.
        </p>
      ) : (
        <p>כל {requiredTotal} הסטים הושלמו. אחרי השמירה אי אפשר לערוך את האימון.</p>
      )}
      {status === 'changed-elsewhere' && CHANGED_ELSEWHERE}
      {status === 'failed' && (
        <p role="alert">השמירה נכשלה והאימון עדיין פעיל. שום דבר לא נמחק, אפשר לנסות שוב.</p>
      )}
    </ConfirmDialog>
  );
}
