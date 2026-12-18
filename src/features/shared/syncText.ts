import type { PersonalProgram } from '../../application/programService.ts';
import type { IconName } from '../../components/Icon.tsx';
import type { OutboxIssue } from '../../domain/sync.ts';
import type { SyncState } from '../../sync/syncService.ts';

// Hebrew wording of synchronization states, shared by every screen that shows them.

export type SessionSync = {
  status: 'synced' | 'local-only' | 'pending' | OutboxIssue;
  label: string;
  icon: IconName;
};

const ISSUE_LABEL: Record<OutboxIssue, string> = {
  conflict: 'התנגשות עם המאגר',
  rejected: 'לא התקבל במאגר',
  removed: 'נמחק מהמאגר',
};

/** Where one completed workout is stored right now. */
export function sessionSync(sessionId: string, sync: SyncState): SessionSync {
  const entry = sync.outbox.get(sessionId);
  if (entry?.issue) {
    return { status: entry.issue, label: ISSUE_LABEL[entry.issue], icon: 'alert' };
  }
  // Synchronized only with proof. Without any record the workout is treated as waiting.
  if (!entry && sync.confirmed.has(sessionId)) {
    return { status: 'synced', label: 'מסונכרן', icon: 'cloudCheck' };
  }
  return sync.connection === 'connected'
    ? { status: 'pending', label: 'ממתין לסנכרון', icon: 'cloudUp' }
    : { status: 'local-only', label: 'רק במכשיר הזה', icon: 'device' };
}

/** Where one personal program is stored right now, in the same words as a workout. */
export function programSync(program: PersonalProgram, sync: SyncState): SessionSync {
  const { lineage, conflict } = program;
  if (conflict) return { status: 'conflict', label: ISSUE_LABEL.conflict, icon: 'alert' };
  const issue = lineage.tailIssue?.issue;
  if (issue === 'rejected' || issue === 'removed') {
    return { status: issue, label: ISSUE_LABEL[issue], icon: 'alert' };
  }
  // Synchronized only with proof: every revision of the program is known to be in the repository.
  if (lineage.unconfirmed.length === 0) {
    return { status: 'synced', label: 'מסונכרנת', icon: 'cloudCheck' };
  }
  return sync.connection === 'connected'
    ? { status: 'pending', label: 'ממתינה לסנכרון', icon: 'cloudUp' }
    : { status: 'local-only', label: 'רק במכשיר הזה', icon: 'device' };
}

export const PROGRAM_CONFLICT_EXPLANATION =
  'גרסה אחרת של התוכנית כבר נשמרה במאגר, כנראה ממכשיר אחר, בזמן שערכת אותה כאן. הגרסאות שיצרת במכשיר הזה לא הועלו, ולכן לא דרסו כלום. הן לא נמחקו: הן שמורות ואפשר לראות אותן ולשמור אותן כתוכנית חדשה. עד אז התוכנית מציגה את הגרסה שבמאגר.';

export const PROGRAM_ISSUE_EXPLANATION = {
  rejected: 'GitHub סירב לקבל את הגרסה האחרונה של התוכנית. היא שמורה במכשיר ואפשר לנסות שוב.',
  removed: 'הגרסה נשמרה בעבר במאגר ונמחקה ממנו מאז. העותק במכשיר נשמר, ואפשר להעלות אותו שוב.',
} as const;

export const ISSUE_EXPLANATION: Record<OutboxIssue, string> = {
  conflict:
    'במאגר כבר קיים אימון עם אותו מזהה ותוכן שונה. שום עותק לא נדרס: הגרסה שבמכשיר נשמרה כמו שהיא.',
  rejected: 'GitHub סירב לקבל את הקובץ. האימון שמור במכשיר ואפשר לנסות שוב.',
  removed: 'הקובץ נשמר בעבר במאגר ונמחק ממנו מאז. העותק במכשיר נשמר, ואפשר להעלות אותו שוב.',
};

/** Workouts that will be uploaded as soon as that is possible. */
export const pendingCount = (sync: SyncState): number =>
  [...sync.outbox.values()].filter((entry) => entry.issue === null).length;

export const issueCount = (sync: SyncState): number =>
  [...sync.outbox.values()].filter((entry) => entry.issue !== null).length;

const programRevisions = (count: number, one: string, many: string) =>
  count === 1 ? `גרסה אחת של תוכנית ${one}` : `${count} גרסאות של תוכניות ${many}`;

export const formatProgramsPending = (count: number): string =>
  programRevisions(count, 'ממתינה לסנכרון', 'ממתינות לסנכרון');
export const formatProgramsLocalOnly = (count: number): string =>
  programRevisions(count, 'שמורה רק במכשיר הזה', 'שמורות רק במכשיר הזה');
export const formatProgramsAttention = (count: number): string =>
  count === 1 ? 'תוכנית אחת דורשת תשומת לב' : `${count} תוכניות דורשות תשומת לב`;

const workouts = (count: number, one: string, many: string) =>
  count === 1 ? `אימון אחד ${one}` : `${count} אימונים ${many}`;

export const formatPending = (count: number): string =>
  workouts(count, 'ממתין לסנכרון', 'ממתינים לסנכרון');
export const formatLocalOnly = (count: number): string =>
  workouts(count, 'שמור רק במכשיר הזה', 'שמורים רק במכשיר הזה');
export const formatIssues = (count: number): string =>
  workouts(count, 'דורש תשומת לב', 'דורשים תשומת לב');

/** What went wrong and what the user can do about it. Never contains technical details. */
export function describeProblem({ kind, during }: NonNullable<SyncState['problem']>): string {
  switch (kind) {
    case 'network':
      // Without a connection there is no token, so nothing can happen automatically later.
      if (during === 'connect') return 'אין חיבור ל־GitHub. נסה להתחבר שוב כשתהיה רשת.';
      return 'אין חיבור ל־GitHub. האימונים שמורים במכשיר ויסונכרנו כשהחיבור יחזור.';
    case 'timeout':
      return 'GitHub לא הגיב בזמן.';
    case 'server':
      return 'יש תקלה זמנית ב־GitHub.';
    case 'rate-limited':
      return 'GitHub ביקש להמתין לפני בקשות נוספות.';
    case 'unauthorized':
      return during === 'connect'
        ? 'האסימון לא תקף. ייתכן שפג תוקפו, שבוטל או שהועתק חלקית.'
        : 'האסימון כבר לא תקף ולכן נותקת. התחבר עם אסימון חדש. האימונים שמורים במכשיר.';
    case 'forbidden':
      return during === 'write'
        ? 'האסימון יכול לקרוא אבל לא לשמור. צריך הרשאת Contents ברמת Read and write.'
        : 'לאסימון אין הרשאה לקרוא את המאגר. צריך הרשאת Contents ברמת Read and write.';
    case 'not-found':
      return 'המאגר לא נמצא, או שלאסימון אין גישה אליו. בדוק שנבחר המאגר workout-tracker-data.';
    case 'not-private':
      return 'מאגר הנתונים ציבורי, ולכן הסנכרון נחסם. הפוך אותו לפרטי ונסה שוב.';
    case 'local-storage':
      return 'הגישה לאחסון המקומי נכשלה. נסה שוב, ואם זה לא עוזר רענן את הדף.';
    case 'conflict':
    case 'rejected':
    case 'unexpected':
      return 'התקבלה תשובה לא צפויה מ־GitHub.';
  }
}
