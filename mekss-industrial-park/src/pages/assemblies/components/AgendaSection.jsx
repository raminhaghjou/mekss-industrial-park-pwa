import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, Chip, Spinner } from '@heroui/react';
import { BookOpenCheck, ClipboardList, Lock, PlayCircle, StopCircle, Vote } from 'lucide-react';
import { useAssemblyAction, useAssemblyApi } from '../AssemblyContext';
import { AGENDA_RESULT, AGENDA_STATUS, CHECKLIST_STATUS, boardRoleLabel, checklistStatusLabel, faDateTime, faDigits, faInteger } from '../assemblyLabels';
import { AreaField, CheckField, Field, KeyValue, Notice, Section, StatusChip, selectClass } from './ui';

const PRESIDIUM = ['CHAIR', 'OBSERVER_1', 'OBSERVER_2'];

const ChecklistRows = ({ items, canRecord, assemblyId }) => {
  const { api } = useAssemblyApi();
  const { run, pending } = useAssemblyAction();
  const [notes, setNotes] = useState(/** @type {Record<string, string>} */ ({}));
  return (
    <ul className="flex flex-col gap-2">
      {items.map((item) => (
        <li key={item.id} className="flex flex-col gap-2 rounded-xl bg-default-50 p-3 text-sm sm:flex-row sm:items-center sm:justify-between dark:bg-white/5">
          <div>
            <p className="font-medium">{item.title}{item.mandatory ? <span className="text-danger-600"> *</span> : null}</p>
            <p className="text-xs text-foreground-500">
              {checklistStatusLabel(item.status)}{item.note ? ` — ${item.note}` : ''}{item.recordedByName ? ` — ${item.recordedByName} (${faDateTime(item.recordedAt)})` : ''}
            </p>
          </div>
          {canRecord && (
            <div className="flex flex-wrap items-center gap-2">
              <input aria-label="توضیح" placeholder="توضیح (برای نقص یا عدم موضوعیت الزامی)" className="h-9 w-56 rounded-lg bg-background px-2 text-xs ring-1 ring-default-200 dark:ring-white/10"
                value={notes[item.id] ?? ''} onChange={(event) => setNotes((previous) => ({ ...previous, [item.id]: event.target.value }))} />
              <select aria-label="وضعیت بند" className={`${selectClass} w-36`} value={item.status} disabled={pending}
                onChange={(event) => run(() => api.updateChecklist(assemblyId, item.id, { status: event.target.value, note: notes[item.id]?.trim() || undefined }), 'بند چک‌لیست ثبت شد')}>
                {CHECKLIST_STATUS.map((status) => <option key={status.id} value={status.id}>{status.label}</option>)}
              </select>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
};

const Confirmations = ({ confirmations = [], missing = [] }) => (
  <div className="flex flex-wrap items-center gap-1 text-xs">
    {confirmations.map((item) => <Chip key={item.role} size="sm" variant="soft" color="success">{boardRoleLabel(item.role)} ✓</Chip>)}
    {missing.map((role) => <Chip key={role} size="sm" variant="soft">{boardRoleLabel(role)} …</Chip>)}
  </div>
);

const ResolutionTally = ({ tally }) => (
  <div className="grid gap-2 sm:grid-cols-4">
    <KeyValue label="موافق">{faInteger(tally.forVotes)} ({faDigits(tally.forPercentOfPresent)}٪)</KeyValue>
    <KeyValue label="مخالف">{faInteger(tally.againstVotes)} ({faDigits(tally.againstPercentOfPresent)}٪)</KeyValue>
    <KeyValue label="ممتنع / بدون رأی">{faInteger(tally.abstainVotes)} ({faDigits(tally.abstainPercentOfPresent)}٪)</KeyValue>
    <KeyValue label="آرای حاضر / حد لازم">{faInteger(tally.presentVotes)} / {faInteger(tally.requiredForVotes)}</KeyValue>
    <div className="sm:col-span-4">
      <Chip size="sm" variant="soft" color={tally.approved ? 'success' : 'danger'}>{tally.approved ? 'به حد تصویب رسید' : 'به حد تصویب نرسید'}</Chip>
    </div>
  </div>
);

const ElectionTally = ({ tally }) => (
  <div className="flex flex-col gap-2">
    {tally.undecided && <Notice tone="warning">تساوی آرا در آخرین کرسی: سامانه برنده‌ای اعلام نمی‌کند (رأی‌گیری مجدد یا تصمیم مجمع).</Notice>}
    <ul className="flex flex-col gap-1 text-sm">
      {tally.candidates.map((candidate) => (
        <li key={candidate.id} className="flex items-center justify-between rounded-lg bg-default-50 px-3 py-1.5 dark:bg-white/5">
          <span>{faDigits(candidate.rank)}. {candidate.name}</span>
          <span className="flex items-center gap-2">{faInteger(candidate.votes)} رأی {candidate.elected && <Chip size="sm" variant="soft" color="success">منتخب</Chip>}</span>
        </li>
      ))}
    </ul>
    <span className="text-xs text-foreground-500">کرسی‌ها: {faDigits(tally.seatsToFill)} — {tally.cumulative ? 'تجمعی' : 'ساده'} — رأی‌دهندگان: {faDigits(tally.votedSeats)} از {faDigits(tally.presentSeats)}</span>
  </div>
);

export const TallyView = ({ tally }) => (tally?.kind === 'ELECTION' ? <ElectionTally tally={tally} /> : tally ? <ResolutionTally tally={tally} /> : null);

const RoundProgress = ({ assemblyId, roundId }) => {
  const { api } = useAssemblyApi();
  const { data } = useQuery({
    queryKey: ['assemblies', 'progress', roundId],
    queryFn: () => api.roundProgress(assemblyId, roundId).then((res) => res.data),
    refetchInterval: 4000,
  });
  if (!data) return null;
  return <span className="text-xs text-foreground-500">رأی ثبت‌شده: {faDigits(data.votedSeats)} از {faDigits(data.eligibleSeats)} کرسی — مهلت: {faDateTime(data.deadlineAt)}</span>;
};

const Deliberation = ({ item, assemblyId }) => {
  const { api } = useAssemblyApi();
  const { run, pending } = useAssemblyAction();
  const [form, setForm] = useState({ proposalText: item.proposalText, boardReport: item.boardReport || '', expertReport: item.expertReport || '', opinions: item.opinions || '', deliberationSummary: item.deliberationSummary || '', markReportRead: false, reason: '' });
  const set = (key) => (value) => setForm((previous) => ({ ...previous, [key]: value }));
  const textChanged = form.proposalText.trim() !== item.proposalText;
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-dashed border-default-300 p-3 dark:border-white/15">
      <AreaField id={`dl-text-${item.id}`} label="متن پیشنهاد (اصلاح پیش از رأی‌گیری با ذکر دلیل)" value={form.proposalText} onChange={set('proposalText')} rows={3} />
      {textChanged && <Field id={`dl-reason-${item.id}`} label="دلیل اصلاح متن" value={form.reason} onChange={set('reason')} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <AreaField id={`dl-board-${item.id}`} label="گزارش هیئت‌مدیره" value={form.boardReport} onChange={set('boardReport')} rows={2} />
        <AreaField id={`dl-expert-${item.id}`} label="گزارش کارشناسی / بازرس" value={form.expertReport} onChange={set('expertReport')} rows={2} />
        <AreaField id={`dl-op-${item.id}`} label="نظرات موافق و مخالف" value={form.opinions} onChange={set('opinions')} rows={2} />
        <AreaField id={`dl-sum-${item.id}`} label="خلاصه مذاکرات" value={form.deliberationSummary} onChange={set('deliberationSummary')} rows={2} />
      </div>
      {item.topic === 'FINANCIAL_STATEMENTS' && !item.reportReadAt && <CheckField label="گزارش بازرس در جلسه قرائت شد" checked={form.markReportRead} onChange={set('markReportRead')} />}
      <div className="flex justify-end">
        <Button size="sm" variant="primary" isDisabled={pending || (textChanged && form.reason.trim().length < 3)} onPress={() => run(() => api.deliberation(assemblyId, item.id, {
          proposalText: textChanged ? form.proposalText.trim() : undefined,
          boardReport: form.boardReport.trim() || undefined,
          expertReport: form.expertReport.trim() || undefined,
          opinions: form.opinions.trim() || undefined,
          deliberationSummary: form.deliberationSummary.trim() || undefined,
          markReportRead: form.markReportRead || undefined,
          reason: form.reason.trim() || undefined,
        }), 'ثبت شد؛ تأییدهای نسخه قبلی باطل شد')}>ثبت (نسخه جدید)</Button>
      </div>
    </div>
  );
};

const AgendaItemCard = ({ item, data }) => {
  const { api } = useAssemblyApi();
  const { run, pending } = useAssemblyAction();
  const [duration, setDuration] = useState('15');
  const { me, session } = data;
  const id = data.assembly.id;
  const open = session?.status === 'OPEN';
  const presidium = me.boardRoles.find((role) => PRESIDIUM.includes(role));
  const secretary = me.boardRoles.includes('SECRETARY');
  const canRecord = open && (secretary || me.controller) && ['PENDING', 'UNDER_REVIEW'].includes(item.status);
  const liveRound = item.rounds.find((round) => round.status !== 'CLOSED');
  const closedPending = item.rounds.find((round) => round.status === 'CLOSED' && !round.resultConfirmedAt);
  const allReviewed = data.agenda.every((row) => !['PENDING', 'UNDER_REVIEW'].includes(row.status));
  const result = item.result ? AGENDA_RESULT[item.result] : null;

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-default-200 p-4 dark:border-white/10">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold">{faDigits(item.sequence)}. {item.title}</p>
          <p className="text-xs text-foreground-500">{item.topicTitle} — نسخه {faDigits(item.version)}</p>
        </div>
        <div className="flex items-center gap-2">
          {result && <StatusChip meta={result} />}
          <StatusChip meta={AGENDA_STATUS[item.status]} />
        </div>
      </div>
      <Notice>{item.proposalText}</Notice>
      {item.outcomeReason && <Notice tone="warning">دلیل: {item.outcomeReason}</Notice>}
      {item.resolutionText && <Notice tone="success">متن مصوبه: {item.resolutionText}</Notice>}
      {(item.deliberationSummary || item.opinions) && (
        <div className="grid gap-2 text-xs sm:grid-cols-2">
          {item.opinions && <KeyValue label="نظرات">{item.opinions}</KeyValue>}
          {item.deliberationSummary && <KeyValue label="خلاصه مذاکرات">{item.deliberationSummary}</KeyValue>}
        </div>
      )}

      {item.checklist?.length > 0 && ['PENDING', 'UNDER_REVIEW', 'REVIEWED'].includes(item.status) && (
        <div className="flex flex-col gap-2">
          <span className="flex items-center gap-1 text-xs font-medium"><ClipboardList className="h-4 w-4" /> چک‌لیست رسیدگی به دستور</span>
          <ChecklistRows items={item.checklist} canRecord={canRecord} assemblyId={id} />
        </div>
      )}

      {item.status === 'PENDING' && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs">تأیید ورود به دستور (رئیس و ناظران):</span>
          <Confirmations confirmations={item.enter.confirmations} missing={item.enter.missing} />
          {presidium && open && item.enter.missing.includes(presidium) && (
            <Button size="sm" variant="primary" isDisabled={pending} onPress={() => run(() => api.enterAgenda(id, item.id), 'ورود به دستور تأیید شد')}><BookOpenCheck className="h-4 w-4" /> تأیید ورود</Button>
          )}
        </div>
      )}
      {item.status === 'UNDER_REVIEW' && (
        <>
          {secretary && open && <Deliberation key={item.version} item={item} assemblyId={id} />}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs">تأیید ختم بررسی (همان نسخه):</span>
            <Confirmations confirmations={item.close.confirmations} missing={item.close.missing} />
            {presidium && open && item.close.missing.includes(presidium) && (
              <Button size="sm" variant="primary" isDisabled={pending} onPress={() => run(() => api.closeAgenda(id, item.id), 'ختم بررسی تأیید شد')}><Lock className="h-4 w-4" /> تأیید ختم بررسی</Button>
            )}
          </div>
        </>
      )}

      {item.status === 'REVIEWED' && me.controller && open && !liveRound && (
        <div className="flex flex-wrap items-end justify-between gap-2">
          {!allReviewed && <Notice tone="warning">برگه رأی پس از بررسی همه دستورها باز می‌شود.</Notice>}
          <div className="flex items-end gap-2">
            <Field id={`rd-dur-${item.id}`} label="مهلت رأی‌گیری (دقیقه)" value={duration} onChange={setDuration} dir="ltr" />
            <Button variant="primary" isDisabled={pending || !allReviewed} onPress={() => run(() => api.openRound(id, item.id, Number(duration) || 15), 'برگه رأی باز شد')}><PlayCircle className="h-4 w-4" /> بازکردن برگه رأی</Button>
          </div>
        </div>
      )}

      {item.rounds.map((round) => (
        <div key={round.id} className="flex flex-col gap-2 rounded-xl bg-default-50 p-3 dark:bg-white/5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="flex items-center gap-1 font-medium"><Vote className="h-4 w-4" /> رأی‌گیری دور {faDigits(round.roundNo)}</span>
            <Chip size="sm" variant="soft" color={round.status === 'OPEN' ? 'accent' : round.status === 'SUSPENDED' ? 'danger' : 'default'}>
              {round.status === 'OPEN' ? 'باز' : round.status === 'SUSPENDED' ? 'معلق' : 'بسته'}
            </Chip>
          </div>
          {round.status !== 'CLOSED' && (me.controller || me.boardRoles.length > 0) && <RoundProgress assemblyId={id} roundId={round.id} />}
          {round.status === 'OPEN' && me.controller && (
            <div className="flex justify-end">
              <Button size="sm" variant="secondary" isDisabled={pending} onPress={() => run(() => api.closeRound(id, round.id), 'رأی‌گیری بسته و شمارش انجام شد')}><StopCircle className="h-4 w-4" /> ختم رأی‌گیری</Button>
            </div>
          )}
          {round.tally && <TallyView tally={round.tally} />}
          {round.status === 'CLOSED' && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Confirmations confirmations={round.confirmations} missing={PRESIDIUM.filter((role) => !round.confirmations.some((item) => item.role === role))} />
              {closedPending?.id === round.id && presidium && open && !round.confirmations.some((item) => item.role === presidium) && (
                <Button size="sm" variant="primary" isDisabled={pending} onPress={() => run(() => api.confirmResult(id, round.id), 'نتیجه تأیید شد')}>تأیید نتیجه</Button>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
};

/** Ceremony checklist, then the agenda items in order with their review and ballots. */
export const AgendaSection = ({ data }) => {
  const { api } = useAssemblyApi();
  const { run, pending } = useAssemblyAction();
  const { me, session, ceremony } = data;
  const open = session?.status === 'OPEN';
  const canRecord = open && (me.boardRoles.includes('SECRETARY') || me.controller);
  const myRole = me.boardRoles[0];
  const mineMissing = me.boardRoles.some((role) => ceremony.missing.includes(role));

  return (
    <div className="flex flex-col gap-4">
      {session && session.status !== 'ADMISSION' && (
        <Section title="چک‌لیست تشریفات مجمع" icon={<ClipboardList className="h-5 w-5 text-[var(--color-brand)]" />}
          actions={<Chip size="sm" variant="soft" color={ceremony.complete ? 'success' : 'warning'}>{ceremony.complete ? 'کامل و تأییدشده' : 'ناقص'}</Chip>}>
          <ChecklistRows items={ceremony.items || []} canRecord={canRecord && !ceremony.complete} assemblyId={data.assembly.id} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Confirmations confirmations={ceremony.confirmations} missing={ceremony.missing} />
            {open && myRole && mineMissing && ceremony.blocking.length === 0 && (
              <Button size="sm" variant="primary" isDisabled={pending} onPress={() => run(() => api.confirmCeremony(data.assembly.id), 'تشریفات تأیید شد')}>تأیید تشریفات</Button>
            )}
          </div>
          {ceremony.blocking.length > 0 && <Notice tone="warning">بند الزامی ناقص: {ceremony.blocking.join('، ')}</Notice>}
        </Section>
      )}
      <Section title="دستور جلسه" icon={<BookOpenCheck className="h-5 w-5 text-[var(--color-brand)]" />}>
        {data.agenda.length === 0 ? <Notice>دستوری ثبت نشده است.</Notice> : data.agenda.map((item) => <AgendaItemCard key={item.id} item={item} data={data} />)}
        {pending && <Spinner size="sm" />}
      </Section>
    </div>
  );
};

export default AgendaSection;
