import { useState, type ComponentProps } from 'react';

type NumberInputProps = {
  /** Text for the current value; shown whenever the field is not being edited. */
  value: string;
  /** Called with every edit. Returns false when the text is not acceptable. */
  onEdit: (text: string) => boolean;
  decimal?: boolean;
} & Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'onFocus' | 'onBlur' | 'type'>;

/**
 * Numeric text field that saves while typing. Invalid text is flagged, never saved, and replaced
 * by the last valid value on blur. A text input is used because number inputs drop partial or
 * comma-separated values silently.
 */
export function NumberInput({ value, onEdit, decimal = false, ...rest }: NumberInputProps) {
  const [draft, setDraft] = useState<{ text: string; valid: boolean } | null>(null);
  return (
    <input
      {...rest}
      type="text"
      inputMode={decimal ? 'decimal' : 'numeric'}
      autoComplete="off"
      enterKeyHint="done"
      dir="ltr"
      value={draft?.text ?? value}
      aria-invalid={draft?.valid === false}
      onFocus={(event) => {
        setDraft({ text: value, valid: true });
        event.currentTarget.select();
      }}
      onChange={(event) => {
        const text = event.currentTarget.value;
        setDraft({ text, valid: onEdit(text) });
      }}
      onBlur={() => setDraft(null)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
      }}
    />
  );
}
