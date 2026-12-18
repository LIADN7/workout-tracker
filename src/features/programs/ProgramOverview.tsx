import { useId } from 'react';
import { Icon } from '../../components/Icon.tsx';
import type { WorkoutProgram } from '../../domain/program.ts';
import type { ExerciseCatalog } from '../../domain/exercise.ts';
import { accentOf, formatPrescription, GROUP_LABEL } from '../shared/format.ts';

/** Read-only view of every day of a program: the same cards as the workout overview. */
export function ProgramOverview({
  program,
  catalog,
}: {
  program: WorkoutProgram;
  catalog: ExerciseCatalog;
}) {
  // Two overviews can be on one screen (a conflict shows both versions): ids must not repeat.
  const prefix = useId();
  return (
    <div className="program-overview">
      {program.guidance.length > 0 && (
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
      )}
      {program.days.map((day) => (
        <section
          key={day.id}
          aria-labelledby={`${prefix}-day-${day.id}`}
          data-day={accentOf(day.label)}
        >
          <h2 className="program-overview__day" id={`${prefix}-day-${day.id}`}>
            <span className="day-badge" aria-hidden="true">
              {day.label}
            </span>
            <span>
              אימון {day.label} · {day.title}
              {day.focus !== '' && <small>{day.focus}</small>}
            </span>
          </h2>
          <ol className="overview">
            {day.groups.map((group) => (
              <li key={group.id} className="card overview__group">
                <p className="group-label">{GROUP_LABEL[group.kind]}</p>
                {group.exercises.map((planned) => (
                  <div key={planned.slotId} className="overview__exercise">
                    <h3>
                      {catalog.get(planned.exerciseId)?.name.he ?? planned.exerciseId}
                      {planned.optional && <span className="tag">רשות</span>}
                    </h3>
                    <p>{formatPrescription(planned)}</p>
                  </div>
                ))}
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
