import { useId, useRef, useState, type FormEvent } from 'react';
import { Icon } from '../../components/Icon.tsx';
import type { TokenProblem } from '../../auth/tokenSession.ts';
import { routeHref } from '../../navigation/router.ts';
import type { SyncState } from '../../sync/syncService.ts';
import { formatDate, formatTime } from '../shared/format.ts';
import { DATA_REPOSITORY_NAME } from '../../domain/dataRepository.ts';
import { localDateOf } from '../../domain/identity.ts';
import { useObservable, useServices } from '../shared/services.ts';
import {
  describeProblem,
  formatLocalOnly,
  formatPending,
  formatProgramsLocalOnly,
  formatProgramsPending,
  ISSUE_EXPLANATION,
  pendingCount,
  PROGRAM_CONFLICT_EXPLANATION,
  PROGRAM_ISSUE_EXPLANATION,
} from '../shared/syncText.ts';
import { newTokenUrl, TOKEN_EXPIRY_DAYS } from './newTokenUrl.ts';

/** Connection to the private data repository and everything that needs the user's attention. */
export function SyncSettings() {
  const { sync } = useServices();
  const state = useObservable(sync.state);
  return (
    <>
      <section className="card sync" aria-labelledby="sync-title">
        <h2 id="sync-title">סנכרון עם GitHub</h2>
        <ConnectionStatus state={state} />
        {state.problem && (
          <div className="notice notice--error" role="alert">
            {describeProblem(state.problem)}
            {state.retryAt !== null && <RetryTime at={state.retryAt} />}
          </div>
        )}
        {state.connection === 'connected' ? (
          <div className="sync__actions">
            <button
              type="button"
              className="button button--primary"
              disabled={state.syncing}
              onClick={() => void sync.sync()}
            >
              {state.syncing ? 'מסנכרן…' : 'סנכרן עכשיו'}
            </button>
            <button type="button" className="button" onClick={() => sync.disconnect()}>
              התנתק
            </button>
          </div>
        ) : (
          <ConnectForm connecting={state.connection === 'connecting'} />
        )}
      </section>
      <SyncIssues state={state} />
    </>
  );
}

const CONNECTION_LABEL: Record<SyncState['connection'], string> = {
  disconnected: 'לא מחובר',
  connecting: 'בודק את החיבור…',
  connected: 'מחובר',
};

function ConnectionStatus({ state }: { state: SyncState }) {
  const pending = pendingCount(state);
  const programs = state.programsWaiting;
  const connected = state.connection === 'connected';
  return (
    <div className="sync__status" data-connection={state.connection}>
      <p role="status">
        <span className="sync__dot" aria-hidden="true" />
        <strong>{CONNECTION_LABEL[state.connection]}</strong>
      </p>
      <p>
        {pending > 0
          ? connected
            ? formatPending(pending)
            : formatLocalOnly(pending)
          : state.loaded && 'אין אימונים שממתינים לסנכרון'}
        {state.lastSyncAt && <LastSync at={state.lastSyncAt} />}
      </p>
      {programs > 0 && (
        <p>{connected ? formatProgramsPending(programs) : formatProgramsLocalOnly(programs)}</p>
      )}
    </div>
  );
}

/** Time of day, with the date unless it is today. */
function useMoment(epochMs: number): string {
  const { now, timeZone } = useServices();
  const zone = timeZone();
  const time = formatTime(new Date(epochMs).toISOString(), zone);
  const date = localDateOf(epochMs, zone);
  return date === localDateOf(now(), zone) ? time : `${formatDate(date, 'short')}, ${time}`;
}

const LastSync = ({ at }: { at: string }) => <> · סונכרן לאחרונה: {useMoment(Date.parse(at))}</>;
const RetryTime = ({ at }: { at: number }) => <> ניסיון נוסף אוטומטי בשעה {useMoment(at)}.</>;

const TOKEN_PROBLEM: Record<TokenProblem, string> = {
  empty: 'הדבק אסימון כדי להתחבר.',
  classic:
    'זה אסימון מסוג classic, שנותן גישה לכל המאגרים שלך. צריך אסימון מסוג fine-grained למאגר הנתונים בלבד.',
  malformed: 'הטקסט לא נראה כמו אסימון fine-grained. הוא צריך להתחיל ב־github_pat_.',
};

function ConnectForm({ connecting }: { connecting: boolean }) {
  const { sync } = useServices();
  const inputId = useId();
  const accountId = useId();
  const errorId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<TokenProblem | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const input = inputRef.current;
    if (!input) return;
    // The token is read once and wiped from the page; it never becomes component state.
    const token = input.value;
    input.value = '';
    setProblem(await sync.connect(token));
  };

  return (
    <>
      <p>האפליקציה עובדת במלואה גם בלי חיבור. החיבור מגבה את האימונים ומציג אותם בכל מכשיר.</p>
      {/*
        A sign-in form that password managers understand: a fixed "username" naming the repository
        and the token as its password. The browser may offer to save it and to fill it next time;
        connecting always waits for a tap on the button. No field has a name, so even a native
        submission could not put the token in a URL.
      */}
      <form className="sync__form" method="post" onSubmit={(event) => void submit(event)}>
        <label htmlFor={accountId}>מאגר הנתונים</label>
        <input
          id={accountId}
          type="text"
          dir="ltr"
          autoComplete="username"
          value={DATA_REPOSITORY_NAME}
          readOnly
        />
        <label htmlFor={inputId}>אסימון גישה (Personal access token)</label>
        <input
          ref={inputRef}
          id={inputId}
          type="password"
          dir="ltr"
          autoComplete="current-password"
          autoCapitalize="off"
          spellCheck={false}
          placeholder="github_pat_…"
          disabled={connecting}
          aria-invalid={problem !== null}
          aria-describedby={problem ? errorId : undefined}
        />
        {problem && (
          <p id={errorId} className="sync__error" role="alert">
            {TOKEN_PROBLEM[problem]}
          </p>
        )}
        <button type="submit" className="button button--primary" disabled={connecting}>
          {connecting ? 'בודק…' : 'התחבר'}
        </button>
      </form>
      <p className="sync__hint">
        האפליקציה שומרת את האסימון בזיכרון בלבד ומוחקת אותו כשהדף נסגר או נטען מחדש. כדי לא להדביק
        אותו בכל פעם, שמור אותו במנהל הסיסמאות של הדפדפן כשהוא מציע זאת, ובפעם הבאה בחר אותו והקש
        "התחבר".
      </p>
      <details className="disclosure">
        <summary>
          איך יוצרים אסימון
          <Icon name="chevron" />
        </summary>
        <ol className="sync__steps">
          <li>
            פתח את{' '}
            <a href={newTokenUrl()} rel="noreferrer" target="_blank">
              יצירת אסימון fine-grained ב־GitHub
            </a>
            . השם, תוקף של {TOKEN_EXPIRY_DAYS} יום וההרשאות כבר ממולאים.
          </li>
          <li>
            <strong>
              תחת <bdi>Repository access</bdi> בחר <bdi>Only select repositories</bdi> ואז את המאגר{' '}
              <bdi>{DATA_REPOSITORY_NAME}</bdi> בלבד.
            </strong>{' '}
            את זה GitHub לא מאפשר למלא מראש. אל תבחר <bdi>All repositories</bdi>.
          </li>
          <li>
            ודא שתחת <bdi>Permissions</bdi> מופיעות רק <bdi>Contents</bdi> ברמת{' '}
            <bdi>Read and write</bdi> ו־<bdi>Metadata</bdi> לקריאה בלבד.
          </li>
          <li>
            הקש <bdi>Generate token</bdi>, העתק את האסימון והדבק אותו כאן. כשהדפדפן מציע לשמור
            סיסמה, אשר.
          </li>
        </ol>
      </details>
    </>
  );
}

/** Workouts and repository files that cannot be synchronized without a decision by the user. */
function SyncIssues({ state }: { state: SyncState }) {
  const { sync, history, programs } = useServices();
  const historyState = useObservable(history.state);
  const programsState = useObservable(programs.state);
  const issues = [...state.outbox.values()].filter((entry) => entry.issue !== null);
  const { unusableFiles } = state;
  const programIssues = programsState.personal.filter(
    (item) => item.conflict !== null || item.lineage.tailIssue !== null,
  );
  if (issues.length + unusableFiles.length + programIssues.length === 0) return null;
  const sessions = historyState.status === 'ready' ? historyState.sessions : [];

  return (
    <section className="card sync" aria-labelledby="issues-title">
      <h2 id="issues-title">דורש תשומת לב</h2>
      <ul className="sync__issues">
        {issues.map(({ sessionId, issue }) => {
          const session = sessions.find((item) => item.id === sessionId);
          return (
            issue && (
              <li key={sessionId}>
                <h3>
                  {session ? (
                    <a href={routeHref({ screen: 'session', sessionId })}>
                      אימון {session.day.label} מ־{formatDate(session.localDate, 'short')}
                    </a>
                  ) : (
                    'אימון שמור במכשיר'
                  )}
                </h3>
                <p>{ISSUE_EXPLANATION[issue]}</p>
                {state.connection === 'connected' && (
                  <button
                    type="button"
                    className="chip"
                    disabled={state.syncing}
                    onClick={() => void sync.retry(sessionId)}
                  >
                    {issue === 'removed' ? 'העלה שוב' : 'בדוק שוב'}
                  </button>
                )}
              </li>
            )
          );
        })}
        {programIssues.map((item) => {
          const issue = item.lineage.tailIssue?.issue;
          const revision = item.lineage.tailIssue?.revisions[0];
          return (
            <li key={item.programId}>
              <h3>
                <a href={routeHref({ screen: 'program', programId: item.programId })}>
                  התוכנית {item.head.program.name.he}
                </a>
              </h3>
              <p>
                {item.conflict || issue === 'conflict'
                  ? PROGRAM_CONFLICT_EXPLANATION
                  : issue
                    ? PROGRAM_ISSUE_EXPLANATION[issue as 'rejected' | 'removed']
                    : ''}
              </p>
              {state.connection === 'connected' && !item.conflict && revision && (
                <button
                  type="button"
                  className="chip"
                  disabled={state.syncing}
                  onClick={() => void sync.retryRevision(revision.revisionId)}
                >
                  {issue === 'removed' ? 'העלה שוב' : 'בדוק שוב'}
                </button>
              )}
            </li>
          );
        })}
        {unusableFiles.map(({ path, status }) => (
          <li key={path}>
            <h3>קובץ במאגר שלא נטען</h3>
            <p>
              {status === 'unsupported'
                ? 'הקובץ נוצר בגרסה חדשה יותר של האפליקציה. רענן את הדף כדי לעדכן.'
                : 'התוכן של הקובץ לא תקין, ולכן הוא לא מוצג. הקובץ במאגר לא שונה.'}
            </p>
            <p className="sync__path" dir="ltr">
              {path}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
