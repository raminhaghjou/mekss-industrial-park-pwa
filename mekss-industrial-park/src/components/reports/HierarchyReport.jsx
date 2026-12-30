import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Alert, AlertContent, AlertDescription, Card, CardContent, Spinner } from '@heroui/react';
import { ChevronDown } from 'lucide-react';
import { reportsApi } from '../../services/api/organization.api';
import { getErrorMessage } from '../../utils/apiError';

const count = (value) => Number(value || 0).toLocaleString('fa-IR');

/** The same figures at every level, so a park's row can be checked against its units. */
const FIGURES = [
  ['units', 'واحدها', (t) => count(t.units), (t) => (t.pendingUnits ? `${count(t.pendingUnits)} در انتظار تأیید` : `${count(t.activeUnits)} فعال`)],
  ['gatePasses', 'برگ خروج', (t) => count(t.gatePasses), (t) => `${count(t.pendingGatePasses)} در انتظار`],
  ['requests', 'درخواست‌ها', (t) => count(t.requests), (t) => `${count(t.pendingRequests)} در انتظار`],
  ['unpaid', 'بدهی (ریال)', (t) => count(t.unpaidAmount), (t) => `${count(t.unpaidInvoices)} قبض باز`],
];

const Figures = ({ totals }) => (
  <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
    {FIGURES.map(([key, label, value, note]) => (
      <div key={key}>
        <dt className="text-xs text-foreground-500">{label}</dt>
        <dd className="text-sm font-bold tabular-nums">{value(totals)}</dd>
        <dd className="text-xs text-foreground-500">{note(totals)}</dd>
      </div>
    ))}
  </dl>
);

const Units = ({ parkId }) => {
  const report = useQuery({ queryKey: ['reports', 'overview', parkId], queryFn: () => reportsApi.overview(parkId).then((res) => res.data) });
  if (report.isLoading) return <div className="flex justify-center p-4"><Spinner /></div>;
  if (report.isError) return <p className="text-sm text-danger">{getErrorMessage(report.error, 'دریافت واحدها ناموفق بود.')}</p>;
  if (!report.data.units.length) return <p className="text-sm text-foreground-500">در این شهرک واحدی ثبت نشده است.</p>;
  return (
    <ul className="divide-y divide-default-100 rounded-xl bg-default-50 px-3 dark:divide-white/5 dark:bg-white/5">
      {report.data.units.map((unit) => (
        <li key={unit.id} className="flex flex-col gap-1.5 py-3">
          <p className="text-sm font-semibold">{unit.name}<span className="ms-2 text-xs font-normal text-foreground-500">{unit.managerName}</span></p>
          <Figures totals={unit.totals} />
        </li>
      ))}
    </ul>
  );
};

/** Bottom-up summary: units add up to their park, parks to the total the viewer is allowed to see. */
export const HierarchyReport = () => {
  const [open, setOpen] = useState(null);
  const report = useQuery({ queryKey: ['reports', 'overview'], queryFn: () => reportsApi.overview().then((res) => res.data) });

  if (report.isLoading) return <div className="flex justify-center p-6"><Spinner size="lg" /></div>;
  if (report.isError) return <Alert status="danger"><AlertContent><AlertDescription>{getErrorMessage(report.error, 'دریافت گزارش تجمیعی ناموفق بود.')}</AlertDescription></AlertContent></Alert>;
  if (!report.data?.totals) return null;
  const { totals, parks } = report.data;

  return (
    <Card className="rounded-2xl border border-default-200 shadow-sm dark:border-white/10">
      <CardContent className="flex flex-col gap-3 p-4 sm:p-6">
        <div>
          <h2 className="text-base font-bold">گزارش تجمیعی: واحد ← شهرک ← کل</h2>
          <p className="text-xs text-foreground-500">جمع {count(parks.length)} شهرک. روی هر شهرک بزنید تا واحدهایش را ببینید.</p>
        </div>
        <div className="rounded-xl border border-[var(--color-brand)] p-3">
          <Figures totals={totals} />
          {totals.openEmergencies > 0 && <p className="mt-2 text-sm font-semibold text-danger">{count(totals.openEmergencies)} هشدار اضطراری باز</p>}
        </div>
        <ul className="divide-y divide-default-100 dark:divide-white/5">
          {parks.map((park) => (
            <li key={park.id} className="flex flex-col gap-2 py-3">
              <button type="button" aria-expanded={open === park.id} onClick={() => setOpen((current) => (current === park.id ? null : park.id))} className="flex items-center justify-between gap-2 text-start">
                <span className="text-sm font-bold">{park.name}<span className="ms-2 text-xs font-normal text-foreground-500">{park.ceoName ? `مدیرعامل: ${park.ceoName}` : 'بدون مدیرعامل'}</span></span>
                <ChevronDown className={`h-4 w-4 shrink-0 transition ${open === park.id ? 'rotate-180' : ''}`} aria-hidden="true" />
              </button>
              <Figures totals={park.totals} />
              {open === park.id && <Units parkId={park.id} />}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
};
