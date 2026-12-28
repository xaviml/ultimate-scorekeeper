import type { FieldDrafts } from '../hooks/useFieldDrafts';
import { Stepper } from './Stepper';

/**
 * A `Stepper` that can be typed into. Clamping on every keystroke makes a field
 * unusable on a phone: emptying one to retype it snaps it straight back to the old
 * value, and the "1" on the way to "15" is instantly rewritten to the minimum. So the
 * raw text is shown as-is and the clamp is deferred to blur — an in-range number still
 * commits as you type, an out-of-range or half-typed one just waits. − / + commit at
 * once, dropping any half-typed draft, which the tap has just overruled.
 */
export function NumberField({
  drafts,
  name,
  label,
  value,
  min,
  max,
  onCommit,
  step,
  unit,
  id,
  note,
}: {
  drafts: FieldDrafts;
  /** The field's key in `drafts`. */
  name: string;
  label: string;
  value: number;
  min: number;
  max: number;
  /**
   * `final` is false only while typing, i.e. true once the number is the one the user
   * meant — the moment for any knock-on clamp of another field.
   */
  onCommit: (n: number, final: boolean) => void;
  step?: number;
  unit?: string;
  id?: string;
  /** On the label's line, at the far right: the wrapper around both must be `relative`. */
  note?: string | null;
}) {
  const draft = drafts.values[name];
  return (
    <>
      <Stepper
        label={label}
        input={{
          id,
          inputMode: 'numeric',
          value: draft ?? String(value),
          onChange: (e) => {
            const raw = e.target.value;
            drafts.set(name, raw);
            const n = parseInt(raw, 10);
            if (Number.isFinite(n) && n >= min && n <= max) onCommit(n, false);
          },
          onBlur: () => {
            const n = parseInt(draft ?? '', 10);
            // An emptied field falls back to the value it had, not to the minimum.
            onCommit(Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : value, true);
            drafts.drop(name);
          },
        }}
        value={value}
        min={min}
        max={max}
        step={step}
        unit={unit}
        onStep={(n) => {
          drafts.drop(name);
          onCommit(n, true);
        }}
      />
      {note && (
        <span className="absolute top-0 right-0 text-xs leading-4 text-chalk/50 font-clock font-semibold">
          {note}
        </span>
      )}
    </>
  );
}
