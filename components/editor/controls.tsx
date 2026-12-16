'use client';

/** Small form controls shared by the editor sections. */
export function Chips<T extends string>({
  label,
  value,
  onChange,
  items,
  testId,
}: {
  label: string;
  /** null: nothing chosen yet. */
  value: T | null;
  onChange: (v: T) => void;
  items: { v: T; label: string; swatch?: string; disabled?: boolean }[];
  testId?: string;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2" data-testid={testId}>
      {items.map((it) => (
        <button key={it.v} type="button" className="chip" aria-pressed={value === it.v} disabled={it.disabled} onClick={() => onChange(it.v)}>
          {it.swatch && <i className="sw" style={{ background: it.swatch }} aria-hidden="true" />}
          {it.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="tog">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

export function TextField({
  id,
  label,
  max,
  value,
  onChange,
  placeholder,
  hint,
}: {
  id: string;
  label: string;
  max: number;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  hint?: string;
}) {
  return (
    <div className="fld">
      <label htmlFor={id}>{label}</label>
      <input id={id} maxLength={max} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      {hint && <small>{hint}</small>}
    </div>
  );
}

export function Range({
  id,
  label,
  min,
  max,
  step = 1,
  value,
  onChange,
  display,
}: {
  id: string;
  label: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  onChange: (v: number) => void;
  display: string;
}) {
  return (
    <div className="fld">
      <label htmlFor={id} className="flex justify-between gap-3">
        <span>{label}</span>
        <output htmlFor={id} className="muted font-medium tabular-nums">
          {display}
        </output>
      </label>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full" style={{ accentColor: 'var(--ink)' }} />
    </div>
  );
}
