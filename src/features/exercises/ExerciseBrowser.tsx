import { useId, useMemo, useState, type ReactNode } from 'react';
import {
  EQUIPMENT_IDS,
  MUSCLE_GROUP_IDS,
  type EquipmentId,
  type Exercise,
  type ExerciseCatalog,
  type MuscleGroupId,
} from '../../domain/exercise.ts';
import {
  byHebrewName,
  filterExercises,
  NO_FILTER,
  type ExerciseFilter,
} from '../../domain/exerciseSearch.ts';
import { routeHref } from '../../navigation/router.ts';
import { Illustration } from '../shared/Illustration.tsx';
import { EQUIPMENT_LABEL, formatMuscles, MUSCLE_GROUP_LABEL } from '../shared/labels.ts';

type ExerciseBrowserProps = {
  catalog: ExerciseCatalog;
  /**
   * `browse` lists links to the detail screens. `pick` lists buttons that hand the exercise to the
   * caller, for the program editor.
   */
  action: { kind: 'browse' } | { kind: 'pick'; onPick: (exercise: Exercise) => void };
  initialFilter?: Partial<ExerciseFilter>;
  /** Shown above the results, e.g. what is being replaced. */
  intro?: ReactNode;
};

/**
 * Searchable, filterable list of the whole exercise catalog. The same component is the library
 * and the picker of the program editor, so both behave and look alike.
 */
export function ExerciseBrowser({ catalog, action, initialFilter, intro }: ExerciseBrowserProps) {
  const [filter, setFilter] = useState<ExerciseFilter>({ ...NO_FILTER, ...initialFilter });
  const searchId = useId();
  const results = useMemo(
    () => filterExercises([...catalog.values()].sort(byHebrewName), filter),
    [catalog, filter],
  );
  const filtering = filter.query !== '' || filter.muscleGroup !== null || filter.equipment !== null;

  const toggleGroup = (group: MuscleGroupId) =>
    setFilter((current) => ({
      ...current,
      muscleGroup: current.muscleGroup === group ? null : group,
    }));
  const toggleEquipment = (item: EquipmentId) =>
    setFilter((current) => ({ ...current, equipment: current.equipment === item ? null : item }));

  return (
    <div className="library">
      {intro}
      <div className="library__search">
        <label htmlFor={searchId}>חיפוש תרגיל</label>
        <input
          id={searchId}
          type="text"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          placeholder="שם בעברית או באנגלית"
          value={filter.query}
          onChange={(event) => setFilter({ ...filter, query: event.currentTarget.value })}
        />
      </div>

      <div className="library__filters">
        <div role="group" aria-label="אזור בגוף" className="library__chips">
          {MUSCLE_GROUP_IDS.map((group) => (
            <button
              key={group}
              type="button"
              className="chip"
              aria-pressed={filter.muscleGroup === group}
              onClick={() => toggleGroup(group)}
            >
              {MUSCLE_GROUP_LABEL[group]}
            </button>
          ))}
        </div>
        <div role="group" aria-label="ציוד" className="library__chips">
          {EQUIPMENT_IDS.map((item) => (
            <button
              key={item}
              type="button"
              className="chip"
              aria-pressed={filter.equipment === item}
              onClick={() => toggleEquipment(item)}
            >
              {EQUIPMENT_LABEL[item]}
            </button>
          ))}
        </div>
      </div>

      <div className="library__count">
        <p role="status">
          {results.length === 1 ? 'נמצא תרגיל אחד' : `נמצאו ${results.length} תרגילים`}
        </p>
        {filtering && (
          <button type="button" className="text-button" onClick={() => setFilter(NO_FILTER)}>
            נקה סינון
          </button>
        )}
      </div>

      {results.length === 0 ? (
        <div className="empty">
          <h2>לא נמצאו תרגילים</h2>
          <p>נסה מילה אחרת או הסר חלק מהסינון.</p>
        </div>
      ) : (
        <ul className="library__list">
          {results.map((exercise) => (
            <li key={exercise.id}>
              <ExerciseCard exercise={exercise} action={action} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ExerciseCard({
  exercise,
  action,
}: {
  exercise: Exercise;
  action: ExerciseBrowserProps['action'];
}) {
  const thumbnail = exercise.media?.frames[0]?.file;
  const content = (
    <>
      <span className="lib-card__text">
        <strong>{exercise.name.he}</strong>
        <span className="exercise__english" lang="en" dir="ltr">
          {exercise.name.en}
        </span>
        <small>
          {formatMuscles(exercise.muscles.primary)}
          {' · '}
          {exercise.equipment.map((item) => EQUIPMENT_LABEL[item]).join(', ')}
        </small>
      </span>
      {thumbnail ? (
        <Illustration className="exercise__thumb" file={thumbnail} alt="" />
      ) : (
        <span className="exercise__thumb exercise__thumb--empty" aria-hidden="true" />
      )}
    </>
  );
  return action.kind === 'browse' ? (
    <a className="lib-card" href={routeHref({ screen: 'exercise', exerciseId: exercise.id })}>
      {content}
    </a>
  ) : (
    <button type="button" className="lib-card" onClick={() => action.onPick(exercise)}>
      {content}
    </button>
  );
}
