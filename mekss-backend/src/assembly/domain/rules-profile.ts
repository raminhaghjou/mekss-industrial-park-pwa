import { Ratio } from './exact-math';

/**
 * The company's rules profile («پروفایل قواعد»). It is explicit on purpose: if a threshold,
 * denominator or unit is not stated, the system must not announce an official result by
 * default, so validation rejects incomplete profiles instead of filling gaps silently.
 */
export type AssemblyRulesProfile = {
  version: 1;
  quorum: {
    /** First call of an ordinary assembly: more than half of all voting shares. */
    ordinaryFirst: Ratio;
    /** Second call of an ordinary assembly: any attendance; zero shares is never formal. */
    ordinarySecondMinShares: number;
    /** First call of an extraordinary assembly: more than half of all voting shares. */
    extraordinaryFirst: Ratio;
    /** Second call of an extraordinary assembly: more than one third of all voting shares. */
    extraordinarySecond: Ratio;
  };
  /** Allowed gap between the first and the second call, in calendar days (inclusive). */
  secondCallGapDays: { min: number; max: number };
  approval: {
    /** Ordinary resolutions: half plus one of the votes present. */
    ordinary: Ratio;
    /** Extraordinary resolutions: at least two thirds of the votes present. */
    extraordinary: Ratio;
    /** The only supported unit: votes of the seats present (abstentions count in the base). */
    denominator: 'PRESENT_VOTES';
  };
  election: {
    /** Directors: each seat's base votes × seats, split equally over the chosen candidates. */
    directorsCumulative: boolean;
    inspectorsCumulative: boolean;
  };
  /** Most other members one person may represent; null means the profile sets no cap. */
  proxies: { maxPerPerson: number | null };
  /** Longest recess («تنفس») between a session and its continuation, in days. */
  recess: { maxDays: number };
};

export const STATUTORY_DEFAULT_RULES: AssemblyRulesProfile = {
  version: 1,
  quorum: {
    ordinaryFirst: { num: 1, den: 2, strict: true },
    ordinarySecondMinShares: 1,
    extraordinaryFirst: { num: 1, den: 2, strict: true },
    extraordinarySecond: { num: 1, den: 3, strict: true },
  },
  secondCallGapDays: { min: 10, max: 40 },
  approval: {
    ordinary: { num: 1, den: 2, strict: true },
    extraordinary: { num: 2, den: 3, strict: false },
    denominator: 'PRESENT_VOTES',
  },
  election: { directorsCumulative: true, inspectorsCumulative: false },
  proxies: { maxPerPerson: 2 },
  recess: { maxDays: 14 },
};

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isPositiveInt = (value: unknown, min = 1): value is number => Number.isInteger(value) && (value as number) >= min;

const checkRatio = (value: unknown, path: string, errors: string[]): Ratio | undefined => {
  if (!isObject(value)) { errors.push(`${path}: آستانه تعریف نشده است`); return undefined; }
  const { num, den, strict } = value;
  if (!isPositiveInt(num) || !isPositiveInt(den) || (num as number) > (den as number)) {
    errors.push(`${path}: صورت و مخرج باید عدد صحیح مثبت و صورت ≤ مخرج باشد`);
    return undefined;
  }
  if (typeof strict !== 'boolean') { errors.push(`${path}: نوع آستانه (بیش از / حداقل) مشخص نیست`); return undefined; }
  return { num: num as number, den: den as number, strict };
};

/** `errors` is always present (empty when valid) so callers read it without narrowing. */
export type RulesValidation = { ok: true; rules: AssemblyRulesProfile; errors: string[] } | { ok: false; rules?: undefined; errors: string[] };

/** Validates a stored or submitted profile; every field is required. */
export const parseRulesProfile = (value: unknown): RulesValidation => {
  const errors: string[] = [];
  if (!isObject(value) || value.version !== 1) return { ok: false, errors: ['نسخه پروفایل قواعد نامعتبر است'] };
  const quorum = isObject(value.quorum) ? value.quorum : {};
  const approval = isObject(value.approval) ? value.approval : {};
  const gap = isObject(value.secondCallGapDays) ? value.secondCallGapDays : {};
  const election = isObject(value.election) ? value.election : {};
  const proxies = isObject(value.proxies) ? value.proxies : {};
  const recess = isObject(value.recess) ? value.recess : {};

  const ordinaryFirst = checkRatio(quorum.ordinaryFirst, 'نصاب نوبت اول عادی', errors);
  const extraordinaryFirst = checkRatio(quorum.extraordinaryFirst, 'نصاب نوبت اول فوق‌العاده', errors);
  const extraordinarySecond = checkRatio(quorum.extraordinarySecond, 'نصاب نوبت دوم فوق‌العاده', errors);
  if (!isPositiveInt(quorum.ordinarySecondMinShares)) errors.push('حداقل سهام نوبت دوم عادی باید عدد صحیح مثبت باشد');
  const ordinary = checkRatio(approval.ordinary, 'حد تصویب عادی', errors);
  const extraordinary = checkRatio(approval.extraordinary, 'حد تصویب فوق‌العاده', errors);
  if (approval.denominator !== 'PRESENT_VOTES') errors.push('مخرج محاسبه تصویب باید «آرای حاضر» باشد');
  if (!isPositiveInt(gap.min, 0) || !isPositiveInt(gap.max, 1) || (gap.min as number) > (gap.max as number)) {
    errors.push('فاصله مجاز دو نوبت (حداقل/حداکثر روز) نامعتبر است');
  }
  if (typeof election.directorsCumulative !== 'boolean' || typeof election.inspectorsCumulative !== 'boolean') {
    errors.push('روش انتخابات (تجمعی یا ساده) مشخص نیست');
  }
  if (!(proxies.maxPerPerson === null || isPositiveInt(proxies.maxPerPerson))) errors.push('سقف نمایندگی باید عدد صحیح مثبت یا «بدون سقف» باشد');
  if (!isPositiveInt(recess.maxDays)) errors.push('حداکثر مدت تنفس باید عدد صحیح مثبت باشد');
  if (errors.length) return { ok: false, errors };

  return {
    ok: true,
    errors: [],
    rules: {
      version: 1,
      quorum: {
        ordinaryFirst: ordinaryFirst!,
        ordinarySecondMinShares: quorum.ordinarySecondMinShares as number,
        extraordinaryFirst: extraordinaryFirst!,
        extraordinarySecond: extraordinarySecond!,
      },
      secondCallGapDays: { min: gap.min as number, max: gap.max as number },
      approval: { ordinary: ordinary!, extraordinary: extraordinary!, denominator: 'PRESENT_VOTES' },
      election: { directorsCumulative: election.directorsCumulative as boolean, inspectorsCumulative: election.inspectorsCumulative as boolean },
      proxies: { maxPerPerson: proxies.maxPerPerson as number | null },
      recess: { maxDays: recess.maxDays as number },
    },
  };
};
