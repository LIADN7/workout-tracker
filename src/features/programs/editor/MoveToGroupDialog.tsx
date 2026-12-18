import { FullScreenDialog } from '../../../components/FullScreenDialog.tsx';
import type { ExerciseCatalog } from '../../../domain/exercise.ts';
import type { WorkoutDay } from '../../../domain/program.ts';
import { canMoveToGroup } from '../../../domain/programEditing.ts';
import { GROUP_LABEL } from '../../shared/format.ts';

type MoveToGroupDialogProps = {
  day: WorkoutDay;
  slotId: string;
  catalog: ExerciseCatalog;
  onPick: (groupId: string) => void;
  onClose: () => void;
};

/**
 * Lists the groups of the day that can take the exercise, so that an exercise can be put into a
 * superset without removing it and adding it again. Only groups that have room (at most three
 * exercises) and are not drop sets are offered.
 */
export function MoveToGroupDialog(props: MoveToGroupDialogProps) {
  const { day, slotId, catalog, onPick, onClose } = props;
  const nameOf = (exerciseId: string) => catalog.get(exerciseId)?.name.he ?? exerciseId;
  const moved = day.groups
    .flatMap((group) => group.exercises)
    .find((item) => item.slotId === slotId);
  const targets = day.groups
    .map((group, index) => ({ group, index }))
    .filter(({ group }) => canMoveToGroup(day, slotId, group.id));

  return (
    <FullScreenDialog title="העברה לסופר־סט" onClose={onClose}>
      <div className="move-dialog">
        <p className="notice">
          בוחרים קבוצה שאליה יצורף <strong>{moved ? nameOf(moved.exerciseId) : ''}</strong>. התרגיל
          עובר עם כל ההגדרות שלו, והוא נשאר באימון. בסופר־סט יש עד שלושה תרגילים.
        </p>
        {targets.length === 0 ? (
          <p>אין קבוצה פנויה.</p>
        ) : (
          <ul className="move-dialog__list">
            {targets.map(({ group, index }) => (
              <li key={group.id}>
                <button type="button" className="button" onClick={() => onPick(group.id)}>
                  <span className="move-dialog__position">{index + 1}</span>{' '}
                  <span className="move-dialog__text">
                    <small>{GROUP_LABEL[group.kind]}</small>{' '}
                    <strong>
                      {group.exercises.map((item) => nameOf(item.exerciseId)).join(' + ')}
                    </strong>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </FullScreenDialog>
  );
}
