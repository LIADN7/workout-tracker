import { useState } from 'react';
import { AppShell } from '../../components/AppShell.tsx';
import { ConfirmDialog } from '../../components/ConfirmDialog.tsx';
import { Icon } from '../../components/Icon.tsx';
import type { WorkoutProgram } from '../../domain/program.ts';
import { navigate, routeHref } from '../../navigation/router.ts';
import { BottomNav } from '../shared/BottomNav.tsx';
import { useObservable, useServices } from '../shared/services.ts';
import { NameDialog } from './NameDialog.tsx';
import { ProgramOverview } from './ProgramOverview.tsx';
import { describeProgram } from './programText.ts';

type Dialog = 'duplicate' | 'rename' | 'archive' | null;

const BACK = { href: routeHref({ screen: 'programs' }), label: 'חזרה לתוכניות' };

/** One program: its days and exercises, and what can be done with it. */
export function ProgramScreen({
  programId,
  notice: headNotice = null,
}: {
  programId: string;
  /** Why the user is looking at this screen instead of another one, if so. */
  notice?: string | null;
}) {
  const { programs, catalog, workout } = useServices();
  const state = useObservable(programs.state);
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
            <span className="pill pill--locked">
              <Icon name="lock" />
              תבנית נעולה לעריכה
            </span>
          ) : (
            <span className="pill">תוכנית אישית</span>
          )}
          {isActive && <span className="pill">פעילה</span>}
          {archived && <span className="pill">בארכיון</span>}
        </p>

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
            זאת תבנית מובנית ואי אפשר לערוך אותה. כדי לשנות, שכפל אותה לתוכנית אישית.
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
          {personal && !archived && usable && (
            <a
              className="button button--primary"
              href={routeHref({ screen: 'program-edit', programId })}
            >
              <Icon name="edit" />
              עריכת תוכנית
            </a>
          )}
          {personal && (
            <>
              <button type="button" className="button" onClick={() => setDialog('rename')}>
                <Icon name="edit" />
                שנה שם
              </button>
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
            </>
          )}
        </div>

        <ProgramOverview program={program} catalog={catalog} />
      </div>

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
