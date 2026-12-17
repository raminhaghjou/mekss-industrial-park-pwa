import { toAsciiDigits } from './digits';

export const PHONE_LIST_MAX = 10;
export const PHONE_MIN_DIGITS = 6;
export const PHONE_MAX_DIGITS = 20;

/** Phone input text: ASCII digits plus a leading +, capped at the server limit. */
export const phoneInputValue = (value) => {
  const ascii = toAsciiDigits(value).replace(/[^\d+]/g, '');
  const plus = ascii.startsWith('+') ? '+' : '';
  return (plus + ascii.replace(/\+/g, '')).slice(0, PHONE_MAX_DIGITS);
};

/** Numbers to save: trimmed, blanks dropped, duplicates removed (first one wins). */
export const cleanPhoneList = (values) => {
  const seen = new Set();
  const out = [];
  for (const raw of values || []) {
    const phone = phoneInputValue(raw);
    if (!phone || seen.has(phone)) continue;
    seen.add(phone);
    out.push(phone);
  }
  return out;
};

/**
 * Editable rows for a stored list: the saved list when it has entries, else the old single
 * numbers, else one empty row so there is always a box to type in.
 */
export const phoneRows = (list, ...fallbacks) => {
  const saved = cleanPhoneList(Array.isArray(list) && list.length ? list : fallbacks);
  return saved.length ? saved : [''];
};

/** Persian error for the list, or '' when it is fine. */
export const phoneListProblem = (values, { required = false, label = 'شماره' } = {}) => {
  const filled = (values || []).map(phoneInputValue).filter(Boolean);
  if (required && !filled.length) return `حداقل یک ${label} وارد کنید.`;
  if (filled.some((phone) => phone.replace('+', '').length < PHONE_MIN_DIGITS)) return `هر ${label} حداقل ${PHONE_MIN_DIGITS.toLocaleString('fa-IR')} رقم است.`;
  return '';
};

/** All saved numbers of an item for display, old single fields included, without repeats. */
export const allPhones = (...sources) => cleanPhoneList(sources.flat().filter(Boolean));

/** Numbers kept together in one text field (site contact): split on commas, «،», semicolons or new lines. */
export const splitPhones = (text) => String(text || '')
  .split(/[,،;\n]+/)
  .map((part) => part.trim())
  .filter(Boolean);
