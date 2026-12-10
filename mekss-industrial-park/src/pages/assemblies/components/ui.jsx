import { Card, CardContent, Chip, Input, Label, TextArea } from '@heroui/react';

export const selectClass =
  'h-10 w-full rounded-xl bg-default-50 px-2 text-sm text-foreground outline-none ring-1 ring-default-200 focus:ring-2 focus:ring-[var(--color-brand)] dark:bg-white/5 dark:ring-white/10';

export const Section = ({ title, icon = null, actions = null, children, className = '' }) => (
  <Card className={`rounded-2xl border border-default-200 ${className}`}>
    <CardContent className="gap-4 p-4 sm:p-5">
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {icon}
            {title && <h2 className="font-semibold">{title}</h2>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </CardContent>
  </Card>
);

/** @param {{ meta?: { label: string, color: string }, fallback?: string }} props */
export const StatusChip = ({ meta, fallback = '—' }) => (
  <Chip size="sm" variant="soft" color={/** @type {any} */ (meta?.color || 'default')} className="font-semibold">
    {meta?.label || fallback}
  </Chip>
);

export const Field = ({ id, label, value, onChange, placeholder = '', dir = undefined, inputMode = undefined, type = 'text', hint = null }) => (
  <div className="flex flex-col gap-1">
    <Label htmlFor={id} className="text-xs">{label}</Label>
    <Input
      id={id}
      type={type}
      dir={dir}
      inputMode={inputMode}
      value={value ?? ''}
      placeholder={placeholder}
      onChange={(event) => onChange(event.target.value)}
      className="rounded-xl"
    />
    {hint && <p className="text-[11px] text-foreground-500">{hint}</p>}
  </div>
);

export const AreaField = ({ id, label, value, onChange, rows = 3, placeholder = '' }) => (
  <div className="flex flex-col gap-1">
    <Label htmlFor={id} className="text-xs">{label}</Label>
    <TextArea id={id} aria-label={label} rows={rows} value={value ?? ''} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} className="rounded-xl" />
  </div>
);

/**
 * Native select: reliable inside dense forms and keyboard friendly.
 * @param {{ id: string, label: string, value: string, onChange: (value: string) => void, options: Array<{ id: string, label: string }>, placeholder?: string }} props
 */
export const SelectField = ({ id, label, value, onChange, options, placeholder = 'انتخاب کنید...' }) => (
  <div className="flex flex-col gap-1">
    <Label htmlFor={id} className="text-xs">{label}</Label>
    <select id={id} className={selectClass} value={value ?? ''} onChange={(event) => onChange(event.target.value)}>
      <option value="">{placeholder}</option>
      {options.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
    </select>
  </div>
);

export const CheckField = ({ label, checked, onChange }) => (
  <label className="flex items-center gap-2 text-sm font-medium">
    <input type="checkbox" checked={Boolean(checked)} onChange={(event) => onChange(event.target.checked)} className="h-4 w-4 rounded border-default-300" />
    {label}
  </label>
);

export const KeyValue = ({ label, children }) => (
  <div className="flex flex-col gap-0.5 rounded-xl bg-default-50 px-3 py-2 dark:bg-white/5">
    <span className="text-[11px] text-foreground-500">{label}</span>
    <span className="text-sm font-medium">{children}</span>
  </div>
);

export const Notice = ({ tone = 'default', children }) => {
  const tones = {
    default: 'bg-default-50 text-foreground-600 dark:bg-white/5',
    warning: 'bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-200',
    danger: 'bg-rose-50 text-rose-800 dark:bg-rose-500/10 dark:text-rose-200',
    success: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200',
  };
  return <div className={`rounded-xl px-3 py-2 text-xs leading-6 ${tones[tone] || tones.default}`}>{children}</div>;
};

/** Issues returned by the server (string or list) shown as a compact list. */
export const IssueList = ({ issues }) => {
  if (!issues?.length) return null;
  return (
    <Notice tone="warning">
      <ul className="list-inside list-disc">
        {issues.map((issue) => <li key={issue}>{issue}</li>)}
      </ul>
    </Notice>
  );
};
