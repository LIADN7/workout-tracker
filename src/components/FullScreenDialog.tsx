import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Icon } from './Icon.tsx';

type FullScreenDialogProps = {
  title: string;
  children: ReactNode;
  closeLabel?: string;
  onClose: () => void;
};

/** Modal that fills the screen, for choosing from a long list. Render it only while it is needed. */
export function FullScreenDialog({
  title,
  children,
  closeLabel = 'סגור',
  onClose,
}: FullScreenDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="dialog dialog--full"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <header className="dialog--full__header">
        <h2 id={titleId}>{title}</h2>
        <button type="button" className="icon-button" aria-label={closeLabel} onClick={onClose}>
          <Icon name="close" />
        </button>
      </header>
      <div className="dialog--full__body">{children}</div>
    </dialog>
  );
}
