import type { Exercise } from '../../domain/exercise.ts';
import { Illustration } from './Illustration.tsx';

type ExerciseGuideProps = {
  /** Undefined when a stored workout refers to an exercise this version no longer knows. */
  exercise: Exercise | undefined;
  notes?: readonly string[];
};

/** Instructions and illustrations of one exercise. */
export function ExerciseGuide({ exercise, notes = [] }: ExerciseGuideProps) {
  const cues = [...notes, ...(exercise?.cues ?? [])];
  const media = exercise?.media ?? null;
  return (
    <div className="guide">
      {cues.length > 0 && (
        <ul className="guide__cues">
          {cues.map((cue) => (
            <li key={cue}>{cue}</li>
          ))}
        </ul>
      )}
      {media ? (
        <figure className="guide__media">
          <div className="guide__frames">
            {media.frames.map((frame) => (
              <Illustration
                key={frame.file}
                file={frame.file}
                alt={frame.alt}
                fallback={<p className="guide__unavailable">{frame.alt} (האיור לא נטען)</p>}
              />
            ))}
          </div>
          {media.caveat && <figcaption>{media.caveat}</figcaption>}
        </figure>
      ) : (
        <p className="guide__missing">אין איור מדויק לגרסה הזו של התרגיל. פעל לפי ההנחיות.</p>
      )}
    </div>
  );
}
