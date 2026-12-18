import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { ProgramChangedError } from '../../../application/programService.ts';
import { AppShell } from '../../../components/AppShell.tsx';
import { ConfirmDialog } from '../../../components/ConfirmDialog.tsx';
import { FullScreenDialog } from '../../../components/FullScreenDialog.tsx';
import { Icon } from '../../../components/Icon.tsx';
import { muscleGroupsOf } from '../../../domain/exercise.ts';
import type { WorkoutProgram } from '../../../domain/program.ts';
import {
  addDay,
  addExercise,
  addExerciseToGroup,
  moveExerciseToGroup,
  MAX_DAYS,
  programProblems,
  removeDay,
  replaceExercise,
  setProgramName,
} from '../../../domain/programEditing.ts';
import { guardLink, setLeaveGuard } from '../../../navigation/leaveGuard.ts';
import { navigate, routeHref } from '../../../navigation/router.ts';
import { createUnloadGuard } from '../../../platform/unloadGuard.ts';
import { ExerciseBrowser } from '../../exercises/ExerciseBrowser.tsx';
import { accentOf } from '../../shared/format.ts';
import { useServices } from '../../shared/services.ts';
import { DayPanel } from './DayPanel.tsx';
import type { Edit, RequestFocus } from './editTypes.ts';
import { LiveTextField } from './LiveTextField.tsx';
import { MoveToGroupDialog } from './MoveToGroupDialog.tsx';

export type EditorStart = {
  /** What the editor shows first: the saved program, or a draft that was resumed. */
  program: WorkoutProgram;
  /** What is saved now: the head, or for a program without revisions, the empty start. */
  saved: WorkoutProgram;
  /** The revision the edit starts from; `null` for a program without revisions. */
  baseRevisionId: string | null;
  /**
   * The first edit of a built-in template: there is no revision yet, but the content is the
   * template's, so an edit that changes nothing is not an unsaved change.
   */
  fromTemplate: boolean;
  notice: ReactNode;
};

type Picker =
  | { kind: 'add' }
  | { kind: 'add-to-group'; groupId: string }
  | { kind: 'replace'; slotId: string }
  | { kind: 'move'; slotId: string }
  | null;
type SaveStatus = 'idle' | 'saving' | 'saved' | 'failed';

const HISTORY = 30;
const DRAFT_DELAY_MS = 600;

/** What counts as a change: the content, not the version number that every save increases. */
const contentKey = (program: WorkoutProgram): string => JSON.stringify({ ...program, version: 0 });

/**
 * The visual program editor. The program is edited as a working copy that only an explicit save
 * turns into a revision. Until then a draft on this device keeps the edit through a reload, and
 * leaving the screen asks first.
 */
export function ProgramEditor({ programId, start }: { programId: string; start: EditorStart }) {
  const { programs, catalog } = useServices();
  const [program, setProgram] = useState(start.program);
  const programRef = useRef(start.program);
  const [past, setPast] = useState<WorkoutProgram[]>([]);
  const [baseline, setBaseline] = useState({
    // Content that the saved revision already has; a draft resumed from storage differs from it.
    key: contentKey(start.saved),
    revisionId: start.baseRevisionId,
  });
  const [selectedDay, setSelectedDay] = useState(start.program.days[0]?.id ?? '');
  const [picker, setPicker] = useState<Picker>(null);
  const [removingDay, setRemovingDay] = useState(false);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [save, setSave] = useState<SaveStatus>('idle');
  const [changedElsewhere, setChangedElsewhere] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const pendingFocus = useRef<{ key: string; fallback: string | undefined } | null>(null);

  const dirty = useMemo(
    () =>
      contentKey(program) !== baseline.key || (baseline.revisionId === null && !start.fromTemplate),
    [program, baseline, start.fromTemplate],
  );
  const problems = useMemo(() => programProblems(program, catalog), [program, catalog]);
  const day = program.days.find((item) => item.id === selectedDay) ?? program.days[0];

  const edit: Edit = useCallback((change) => {
    const current = programRef.current;
    const next = change(current);
    if (next === current) return;
    programRef.current = next;
    setPast((history) => [...history.slice(-(HISTORY - 1)), current]);
    setProgram(next);
    setSave('idle');
  }, []);

  const requestFocus: RequestFocus = useCallback((key, fallback) => {
    pendingFocus.current = { key, fallback };
  }, []);
  useLayoutEffect(() => {
    const request = pendingFocus.current;
    if (!request) return;
    pendingFocus.current = null;
    const find = (key: string | undefined) =>
      key === undefined
        ? null
        : document.querySelector<HTMLElement>(`[data-focus-key="${key}"]:not(:disabled)`);
    (find(request.key) ?? find(request.fallback))?.focus();
  });

  // Leaving ------------------------------------------------------------------------------------

  useEffect(() => {
    if (!dirty) return;
    setLeaveGuard((href) => setLeaving(href));
    const unload = createUnloadGuard();
    unload(true);
    return () => {
      setLeaveGuard(null);
      unload(false);
    };
  }, [dirty]);

  // A draft on the device, so that an interrupted edit can be continued. It is not a revision.
  useEffect(() => {
    if (!dirty) return;
    const write = () =>
      void programs.saveEditorDraft(programId, {
        baseRevisionId: baseline.revisionId,
        program: programRef.current,
      });
    // The last edits are written at once when the page is hidden or the address changes (the
    // browser's Back button), not only after the delay.
    let pending = true;
    const writeNow = () => {
      if (!pending) return;
      pending = false;
      clearTimeout(timer);
      write();
    };
    const timer = setTimeout(writeNow, DRAFT_DELAY_MS);
    const onHidden = () => {
      if (document.visibilityState === 'hidden') writeNow();
    };
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('hashchange', writeNow);
    window.addEventListener('pagehide', writeNow);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('hashchange', writeNow);
      window.removeEventListener('pagehide', writeNow);
    };
  }, [dirty, program, programs, programId, baseline.revisionId]);

  // Saving -------------------------------------------------------------------------------------

  const saveProgram = async (): Promise<boolean> => {
    if (problems.length > 0) return false;
    setSave('saving');
    try {
      const sent = programRef.current;
      const revision = await programs.save(programId, sent, baseline.revisionId);
      // Edits made while the save was running are kept, and still count as unsaved.
      if (programRef.current === sent) {
        programRef.current = revision.program;
        setProgram(revision.program);
      }
      setBaseline({ key: contentKey(revision.program), revisionId: revision.revisionId });
      setSave('saved');
      setAnnouncement('התוכנית נשמרה במכשיר');
      return true;
    } catch (error) {
      if (error instanceof ProgramChangedError) setChangedElsewhere(true);
      setSave('failed');
      return false;
    }
  };

  const leaveTo = (href: string) => {
    setLeaveGuard(null);
    location.hash = href;
  };

  const undo = () => {
    const previous = past.at(-1);
    if (!previous) return;
    programRef.current = previous;
    setProgram(previous);
    setPast(past.slice(0, -1));
    setSave('idle');
    setAnnouncement('השינוי האחרון בוטל');
  };

  const status = ((): string => {
    if (save === 'saving') return 'שומר…';
    if (save === 'failed') return 'לא נשמר. נסה שוב.';
    if (dirty) return 'יש שינויים שלא נשמרו';
    return save === 'saved' ? 'נשמר במכשיר' : 'אין שינויים';
  })();

  const addDayAndSelect = () => {
    const next = addDay(programRef.current);
    if (next === programRef.current) return;
    edit(() => next);
    const added = next.days.at(-1);
    if (added) setSelectedDay(added.id);
  };

  const removeSelectedDay = (dayId: string) => {
    edit((current) => removeDay(current, dayId));
    setSelectedDay(programRef.current.days[0]?.id ?? '');
    setAnnouncement('האימון הוסר מהתוכנית');
  };

  const pickedExercise = picker?.kind === 'replace' ? findSlot(program, picker.slotId) : null;
  const pickedDefinition = pickedExercise ? catalog.get(pickedExercise.exerciseId) : undefined;

  return (
    <AppShell
      title={
        start.baseRevisionId === null && baseline.revisionId === null && !start.fromTemplate
          ? 'תוכנית חדשה'
          : 'עריכת תוכנית'
      }
      subtitle={program.name.he}
      back={{
        href: routeHref({ screen: 'program', programId }),
        label: 'חזרה לתוכנית',
        onClick: (event) => guardLink(event, routeHref({ screen: 'program', programId })),
      }}
      bottom={
        <div className="action-bar editor-bar">
          <p className="editor-bar__status" role="status" data-state={dirty ? 'dirty' : save}>
            {status}
          </p>
          {problems.length > 0 && (
            <p className="editor-bar__problem" role="alert">
              {describeProblem(problems[0], program)}
            </p>
          )}
          <div className="editor-bar__buttons">
            <button type="button" className="button" disabled={past.length === 0} onClick={undo}>
              בטל שינוי
            </button>
            <button
              type="button"
              className="button button--primary"
              disabled={!dirty || problems.length > 0 || save === 'saving'}
              onClick={() => void saveProgram()}
            >
              <Icon name="save" />
              שמור תוכנית
            </button>
          </div>
        </div>
      }
    >
      <div className="editor">
        {start.notice}
        <p className="visually-hidden" role="status" aria-live="polite">
          {announcement}
        </p>

        <section className="card" aria-label="פרטי התוכנית">
          <LiveTextField
            label="שם התוכנית"
            value={program.name.he}
            maxLength={100}
            onCommit={(text) => edit((current) => setProgramName(current, text))}
          />
        </section>

        <div className="editor__days">
          <div className="editor__tabs" role="tablist" aria-label="אימונים בתוכנית">
            {program.days.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                id={`tab-${item.id}`}
                aria-selected={item.id === day?.id}
                aria-controls="day-panel"
                className="day-tab"
                data-day={accentOf(item.label)}
                onClick={() => setSelectedDay(item.id)}
              >
                <span className="day-badge" aria-hidden="true">
                  {item.label}
                </span>
                <span className="day-tab__title">{item.title}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            className="button day-tab day-tab--add"
            disabled={program.days.length >= MAX_DAYS}
            onClick={addDayAndSelect}
          >
            <Icon name="plus" />
            הוסף אימון
          </button>
        </div>

        {day && (
          <div
            id="day-panel"
            role="tabpanel"
            aria-labelledby={`tab-${day.id}`}
            data-day={accentOf(day.label)}
          >
            <DayPanel
              day={day}
              catalog={catalog}
              edit={edit}
              requestFocus={requestFocus}
              announce={setAnnouncement}
              onAdd={() => setPicker({ kind: 'add' })}
              onReplace={(slotId) => setPicker({ kind: 'replace', slotId })}
              onAddToGroup={(groupId) => setPicker({ kind: 'add-to-group', groupId })}
              onMoveToGroup={(slotId) => setPicker({ kind: 'move', slotId })}
              canRemoveDay={program.days.length > 1}
              onRemoveDay={() =>
                day.groups.length === 0 ? removeSelectedDay(day.id) : setRemovingDay(true)
              }
              confirmingRemoval={removingDay}
              onCancelRemoval={() => setRemovingDay(false)}
              onConfirmRemoval={() => {
                setRemovingDay(false);
                removeSelectedDay(day.id);
              }}
            />
          </div>
        )}
      </div>

      {picker?.kind === 'add' && day && (
        <FullScreenDialog title="הוספת תרגיל" onClose={() => setPicker(null)}>
          <ExerciseBrowser
            catalog={catalog}
            action={{
              kind: 'pick',
              onPick: (exercise) => {
                edit((current) => addExercise(current, day.id, exercise));
                setAnnouncement(`${exercise.name.he} נוסף לאימון`);
                setPicker(null);
              },
            }}
          />
        </FullScreenDialog>
      )}
      {picker?.kind === 'add-to-group' && day && (
        <FullScreenDialog title="הוספת תרגיל לסופר־סט" onClose={() => setPicker(null)}>
          <ExerciseBrowser
            catalog={catalog}
            action={{
              kind: 'pick',
              onPick: (exercise) => {
                edit((current) => addExerciseToGroup(current, day.id, picker.groupId, exercise));
                setAnnouncement(`${exercise.name.he} נוסף לסופר־סט`);
                setPicker(null);
              },
            }}
          />
        </FullScreenDialog>
      )}
      {picker?.kind === 'move' && day && (
        <MoveToGroupDialog
          day={day}
          slotId={picker.slotId}
          catalog={catalog}
          onClose={() => setPicker(null)}
          onPick={(groupId) => {
            edit((current) => moveExerciseToGroup(current, day.id, picker.slotId, groupId));
            setAnnouncement('התרגיל הועבר לסופר־סט');
            setPicker(null);
          }}
        />
      )}
      {picker?.kind === 'replace' && day && pickedExercise && (
        <FullScreenDialog title="החלפת תרגיל" onClose={() => setPicker(null)}>
          <ExerciseBrowser
            catalog={catalog}
            initialFilter={{
              muscleGroup: pickedDefinition ? (muscleGroupsOf(pickedDefinition)[0] ?? null) : null,
            }}
            intro={
              <p className="notice">
                מחליפים את <strong>{pickedDefinition?.name.he ?? pickedExercise.exerciseId}</strong>
                . מוצגים קודם תרגילים לאותו אזור בגוף; אפשר לבטל את הסינון ולבחור כל תרגיל.
              </p>
            }
            action={{
              kind: 'pick',
              onPick: (exercise) => {
                edit((current) => replaceExercise(current, day.id, picker.slotId, exercise));
                setAnnouncement(`התרגיל הוחלף ב־${exercise.name.he}`);
                setPicker(null);
              },
            }}
          />
        </FullScreenDialog>
      )}

      {leaving !== null && (
        <ConfirmDialog
          title="יש שינויים שלא נשמרו"
          confirmLabel="שמור והמשך"
          cancelLabel="המשך לערוך"
          busy={save === 'saving'}
          onConfirm={() => {
            const href = leaving;
            void saveProgram().then((saved) => {
              if (saved) leaveTo(href);
              else setLeaving(null);
            });
          }}
          onCancel={() => setLeaving(null)}
        >
          <p>אם תצא עכשיו, השינויים לא יהפכו לגרסה שמורה של התוכנית.</p>
          <button
            type="button"
            className="text-button"
            onClick={() => {
              const href = leaving;
              void programs
                .saveEditorDraft(programId, {
                  baseRevisionId: baseline.revisionId,
                  program: programRef.current,
                })
                .finally(() => leaveTo(href));
            }}
          >
            צא והשאר טיוטה במכשיר
          </button>
        </ConfirmDialog>
      )}

      {changedElsewhere && (
        <ChangedElsewhereDialog
          programId={programId}
          program={program}
          onClose={() => setChangedElsewhere(false)}
        />
      )}
    </AppShell>
  );
}

function ChangedElsewhereDialog(props: {
  programId: string;
  program: WorkoutProgram;
  onClose: () => void;
}) {
  const { programs } = useServices();
  const [failed, setFailed] = useState(false);
  return (
    <ConfirmDialog
      title="התוכנית השתנתה בזמן העריכה"
      confirmLabel="שמור את העריכה כתוכנית חדשה"
      cancelLabel="סגור"
      onConfirm={() => {
        setFailed(false);
        programs
          .saveAsCopy(props.programId, props.program, `${props.program.name.he} (עריכה)`)
          .then((copyId) => {
            props.onClose();
            navigate({ screen: 'program', programId: copyId });
          })
          .catch(() => setFailed(true));
      }}
      onCancel={props.onClose}
    >
      <p>
        גרסה חדשה יותר של התוכנית נשמרה בחלון אחר או הגיעה ממכשיר אחר. כדי לא לדרוס אותה, העריכה שלך
        לא נשמרה כגרסה של התוכנית הזאת. היא נשארת כאן ואפשר לשמור אותה כתוכנית נפרדת.
      </p>
      {failed && <p role="alert">השמירה נכשלה. נסה שוב.</p>}
    </ConfirmDialog>
  );
}

function findSlot(program: WorkoutProgram, slotId: string) {
  for (const day of program.days) {
    for (const group of day.groups) {
      const found = group.exercises.find((exercise) => exercise.slotId === slotId);
      if (found) return found;
    }
  }
  return null;
}

function describeProblem(
  problem: ReturnType<typeof programProblems>[number] | undefined,
  program: WorkoutProgram,
): string {
  if (!problem) return '';
  if (problem.kind === 'too-many-groups') {
    const day = program.days.find((item) => item.id === problem.dayId);
    return `אי אפשר לשמור: באימון ${day?.label ?? ''} יש יותר מדי תרגילים וסופר־סטים. הסר חלק מהם.`;
  }
  if (problem.kind === 'empty-day') {
    const day = program.days.find((item) => item.id === problem.dayId);
    return `אי אפשר לשמור: באימון ${day?.label ?? ''} אין תרגילים. הוסף תרגיל או מחק את האימון.`;
  }
  return 'אי אפשר לשמור: התוכנית אינה תקינה. בדוק את השמות והמספרים.';
}
