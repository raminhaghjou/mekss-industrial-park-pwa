/**
 * Several contact numbers per item (park office, gate/guard house, CEO, factory mobiles and
 * landlines). The full list is stored in a String[] column; the older single-number columns
 * (`phoneNumber`, `guardPhone`, `phoneNumber2`, `landline`) keep the first entries so every
 * existing reader (SMS, search, exports) keeps working unchanged.
 */

export const PHONE_LIST_MAX = 10;
export const PHONE_PATTERN = /^[+0-9 ()-]{6,20}$/;
const IRAN_MOBILE = /^09\d{9}$/;

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export const asciiPhone = (value: unknown): string => String(value ?? '')
  .replace(/[۰-۹]/g, (digit) => String(PERSIAN_DIGITS.indexOf(digit)))
  .replace(/[٠-٩]/g, (digit) => String(ARABIC_DIGITS.indexOf(digit)))
  .trim();

/**
 * DTO transform: digits made ASCII, blanks dropped, duplicates removed (first one wins).
 * A non-array is passed through untouched so the validator rejects it.
 */
export const normalizePhoneList = ({ value }: { value: unknown }): unknown => {
  if (value === null || value === undefined || !Array.isArray(value)) return value;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of value) {
    const phone = asciiPhone(raw);
    if (!phone || seen.has(phone)) continue;
    seen.add(phone);
    out.push(phone);
  }
  return out;
};

/** Mobile numbers only (SMS can't reach landlines), without duplicates. */
export const mobilesOf = (...lists: Array<ReadonlyArray<string | null | undefined> | string | null | undefined>): string[] => {
  const out = new Set<string>();
  for (const list of lists) {
    for (const phone of Array.isArray(list) ? list : [list]) {
      const value = asciiPhone(phone);
      if (IRAN_MOBILE.test(value)) out.add(value);
    }
  }
  return [...out];
};

/**
 * List after only the primary number was changed through the old single field: the first
 * entry is replaced and the other numbers are kept.
 */
export const replacePrimary = (list: ReadonlyArray<string> | null | undefined, previous: string | null | undefined, next: string): string[] => {
  const rest = (list ?? []).filter((phone) => phone !== previous && phone !== next);
  return [next, ...rest];
};

type FactoryPhoneInput = {
  phoneNumber?: string;
  phoneNumber2?: string | null;
  landline?: string | null;
  phoneNumbers?: string[];
  landlines?: string[];
};

/**
 * When the lists are sent, the single columns follow them (first mobile, second mobile, first
 * landline); when only the old fields are sent, the lists are built from them on create.
 */
export const withFactoryPhoneColumns = <T extends FactoryPhoneInput>(input: T, mode: 'create' | 'update'): T => {
  const next: T = { ...input };
  if (input.phoneNumbers !== undefined) {
    if (input.phoneNumbers.length) next.phoneNumber = input.phoneNumbers[0];
    next.phoneNumber2 = input.phoneNumbers[1] ?? null;
  } else if (mode === 'create') {
    next.phoneNumbers = [input.phoneNumber, input.phoneNumber2].filter((phone): phone is string => Boolean(phone));
  }
  if (input.landlines !== undefined) {
    next.landline = input.landlines[0] ?? null;
  } else if (mode === 'create') {
    next.landlines = input.landline ? [input.landline] : [];
  }
  return next;
};
