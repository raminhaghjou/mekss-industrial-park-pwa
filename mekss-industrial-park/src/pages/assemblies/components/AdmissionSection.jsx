import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, Spinner, Table, TableBody, TableCell, TableColumn, TableContent, TableScrollContainer, TableHeader, TableRow } from '@heroui/react';
import { CheckCircle2, DoorClosed, LogOut, MessageSquareWarning, Send, UserCheck } from 'lucide-react';
import JalaliDatePicker from '../../../components/common/JalaliDatePicker';
import { ConfirmDialog } from '../../../components/common/ConfirmDialog';
import { ResponsiveTable } from '../../../components/common/ResponsiveTable';
import { useAssemblyAction, useAssemblyApi } from '../AssemblyContext';
import { ATTENDANCE_STATUS, ATTENDANCE_TYPE, faDigits, faInteger } from '../assemblyLabels';
import { CheckField, Field, KeyValue, Notice, Section, SelectField, StatusChip } from './ui';

const emptyAdmit = {
  memberId: '',
  type: 'PRINCIPAL',
  actorName: '',
  actorPhone: '',
  actorNationalId: '',
  proxyDocNumber: '',
  proxyDocDate: '',
  notaryOfficeNumber: '',
  identityVerified: false,
  authorityVerified: false,
};

const AdmitForm = ({ data, roster }) => {
  const { api } = useAssemblyApi();
  const { run, pending } = useAssemblyAction();
  const [form, setForm] = useState(emptyAdmit);
  const set = (key) => (value) => setForm((previous) => ({ ...previous, [key]: value }));
  const proxy = form.type !== 'PRINCIPAL';
  const available = roster.filter((member) => !member.seat || ['EXITED', 'REJECTED'].includes(member.seat.status));
  const submit = () => run(() => api.admit(data.assembly.id, {
    memberId: form.memberId,
    type: form.type,
    actorName: form.actorName.trim() || undefined,
    actorPhone: proxy ? form.actorPhone.trim() : undefined,
    actorNationalId: form.actorNationalId.trim() || undefined,
    proxyDocNumber: proxy ? form.proxyDocNumber.trim() : undefined,
    proxyDocDate: proxy ? form.proxyDocDate || undefined : undefined,
    notaryOfficeNumber: form.type === 'ATTORNEY' ? form.notaryOfficeNumber.trim() : undefined,
    identityVerified: form.identityVerified,
    authorityVerified: form.authorityVerified,
  }), proxy ? 'نماینده ثبت شد؛ کد تأیید برای عضو اصلی پیامک شد' : 'عضو اصیل پذیرش شد', () => setForm(emptyAdmit));

  return (
    <Section title="پذیرش حاضر" icon={<UserCheck className="h-5 w-5 text-[var(--color-brand)]" />}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <SelectField id="ad-member" label="عضو" value={form.memberId} onChange={set('memberId')}
          options={available.map((member) => ({ id: member.id, label: `${faDigits(member.memberCode)} — ${member.name} (${faInteger(member.votingShares)} سهم)` }))} />
        <SelectField id="ad-type" label="نوع حضور" value={form.type} onChange={set('type')} placeholder="نوع حضور"
          options={Object.entries(ATTENDANCE_TYPE).map(([id, label]) => ({ id, label }))} />
        <Field id="ad-name" label={proxy ? 'نام نماینده / وکیل' : 'نام حاضر (اختیاری)'} value={form.actorName} onChange={set('actorName')} />
        {proxy && <Field id="ad-phone" label="شماره همراه نماینده / وکیل" value={form.actorPhone} onChange={set('actorPhone')} dir="ltr" inputMode="tel" />}
        <Field id="ad-nid" label="کد ملی حاضر (اختیاری)" value={form.actorNationalId} onChange={set('actorNationalId')} dir="ltr" />
        {proxy && <Field id="ad-doc" label="شماره نامه نمایندگی / وکالت‌نامه" value={form.proxyDocNumber} onChange={set('proxyDocNumber')} dir="ltr" />}
        {proxy && <JalaliDatePicker id="ad-doc-date" label="تاریخ سند" value={form.proxyDocDate} onChange={set('proxyDocDate')} />}
        {form.type === 'ATTORNEY' && <Field id="ad-notary" label="شماره دفترخانه" value={form.notaryOfficeNumber} onChange={set('notaryOfficeNumber')} dir="ltr" />}
      </div>
      <div className="flex flex-col gap-2">
        <CheckField label="هویت حاضر با مدرک معتبر بررسی شد" checked={form.identityVerified} onChange={set('identityVerified')} />
        <CheckField label="مدرک نمایندگی/وکالت و دامنه اختیار بررسی شد" checked={form.authorityVerified} onChange={set('authorityVerified')} />
      </div>
      <Notice>
        ورود هم‌زمان اصیل و نماینده برای یک عضو ممکن نیست. هر شخص حداکثر به تعداد مجاز پروفایل نمایندگی می‌پذیرد.
        نماینده پس از تأیید پیامکی عضو اصلی حاضر محسوب می‌شود و دسترسی او با پایان جلسه قطع می‌شود.
      </Notice>
      <div className="flex justify-end">
        <Button variant="primary" className="font-bold" isDisabled={pending || !form.memberId || !form.identityVerified || !form.authorityVerified} onPress={submit}>
          {pending ? <Spinner size="sm" /> : 'ثبت پذیرش'}
        </Button>
      </div>
    </Section>
  );
};

const SeatsTable = ({ data, operator }) => {
  const { api } = useAssemblyApi();
  const { run, pending } = useAssemblyAction();
  const [codes, setCodes] = useState(/** @type {Record<string, string>} */ ({}));
  const [exitTarget, setExitTarget] = useState(null);
  const seats = data.attendance || [];
  const id = data.assembly.id;
  if (!seats.length) return <Notice>هنوز کسی پذیرش نشده است.</Notice>;
  return (
    <>
      <ResponsiveTable>
        <Table>
          <TableScrollContainer>
          <TableContent aria-label="حاضرین">
            <TableHeader>
              <TableColumn isRowHeader>عضو</TableColumn>
              <TableColumn>نوع / حاضر</TableColumn>
              <TableColumn>سهام / آرای پایه</TableColumn>
              <TableColumn>وضعیت</TableColumn>
              <TableColumn>تأیید سهام</TableColumn>
              {operator ? <TableColumn>عملیات</TableColumn> : null}
            </TableHeader>
            <TableBody>
              {seats.map((seat) => (
                <TableRow key={seat.id} id={seat.id}>
                  <TableCell>{faDigits(seat.member?.memberCode)} — {seat.member?.name}</TableCell>
                  <TableCell>{ATTENDANCE_TYPE[seat.type]}: {seat.actorName}</TableCell>
                  <TableCell>{faInteger(seat.sharesSnapshot)} / {faInteger(seat.baseVotesSnapshot)}</TableCell>
                  <TableCell><StatusChip meta={ATTENDANCE_STATUS[seat.status]} /></TableCell>
                  <TableCell>
                    {seat.objectionStatus === 'OPEN' ? <span className="text-xs text-warning-600">اعتراض باز</span> : seat.detailsConfirmedAt ? <CheckCircle2 className="h-4 w-4 text-success-600" /> : '—'}
                  </TableCell>
                  {operator ? (
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1">
                        {seat.status === 'AWAITING_MEMBER' && (
                          <>
                            <input aria-label="کد تأیید عضو" dir="ltr" inputMode="numeric" className="h-8 w-24 rounded-lg bg-default-50 px-2 text-center ring-1 ring-default-200 dark:bg-white/5"
                              value={codes[seat.id] || ''} onChange={(event) => setCodes((previous) => ({ ...previous, [seat.id]: event.target.value }))} />
                            <Button size="sm" variant="primary" isDisabled={pending || !codes[seat.id]} onPress={() => run(() => api.confirmProxyCode(id, seat.id, codes[seat.id]), 'نمایندگی با تأیید عضو پذیرفته شد')}>تأیید کد</Button>
                            <Button isIconOnly size="sm" variant="ghost" aria-label="ارسال دوباره کد" isDisabled={pending} onPress={() => run(() => api.resendProxyCode(id, seat.id), 'کد دوباره ارسال شد')}><Send className="h-4 w-4" /></Button>
                          </>
                        )}
                        {['ADMITTED', 'AWAITING_MEMBER'].includes(seat.status) && (
                          <Button isIconOnly size="sm" variant="danger-soft" aria-label="خروج / رد" isDisabled={pending} onPress={() => setExitTarget(seat)}><LogOut className="h-4 w-4" /></Button>
                        )}
                      </div>
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </TableContent>
        </TableScrollContainer>
        </Table>
      </ResponsiveTable>
      <ConfirmDialog open={Boolean(exitTarget)} title="خروج / رد حضور" requireReason loading={pending} confirmColor="danger"
        description={data.session?.status === 'ADMISSION' ? undefined : 'تغییر حضور پس از پایان پذیرش به رئیس جلسه ارجاع و در رویدادها ثبت می‌شود.'}
        onConfirm={(reason) => run(() => api.exitSeat(id, exitTarget.id, reason), 'ثبت شد', () => setExitTarget(null))} onClose={() => setExitTarget(null)} />
    </>
  );
};

/** A seat holder confirms their recorded shares (no editing) or raises a reasoned objection. */
const MySeats = ({ data }) => {
  const { api } = useAssemblyApi();
  const { run, pending } = useAssemblyAction();
  const [objectionSeat, setObjectionSeat] = useState(null);
  const id = data.assembly.id;
  return (
    <Section title="سهام و آرای ثبت‌شده من" icon={<CheckCircle2 className="h-5 w-5 text-[var(--color-brand)]" />}>
      {data.me.seats.map((seat) => (
        <div key={seat.id} className="flex flex-col gap-2 rounded-xl border border-default-200 p-3 dark:border-white/10">
          <div className="grid gap-2 sm:grid-cols-4">
            <KeyValue label="نوع حضور">{ATTENDANCE_TYPE[seat.type]}</KeyValue>
            <KeyValue label="سهام دارای حق رأی">{faInteger(seat.shares)}</KeyValue>
            <KeyValue label="آرای پایه">{faInteger(seat.baseVotes)}</KeyValue>
            <KeyValue label="مساحت تخصیصی">{faInteger(seat.area)}</KeyValue>
          </div>
          {seat.objectionStatus === 'OPEN' && <Notice tone="warning">اعتراض شما در حال بررسی هیئت‌رئیسه است.</Notice>}
          {seat.objectionNote && seat.objectionStatus !== 'OPEN' && <Notice>نتیجه بررسی اعتراض: {seat.objectionNote}</Notice>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button size="sm" variant="secondary" isDisabled={pending || seat.objectionStatus === 'OPEN'} onPress={() => setObjectionSeat(seat)}><MessageSquareWarning className="h-4 w-4" /> اعتراض مستدل</Button>
            <Button size="sm" variant="primary" isDisabled={pending || Boolean(seat.detailsConfirmedAt)} onPress={() => run(() => api.confirmSeatDetails(id, seat.id), 'تأیید شد')}>
              {seat.detailsConfirmedAt ? 'تأیید شده' : 'موارد ثبت‌شده را تأیید می‌کنم'}
            </Button>
          </div>
        </div>
      ))}
      <ConfirmDialog open={Boolean(objectionSeat)} title="اعتراض به سهام / آرای ثبت‌شده" description="اعتراض با مستندات به هیئت‌رئیسه ارجاع می‌شود و رأی‌گیری را متوقف نمی‌کند." requireReason reasonLabel="شرح اعتراض و مستندات" loading={pending}
        onConfirm={(text) => run(() => api.objection(id, objectionSeat.id, text), 'اعتراض ثبت و به هیئت‌رئیسه ارجاع شد', () => setObjectionSeat(null))} onClose={() => setObjectionSeat(null)} />
    </Section>
  );
};

export const AdmissionSection = ({ data }) => {
  const { api } = useAssemblyApi();
  const { run, pending } = useAssemblyAction();
  const { me, session } = data;
  const operator = (me.operator || (me.manager && !me.superAdmin)) && !me.portal;
  const live = session && ['ADMISSION', 'OPEN', 'SUSPENDED'].includes(session.status);
  const { data: roster = [] } = useQuery({
    queryKey: ['assemblies', 'roster', data.assembly.id],
    queryFn: () => api.roster(data.assembly.id).then((res) => res.data || []),
    enabled: Boolean(operator && live),
    refetchInterval: 10_000,
  });

  return (
    <div className="flex flex-col gap-4">
      {session?.admissionClosedAt && (
        <Section title="حد نصاب">
          <div className="grid gap-2 sm:grid-cols-3">
            <KeyValue label="کل سهام دارای حق رأی">{faInteger(session.totalVotingShares)}</KeyValue>
            <KeyValue label="سهام حاضر">{faInteger(session.presentShares)}</KeyValue>
            <KeyValue label="نتیجه">{session.quorumMet ? 'حد نصاب حاصل شد' : 'حد نصاب حاصل نشد'}</KeyValue>
          </div>
          {session.quorumNote && <Notice>{faDigits(session.quorumNote)}</Notice>}
        </Section>
      )}
      {me.seats.length > 0 && <MySeats data={data} />}
      {operator && live && <AdmitForm data={data} roster={roster} />}
      {data.attendance && (
        <Section
          title={`حاضرین (${faInteger(data.attendanceSummary.admittedSeats)} کرسی، ${faInteger(data.attendanceSummary.persons)} نفر)`}
          actions={operator && session?.status === 'ADMISSION' && (
            <Button variant="primary" isDisabled={pending} onPress={() => run(() => api.closeAdmission(data.assembly.id), 'پذیرش بسته شد و حد نصاب محاسبه شد')}>
              <DoorClosed className="h-4 w-4" /> پایان پذیرش و محاسبه حد نصاب
            </Button>
          )}
        >
          <SeatsTable data={data} operator={operator && live} />
        </Section>
      )}
    </div>
  );
};

export default AdmissionSection;
