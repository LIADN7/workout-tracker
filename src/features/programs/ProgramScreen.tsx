import { useState } from 'react';
import type { PersonalProgram } from '../../application/programService.ts';
import { AppShell } from '../../components/AppShell.tsx';
import { ConfirmDialog } from '../../components/ConfirmDialog.tsx';
import { Icon } from '../../components/Icon.tsx';
import type { ExerciseCatalog } from '../../domain/exercise.ts';
import type { WorkoutProgram } from '../../domain/program.ts';
import { navigate, routeHref } from '../../navigation/router.ts';
import { BottomNav } from '../shared/BottomNav.tsx';
import { useObservable, useServices } from '../shared/services.ts';
import {
  programSync,
  PROGRAM_CONFLICT_EXPLANATION,
  PROGRAM_ISSUE_EXPLANATION,
} from '../shared/syncText.ts';
import { NameDialog } from './NameDialog.tsx';
import { ProgramOverview } from './ProgramOverview.tsx';
import { describeProgram } from './programText.ts';

type Dialog = 'duplicate' | 'rename' | 'archive' | 'keep-mine' | 'restore' | null;

const BACK = { href: routeHref({ screen: 'programs' }), label: 'חזרה לתוכניות' };

/**
 * One program: its days and exercises, and what can be done with it. A template that has been
 * edited is shown as its personalized version, and that version before its first save as the
 * template, so that no address leads to an empty screen.
 */
export function ProgramScreen(props: {
  programId: string;
  /** Why the user is looking at this screen instead of another one, if so. */
  notice?: string | null;
}) {
  const { programs } = useServices();
  // The program service answers from its current state; subscribing makes this screen follow it.
  useObservable(programs.state);
  const mine = programs.customization(props.programId)?.programId;
  const base = programs.personal(props.programId) ? null : programs.templateOf(props.programId);
  const programId = mine ?? base?.program.id ?? props.programId;
  return <ProgramDetails programId={programId} notice={props.notice ?? null} />;
}

function ProgramDetails({
  programId,
  notice: headNotice = null,
}: {
  programId: string;
  notice?: string | null;
}) {
  const { programs, catalog, workout, sync } = useServices();
  const state = useObservable(programs.state);
  const syncState = useObservable(sync.state);
  const workoutState = useObservable(workout.state);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const template = programs.template(programId);
  const personal = state.personal.find((item) => item.programId === programId) ?? null;
  const program: WorkoutProgram | null = template?.program ?? personal?.head.program ?? null;

  if (!program) {
    return (
      <AppShell title="תוכנית לא נמצאה" back={BACK} bottom={<BottomNav current="programs" />}>
        <div className="empty">
          <h2>{state.status === 'loading' ? 'טוען…' : 'אין תוכנית כזאת במכשיר הזה'}</h2>
          <a className="button button--primary" href={BACK.href}>
            לרשימת התוכניות
          </a>
        </div>
      </AppShell>
    );
  }

  const basedOn = personal?.template ? programs.template(personal.template.id) : null;
  const isActive = state.active.program.id === programId;
  const archived = personal?.head.archived ?? false;
  const unknown = personal?.unknownExercises ?? [];
  const usable = unknown.length === 0;
  const run = (action: () => Promise<void>, failure: string) => {
    setProblem(null);
    setNotice(null);
    action().catch(() => setProblem(failure));
  };

  const activate = () =>
    run(async () => {
      await programs.activate(programId);
      setNotice(
        workoutState.status === 'active'
          ? 'התוכנית פעילה. האימון שכבר התחיל ממשיך בתוכנית שבה התחיל.'
          : 'התוכנית פעילה. האימונים שלה מוצגים במסך הראשי.',
      );
    }, 'לא הצלחנו לשמור את הבחירה במכשיר. נסה שוב.');

  return (
    <AppShell
      title={program.name.he}
      subtitle={describeProgram(program)}
      back={BACK}
      bottom={
        <>
          <div className="action-bar">
            {isActive ? (
              <p className="program-status" role="status">
                <Icon name="check" /> זאת התוכנית הפעילה
              </p>
            ) : (
              <button
                type="button"
                className="button button--primary"
                disabled={archived || !usable}
                onClick={activate}
              >
                הפעל תוכנית
              </button>
            )}
          </div>
          <BottomNav current="programs" />
        </>
      }
    >
      <div className="program-details">
        <p className="program-details__kind">
          {template ? (
            <span className="pill">תבנית מובנית</span>
          ) : (
            <span className="pill">תוכנית אישית</span>
          )}
          {basedOn && (
            <span className="pill">
              מבוססת על התבנית {basedOn.program.name.he}
              {personal?.template?.customized ? ' · ערוכה' : ''}
            </span>
          )}
          {isActive && <span className="pill">פעילה</span>}
          {archived && <span className="pill">בארכיון</span>}
          {personal && <ProgramSyncBadge program={personal} />}
        </p>

        {personal && (
          <SyncIssueNotice
            program={personal}
            connected={syncState.connection === 'connected'}
            syncing={syncState.syncing}
            onKeepMine={() => setDialog('keep-mine')}
            onRetry={(revisionId) => run(() => sync.retryRevision(revisionId), 'הניסיון נכשל.')}
            catalog={catalog}
          />
        )}

        {headNotice !== null && (
          <p className="notice" role="alert">
            {headNotice}
          </p>
        )}
        {notice !== null && (
          <p className="notice" role="status">
            {notice}
          </p>
        )}
        {problem !== null && (
          <p className="notice notice--error" role="alert">
            {problem}
          </p>
        )}
        {!usable && (
          <p className="notice notice--error" role="alert">
            התוכנית הזאת משתמשת בתרגילים שהגרסה הנוכחית של האפליקציה לא מכירה. כדי להשתמש בה צריך
            לעדכן את האפליקציה. התוכנית נשמרת ולא נמחקת.
          </p>
        )}
        {template && (
          <p className="notice">
            זאת תבנית מובנית. אפשר לערוך אותה: השינויים נשמרים בגרסה האישית שלך, והתבנית המקורית
            נשארת שמורה ואפשר לשחזר אותה.
          </p>
        )}

        <div className="program-details__actions">
          <button
            type="button"
            className="button"
            disabled={!usable}
            onClick={() => setDialog('duplicate')}
          >
            <Icon name="copy" />
            שכפל לתוכנית אישית
          </button>
          {((personal && !archived && usable) || template) && (
            <a
              className="button button--primary"
              href={routeHref({ screen: 'program-edit', programId })}
            >
              <Icon name="edit" />
              עריכת תוכנית
            </a>
          )}
          {personal?.template?.customized && !archived && (
            <button type="button" className="button" onClick={() => setDialog('restore')}>
              <Icon name="reset" />
              שחזר את התבנית המקורית
            </button>
          )}
          {personal && (
            <>
              <button type="button" className="button" onClick={() => setDialog('rename')}>
                <Icon name="edit" />
                שנה שם
              </button>
              {(archived || !personal.template) && (
                <button
                  type="button"
                  className="button"
                  onClick={() =>
                    archived
                      ? run(() => programs.setArchived(programId, false), 'השחזור נכשל. נסה שוב.')
                      : setDialog('archive')
                  }
                >
                  <Icon name="archive" />
                  {archived ? 'שחזר מהארכיון' : 'העבר לארכיון'}
                </button>
              )}
            </>
          )}
        </div>

        <ProgramOverview program={program} catalog={catalog} />
      </div>

      {dialog === 'keep-mine' && personal?.conflict && (
        <ConfirmDialog
          title="לשמור את הגרסה שלך כתוכנית חדשה?"
          confirmLabel="שמור כתוכנית חדשה"
          cancelLabel="ביטול"
          onConfirm={() => {
            setDialog(null);
            run(async () => {
              const [copyId] = await programs.keepLocalVersion(programId);
              if (copyId) navigate({ screen: 'program', programId: copyId });
            }, 'הפעולה לא הושלמה. ייתכן שהתוכנית השתנתה בינתיים. רענן ונסה שוב.');
          }}
          onCancel={() => setDialog(null)}
        >
          <p>
            תיווצר תוכנית אישית חדשה עם הגרסה האחרונה שלך. היא תועלה למאגר בנפרד. התוכנית הנוכחית
            ממשיכה להציג את הגרסה שבמאגר, ושום קובץ במאגר לא ישתנה.
          </p>
        </ConfirmDialog>
      )}
      {dialog === 'restore' && basedOn && (
        <ConfirmDialog
          title="לשחזר את התבנית המקורית?"
          confirmLabel="שחזר את התבנית"
          cancelLabel="ביטול"
          tone="danger"
          onConfirm={() => {
            setDialog(null);
            run(async () => {
              await programs.restoreTemplate(programId);
              setNotice(`התוכנית חזרה לתבנית המקורית ${basedOn.program.name.he}.`);
            }, 'השחזור נכשל. נסה שוב.');
          }}
          onCancel={() => setDialog(null)}
        >
          <p>
            התוכנית תחזור לתוכן של התבנית המקורית, והשינויים שערכת בה יוחלפו. אימונים שכבר בוצעו
            נשארים בהיסטוריה כפי שהיו, ואימון שכבר התחיל ממשיך כפי שהתחיל.
            {isActive && ' התוכנית נשארת הפעילה.'}
          </p>
        </ConfirmDialog>
      )}
      {dialog === 'duplicate' && (
        <NameDialog
          title="שכפול לתוכנית אישית"
          initialName={`${program.name.he} (עותק)`}
          confirmLabel="שכפל"
          errorText="לא הצלחנו לשמור את התוכנית במכשיר. נסה שוב."
          onCancel={() => setDialog(null)}
          onConfirm={async (name) => {
            const copyId = await programs.duplicate(programId, name);
            setDialog(null);
            navigate({ screen: 'program', programId: copyId });
          }}
        />
      )}
      {dialog === 'rename' && (
        <NameDialog
          title="שינוי שם"
          initialName={program.name.he}
          confirmLabel="שמור"
          errorText="לא הצלחנו לשמור את השם. נסה שוב."
          onCancel={() => setDialog(null)}
          onConfirm={async (name) => {
            await programs.rename(programId, name);
            setDialog(null);
          }}
        />
      )}
      {dialog === 'archive' && (
        <ConfirmDialog
          title="להעביר את התוכנית לארכיון?"
          confirmLabel="העבר לארכיון"
          cancelLabel="ביטול"
          onConfirm={() => {
            setDialog(null);
            run(() => programs.setArchived(programId, true), 'ההעברה לארכיון נכשלה. נסה שוב.');
          }}
          onCancel={() => setDialog(null)}
        >
          <p>
            התוכנית לא נמחקת ואפשר לשחזר אותה. האימונים שכבר בוצעו בה נשארים בהיסטוריה.
            {isActive && ' אחרי ההעברה תוצג תוכנית ABC.'}
          </p>
        </ConfirmDialog>
      )}
    </AppShell>
  );
}

function ProgramSyncBadge({ program }: { program: PersonalProgram }) {
  const { sync } = useServices();
  const state = useObservable(sync.state);
  if (!state.loaded) return null;
  const { status, label, icon } = programSync(program, state);
  return (
    <span className="sync-badge" data-status={status}>
      <Icon name={icon} />
      {label}
    </span>
  );
}

/** A conflict, or an upload that was refused: what happened, what is safe, and what to do. */
function SyncIssueNotice(props: {
  program: PersonalProgram;
  connected: boolean;
  syncing: boolean;
  catalog: ExerciseCatalog;
  onKeepMine: () => void;
  onRetry: (revisionId: string) => void;
}) {
  const { program, connected, syncing, catalog, onKeepMine, onRetry } = props;
  const issue = program.lineage.tailIssue;
  if (program.conflict) {
    const versions = program.conflict.tips;
    return (
      <div className="notice notice--error" role="alert">
        <p>
          <strong>התנגשות עם המאגר.</strong> {PROGRAM_CONFLICT_EXPLANATION}
        </p>
        <div className="program-details__actions">
          <button type="button" className="button button--primary" onClick={onKeepMine}>
            שמור את הגרסה שלי כתוכנית חדשה
          </button>
        </div>
        {versions.map((version, index) => (
          <details className="disclosure" key={version.revisionId}>
            <summary>
              {versions.length === 1 ? 'הצג את הגרסה שלי' : `הצג את הגרסה שלי ${index + 1}`}
              <Icon name="chevron" />
            </summary>
            <ProgramOverview program={version.program} catalog={catalog} />
          </details>
        ))}
      </div>
    );
  }
  const revision = issue?.revisions[0];
  if (!issue || !revision || issue.issue === 'conflict') return null;
  return (
    <div className="notice notice--error" role="alert">
      <p>{PROGRAM_ISSUE_EXPLANATION[issue.issue]}</p>
      {connected && (
        <button
          type="button"
          className="button"
          disabled={syncing}
          onClick={() => onRetry(revision.revisionId)}
        >
          {issue.issue === 'removed' ? 'העלה שוב' : 'נסה שוב'}
        </button>
      )}
    </div>
  );
}
