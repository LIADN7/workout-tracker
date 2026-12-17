import { useRef, useState, type ChangeEvent } from 'react';
import type { RestorePreview } from '../../application/backupService.ts';
import { BackupFormatError, MAX_BACKUP_BYTES } from '../../domain/backup.ts';
import type { RestoreOutcome } from '../../domain/ports.ts';
import { downloadTextFile } from '../../platform/download.ts';
import { useObservable, useServices } from '../shared/services.ts';

type ExportState =
  | { status: 'idle' | 'working' | 'failed' }
  | { status: 'done'; sessions: number; notSynchronized: number; unreadable: number };

type RestoreState =
  | { status: 'idle' | 'reading' | 'restoring' }
  | { status: 'preview'; preview: RestorePreview }
  | { status: 'done'; outcome: RestoreOutcome }
  | { status: 'error'; message: string };

const workouts = (count: number): string => (count === 1 ? 'אימון אחד' : `${count} אימונים`);

/** Hebrew agreement: `one` describes a single workout, `many` several. */
const agree = (count: number, one: string, many: string): string =>
  `${workouts(count)} ${count === 1 ? one : many}`;

const FORMAT_PROBLEM: Record<BackupFormatError['reason'], string> = {
  'not-json': 'הקובץ שנבחר אינו קובץ גיבוי של האפליקציה.',
  'not-a-backup': 'הקובץ שנבחר אינו קובץ גיבוי של האפליקציה.',
  'newer-version': 'הגיבוי נוצר בגרסה חדשה יותר של האפליקציה. רענן את הדף ונסה שוב.',
};

/** Manual backup to a JSON file and a restore that only ever adds missing workouts. */
export function BackupSettings() {
  const { backup, history } = useServices();
  const historyState = useObservable(history.state);
  const input = useRef<HTMLInputElement>(null);
  const [exportState, setExportState] = useState<ExportState>({ status: 'idle' });
  const [restore, setRestore] = useState<RestoreState>({ status: 'idle' });
  const empty = historyState.status === 'ready' && historyState.sessions.length === 0;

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
        קובץ גיבוי מכיל את כל האימונים שהושלמו ונשמרו במכשיר הזה, גם כאלה שעוד לא סונכרנו. הוא לא
        כולל את אסימון הגישה, הגדרות או אימון שעדיין פעיל. שמור אותו במקום בטוח: מי שמחזיק בקובץ
        יכול לקרוא את האימונים.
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
      {empty && <p className="sync__hint">עוד אין אימונים לגבות.</p>}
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
      נוצר קובץ גיבוי עם {workouts(state.sessions)}.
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
      const { added, conflicts } = state.outcome;
      return (
        <p className="notice" role="status">
          {added.length === 0 && 'לא נוספו אימונים.'}
          {added.length === 1 && 'שוחזר אימון אחד. הוא יסונכרן כשתהיה מחובר ל־GitHub.'}
          {added.length > 1 && `שוחזרו ${added.length} אימונים. הם יסונכרנו כשתהיה מחובר ל־GitHub.`}
          {conflicts > 0 &&
            ` ${agree(conflicts, 'עם תוכן שונה נשאר כמו שהוא.', 'עם תוכן שונה נשארו כמו שהם.')}`}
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
  ].filter((line) => line !== false);
  return (
    <div className="notice" role="status">
      <p>
        <strong>מה בקובץ:</strong>
      </p>
      <ul className="backup__summary">
        {lines.length > 0 ? lines.map((line) => <li key={line}>{line}</li>) : <li>אין אימונים</li>}
      </ul>
      <p>שום אימון קיים לא יוחלף או יימחק.</p>
      <div className="sync__actions">
        {preview.added > 0 && (
          <button
            type="button"
            className="button button--primary"
            onClick={() => onConfirm(preview)}
          >
            שחזר {workouts(preview.added)}
          </button>
        )}
        <button type="button" className="button" onClick={onClose}>
          {preview.added > 0 ? 'ביטול' : 'סגירה'}
        </button>
      </div>
    </div>
  );
}
