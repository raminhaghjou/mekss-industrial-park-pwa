import { Spinner } from '@heroui/react';

const EFFECTS = {
  BLOCK: { label: 'مانع این کار', tone: 'border-danger/40 bg-danger/10 text-danger' },
  DELETE: { label: 'حذف می‌شود', tone: 'border-danger/30 bg-danger/5 text-danger' },
  REMOVE: { label: 'برداشته می‌شود', tone: 'border-warning/40 bg-warning/10 text-warning' },
  TRANSFER: { label: 'منتقل می‌شود', tone: 'border-primary/30 bg-primary/5 text-primary' },
  KEEP: { label: 'باقی می‌ماند', tone: 'border-success/30 bg-success/5 text-success' },
};

/** The consequences of a delete or change, in the words of the people using the system. */
export const ImpactList = ({ items, loading = false }) => {
  if (loading) return <div className="flex justify-center p-2"><Spinner size="sm" /></div>;
  if (!items?.length) return null;
  return (
    <div className="flex flex-col gap-2" aria-label="آنچه با این کار تغییر می‌کند">
      <p className="text-sm font-bold text-foreground">با این کار چه چیزهایی تغییر می‌کند:</p>
      <ul className="flex flex-col gap-2">
        {Object.keys(EFFECTS).flatMap((effect) => items.filter((item) => item.effect === effect)).map((item) => (
          <li key={`${item.effect}-${item.label}`} className={`rounded-xl border px-3 py-2 ${EFFECTS[item.effect].tone}`}>
            <p className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold">
              <span>{item.label}{item.count ? ` (${item.count.toLocaleString('fa-IR')} مورد)` : ''}</span>
              <span className="text-xs">{EFFECTS[item.effect].label}</span>
            </p>
            {item.detail && <p className="mt-0.5 text-xs text-foreground-600">{item.detail}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
};

export default ImpactList;
