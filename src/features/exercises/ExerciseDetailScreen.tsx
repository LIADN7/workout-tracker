import { AppShell } from '../../components/AppShell.tsx';
import type { Exercise } from '../../domain/exercise.ts';
import { muscleGroupsOf } from '../../domain/exercise.ts';
import { routeHref } from '../../navigation/router.ts';
import { BottomNav } from '../shared/BottomNav.tsx';
import { ExerciseGuide } from '../shared/ExerciseGuide.tsx';
import { EQUIPMENT_LABEL, MUSCLE_GROUP_LABEL } from '../shared/labels.ts';
import { MuscleMap } from '../shared/MuscleMap.tsx';

const LOAD_TEXT: Record<Exercise['load']['mode'], string> = {
  external: 'מתאמנים עם משקל. אפשר לרשום את המשקל באימון.',
  'bodyweight-or-external': 'אפשר להתאמן עם משקל הגוף בלבד או להוסיף משקל.',
  bodyweight: 'בדרך כלל ללא משקל נוסף.',
};

const MEASURE_TEXT: Record<Exercise['measure'], string> = {
  reps: 'נספר בחזרות.',
  duration: 'נמדד בשניות של החזקה.',
};

/** One exercise: how to do it, the drawing and the muscles it works. */
export function ExerciseDetailScreen({ exercise }: { exercise: Exercise }) {
  return (
    <AppShell
      title={exercise.name.he}
      subtitle={exercise.name.en}
      back={{ href: routeHref({ screen: 'exercises' }), label: 'חזרה לספריית התרגילים' }}
      bottom={<BottomNav current="settings" />}
    >
      <article className="exercise-detail">
        <ul className="library__badges" aria-label="אזור וציוד">
          {muscleGroupsOf(exercise).map((group) => (
            <li key={group}>{MUSCLE_GROUP_LABEL[group]}</li>
          ))}
          {exercise.equipment.map((item) => (
            <li key={item}>{EQUIPMENT_LABEL[item]}</li>
          ))}
        </ul>

        <section className="card" aria-labelledby="detail-how">
          <h2 id="detail-how">איך מבצעים</h2>
          <ExerciseGuide exercise={exercise} />
        </section>

        <section className="card" aria-labelledby="detail-muscles">
          <h2 id="detail-muscles">אילו שרירים עובדים</h2>
          <MuscleMap primary={exercise.muscles.primary} secondary={exercise.muscles.secondary} />
        </section>

        <section className="card" aria-labelledby="detail-load">
          <h2 id="detail-load">משקל וספירה</h2>
          <p>
            {LOAD_TEXT[exercise.load.mode]} {MEASURE_TEXT[exercise.measure]}
          </p>
        </section>
      </article>
    </AppShell>
  );
}
