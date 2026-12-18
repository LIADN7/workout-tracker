import { ConfirmDialog } from '../../../components/ConfirmDialog.tsx';
import { Icon } from '../../../components/Icon.tsx';
import type { ExerciseCatalog } from '../../../domain/exercise.ts';
import type { WorkoutDay } from '../../../domain/program.ts';
import {
  canJoinWithNext,
  canMoveToGroup,
  moveGroup,
  setDayDetails,
} from '../../../domain/programEditing.ts';
import type { Edit, RequestFocus } from './editTypes.ts';
import { GroupCard } from './GroupCard.tsx';
import { LiveTextField } from './LiveTextField.tsx';
import { useReorder } from './useReorder.ts';

type DayPanelProps = {
  day: WorkoutDay;
  catalog: ExerciseCatalog;
  edit: Edit;
  requestFocus: RequestFocus;
  announce: (message: string) => void;
  onAdd: () => void;
  onReplace: (slotId: string) => void;
  /** Opens the list of exercises to add to the group. */
  onAddToGroup: (groupId: string) => void;
  /** Opens the list of groups to move the exercise to. */
  onMoveToGroup: (slotId: string) => void;
  canRemoveDay: boolean;
  onRemoveDay: () => void;
  confirmingRemoval: boolean;
  onCancelRemoval: () => void;
  onConfirmRemoval: () => void;
};

/** One day of the program: its name and its groups, which can be reordered. */
export function DayPanel(props: DayPanelProps) {
  const { day, catalog, edit, requestFocus, announce, onAdd, onReplace } = props;
  const { onAddToGroup, onMoveToGroup } = props;
  const { listRef, drag, handleProps } = useReorder({
    ids: day.groups.map((group) => group.id),
    onMove: (groupId, to) => edit((program) => moveGroup(program, day.id, groupId, to)),
    announce,
  });
  const draggedIndex = day.groups.findIndex((group) => group.id === drag?.id);

  return (
    <div className="day-editor">
      <LiveTextField
        label="שם האימון"
        value={day.title}
        maxLength={100}
        onCommit={(text) => edit((program) => setDayDetails(program, day.id, { title: text }))}
      />

      <h2 className="visually-hidden">התרגילים באימון {day.label}</h2>

      {day.groups.length === 0 ? (
        <div className="empty day-editor__empty">
          <h3>עוד אין תרגילים באימון הזה</h3>
          <p>הוסף לפחות תרגיל אחד כדי שאפשר יהיה לשמור את התוכנית.</p>
        </div>
      ) : (
        <ol className="day-editor__groups" ref={listRef}>
          {day.groups.map((group, index) => (
            <GroupCard
              key={group.id}
              dayId={day.id}
              group={group}
              index={index}
              count={day.groups.length}
              canJoinNext={canJoinWithNext(day, group.id)}
              nextIsSuperset={day.groups[index + 1]?.kind === 'superset'}
              canMove={(slotId) =>
                day.groups.some((target) => canMoveToGroup(day, slotId, target.id))
              }
              catalog={catalog}
              edit={edit}
              requestFocus={requestFocus}
              announce={announce}
              onReplace={onReplace}
              onAddToGroup={onAddToGroup}
              onMoveToGroup={onMoveToGroup}
              drag={drag}
              draggedIndex={draggedIndex}
              handleProps={handleProps(group.id)}
            />
          ))}
        </ol>
      )}

      <div className="day-editor__actions">
        <button type="button" className="button button--primary" onClick={onAdd}>
          <Icon name="plus" />
          הוסף תרגיל
        </button>
        <button
          type="button"
          className="text-button text-button--danger"
          disabled={!props.canRemoveDay}
          onClick={props.onRemoveDay}
        >
          <Icon name="trash" />
          מחק את האימון הזה
        </button>
      </div>

      {props.confirmingRemoval && (
        <ConfirmDialog
          title="למחוק את האימון מהתוכנית?"
          confirmLabel="מחק אימון"
          cancelLabel="ביטול"
          tone="danger"
          onConfirm={props.onConfirmRemoval}
          onCancel={props.onCancelRemoval}
        >
          <p>
            האימון ותרגיליו יוסרו מהתוכנית כשתשמור. אימונים שכבר בוצעו נשארים בהיסטוריה, ואפשר לבטל
            את השינוי לפני השמירה.
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}
