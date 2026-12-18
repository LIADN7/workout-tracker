import { useEffect, useState } from 'react';
import type { PersonalProgram, TemplateEntry } from '../../application/programService.ts';
import { AppShell } from '../../components/AppShell.tsx';
import { ConfirmDialog } from '../../components/ConfirmDialog.tsx';
import { Icon } from '../../components/Icon.tsx';
import { navigate, routeHref } from '../../navigation/router.ts';
import { BottomNav } from '../shared/BottomNav.tsx';
import { useObservable, useServices } from '../shared/services.ts';
import { programSync } from '../shared/syncText.ts';
import { NameDialog } from './NameDialog.tsx';
import { describeProgram } from './programText.ts';

type Dialog = { kind: 'duplicate'; sourceId: string; name: string } | { kind: 'new' } | null;

/** The program library: the active program, personal programs, locked templates and the archive. */
export function ProgramsScreen() {
  const { programs } = useServices();
  const state = useObservable(programs.state);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [drafts, setDrafts] = useState<{ programId: string; name: string }[]>([]);
  const [discarding, setDiscarding] = useState<{ programId: string; name: string } | null>(null);
  const [discardFailed, setDiscardFailed] = useState(false);
  useEffect(() => {
    let current = true;
    void programs.listNewDrafts().then((found) => current && setDrafts(found));
    return () => {
      current = false;
    };
  }, [programs]);
  const live = state.personal.filter(({ head }) => !head.archived);
  const archived = state.personal.filter(({ head }) => head.archived);
  const activeId = state.active.program.id;

  return (
    <AppShell
      title="תוכניות"
      subtitle="בחירה, שכפול וניהול של תוכניות אימון"
      bottom={<BottomNav current="programs" />}
    >
      <div className="program-library">
        <section aria-labelledby="programs-active">
          <h2 id="programs-active" className="program-library__heading">
            התוכנית הפעילה
          </h2>
          <ul className="program-list">
            <li>
              <ProgramCard
                href={routeHref({ screen: 'program', programId: activeId })}
                title={state.active.program.name.he}
                detail={describeProgram(state.active.program)}
                tags={[state.active.source === 'template' ? 'תבנית' : 'אישית']}
              />
            </li>
          </ul>
          {state.selectionIssue !== null && (
            <p className="notice" role="status">
              התוכנית שבחרת אינה זמינה כרגע (בארכיון, חסרה או דורשת גרסה חדשה), לכן מוצגת תוכנית
              ABC.
            </p>
          )}
        </section>

        <section aria-labelledby="programs-personal">
          <h2 id="programs-personal" className="program-library__heading">
            התוכניות שלי
          </h2>
          <button
            type="button"
            className="button button--primary program-library__new"
            onClick={() => setDialog({ kind: 'new' })}
          >
            <Icon name="plus" />
            תוכנית חדשה
          </button>
          {drafts.length > 0 && (
            <ul className="program-list program-list--plain">
              {drafts.map((draft) => (
                <li key={draft.programId}>
                  <ProgramCard
                    href={routeHref({ screen: 'program-edit', programId: draft.programId })}
                    title={draft.name}
                    detail="עדיין לא נשמרה. אפשר להמשיך לערוך."
                    tags={['טיוטה']}
                  />
                  <button
                    type="button"
                    className="text-button text-button--danger"
                    onClick={() => {
                      setDiscardFailed(false);
                      setDiscarding(draft);
                    }}
                  >
                    מחק טיוטה
                  </button>
                </li>
              ))}
            </ul>
          )}
          {live.length === 0 ? (
            <p className="program-library__empty">
              עוד אין תוכניות אישיות. שכפל תבנית כדי להתחיל ולערוך אותה כרצונך.
            </p>
          ) : (
            <ul className="program-list">
              {live.map((item) => (
                <li key={item.programId}>
                  <PersonalCard item={item} active={item.programId === activeId} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="programs-templates">
          <h2 id="programs-templates" className="program-library__heading">
            תבניות מובנות
          </h2>
          <p className="program-library__hint">
            תבניות נעולות לעריכה. אפשר להפעיל אותן כמו שהן, או לשכפל לתוכנית אישית ולשנות.
          </p>
          <ul className="program-list">
            {programs.templates.map((template) => (
              <li key={template.program.id}>
                <TemplateCard
                  template={template}
                  active={template.program.id === activeId}
                  onDuplicate={() =>
                    setDialog({
                      kind: 'duplicate',
                      sourceId: template.program.id,
                      name: `${template.program.name.he} (עותק)`,
                    })
                  }
                />
              </li>
            ))}
          </ul>
        </section>

        {archived.length > 0 && (
          <details className="card disclosure">
            <summary>
              ארכיון ({archived.length})
              <Icon name="chevron" />
            </summary>
            <ul className="program-list program-list--plain">
              {archived.map((item) => (
                <li key={item.programId}>
                  <PersonalCard item={item} active={false} />
                </li>
              ))}
            </ul>
          </details>
        )}

        <a className="card library-link" href={routeHref({ screen: 'exercises' })}>
          <span>
            <strong>ספריית תרגילים</strong>
            <small>כל התרגילים עם איורים ומפת שרירים</small>
          </span>
          <Icon name="forward" />
        </a>
      </div>

      {discarding && (
        <ConfirmDialog
          title="למחוק את הטיוטה?"
          confirmLabel="מחק טיוטה"
          cancelLabel="ביטול"
          tone="danger"
          onConfirm={() => {
            const target = discarding;
            programs
              .clearEditorDraft(target.programId)
              .then(() => {
                setDrafts((current) =>
                  current.filter((item) => item.programId !== target.programId),
                );
                setDiscarding(null);
              })
              .catch(() => setDiscardFailed(true));
          }}
          onCancel={() => setDiscarding(null)}
        >
          <p>התוכנית "{discarding.name}" עוד לא נשמרה. אחרי המחיקה אי אפשר לשחזר אותה.</p>
          {discardFailed && <p role="alert">המחיקה נכשלה. נסה שוב.</p>}
        </ConfirmDialog>
      )}
      {dialog?.kind === 'new' && (
        <NameDialog
          title="תוכנית חדשה"
          initialName="התוכנית שלי"
          confirmLabel="התחל לערוך"
          errorText="לא הצלחנו לשמור את הטיוטה במכשיר. נסה שוב."
          onCancel={() => setDialog(null)}
          onConfirm={async (name) => {
            const programId = await programs.startNew(name);
            navigate({ screen: 'program-edit', programId });
          }}
        />
      )}
      {dialog?.kind === 'duplicate' && (
        <NameDialog
          title="שכפול לתוכנית אישית"
          initialName={dialog.name}
          confirmLabel="שכפל"
          errorText="לא הצלחנו לשמור את התוכנית במכשיר. נסה שוב."
          onCancel={() => setDialog(null)}
          onConfirm={async (name) => {
            const programId = await programs.duplicate(dialog.sourceId, name);
            navigate({ screen: 'program', programId });
          }}
        />
      )}
    </AppShell>
  );
}

function ProgramCard(props: {
  href: string;
  title: string;
  detail: string;
  tags: readonly string[];
}) {
  return (
    <a className="program-card" href={props.href}>
      <span className="program-card__text">
        <strong>{props.title}</strong>
        <small>{props.detail}</small>
      </span>
      <span className="program-card__tags">
        {props.tags.map((tag) => (
          <span key={tag} className="pill">
            {tag}
          </span>
        ))}
      </span>
      <Icon name="forward" />
    </a>
  );
}

function PersonalCard({ item, active }: { item: PersonalProgram; active: boolean }) {
  const { sync } = useServices();
  const syncState = useObservable(sync.state);
  const tags = [
    ...(syncState.loaded && (item.conflict || item.lineage.tailIssue)
      ? [programSync(item, syncState).label]
      : []),
    ...(active ? ['פעילה'] : []),
    ...(item.head.archived ? ['בארכיון'] : []),
    ...(item.unknownExercises.length > 0 ? ['דורשת גרסה חדשה'] : []),
  ];
  return (
    <ProgramCard
      href={routeHref({ screen: 'program', programId: item.programId })}
      title={item.head.program.name.he}
      detail={describeProgram(item.head.program)}
      tags={tags}
    />
  );
}

function TemplateCard(props: {
  template: TemplateEntry;
  active: boolean;
  onDuplicate: () => void;
}) {
  const { template, active, onDuplicate } = props;
  const { programs } = useServices();
  const [failed, setFailed] = useState(false);
  const { program } = template;
  return (
    <div className="program-template card">
      <a
        className="program-template__link"
        href={routeHref({ screen: 'program', programId: program.id })}
      >
        <strong>{program.name.he}</strong>
        <small>{describeProgram(program)}</small>
        <span>{template.summary}</span>
      </a>
      <p className="program-card__tags">
        <span className="pill pill--locked">
          <Icon name="lock" />
          תבנית נעולה
        </span>
        {active && <span className="pill">פעילה</span>}
      </p>
      <div className="program-template__actions">
        <button
          type="button"
          className="button"
          disabled={active}
          onClick={() => {
            setFailed(false);
            programs.activate(program.id).catch(() => setFailed(true));
          }}
        >
          {active ? 'פעילה' : 'הפעל'}
        </button>
        <button type="button" className="button" onClick={onDuplicate}>
          <Icon name="copy" />
          שכפל לתוכנית אישית
        </button>
      </div>
      {failed && <p role="alert">לא הצלחנו לשמור את הבחירה במכשיר. נסה שוב.</p>}
    </div>
  );
}
