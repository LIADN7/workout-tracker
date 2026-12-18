import { useId, useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog.tsx';

type NameDialogProps = {
  title: string;
  initialName: string;
  confirmLabel: string;
  /** Resolves when done; rejects to keep the dialog open with `errorText`. */
  onConfirm: (name: string) => Promise<void>;
  onCancel: () => void;
  errorText: string;
};

/** Asks for the name of a program. Stays open, with the error, if saving fails. */
export function NameDialog(props: NameDialogProps) {
  const { title, initialName, confirmLabel, onConfirm, onCancel, errorText } = props;
  const [name, setName] = useState(initialName);
  const [status, setStatus] = useState<'idle' | 'saving' | 'failed'>('idle');
  const inputId = useId();
  const valid = name.trim() !== '';

  const confirm = async () => {
    if (!valid || status === 'saving') return;
    setStatus('saving');
    try {
      await onConfirm(name);
    } catch {
      setStatus('failed');
    }
  };

  return (
    <ConfirmDialog
      title={title}
      confirmLabel={confirmLabel}
      cancelLabel="ביטול"
      busy={status === 'saving'}
      onConfirm={() => void confirm()}
      onCancel={onCancel}
    >
      <label htmlFor={inputId}>שם התוכנית</label>
      <input
        id={inputId}
        type="text"
        maxLength={100}
        autoComplete="off"
        value={name}
        aria-invalid={!valid}
        onChange={(event) => setName(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            void confirm();
          }
        }}
      />
      {status === 'failed' && <p role="alert">{errorText}</p>}
    </ConfirmDialog>
  );
}
