import { useId, useState } from 'react';

type LiveTextFieldProps = {
  label: string;
  /** The value in the program, which is already trimmed and never empty. */
  value: string;
  maxLength: number;
  onCommit: (text: string) => void;
};

/**
 * A text field that edits the program while typing. The program keeps the trimmed text, the
 * field keeps what was typed while it has focus, so a space between two words can be entered. An
 * empty field is flagged and not applied; leaving the field shows the program's value again.
 */
export function LiveTextField({ label, value, maxLength, onCommit }: LiveTextFieldProps) {
  const [typed, setTyped] = useState<string | null>(null);
  const id = useId();
  const text = typed ?? value;

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="text"
        maxLength={maxLength}
        autoComplete="off"
        value={text}
        aria-invalid={text.trim() === ''}
        onChange={(event) => {
          setTyped(event.currentTarget.value);
          onCommit(event.currentTarget.value);
        }}
        onBlur={() => setTyped(null)}
      />
    </div>
  );
}
