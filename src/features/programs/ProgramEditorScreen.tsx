import { useEffect, useState, type ReactNode } from 'react';
import { AppShell } from '../../components/AppShell.tsx';
import { ConfirmDialog } from '../../components/ConfirmDialog.tsx';
import type { EditorDraft } from '../../domain/editorDraft.ts';
import { templateDerivativeId } from '../../domain/programRevision.ts';
import { navigate, routeHref } from '../../navigation/router.ts';
import { BottomNav } from '../shared/BottomNav.tsx';
import { useServices } from '../shared/services.ts';
import { ProgramEditor, type EditorStart } from './editor/ProgramEditor.tsx';
import { ProgramScreen } from './ProgramScreen.tsx';

type Resolution =
  | { kind: 'start'; start: EditorStart }
  | { kind: 'missing' }
  | { kind: 'locked'; reason: 'archived' | 'needs-newer-app' };

/**
 * Opens the editor on the right content: the saved program, or a draft of an unfinished edit of it.
 * A built-in template is edited through its personalized version: its address leads there, and
 * the template itself is never changed. Archived programs and programs from a newer app version
 * are not edited.
 */
export function ProgramEditorScreen({ programId }: { programId: string }) {
  const { programs } = useServices();
  // Decided once, when the program and any draft have been read: saving changes the program under
  // the editor, which must stay as it is. `attempt` starts the decision again after a discard.
  const [result, setResult] = useState<Resolution | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (programs.template(programId)) {
      navigate(
        { screen: 'program-edit', programId: templateDerivativeId(programId) },
        { replace: true },
      );
      return;
    }
    let current = true;
    void (async () => {
      await programs.load();
      const head = programs.personal(programId)?.head;
      let draft = await programs.loadEditorDraft(programId);
      // A draft of an older revision must not be overwritten by the autosave of this edit.
      if (head && draft && draft.baseRevisionId !== head.revisionId) {
        await programs.parkEditorDraft(programId);
        draft = null;
      }
      const stale = await programs.loadStaleDraft(programId);
      if (current) {
        setResult(
          resolve(programId, draft, stale, programs, () => {
            setResult(null);
            setAttempt((count) => count + 1);
          }),
        );
      }
    })();
    return () => {
      current = false;
    };
  }, [programs, programId, attempt]);

  if (result === null) {
    return (
      <AppShell title="עריכת תוכנית" bottom={<BottomNav current="programs" />}>
        <p className="empty">טוען…</p>
      </AppShell>
    );
  }
  if (result.kind === 'locked') {
    return <ProgramScreen programId={programId} notice={LOCKED_TEXT[result.reason]} />;
  }
  if (result.kind === 'missing') {
    return (
      <AppShell
        title="תוכנית לא נמצאה"
        back={{ href: routeHref({ screen: 'programs' }), label: 'חזרה לתוכניות' }}
        bottom={<BottomNav current="programs" />}
      >
        <div className="empty">
          <h2>אין תוכנית כזאת במכשיר הזה</h2>
          <a className="button button--primary" href={routeHref({ screen: 'programs' })}>
            לרשימת התוכניות
          </a>
        </div>
      </AppShell>
    );
  }
  return <ProgramEditor programId={programId} start={result.start} />;
}

function resolve(
  programId: string,
  draft: EditorDraft | null,
  stale: EditorDraft | null,
  programs: ReturnType<typeof useServices>['programs'],
  restart: () => void,
): Resolution {
  const personal = programs.personal(programId);
  const base = programs.templateStart(programId);
  if (!personal && base) {
    // The first edit of a template: nothing exists yet, and nothing is created until it is saved.
    const resumed = draft?.baseRevisionId === null ? draft : null;
    return {
      kind: 'start',
      start: {
        program: resumed?.program ?? base,
        saved: base,
        baseRevisionId: null,
        fromTemplate: true,
        notice: resumed ? (
          <ResumedNotice key="resumed" programId={programId} onDiscarded={restart} />
        ) : null,
      },
    };
  }
  if (!personal) {
    return draft?.baseRevisionId === null
      ? {
          kind: 'start',
          start: {
            program: draft.program,
            saved: { ...draft.program, days: [] },
            baseRevisionId: null,
            fromTemplate: false,
            notice: null,
          },
        }
      : { kind: 'missing' };
  }
  if (personal.head.archived) return { kind: 'locked', reason: 'archived' };
  if (personal.unknownExercises.length > 0) return { kind: 'locked', reason: 'needs-newer-app' };

  const head = personal.head;
  const notices: ReactNode[] = [];
  let program = head.program;
  if (draft && draft.baseRevisionId === head.revisionId) {
    program = draft.program;
    notices.push(<ResumedNotice key="resumed" programId={programId} onDiscarded={restart} />);
  }
  if (stale) notices.push(<StaleDraftNotice key="stale" programId={programId} draft={stale} />);
  return {
    kind: 'start',
    start: {
      program,
      saved: head.program,
      baseRevisionId: head.revisionId,
      fromTemplate: false,
      notice: notices.length > 0 ? notices : null,
    },
  };
}

function ResumedNotice(props: { programId: string; onDiscarded: () => void }) {
  const { programs } = useServices();
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <div className="notice" role="status">
      <p>שוחזרה עריכה שלא נשמרה. היא עדיין לא גרסה שמורה של התוכנית.</p>
      {failed && <p role="alert">המחיקה נכשלה. נסה שוב.</p>}
      <button type="button" className="button" onClick={() => setAsking(true)}>
        זרוק את העריכה והתחל מהגרסה השמורה
      </button>
      {asking && (
        <ConfirmDialog
          title="לזרוק את העריכה?"
          confirmLabel="זרוק את העריכה"
          cancelLabel="ביטול"
          tone="danger"
          onConfirm={() => {
            setAsking(false);
            programs
              .clearEditorDraft(props.programId)
              .then(props.onDiscarded)
              .catch(() => setFailed(true));
          }}
          onCancel={() => setAsking(false)}
        >
          <p>השינויים שלא נשמרו יימחקו ולא ניתן יהיה לשחזר אותם.</p>
        </ConfirmDialog>
      )}
    </div>
  );
}

function StaleDraftNotice({ programId, draft }: { programId: string; draft: EditorDraft }) {
  const { programs } = useServices();
  const [status, setStatus] = useState<'idle' | 'deleted' | 'failed'>('idle');
  const [asking, setAsking] = useState(false);
  if (status === 'deleted') return null;
  return (
    <div className="notice" role="status">
      <p>
        נמצאה עריכה שלא נשמרה, אבל התוכנית השתנתה מאז (בחלון אחר או במכשיר אחר), ולכן היא לא נטענה
        כדי לא לדרוס את הגרסה החדשה. היא שמורה בנפרד, ואפשר לשמור אותה כתוכנית חדשה.
      </p>
      {status === 'failed' && <p role="alert">הפעולה נכשלה. נסה שוב.</p>}
      <div className="program-details__actions">
        <button
          type="button"
          className="button"
          onClick={() => {
            programs
              .saveAsCopy(programId, draft.program, `${draft.program.name.he} (עריכה)`)
              .then(async (copyId) => {
                await programs.clearStaleDraft(programId);
                navigate({ screen: 'program', programId: copyId });
              })
              .catch(() => setStatus('failed'));
          }}
        >
          שמור אותה כתוכנית חדשה
        </button>
        <button type="button" className="button" onClick={() => setAsking(true)}>
          מחק אותה
        </button>
      </div>
      {asking && (
        <ConfirmDialog
          title="למחוק את העריכה שלא נשמרה?"
          confirmLabel="מחק"
          cancelLabel="ביטול"
          tone="danger"
          onConfirm={() => {
            setAsking(false);
            programs
              .clearStaleDraft(programId)
              .then(() => setStatus('deleted'))
              .catch(() => setStatus('failed'));
          }}
          onCancel={() => setAsking(false)}
        >
          <p>העריכה תימחק ולא ניתן יהיה לשחזר אותה.</p>
        </ConfirmDialog>
      )}
    </div>
  );
}

const LOCKED_TEXT = {
  archived: 'תוכנית בארכיון לא נערכת. שחזר אותה מהארכיון כדי לערוך.',
  'needs-newer-app': 'התוכנית הזאת דורשת גרסה חדשה יותר של האפליקציה ולכן אי אפשר לערוך אותה כאן.',
} as const;
