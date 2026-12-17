import { useId } from 'react';
import { Input } from '@heroui/react';
import { Phone, Plus, X } from 'lucide-react';
import { PHONE_LIST_MAX, phoneInputValue } from '../../utils/phoneList';

/**
 * Several phone numbers for one item: one box per number, «+» adds another box and the ×
 * removes one. The first number is the main one (used where only one number fits).
 * @param {{ label: string, values: string[], onChange: (values: string[]) => void,
 *   required?: boolean, placeholder?: string, addLabel?: string, error?: string,
 *   hint?: string, max?: number, id?: string, disabled?: boolean,
 *   fieldClassName?: string, labelClassName?: string }} props
 * `fieldClassName` renders plain inputs with that class (the sign-up pages' own style).
 */
export const PhoneListInput = ({
  label,
  values,
  onChange,
  required = false,
  placeholder = '09123456789',
  addLabel = 'افزودن شماره',
  error,
  hint,
  max = PHONE_LIST_MAX,
  id,
  disabled = false,
  fieldClassName,
  labelClassName = 'mb-1 text-xs font-medium text-foreground-600',
}) => {
  const autoId = useId();
  const baseId = id || `phones-${autoId}`;
  const rows = values?.length ? values : [''];
  const canAdd = rows.length < max && !disabled;

  const update = (index, value) => onChange(rows.map((current, i) => (i === index ? phoneInputValue(value) : current)));
  const remove = (index) => {
    const next = rows.filter((_, i) => i !== index);
    onChange(next.length ? next : ['']);
  };
  const inputProps = (index, value) => ({
    id: index === 0 ? baseId : `${baseId}-${index}`,
    'aria-label': rows.length > 1 ? `${label} — ${(index + 1).toLocaleString('fa-IR')}` : label,
    value,
    onChange: (event) => update(index, event.target.value),
    dir: 'ltr',
    inputMode: /** @type {'tel'} */ ('tel'),
    autoComplete: 'tel',
    placeholder,
    disabled,
    'aria-invalid': error ? true : undefined,
  });
  const add = () => {
    if (canAdd) onChange([...rows, '']);
  };

  return (
    <fieldset className="flex min-w-0 flex-col gap-1.5" aria-describedby={error ? `${baseId}-error` : undefined}>
      <legend className={labelClassName}>
        {label}
        {required && <span className="ms-0.5 text-danger" aria-hidden="true">*</span>}
      </legend>
      {rows.map((value, index) => (
        <div key={index} className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground-400" aria-hidden="true" />
            {fieldClassName ? (
              <input
                {...inputProps(index, value)}
                className={`${fieldClassName} tabular-nums`}
              />
            ) : (
              <Input
                {...inputProps(index, value)}
                variant="primary"
                className="w-full rounded-xl pl-9 tabular-nums"
              />
            )}
          </div>
          {index === 0 && rows.length === 1 ? (
            <span className="w-10 shrink-0" aria-hidden="true" />
          ) : (
            <button
              type="button"
              onClick={() => remove(index)}
              disabled={disabled}
              aria-label={`حذف ${label} ${(index + 1).toLocaleString('fa-IR')}`}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-foreground-500 transition hover:bg-danger-50 hover:text-danger-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger-300 disabled:opacity-50"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      ))}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={add}
          disabled={!canAdd}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-dashed border-[var(--color-brand)]/40 px-3 text-xs font-semibold text-[var(--color-brand)] transition hover:bg-[var(--color-brand-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          {addLabel}
        </button>
        {rows.length > 1 && (
          <span className="text-[11px] text-foreground-500">شماره اول، شماره اصلی است.</span>
        )}
      </div>
      {hint && !error && <p className="text-[11px] text-foreground-500">{hint}</p>}
      {error && <p id={`${baseId}-error`} className="text-[11px] font-medium text-danger">{error}</p>}
    </fieldset>
  );
};

export default PhoneListInput;
