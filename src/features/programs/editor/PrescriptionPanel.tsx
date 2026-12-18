import { useId } from 'react';
import { Icon } from '../../../components/Icon.tsx';
import { NumberInput } from '../../../components/NumberInput.tsx';
import type { PerSide } from '../../../domain/common.ts';
import type { Exercise, ExerciseCatalog } from '../../../domain/exercise.ts';
import type { ExerciseGroup, PlannedExercise } from '../../../domain/program.ts';
import {
  DEFAULT_REPS,
  MAX_SETS,
  requiredSets,
  setDropSet,
  setExerciseOptional,
  setPerSide,
  setSetCounts,
  setTarget,
} from '../../../domain/programEditing.ts';
import type { Edit } from './editTypes.ts';

type PanelProps = {
  dayId: string;
  group: ExerciseGroup;
  exercise: PlannedExercise;
  definition: Exercise | undefined;
  catalog: ExerciseCatalog;
  edit: Edit;
};

const SIDES: { value: PerSide; label: string }[] = [
  { value: 'none', label: 'ללא' },
  { value: 'side', label: 'לכל צד' },
  { value: 'leg', label: 'לכל רגל' },
];

const MAX_REQUIRED = 10;

/** The sets, repetitions and options of one exercise. Shown on request, to keep the list calm. */
export function PrescriptionPanel(props: PanelProps) {
  const { dayId, group, exercise, definition, catalog, edit } = props;
  const slotId = exercise.slotId;
  const required = requiredSets(exercise);
  const optional = exercise.sets.length - required;
  const target = exercise.sets[0]?.target;
  const held = definition?.measure === 'duration';
  const canDrop = group.exercises.length === 1 && !held && definition !== undefined;
  const id = useId();

  const counts = (nextRequired: number, nextOptional: number) =>
    edit((program) =>
      setSetCounts(program, dayId, slotId, { required: nextRequired, optional: nextOptional }),
    );
  const changeTarget = (next: NonNullable<typeof target>) =>
    edit((program) => setTarget(program, dayId, slotId, next, catalog));

  const reps = target?.kind === 'reps' ? target : null;
  const parse = (text: string, min: number, max: number): number | null => {
    if (!/^\d{1,4}$/.test(text.trim())) return null;
    const value = Number(text);
    return value >= min && value <= max ? value : null;
  };

  return (
    <div
      className="prescription"
      role="group"
      aria-label={`הגדרות: ${definition?.name.he ?? exercise.exerciseId}`}
    >
      <Stepper
        label="סטים"
        value={required}
        min={1}
        max={Math.min(MAX_REQUIRED, MAX_SETS - optional)}
        onChange={(value) => counts(value, optional)}
      />
      <Stepper
        label="סטים נוספים (רשות)"
        value={optional}
        min={0}
        max={Math.min(5, MAX_SETS - required)}
        onChange={(value) => counts(required, value)}
      />

      {held ? (
        <div className="field">
          <label htmlFor={`${id}-seconds`}>זמן החזקה (שניות)</label>
          <NumberInput
            id={`${id}-seconds`}
            value={target?.kind === 'duration' ? String(target.seconds) : ''}
            onEdit={(text) => {
              const seconds = parse(text, 1, 3600);
              if (seconds === null) return false;
              changeTarget({ kind: 'duration', seconds });
              return true;
            }}
          />
        </div>
      ) : target?.kind === 'quality-reps' ? (
        <div className="field">
          <p>חזרות איכותיות, בלי מספר קבוע.</p>
          <button type="button" className="text-button" onClick={() => changeTarget(DEFAULT_REPS)}>
            קבע מספר חזרות
          </button>
        </div>
      ) : (
        <div className="field field--pair">
          <div>
            <label htmlFor={`${id}-min`}>חזרות מ־</label>
            <NumberInput
              id={`${id}-min`}
              value={reps ? String(reps.min) : ''}
              onEdit={(text) => {
                const min = parse(text, 1, 1000);
                if (min === null || !reps || min > reps.max) return false;
                changeTarget({ kind: 'reps', min, max: reps.max });
                return true;
              }}
            />
          </div>
          <div>
            <label htmlFor={`${id}-max`}>עד</label>
            <NumberInput
              id={`${id}-max`}
              value={reps ? String(reps.max) : ''}
              onEdit={(text) => {
                const max = parse(text, 1, 1000);
                if (max === null || !reps || max < reps.min) return false;
                changeTarget({ kind: 'reps', min: reps.min, max });
                return true;
              }}
            />
          </div>
          <button
            type="button"
            className="text-button"
            onClick={() => changeTarget({ kind: 'quality-reps' })}
          >
            חזרות איכותיות
          </button>
        </div>
      )}

      <label className="check">
        <input
          type="checkbox"
          checked={exercise.optional}
          onChange={(event) =>
            edit((program) =>
              setExerciseOptional(program, dayId, slotId, event.currentTarget.checked),
            )
          }
        />
        <span className="check__box" aria-hidden="true">
          <Icon name="check" />
        </span>
        התרגיל כולו רשות
      </label>

      <label className="check">
        <input
          type="checkbox"
          checked={group.kind === 'drop-set'}
          disabled={!canDrop}
          onChange={(event) =>
            edit((program) =>
              setDropSet(program, dayId, slotId, event.currentTarget.checked, catalog),
            )
          }
        />
        <span className="check__box" aria-hidden="true">
          <Icon name="check" />
        </span>
        דרופ־סט: הפחתת משקל מיד בסט האחרון
      </label>
      {!canDrop && group.kind !== 'drop-set' && (
        <p className="field__hint">
          {held ? 'דרופ־סט מתאים לחזרות, לא להחזקה.' : 'דרופ־סט לא משולב בתוך סופר־סט.'}
        </p>
      )}

      <div role="group" aria-label="חזרות לכל צד" className="field">
        <p className="field__label">ביצוע לכל צד</p>
        <div className="library__chips">
          {SIDES.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              className="chip"
              aria-pressed={exercise.perSide === value}
              onClick={() => edit((program) => setPerSide(program, dayId, slotId, value))}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function Stepper(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const { label, value, min, max, onChange } = props;
  return (
    <div className="stepper" role="group" aria-label={label}>
      <span className="stepper__label" aria-hidden="true">
        {label}
      </span>
      <button
        type="button"
        className="icon-button"
        aria-label={`הפחת: ${label}`}
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
      >
        <Icon name="minus" />
      </button>
      <output className="stepper__value" aria-label={`${label}: ${value}`}>
        {value}
      </output>
      <button
        type="button"
        className="icon-button"
        aria-label={`הוסף: ${label}`}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
      >
        <Icon name="plus" />
      </button>
    </div>
  );
}
