import { useId, useState } from 'react';
import { Icon } from '../../components/Icon.tsx';
import {
  canSkip,
  recordSetDetails,
  setExerciseWeight,
  setSkipped,
  toggleSet,
} from '../../domain/activeWorkout.ts';
import { performancesOf, recordedWeight } from '../../domain/performance.ts';
import type { DraftExercise, SetPerformance } from '../../domain/session.ts';
import { ExerciseGuide } from '../shared/ExerciseGuide.tsx';
import {
  formatDate,
  formatPrescription,
  formatTargetShort,
  summarizePerformance,
} from '../shared/format.ts';
import { Illustration } from '../shared/Illustration.tsx';
import { MuscleMap } from '../shared/MuscleMap.tsx';
import { useObservable, useServices } from '../shared/services.ts';
import { SetDetails } from './SetDetails.tsx';
import { WeightField } from './WeightField.tsx';

type ExerciseCardProps = {
  exercise: DraftExercise;
  /** The program's notes for this slot, as copied when the workout started. */
  notes: readonly string[];
};

export function ExerciseCard({ exercise, notes }: ExerciseCardProps) {
  const { catalog, workout, timer } = useServices();
  const [panel, setPanel] = useState<'guide' | 'muscles' | 'details' | null>(null);
  const panelId = useId();
  const { slotId } = exercise;
  const definition = catalog.get(exercise.exerciseId);
  const thumbnail = definition?.media?.frames[0]?.file;
  const target = exercise.sets[0]?.target;
  const toggle = (name: 'guide' | 'muscles' | 'details') => setPanel(panel === name ? null : name);
  const restore = () => workout.update((current) => setSkipped(current, slotId, false));

  if (exercise.skipped) {
    return (
      <article className="exercise exercise--skipped">
        <div className="exercise__titles">
          <h3>{exercise.name.he}</h3>
          <p>דולג באימון הזה</p>
        </div>
        <button type="button" className="chip" onClick={restore}>
          החזר לאימון
        </button>
      </article>
    );
  }

  return (
    <article className="exercise" data-slot={slotId}>
      <header className="exercise__header">
        <div className="exercise__titles">
          <h3>
            {exercise.name.he}
            {exercise.optional && <span className="tag">רשות</span>}
          </h3>
          <p className="exercise__english" lang="en" dir="ltr">
            {exercise.name.en}
          </p>
          <p className="exercise__plan">{formatPrescription(exercise)}</p>
        </div>
        {thumbnail && <Illustration className="exercise__thumb" file={thumbnail} alt="" />}
      </header>

      <PreviousPerformance exerciseId={exercise.exerciseId} />

      {definition?.load.mode !== 'bodyweight' && (
        <WeightField
          exercise={exercise}
          bodyweightOption={definition?.load.mode === 'bodyweight-or-external'}
          onChange={(weight) =>
            workout.update((current) => setExerciseWeight(current, slotId, weight))
          }
        />
      )}

      <div className="sets" role="group" aria-label={`סטים: ${exercise.name.he}`}>
        {exercise.sets.map((set, index) => (
          <SetButton
            key={set.id}
            set={set}
            position={index + 1}
            onToggle={() => workout.update((current) => toggleSet(current, slotId, set.id))}
          />
        ))}
      </div>

      <div className="exercise__actions">
        <button
          type="button"
          className="text-button"
          aria-expanded={panel === 'guide'}
          aria-controls={panelId}
          onClick={() => toggle('guide')}
        >
          איך מבצעים
          <Icon name="chevron" />
        </button>
        {definition && (
          <button
            type="button"
            className="text-button"
            aria-expanded={panel === 'muscles'}
            aria-controls={panelId}
            onClick={() => toggle('muscles')}
          >
            שרירים פעילים
            <Icon name="chevron" />
          </button>
        )}
        <button
          type="button"
          className="text-button"
          aria-expanded={panel === 'details'}
          aria-controls={panelId}
          onClick={() => toggle('details')}
        >
          פירוט סטים
          <Icon name="chevron" />
        </button>
        {target?.kind === 'duration' && (
          <button
            type="button"
            className="text-button"
            onClick={() => timer.startHold(target.seconds)}
          >
            <Icon name="play" />
            הפעל {target.seconds} שניות
          </button>
        )}
        {canSkip(exercise) && (
          <button
            type="button"
            className="text-button"
            onClick={() => workout.update((current) => setSkipped(current, slotId, true))}
          >
            דלג
          </button>
        )}
      </div>

      <div id={panelId} hidden={panel === null}>
        {panel === 'guide' && <ExerciseGuide exercise={definition} notes={notes} />}
        {panel === 'muscles' && definition && (
          <MuscleMap
            primary={definition.muscles.primary}
            secondary={definition.muscles.secondary}
          />
        )}
        {panel === 'details' && (
          <SetDetails
            exercise={exercise}
            onRecord={(setId, details) =>
              workout.update((current) => recordSetDetails(current, slotId, setId, details))
            }
          />
        )}
      </div>
    </article>
  );
}

function SetButton(props: { set: SetPerformance; position: number; onToggle: () => void }) {
  const { set, position, onToggle } = props;
  const recorded = set.actualReps ?? set.actualSeconds;
  const text = recorded ?? formatTargetShort(set.target);
  const flag = set.optional ? 'רשות' : set.drop ? 'דרופ' : null;
  // Speech users say what they see, so the name starts with the visible text in the same order.
  const label = [
    `סט ${position}: ${text}`,
    flag,
    set.optional && set.drop ? 'דרופ' : null,
    recorded === null ? null : 'נרשם בפועל',
  ]
    .filter((part) => part !== null)
    .join(', ');
  return (
    <button
      type="button"
      className="set-button"
      data-optional={set.optional}
      aria-pressed={set.completed}
      aria-label={label}
      onClick={onToggle}
    >
      <span className="set-button__mark" aria-hidden="true">
        {set.completed ? <Icon name="check" /> : position}
      </span>
      {/* Keeps "1" and "45 שנ׳" apart in the visible text that speech users match against. */}{' '}
      <span className="set-button__text" aria-hidden="true">
        {text}
      </span>
      {flag && (
        <>
          {/* A space, so that the visible words are the ones of the name ("איכות רשות"). */}{' '}
          <span className="set-button__flag" aria-hidden="true">
            {flag}
          </span>
        </>
      )}
    </button>
  );
}

function PreviousPerformance({ exerciseId }: { exerciseId: string }) {
  const { history } = useServices();
  const state = useObservable(history.state);
  const [previous] = performancesOf(exerciseId, state.status === 'ready' ? state.sessions : []);
  if (!previous) return null;
  return (
    <p className="exercise__previous">
      {formatDate(previous.session.localDate, 'short')}:{' '}
      {summarizePerformance(previous.exercise, recordedWeight(previous.exercise))}
    </p>
  );
}
