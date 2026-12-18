import { useEffect, useState, type ReactNode } from 'react';
import type { EditorDraft } from '../../domain/editorDraft.ts';
import { AppShell } from '../../components/AppShell.tsx';
import { navigate, routeHref } from '../../navigation/router.ts';
import { BottomNav } from '../shared/BottomNav.tsx';
import { useServices } from '../shared/services.ts';
import { ProgramEditor, type EditorStart } from './editor/ProgramEditor.tsx';
import { ProgramScreen } from './ProgramScreen.tsx';

type Resolution =
  | { kind: 'start'; start: EditorStart }
  | { kind: 'missing' }
  | { kind: 'locked'; reason: 'template' | 'archived' | 'needs-newer-app' };

/**
 * Opens the editor on the right content: the saved program, or a draft of an unfinished edit of it.
 * Templates, archived programs and programs from a newer app version are not edited.
 */
export function ProgramEditorScreen({ programId }: { programId: string }) {
  const { programs } = useServices();
  // Decided once, when the program and any draft have been read: saving changes the program under
  // the editor, which must stay as it is.
  const [result, setResult] = useState<Resolution | null>(null);
  useEffect(() => {
    let current = true;
    void (async () => {
      await programs.load();
      const draft = await programs.loadEditorDraft(programId);
      if (current) setResult(resolve(programId, draft, programs));
    })();
    return () => {
      current = false;
    };
  }, [programs, programId]);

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
  programs: ReturnType<typeof useServices>['programs'],
): Resolution {
  if (programs.template(programId)) return { kind: 'locked', reason: 'template' };
  const personal = programs.personal(programId);
  if (!personal) {
    return draft?.baseRevisionId === null
      ? {
          kind: 'start',
          start: {
            program: draft.program,
            saved: { ...draft.program, days: [] },
            baseRevisionId: null,
            notice: null,
          },
        }
      : { kind: 'missing' };
  }
  if (personal.head.archived) return { kind: 'locked', reason: 'archived' };
  if (personal.unknownExercises.length > 0) return { kind: 'locked', reason: 'needs-newer-app' };

  const head = personal.head;
  let notice: ReactNode = null;
  let program = head.program;
  if (draft && draft.baseRevisionId === head.revisionId) {
    program = draft.program;
    notice = <ResumedNotice programId={programId} />;
  } else if (draft) {
    notice = <StaleDraftNotice programId={programId} draft={draft} />;
  }
  return {
    kind: 'start',
    start: { program, saved: head.program, baseRevisionId: head.revisionId, notice },
  };
}

function ResumedNotice({ programId }: { programId: string }) {
  const { programs } = useServices();
  return (
    <div className="notice" role="status">
      <p>שוחזרה עריכה שלא נשמרה. היא עדיין לא גרסה שמורה של התוכנית.</p>
      <button
        type="button"
        className="button"
        onClick={() => {
          void programs.clearEditorDraft(programId).then(() => location.reload());
        }}
      >
        זרוק את העריכה והתחל מהגרסה השמורה
      </button>
    </div>
  );
}

function StaleDraftNotice({ programId, draft }: { programId: string; draft: EditorDraft }) {
  const { programs } = useServices();
  const [status, setStatus] = useState<'idle' | 'saved' | 'failed'>('idle');
  if (status === 'saved') return null;
  return (
    <div className="notice" role="status">
      <p>
        נמצאה עריכה שלא נשמרה, אבל התוכנית השתנתה מאז (בחלון אחר או במכשיר אחר), ולכן היא לא נטענה
        כדי לא לדרוס את הגרסה החדשה.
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
                await programs.clearEditorDraft(programId);
                navigate({ screen: 'program', programId: copyId });
              })
              .catch(() => setStatus('failed'));
          }}
        >
          שמור אותה כתוכנית חדשה
        </button>
        <button
          type="button"
          className="button"
          onClick={() => {
            programs
              .clearEditorDraft(programId)
              .then(() => setStatus('saved'))
              .catch(() => setStatus('failed'));
          }}
        >
          מחק אותה
        </button>
      </div>
    </div>
  );
}

const LOCKED_TEXT = {
  template: 'תבנית מובנית אי אפשר לערוך. שכפל אותה לתוכנית אישית.',
  archived: 'תוכנית בארכיון לא נערכת. שחזר אותה מהארכיון כדי לערוך.',
  'needs-newer-app': 'התוכנית הזאת דורשת גרסה חדשה יותר של האפליקציה ולכן אי אפשר לערוך אותה כאן.',
} as const;
