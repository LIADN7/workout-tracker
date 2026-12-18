import { useState } from 'react';
import { Icon } from '../../../components/Icon.tsx';
import type { Exercise, ExerciseCatalog } from '../../../domain/exercise.ts';
import type { ExerciseGroup, PlannedExercise } from '../../../domain/program.ts';
import {
  canTakeExercise,
  extractExercise,
  groupWithNext,
  MAX_GROUPS,
  moveExerciseInGroup,
  moveGroup,
  removeExercise,
  ungroup,
} from '../../../domain/programEditing.ts';
import { formatPrescription, GROUP_LABEL } from '../../shared/format.ts';
import { Illustration } from '../../shared/Illustration.tsx';
import type { Edit, RequestFocus } from './editTypes.ts';
import { dropMarker } from './reorder.ts';
import { PrescriptionPanel } from './PrescriptionPanel.tsx';
import { useReorder, type DragState, type HandleProps } from './useReorder.ts';

type GroupCardProps = {
  dayId: string;
  group: ExerciseGroup;
  index: number;
  count: number;
  /** The group after this one can be joined with it into a superset (together at most three). */
  canJoinNext: boolean;
  nextIsSuperset: boolean;
  /** Whether the exercise can be moved into another group. */
  canMove: (slotId: string) => boolean;
  catalog: ExerciseCatalog;
  edit: Edit;
  requestFocus: RequestFocus;
  announce: (message: string) => void;
  onReplace: (slotId: string) => void;
  onAddToGroup: (groupId: string) => void;
  onMoveToGroup: (slotId: string) => void;
  /** Drag state of the list of groups, and the handle props of this card. */
  drag: DragState;
  draggedIndex: number;
  handleProps: HandleProps;
};

const nameOf = (catalog: ExerciseCatalog, planned: PlannedExercise): string =>
  catalog.get(planned.exerciseId)?.name.he ?? planned.exerciseId;

/**
 * One group of a day: a single exercise, a superset or a drop set. It moves as a whole, by its
 * handle or by the arrow buttons. Exercises of a superset move within it in the same way.
 */
export function GroupCard(props: GroupCardProps) {
  const { dayId, group, index, count, canJoinNext, catalog, edit, requestFocus, announce } = props;
  const { drag, draggedIndex, handleProps, onReplace, onAddToGroup, onMoveToGroup } = props;
  const { nextIsSuperset, canMove } = props;
  const label = group.exercises.map((planned) => nameOf(catalog, planned)).join(' + ');
  const dragging = drag?.id === group.id;
  const marker = drag ? dropMarker(index, draggedIndex, drag.target) : null;

  const {
    listRef: nestedListRef,
    drag: nestedDrag,
    handleProps: nestedHandleProps,
  } = useReorder({
    ids: group.exercises.map((planned) => planned.slotId),
    onMove: (slotId, to) =>
      edit((program) => moveExerciseInGroup(program, dayId, group.id, slotId, to)),
    announce,
  });

  const moveBy = (delta: -1 | 1) => {
    edit((program) => moveGroup(program, dayId, group.id, index + delta));
    announce(`הועבר למקום ${index + delta + 1} מתוך ${count}`);
    requestFocus(
      `${group.id}:${delta < 0 ? 'up' : 'down'}`,
      `${group.id}:${delta < 0 ? 'down' : 'up'}`,
    );
  };

  return (
    <li
      className="eg"
      data-reorder-id={group.id}
      data-kind={group.kind}
      data-dragging={dragging ? 'true' : undefined}
      data-drop={marker ?? undefined}
      style={dragging ? { transform: `translateY(${drag.offset}px)` } : undefined}
    >
      <div className="eg__bar">
        <button
          type="button"
          className="eg__handle"
          aria-label={`גרור כדי לשנות את סדר התרגילים: ${label}`}
          {...handleProps}
        >
          <Icon name="grip" />
        </button>
        <p className="group-label">{GROUP_LABEL[group.kind]}</p>
        <div className="eg__order">
          <button
            type="button"
            className="icon-button"
            data-focus-key={`${group.id}:up`}
            aria-label={`הזז למעלה: ${label}`}
            disabled={index === 0}
            onClick={() => moveBy(-1)}
          >
            <Icon name="up" />
          </button>
          <button
            type="button"
            className="icon-button"
            data-focus-key={`${group.id}:down`}
            aria-label={`הזז למטה: ${label}`}
            disabled={index === count - 1}
            onClick={() => moveBy(1)}
          >
            <Icon name="down" />
          </button>
        </div>
      </div>

      <ol className="eg__exercises" ref={nestedListRef}>
        {group.exercises.map((planned, position) => {
          const nestedIndex = group.exercises.findIndex((item) => item.slotId === nestedDrag?.id);
          return (
            <ExerciseRow
              key={planned.slotId}
              dayId={dayId}
              group={group}
              planned={planned}
              position={position}
              catalog={catalog}
              edit={edit}
              requestFocus={requestFocus}
              announce={announce}
              reorderable={group.exercises.length > 1}
              drag={nestedDrag}
              marker={nestedDrag ? dropMarker(position, nestedIndex, nestedDrag.target) : null}
              handleProps={nestedHandleProps(planned.slotId)}
              onReplace={() => onReplace(planned.slotId)}
              canExtract={count < MAX_GROUPS}
              onMove={canMove(planned.slotId) ? () => onMoveToGroup(planned.slotId) : null}
            />
          );
        })}
      </ol>

      {(group.kind === 'superset' || canTakeExercise(group) || canJoinNext) && (
        <div className="eg__actions">
          {group.kind === 'superset' && (
            <button
              type="button"
              className="text-button"
              // A day holds at most MAX_GROUPS groups; the pieces must fit.
              disabled={count - 1 + group.exercises.length > MAX_GROUPS}
              onClick={() => {
                edit((program) => ungroup(program, dayId, group.id));
                announce('הסופר־סט פורק לתרגילים נפרדים');
              }}
            >
              <Icon name="unlink" />
              פרק סופר־סט
            </button>
          )}
          {canTakeExercise(group) && (
            <button type="button" className="text-button" onClick={() => onAddToGroup(group.id)}>
              <Icon name="plus" />
              {group.kind === 'superset' ? 'צרף תרגיל לסופר־סט' : 'צרף תרגיל וצור סופר־סט'}
            </button>
          )}
          {canJoinNext && (
            <button
              type="button"
              className="text-button"
              onClick={() => {
                edit((program) => groupWithNext(program, dayId, group.id));
                announce('התרגילים קובצו לסופר־סט');
              }}
            >
              <Icon name="link" />
              {nextIsSuperset ? 'קבץ עם הסופר־סט הבא' : 'קבץ עם התרגיל הבא לסופר־סט'}
            </button>
          )}
        </div>
      )}
    </li>
  );
}

type RowProps = {
  dayId: string;
  group: ExerciseGroup;
  planned: PlannedExercise;
  position: number;
  catalog: ExerciseCatalog;
  edit: Edit;
  requestFocus: RequestFocus;
  announce: (message: string) => void;
  /** Exercises of a superset can be put in another order inside it. */
  reorderable: boolean;
  drag: DragState;
  marker: 'before' | 'after' | null;
  handleProps: HandleProps;
  onReplace: () => void;
  /** Opens the choice of a group to move this exercise to; null when there is none. */
  onMove: (() => void) | null;
  /** The day has room for the exercise as a group of its own. */
  canExtract: boolean;
};

function ExerciseRow(props: RowProps) {
  const { dayId, group, planned, position, catalog, edit, requestFocus, announce } = props;
  const { reorderable, drag, marker, handleProps, onReplace, onMove, canExtract } = props;
  const [open, setOpen] = useState(false);
  const definition: Exercise | undefined = catalog.get(planned.exerciseId);
  const name = nameOf(catalog, planned);
  const thumbnail = definition?.media?.frames[0]?.file;
  const dragging = drag?.id === planned.slotId;

  const moveBy = (delta: -1 | 1) => {
    edit((program) =>
      moveExerciseInGroup(program, dayId, group.id, planned.slotId, position + delta),
    );
    announce(`הועבר למקום ${position + delta + 1} מתוך ${group.exercises.length}`);
    requestFocus(
      `${planned.slotId}:${delta < 0 ? 'up' : 'down'}`,
      `${planned.slotId}:${delta < 0 ? 'down' : 'up'}`,
    );
  };

  return (
    <li
      className="er"
      data-reorder-id={planned.slotId}
      data-dragging={dragging ? 'true' : undefined}
      data-drop={marker ?? undefined}
      style={dragging ? { transform: `translateY(${drag.offset}px)` } : undefined}
    >
      <div className="er__main">
        {reorderable && (
          <button
            type="button"
            className="eg__handle"
            aria-label={`גרור כדי לשנות את הסדר בסופר־סט: ${name}`}
            {...handleProps}
          >
            <Icon name="grip" />
          </button>
        )}
        <div className="er__titles">
          <h3>
            {name}
            {planned.optional && <span className="tag">רשות</span>}
          </h3>
          {definition && (
            <p className="exercise__english" lang="en" dir="ltr">
              {definition.name.en}
            </p>
          )}
          <p className="exercise__plan">{formatPrescription(planned)}</p>
        </div>
        {thumbnail && <Illustration className="exercise__thumb" file={thumbnail} alt="" />}
      </div>

      <div className="er__actions">
        <button
          type="button"
          className="text-button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          הגדרות
          <Icon name="chevron" />
        </button>
        <button
          type="button"
          className="text-button"
          aria-label={`החלף תרגיל: ${name}`}
          onClick={onReplace}
        >
          <Icon name="swap" />
          החלף
        </button>
        {reorderable && (
          <>
            <button
              type="button"
              className="icon-button icon-button--small"
              data-focus-key={`${planned.slotId}:up`}
              aria-label={`הזז למעלה בסופר־סט: ${name}`}
              disabled={position === 0}
              onClick={() => moveBy(-1)}
            >
              <Icon name="up" />
            </button>
            <button
              type="button"
              className="icon-button icon-button--small"
              data-focus-key={`${planned.slotId}:down`}
              aria-label={`הזז למטה בסופר־סט: ${name}`}
              disabled={position === group.exercises.length - 1}
              onClick={() => moveBy(1)}
            >
              <Icon name="down" />
            </button>
          </>
        )}
        {group.kind === 'superset' && (
          <button
            type="button"
            className="text-button"
            aria-label={`הוצא מהסופר־סט: ${name}`}
            disabled={!canExtract}
            onClick={() => {
              edit((program) => extractExercise(program, dayId, planned.slotId));
              announce(`${name} הוצא מהסופר־סט ונשאר באימון`);
            }}
          >
            <Icon name="unlink" />
            הוצא
          </button>
        )}
        {onMove && (
          <button
            type="button"
            className="text-button"
            aria-label={`העבר לסופר־סט אחר: ${name}`}
            onClick={onMove}
          >
            <Icon name="link" />
            העבר
          </button>
        )}
        <button
          type="button"
          className="text-button text-button--danger"
          aria-label={`הסר תרגיל: ${name}`}
          onClick={() => {
            edit((program) => removeExercise(program, dayId, planned.slotId));
            announce(`${name} הוסר מהיום`);
          }}
        >
          <Icon name="trash" />
          הסר
        </button>
      </div>

      {open && (
        <PrescriptionPanel
          dayId={dayId}
          group={group}
          exercise={planned}
          definition={definition}
          catalog={catalog}
          edit={edit}
        />
      )}
    </li>
  );
}
