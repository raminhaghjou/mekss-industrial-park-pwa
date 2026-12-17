import { CheckField, Field } from './ui';

const RATIO_FIELDS = [
  ['quorum.ordinaryFirst', 'حد نصاب نوبت اول مجمع عادی (سهام حاضر از کل)'],
  ['quorum.extraordinaryFirst', 'حد نصاب نوبت اول مجمع فوق‌العاده'],
  ['quorum.extraordinarySecond', 'حد نصاب نوبت دوم مجمع فوق‌العاده'],
  ['approval.ordinary', 'حد تصویب مصوبات عادی (از آرای حاضر)'],
  ['approval.extraordinary', 'حد تصویب مصوبات فوق‌العاده (از آرای حاضر)'],
];

const getPath = (object, path) => path.split('.').reduce((value, key) => value?.[key], object);
const setPath = (object, path, value) => {
  const keys = path.split('.');
  const next = structuredClone(object);
  let cursor = next;
  keys.slice(0, -1).forEach((key) => { cursor[key] = cursor[key] ?? {}; cursor = cursor[key]; });
  cursor[keys[keys.length - 1]] = value;
  return next;
};
const toInt = (value) => {
  const parsed = Number(String(value).replace(/[^\d]/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
};

/** Every threshold explicit: «بیش از» (strict) or «حداقل» (inclusive) of a fraction. */
const RatioEditor = ({ label, ratio, onChange }) => (
  <div className="flex flex-col gap-1 rounded-xl border border-default-200 p-3 dark:border-white/10">
    <span className="text-xs font-medium">{label}</span>
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <select className="h-9 rounded-lg bg-default-50 px-2 ring-1 ring-default-200 dark:bg-white/5" value={ratio?.strict ? 'strict' : 'inclusive'} onChange={(event) => onChange({ ...ratio, strict: event.target.value === 'strict' })}>
        <option value="strict">بیش از</option>
        <option value="inclusive">حداقل</option>
      </select>
      <input aria-label="صورت" className="h-9 w-16 rounded-lg bg-default-50 px-2 text-center ring-1 ring-default-200 dark:bg-white/5" dir="ltr" value={ratio?.num ?? ''} onChange={(event) => onChange({ ...ratio, num: toInt(event.target.value) })} />
      <span>از</span>
      <input aria-label="مخرج" className="h-9 w-16 rounded-lg bg-default-50 px-2 text-center ring-1 ring-default-200 dark:bg-white/5" dir="ltr" value={ratio?.den ?? ''} onChange={(event) => onChange({ ...ratio, den: toInt(event.target.value) })} />
    </div>
  </div>
);

/**
 * Every threshold of a company's rules profile: quorums, approval majorities, the gap between the
 * two calls, proxy cap, recess and cumulative voting. Used for each company's own profile and for
 * the defaults new companies start from (Settings → مجامع).
 */
export const RulesEditor = ({ rules, onChange }) => {
  const set = (path, value) => onChange(setPath(rules, path, value));
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {RATIO_FIELDS.map(([path, label]) => (
        <RatioEditor key={path} label={label} ratio={getPath(rules, path)} onChange={(value) => set(path, value)} />
      ))}
      <Field id="cp-q2" label="حداقل سهام حاضر در نوبت دوم مجمع عادی" value={String(getPath(rules, 'quorum.ordinarySecondMinShares') ?? '')} onChange={(value) => set('quorum.ordinarySecondMinShares', toInt(value))} dir="ltr" />
      <Field id="cp-gmin" label="حداقل فاصله نوبت اول و دوم (روز)" value={String(getPath(rules, 'secondCallGapDays.min') ?? '')} onChange={(value) => set('secondCallGapDays.min', toInt(value))} dir="ltr" />
      <Field id="cp-gmax" label="حداکثر فاصله نوبت اول و دوم (روز)" value={String(getPath(rules, 'secondCallGapDays.max') ?? '')} onChange={(value) => set('secondCallGapDays.max', toInt(value))} dir="ltr" />
      <Field id="cp-proxy" label="سقف نمایندگی هر شخص (خالی = بدون سقف)" value={getPath(rules, 'proxies.maxPerPerson') == null ? '' : String(getPath(rules, 'proxies.maxPerPerson'))} onChange={(value) => set('proxies.maxPerPerson', value.trim() ? toInt(value) : null)} dir="ltr" />
      <Field id="cp-recess" label="حداکثر مدت تنفس (روز)" value={String(getPath(rules, 'recess.maxDays') ?? '')} onChange={(value) => set('recess.maxDays', toInt(value))} dir="ltr" />
      <div className="flex flex-col justify-center gap-2">
        <CheckField label="رأی‌گیری تجمعی برای انتخاب مدیران" checked={getPath(rules, 'election.directorsCumulative')} onChange={(value) => set('election.directorsCumulative', value)} />
        <CheckField label="رأی‌گیری تجمعی برای انتخاب بازرسان" checked={getPath(rules, 'election.inspectorsCumulative')} onChange={(value) => set('election.inspectorsCumulative', value)} />
      </div>
    </div>
  );
};
