import { useState } from 'react';
import { Button } from '@heroui/react';
import { CheckCircle2, History, ListTodo, Plus, Trash2, UserCheck } from 'lucide-react';
import { useAssemblyAction, useAssemblyApi } from '../AssemblyContext';
import { AGENDA_RESULT, AGENDA_STATUS, ATTENDANCE_TYPE, EVENT_LABELS, faDateTime, faDigits } from '../assemblyLabels';
import { Field, Notice, Section, SelectField, StatusChip } from './ui';
import { TallyView } from './AgendaSection';

const FOLLOW_UP_STATUS = [
  { id: 'PENDING', label: 'در انتظار' },
  { id: 'OBTAINED', label: 'اخذ شد' },
  { id: 'REFUSED', label: 'رد شد' },
];

/** Approvals, permits and registrations a resolution still needs; evidence is a file document. */
const FollowUps = ({ item, data }) => {
  const { api } = useAssemblyApi();
  const { run, pending } = useAssemblyAction();
  const [rows, setRows] = useState(/** @type {any[]} */ (item.followUps || []));
  const set = (index, key, value) => setRows((previous) => previous.map((row, position) => (position === index ? { ...row, [key]: value } : row)));
  return (
    <div className="flex flex-col gap-2 rounded-xl bg-default-50 p-3 dark:bg-white/5">
      <span className="flex items-center gap-1 text-xs font-medium"><ListTodo className="h-4 w-4" /> پیگیری‌های پس از تصویب (مجوز، تأیید، ثبت)</span>
      {rows.map((row, index) => (
        <div key={index} className="grid items-end gap-2 sm:grid-cols-[2fr_1fr_1.5fr_2fr_auto]">
          <Field id={`fu-t-${item.id}-${index}`} label="عنوان" value={row.title} onChange={(value) => set(index, 'title', value)} />
          <SelectField id={`fu-s-${item.id}-${index}`} label="وضعیت" value={row.status} onChange={(value) => set(index, 'status', value)} options={FOLLOW_UP_STATUS} />
          <SelectField id={`fu-f-${item.id}-${index}`} label="مستند" value={row.fileId || ''} onChange={(value) => set(index, 'fileId', value || undefined)} options={data.documents.map((document) => ({ id: document.id, label: document.title }))} placeholder="—" />
          <Field id={`fu-n-${item.id}-${index}`} label="توضیح" value={row.note || ''} onChange={(value) => set(index, 'note', value)} />
          <Button isIconOnly size="sm" variant="tertiary" aria-label="حذف" onPress={() => setRows((previous) => previous.filter((_, position) => position !== index))}><Trash2 className="h-4 w-4" /></Button>
        </div>
      ))}
      <div className="flex justify-between">
        <Button size="sm" variant="tertiary" onPress={() => setRows((previous) => [...previous, { title: '', status: 'PENDING' }])}><Plus className="h-4 w-4" /> افزودن</Button>
        <Button size="sm" variant="primary" isDisabled={pending || rows.some((row) => row.title.trim().length < 2)} onPress={() => run(
          () => api.followUps(data.assembly.id, item.id, rows.map((row) => ({ title: row.title.trim(), status: row.status, fileId: row.fileId || undefined, note: row.note?.trim() || undefined }))),
          'پیگیری‌ها ثبت شد',
        )}>ذخیره پیگیری‌ها</Button>
      </div>
    </div>
  );
};

/** Final decisions, as members see them after publication (and the board sees once confirmed). */
export const ResultsSection = ({ data, editable = false }) => (
  <Section title="نتایج و مصوبات" icon={<CheckCircle2 className="h-5 w-5 text-[var(--color-brand)]" />}>
    {data.agenda.map((item) => (
      <div key={item.id} className="flex flex-col gap-2 rounded-2xl border border-default-200 p-4 dark:border-white/10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold">{faDigits(item.sequence)}. {item.title}</span>
          <StatusChip meta={item.result ? AGENDA_RESULT[item.result] : AGENDA_STATUS[item.status]} />
        </div>
        {item.outcomeReason && <Notice tone="warning">دلیل: {item.outcomeReason}</Notice>}
        {item.resultSummary && <TallyView tally={item.resultSummary} />}
        {item.resolutionText && <Notice tone="success">{item.resolutionText}</Notice>}
        {item.validUntil && <span className="text-xs text-foreground-500">اعتبار تا {faDateTime(item.validUntil)}</span>}
        {editable && item.result === 'APPROVED' ? <FollowUps item={item} data={data} /> : (item.followUps?.length > 0 && (
          <ul className="text-xs text-foreground-600">
            {item.followUps.map((row, index) => <li key={index}>• {row.title}: {FOLLOW_UP_STATUS.find((status) => status.id === row.status)?.label}{row.note ? ` — ${row.note}` : ''}</li>)}
          </ul>
        ))}
      </div>
    ))}
  </Section>
);

/** A member waiting on the session: approve a representative who registered on their behalf. */
export const PendingProxies = ({ data }) => {
  const { api } = useAssemblyApi();
  const { run, pending } = useAssemblyAction();
  if (!data.pendingProxies?.length) return null;
  return (
    <Section title="تأیید نماینده / وکیل" icon={<UserCheck className="h-5 w-5 text-[var(--color-brand)]" />}>
      {data.pendingProxies.map((seat) => (
        <div key={seat.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-default-50 p-3 text-sm dark:bg-white/5">
          <span>{seat.actorName} ({ATTENDANCE_TYPE[seat.type]}) — سند {seat.proxyDocNumber || '—'} مورخ {faDateTime(seat.proxyDocDate)}</span>
          <Button size="sm" variant="primary" isDisabled={pending} onPress={() => run(() => api.approveProxy(data.assembly.id, seat.id), 'حضور نماینده تأیید شد')}>تأیید حضور به نیابت از من</Button>
        </div>
      ))}
    </Section>
  );
};

/** Append-only event log of the file (members see public events only). */
export const Timeline = ({ events = [] }) => (
  <Section title="رویدادهای پرونده" icon={<History className="h-5 w-5 text-[var(--color-brand)]" />}>
    {events.length === 0 ? <Notice>رویدادی ثبت نشده است.</Notice> : (
      <ol className="flex flex-col gap-2 text-sm">
        {events.map((event) => (
          <li key={event.id} className="flex flex-col gap-0.5 border-s-2 border-default-200 ps-3 dark:border-white/10">
            <span className="font-medium">{EVENT_LABELS[event.type] || event.type}</span>
            <span className="text-xs text-foreground-500">{faDateTime(event.createdAt)}{event.actorName ? ` — ${event.actorName}` : ''}{event.actorRole ? ` (${event.actorRole})` : ''}</span>
            {event.reason && <span className="text-xs">دلیل: {event.reason}</span>}
          </li>
        ))}
      </ol>
    )}
  </Section>
);
