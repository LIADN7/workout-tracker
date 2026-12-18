import { useRef, useState, type ChangeEvent } from 'react';
import type { BackupRestoreOutcome, RestorePreview } from '../../application/backupService.ts';
import { BackupFormatError, MAX_BACKUP_BYTES } from '../../domain/backup.ts';
import { downloadTextFile } from '../../platform/download.ts';
import { useObservable, useServices } from '../shared/services.ts';

type ExportState =
  | { status: 'idle' | 'working' | 'failed' }
  | {
      status: 'done';
      sessions: number;
      notSynchronized: number;
      unreadable: number;
      programs: number;
      programRevisions: number;
      programRevisionsNotSynchronized: number;
    };

type RestoreState =
  | { status: 'idle' | 'reading' | 'restoring' }
  | { status: 'preview'; preview: RestorePreview }
  | { status: 'done'; outcome: BackupRestoreOutcome }
  | { status: 'error'; message: string };

const workouts = (count: number): string => (count === 1 ? 'אימון אחד' : `${count} אימונים`);
const revisions = (count: number): string =>
  count === 1 ? 'גרסה אחת של תוכנית' : `${count} גרסאות של תוכניות`;

/** Agreement for a count of program revisions: `one` follows "גרסה אחת", `many` follows the number. */
const agreeRevisions = (count: number, one: string, many: string): string =>
  `${revisions(count)} ${count === 1 ? one : many}`;

/** Hebrew agreement: `one` describes a single workout, `many` several. */
const agree = (count: number, one: string, many: string): string =>
  `${workouts(count)} ${count === 1 ? one : many}`;

const FORMAT_PROBLEM: Record<BackupFormatError['reason'], string> = {
  'not-json': 'הקובץ שנבחר אינו קובץ גיבוי של האפליקציה.',
  'not-a-backup': 'הקובץ שנבחר אינו קובץ גיבוי של האפליקציה.',
  'newer-version': 'הגיבוי נוצר בגרסה חדשה יותר של האפליקציה. רענן את הדף ונסה שוב.',
};

/** Manual backup to a JSON file and a restore that only ever adds what is missing. */
export function BackupSettings() {
  const { backup, history, programs } = useServices();
  const historyState = useObservable(history.state);
  const programsState = useObservable(programs.state);
  const input = useRef<HTMLInputElement>(null);
  const [exportState, setExportState] = useState<ExportState>({ status: 'idle' });
  const [restore, setRestore] = useState<RestoreState>({ status: 'idle' });
  const empty =
    historyState.status === 'ready' &&
    historyState.sessions.length === 0 &&
    programsState.status === 'ready' &&
    programsState.personal.length === 0;

  const exportFile = async () => {
    setExportState({ status: 'working' });
    try {
      const { fileName, content, ...counts } = await backup.createExport();
      downloadTextFile(fileName, content, 'application/json');
      setExportState({ status: 'done', ...counts });
    } catch {
      setExportState({ status: 'failed' });
    }
  };

  const chooseFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Allows choosing the same file again later.
    event.target.value = '';
    if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) {
      setRestore({ status: 'error', message: 'הקובץ גדול מדי לגיבוי של האפליקציה.' });
      return;
    }
    setRestore({ status: 'reading' });
    try {
      setRestore({ status: 'preview', preview: await backup.preview(await file.text()) });
    } catch (error) {
      setRestore({
        status: 'error',
        message:
          error instanceof BackupFormatError
            ? FORMAT_PROBLEM[error.reason]
            : 'לא ניתן לקרוא את הקובץ. שום נתון לא השתנה.',
      });
    }
  };

  const confirmRestore = async (preview: RestorePreview) => {
    setRestore({ status: 'restoring' });
    try {
      setRestore({ status: 'done', outcome: await backup.restore(preview) });
    } catch {
      setRestore({ status: 'error', message: 'השחזור נכשל. שום נתון לא השתנה.' });
    }
  };

  return (
    <section className="card sync backup" aria-labelledby="backup-title">
      <h2 id="backup-title">גיבוי ושחזור</h2>
      <p>
        קובץ גיבוי מכיל את כל האימונים שהושלמו ואת התוכניות האישיות שנשמרו במכשיר הזה, גם כאלה שעוד
        לא סונכרנו. הוא לא כולל את אסימון הגישה, הגדרות, אימון שעדיין פעיל או עריכה שלא נשמרה. שמור
        אותו במקום בטוח: מי שמחזיק בקובץ יכול לקרוא את האימונים.
      </p>
      <div className="sync__actions">
        <button
          type="button"
          className="button button--primary"
          disabled={empty || exportState.status === 'working'}
          onClick={() => void exportFile()}
        >
          {exportState.status === 'working' ? 'מכין קובץ…' : 'הורדת קובץ גיבוי'}
        </button>
        <button
          type="button"
          className="button"
          disabled={restore.status === 'reading' || restore.status === 'restoring'}
          onClick={() => input.current?.click()}
        >
          שחזור מקובץ
        </button>
        <input
          ref={input}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(event) => void chooseFile(event)}
        />
      </div>
      {empty && <p className="sync__hint">עוד אין אימונים או תוכניות לגבות.</p>}
      <ExportResult state={exportState} />
      <RestoreResult
        state={restore}
        onConfirm={(preview) => void confirmRestore(preview)}
        onClose={() => setRestore({ status: 'idle' })}
      />
    </section>
  );
}

function ExportResult({ state }: { state: ExportState }) {
  if (state.status === 'failed') {
    return (
      <p className="notice notice--error" role="alert">
        יצירת הקובץ נכשלה. נסה שוב.
      </p>
    );
  }
  if (state.status !== 'done') return null;
  return (
    <p className="notice" role="status">
      נוצר קובץ גיבוי עם {workouts(state.sessions)}
      {state.programs > 0 &&
        ` ו־${state.programs === 1 ? 'תוכנית אישית אחת' : `${state.programs} תוכניות אישיות`} (${revisions(state.programRevisions)})`}
      .
      {state.programRevisionsNotSynchronized > 0 &&
        ` ${agreeRevisions(state.programRevisionsNotSynchronized, 'עוד לא סונכרנה', 'עוד לא סונכרנו')}.`}
      {state.notSynchronized > 0 &&
        (state.notSynchronized === state.sessions
          ? ` ${state.sessions === 1 ? 'הוא עוד לא סונכרן' : 'אף אחד מהם עוד לא סונכרן'}.`
          : ` ${agree(state.notSynchronized, 'מהם עוד לא סונכרן', 'מהם עוד לא סונכרנו')}.`)}
      {state.unreadable > 0 &&
        (state.unreadable === 1
          ? ' רשומה פגומה אחת במכשיר לא נכללה.'
          : ` ${state.unreadable} רשומות פגומות במכשיר לא נכללו.`)}
    </p>
  );
}

function RestoreResult(props: {
  state: RestoreState;
  onConfirm: (preview: RestorePreview) => void;
  onClose: () => void;
}) {
  const { state, onConfirm, onClose } = props;
  switch (state.status) {
    case 'idle':
      return null;
    case 'reading':
    case 'restoring':
      return (
        <p className="notice" role="status">
          {state.status === 'reading' ? 'בודק את הקובץ…' : 'משחזר…'}
        </p>
      );
    case 'error':
      return (
        <p className="notice notice--error" role="alert">
          {state.message}
        </p>
      );
    case 'done': {
      const { added, conflicts, programs } = state.outcome;
      const nothing = added.length === 0 && programs.added === 0;
      return (
        <p className="notice" role="status">
          {nothing && 'לא נוסף דבר.'}
          {added.length === 1 && 'שוחזר אימון אחד. '}
          {added.length > 1 && `שוחזרו ${added.length} אימונים. `}
          {programs.added === 1 && 'שוחזרה גרסה אחת של תוכנית. '}
          {programs.added > 1 && `שוחזרו ${programs.added} גרסאות של תוכניות. `}
          {!nothing && 'הם יסונכרנו כשתהיה מחובר ל־GitHub.'}
          {conflicts > 0 &&
            ` ${agree(conflicts, 'עם תוכן שונה נשאר כמו שהוא.', 'עם תוכן שונה נשארו כמו שהם.')}`}
          {programs.conflicts + programs.unlinked > 0 &&
            ` ${agreeRevisions(programs.conflicts + programs.unlinked, 'לא נוספה כי היא מתנגשת עם גרסה קיימת במכשיר או שההיסטוריה שלה חסרה', 'לא נוספו כי הן מתנגשות עם גרסה קיימת במכשיר או שההיסטוריה שלהן חסרה')}.`}
        </p>
      );
    }
    case 'preview':
      return (
        <RestorePreviewNotice preview={state.preview} onConfirm={onConfirm} onClose={onClose} />
      );
  }
}

function RestorePreviewNotice(props: {
  preview: RestorePreview;
  onConfirm: (preview: RestorePreview) => void;
  onClose: () => void;
}) {
  const { preview, onConfirm, onClose } = props;
  const lines = [
    preview.added > 0 && agree(preview.added, 'חדש: יתווסף למכשיר', 'חדשים: יתווספו למכשיר'),
    preview.identical > 0 && agree(preview.identical, 'כבר נמצא במכשיר', 'כבר נמצאים במכשיר'),
    preview.conflicts > 0 &&
      agree(
        preview.conflicts,
        'קיים במכשיר בתוכן שונה: העותק שבמכשיר יישאר כמו שהוא',
        'קיימים במכשיר בתוכן שונה: העותקים שבמכשיר יישארו כמו שהם',
      ),
    preview.invalid > 0 &&
      (preview.invalid === 1
        ? 'רשומה אחת לא תקינה: לא תיטען'
        : `${preview.invalid} רשומות לא תקינות: לא ייטענו`),
    preview.unsupported > 0 &&
      agree(
        preview.unsupported,
        'מגרסה חדשה יותר של האפליקציה: לא ייטען',
        'מגרסה חדשה יותר של האפליקציה: לא ייטענו',
      ),
    preview.programs.added > 0 &&
      agreeRevisions(preview.programs.added, 'חדשה: תתווסף למכשיר', 'חדשות: יתווספו למכשיר'),
    preview.programs.identical > 0 &&
      agreeRevisions(preview.programs.identical, 'כבר נמצאת במכשיר', 'כבר נמצאות במכשיר'),
    preview.programs.conflicts > 0 &&
      agreeRevisions(
        preview.programs.conflicts,
        'מתנגשת עם גרסה אחרת שכבר קיימת במכשיר: הגרסה שבמכשיר נשארת',
        'מתנגשות עם גרסה אחרת שכבר קיימת במכשיר: הגרסה שבמכשיר נשארת',
      ),
    preview.programs.unlinked > 0 &&
      agreeRevisions(
        preview.programs.unlinked,
        'בלי ההיסטוריה שלה: לא תיטען',
        'בלי ההיסטוריה שלהן: לא ייטענו',
      ),
    preview.invalidRevisions + preview.unsupportedRevisions > 0 &&
      agreeRevisions(
        preview.invalidRevisions + preview.unsupportedRevisions,
        'לא תקינה או מגרסה חדשה יותר: לא תיטען',
        'לא תקינות או מגרסה חדשה יותר: לא ייטענו',
      ),
  ].filter((line) => line !== false);
  const addable = preview.added + preview.programs.added;
  return (
    <div className="notice" role="status">
      <p>
        <strong>מה בקובץ:</strong>
      </p>
      <ul className="backup__summary">
        {lines.length > 0 ? (
          lines.map((line) => <li key={line}>{line}</li>)
        ) : (
          <li>אין אימונים או תוכניות</li>
        )}
      </ul>
      <p>שום אימון או תוכנית קיימים לא יוחלפו או יימחקו, וגרסאות מגובות לא ייחשבו כמסונכרנות.</p>
      <div className="sync__actions">
        {addable > 0 && (
          <button
            type="button"
            className="button button--primary"
            onClick={() => onConfirm(preview)}
          >
            {preview.added > 0 && preview.programs.added > 0
              ? 'שחזר אימונים ותוכניות'
              : preview.added > 0
                ? `שחזר ${workouts(preview.added)}`
                : `שחזר ${revisions(preview.programs.added)}`}
          </button>
        )}
        <button type="button" className="button" onClick={onClose}>
          {addable > 0 ? 'ביטול' : 'סגירה'}
        </button>
      </div>
    </div>
  );
}
