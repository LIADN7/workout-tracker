import { useId } from 'react';
import { Icon } from '../../components/Icon.tsx';
import { NumberInput } from '../../components/NumberInput.tsx';
import { workingWeight } from '../../domain/activeWorkout.ts';
import type { Weight } from '../../domain/common.ts';
import type { DraftExercise } from '../../domain/session.ts';
import { BODYWEIGHT, parseWeightInput, stepWeight } from '../../domain/weight.ts';
import { weightInputText } from '../shared/format.ts';

type WeightFieldProps = {
  exercise: DraftExercise;
  /** Offers "no added weight" as one tap, for exercises that are also done without load. */
  bodyweightOption: boolean;
  onChange: (weight: Weight | null) => void;
};

/** One weight for the whole exercise. Its status says whether the number is a record yet. */
export function WeightField({ exercise, bodyweightOption, onChange }: WeightFieldProps) {
  const inputId = useId();
  const statusId = useId();
  const { weight, source } = workingWeight(exercise);
  const bodyweight = weight?.kind === 'bodyweight';

  const status = {
    none: 'לא נרשם משקל',
    suggested: 'מהפעם הקודמת, יירשם כשתסמן סט',
    recorded: bodyweight ? 'נרשם ללא תוספת משקל' : 'נרשם לכל הסטים',
  }[source];

  return (
    <div className="weight" data-source={source}>
      <label className="weight__label" htmlFor={inputId}>
        משקל
      </label>
      <div className="weight__control">
        <button
          type="button"
          className="icon-button"
          aria-label="הפחת 2.5 ק״ג"
          disabled={weight === null || bodyweight}
          onClick={() => onChange(stepWeight(weight, -1))}
        >
          <Icon name="minus" />
        </button>
        <NumberInput
          id={inputId}
          className="weight__input"
          decimal
          placeholder="—"
          aria-describedby={statusId}
          value={weightInputText(weight)}
          onEdit={(text) => {
            const parsed = parseWeightInput(text);
            if (parsed.valid) onChange(parsed.weight);
            return parsed.valid;
          }}
        />
        <span className="weight__unit" aria-hidden="true">
          ק״ג
        </span>
        <button
          type="button"
          className="icon-button"
          aria-label="הוסף 2.5 ק״ג"
          onClick={() => onChange(stepWeight(weight, 1))}
        >
          <Icon name="plus" />
        </button>
      </div>
      <p className="weight__status" id={statusId}>
        {status}
      </p>
      {bodyweightOption && (
        <button
          type="button"
          className="chip"
          aria-pressed={bodyweight && source === 'recorded'}
          onClick={() => onChange(bodyweight && source === 'recorded' ? null : BODYWEIGHT)}
        >
          ללא תוספת משקל
        </button>
      )}
    </div>
  );
}
