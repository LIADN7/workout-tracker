import { useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog.tsx';
import { useObservable, useServices } from './services.ts';

/** Explains why a workout cannot be started when local storage or a stored draft is unusable. */
export function WorkoutStorageNotice() {
  const { workout } = useServices();
  const { status } = useObservable(workout.state);
  const [confirming, setConfirming] = useState(false);
  const [failed, setFailed] = useState(false);

  if (status === 'unavailable') {
    return (
      <div className="notice notice--error" role="alert">
        <strong>אין גישה לאחסון המקומי בדפדפן.</strong> אי אפשר לשמור אימון בצורה בטוחה. ייתכן
        שהדפדפן במצב גלישה פרטית או שנגמר המקום במכשיר. רענן את הדף ונסה שוב.
      </div>
    );
  }
  if (status !== 'unreadable') return null;
  return (
    <div className="notice notice--error" role="alert">
      <p>
        <strong>נמצאה טיוטת אימון שאי אפשר לקרוא.</strong> היא נשמרה ולא נמחקה. כדי להתחיל אימון חדש
        צריך למחוק אותה.
      </p>
      <button type="button" className="button" onClick={() => setConfirming(true)}>
        מחיקת הטיוטה
      </button>
      {failed && <p>המחיקה נכשלה. אפשר לנסות שוב.</p>}
      {confirming && (
        <ConfirmDialog
          title="למחוק את הטיוטה?"
          confirmLabel="מחק טיוטה"
          cancelLabel="ביטול"
          tone="danger"
          onConfirm={() => {
            setConfirming(false);
            setFailed(false);
            workout.discard().catch(() => setFailed(true));
          }}
          onCancel={() => setConfirming(false)}
        >
          <p>הטיוטה תימחק לצמיתות מהמכשיר. אימונים שהושלמו לא יושפעו.</p>
        </ConfirmDialog>
      )}
    </div>
  );
}
