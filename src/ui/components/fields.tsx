// Labelled form fields shared by every editor (video settings, script lines, mascots).

import { type ReactNode, useId } from 'react';

export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: (id: string) => ReactNode;
  hint?: string;
}) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="label">
        {label}
      </label>
      {children(id)}
      {hint && <p className="mt-1 text-[11px] text-muted">{hint}</p>}
    </div>
  );
}

interface ChoiceProps<T extends string> {
  label: string;
  value: T | undefined;
  options: readonly T[];
  labels: Record<T, string>;
  /** Text of the "nothing chosen" option; absent: a value is required. */
  empty?: string;
  compact?: boolean;
  hint?: string;
  onChange: (value: T | undefined) => void;
}

export function ChoiceField<T extends string>({
  label,
  value,
  options,
  labels,
  empty,
  compact,
  hint,
  onChange,
}: ChoiceProps<T>) {
  return (
    <Field label={label} hint={hint}>
      {(id) => (
        <select
          id={id}
          className={`field ${compact ? 'py-1.5' : ''}`}
          value={value ?? ''}
          onChange={(e) => onChange(options.find((option) => option === e.target.value))}
        >
          {empty !== undefined && <option value="">{empty}</option>}
          {options.map((option) => (
            <option key={option} value={option}>
              {labels[option]}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}

export function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Field label={label}>
      {(id) => (
        <input
          id={id}
          type="color"
          className="h-10 w-full cursor-pointer rounded-lg border border-line-strong"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </Field>
  );
}

interface RangeProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  /** How the value is shown next to the label. */
  format?: (value: number) => string;
  onChange: (value: number) => void;
}

export function RangeField({ label, value, min, max, step, format = String, onChange }: RangeProps) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="label flex justify-between gap-2">
        <span>{label}</span>
        <span className="font-normal text-muted tabular-nums">{format(value)}</span>
      </label>
      <input
        id={id}
        type="range"
        className="w-full accent-brand-500"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}
