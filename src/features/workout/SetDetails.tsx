import { NumberInput } from '../../components/NumberInput.tsx';
import { workingWeight, type SetDetails as Details } from '../../domain/activeWorkout.ts';
import type { Weight } from '../../domain/common.ts';
import type { DraftExercise, SetPerformance } from '../../domain/session.ts';
import { parseWeightInput } from '../../domain/weight.ts';
import { weightInputText } from '../shared/format.ts';

type SetDetailsProps = {
  exercise: DraftExercise;
  onRecord: (setId: string, details: Details) => void;
};

const amountText = (amount: number | null) => (amount === null ? '' : String(amount));

/** Parses a whole number; empty clears the record and anything else is rejected. */
function editAmount(text: string, max: number, save: (amount: number | null) => void): boolean {
  const trimmed = text.trim();
  if (trimmed !== '' && !/^\d{1,5}$/.test(trimmed)) return false;
  const amount = trimmed === '' ? null : Number(trimmed);
  if (amount !== null && amount > max) return false;
  save(amount);
  return true;
}

function editWeight(text: string, save: (weight: Weight | null) => void): boolean {
  const parsed = parseWeightInput(text);
  if (parsed.valid) save(parsed.weight);
  return parsed.valid;
}

/** Optional per-set records. Placeholders show the plan; only typed values are saved. */
export function SetDetails({ exercise, onRecord }: SetDetailsProps) {
  const defaultWeight = weightInputText(workingWeight(exercise).weight) || 'ק״ג';
  return (
    <div className="set-details">
      <p className="set-details__hint">
        ממלאים רק מה שרוצים לתעד. שדה ריק נשאר ״לא נרשם״, ומשקל ריק לוקח את משקל התרגיל.
      </p>
      {exercise.sets.map((set, index) => (
        <SetRow
          key={set.id}
          set={set}
          position={index + 1}
          defaultWeight={defaultWeight}
          onRecord={(details) => onRecord(set.id, details)}
        />
      ))}
    </div>
  );
}

function SetRow(props: {
  set: SetPerformance;
  position: number;
  defaultWeight: string;
  onRecord: (details: Details) => void;
}) {
  const { set, position, defaultWeight, onRecord } = props;
  const timed = set.target.kind === 'duration';
  const planned =
    set.target.kind === 'reps'
      ? `${set.target.min}–${set.target.max}`.replace(/^(\d+)–\1$/, '$1')
      : set.target.kind === 'duration'
        ? String(set.target.seconds)
        : '';

  return (
    <fieldset className="set-row">
      <legend>סט {position}</legend>
      <label>
        משקל (ק״ג)
        <NumberInput
          decimal
          placeholder={defaultWeight}
          value={weightInputText(set.weightOverride)}
          onEdit={(text) => editWeight(text, (weightOverride) => onRecord({ weightOverride }))}
        />
      </label>
      {timed ? (
        <label>
          שניות בפועל
          <NumberInput
            placeholder={planned}
            value={amountText(set.actualSeconds)}
            onEdit={(text) =>
              editAmount(text, 86400, (actualSeconds) => onRecord({ actualSeconds }))
            }
          />
        </label>
      ) : (
        <label>
          חזרות בפועל
          <NumberInput
            placeholder={planned}
            value={amountText(set.actualReps)}
            onEdit={(text) => editAmount(text, 1000, (actualReps) => onRecord({ actualReps }))}
          />
        </label>
      )}
      {set.drop && (
        <>
          <label>
            משקל אחרי דרופ
            <NumberInput
              decimal
              placeholder="ק״ג"
              value={weightInputText(set.dropWeight)}
              onEdit={(text) => editWeight(text, (dropWeight) => onRecord({ dropWeight }))}
            />
          </label>
          <label>
            חזרות אחרי דרופ
            <NumberInput
              value={amountText(set.dropReps)}
              onEdit={(text) => editAmount(text, 1000, (dropReps) => onRecord({ dropReps }))}
            />
          </label>
        </>
      )}
    </fieldset>
  );
}
