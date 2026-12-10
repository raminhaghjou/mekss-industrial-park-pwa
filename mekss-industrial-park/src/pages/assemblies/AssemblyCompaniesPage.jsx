import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, Chip, Skeleton, Spinner, Table, TableBody, TableCell, TableColumn, TableContent, TableHeader, TableRow } from '@heroui/react';
import { Building2, Download, Edit2, ScrollText, ShieldCheck, UserPlus, Users } from 'lucide-react';
import { assemblyRegistryApi } from '../../services/api/assembly.api';
import { useAuth } from '../../providers/AuthProvider';
import { EmptyState } from '../../components/common/EmptyState';
import { ResponsiveTable } from '../../components/common/ResponsiveTable';
import { useAssemblyAction } from './AssemblyContext';
import { CheckField, Field, IssueList, KeyValue, Notice, Section, SelectField } from './components/ui';
import { faDateTime, faInteger } from './assemblyLabels';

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

const CompanyProfile = ({ parkId, data }) => {
  const { run, pending } = useAssemblyAction();
  const [form, setForm] = useState(null);
  useEffect(() => {
    const profile = data?.profile;
    setForm({
      companyName: profile?.companyName || '',
      registrationNumber: profile?.registrationNumber || '',
      nationalId: profile?.nationalId || '',
      noQuorumReportAuthority: profile?.noQuorumReportAuthority || '',
      secondCallAuthority: profile?.secondCallAuthority || '',
      scheduleAuthority: profile?.scheduleAuthority || '',
      rules: profile?.rules || data?.statutoryDefaults,
    });
  }, [data]);
  if (!form) return null;
  const set = (key) => (value) => setForm((previous) => ({ ...previous, [key]: value }));
  const setRule = (path, value) => setForm((previous) => ({ ...previous, rules: setPath(previous.rules, path, value) }));
  const profile = data?.profile;

  const save = () => run(() => assemblyRegistryApi.saveCompany(parkId, {
    companyName: form.companyName.trim(),
    registrationNumber: form.registrationNumber.trim() || undefined,
    nationalId: form.nationalId.trim() || undefined,
    noQuorumReportAuthority: form.noQuorumReportAuthority.trim() || undefined,
    secondCallAuthority: form.secondCallAuthority.trim() || undefined,
    scheduleAuthority: form.scheduleAuthority.trim() || undefined,
    rules: form.rules,
  }), 'پروفایل شرکت ذخیره شد');

  return (
    <Section
      title="پروفایل شرکت و قواعد مجمع"
      icon={<ScrollText className="h-5 w-5 text-[var(--color-brand)]" />}
      actions={profile && (
        <Chip size="sm" variant="soft" color={profile.rulesConfirmedAt && data.rulesValid ? 'success' : 'warning'}>
          {profile.rulesConfirmedAt && data.rulesValid ? `قواعد تأیید شده (${faDateTime(profile.rulesConfirmedAt)})` : 'قواعد تأیید نشده'}
        </Chip>
      )}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <Field id="cp-name" label="نام شرکت خدماتی" value={form.companyName} onChange={set('companyName')} />
        <Field id="cp-reg" label="شماره ثبت" value={form.registrationNumber} onChange={set('registrationNumber')} dir="ltr" />
        <Field id="cp-nid" label="شناسه ملی" value={form.nationalId} onChange={set('nationalId')} dir="ltr" />
        <Field id="cp-nq" label="مرجع ثبت گزارش عدم حد نصاب" value={form.noQuorumReportAuthority} onChange={set('noQuorumReportAuthority')} />
        <Field id="cp-2nd" label="مرجع صدور دعوت نوبت دوم" value={form.secondCallAuthority} onChange={set('secondCallAuthority')} />
        <Field id="cp-sch" label="مرجع تعیین زمان و مکان" value={form.scheduleAuthority} onChange={set('scheduleAuthority')} />
      </div>
      <Notice>اگر آستانه، مخرج یا واحد محاسبه در پروفایل روشن نباشد، سامانه نتیجه رسمی پیش‌فرض اعلام نمی‌کند. مقادیر پیش‌فرض مطابق قانون تجارت پر شده‌اند.</Notice>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {RATIO_FIELDS.map(([path, label]) => (
          <RatioEditor key={path} label={label} ratio={getPath(form.rules, path)} onChange={(value) => setRule(path, value)} />
        ))}
        <Field id="cp-q2" label="حداقل سهام حاضر در نوبت دوم مجمع عادی" value={String(getPath(form.rules, 'quorum.ordinarySecondMinShares') ?? '')} onChange={(value) => setRule('quorum.ordinarySecondMinShares', toInt(value))} dir="ltr" />
        <Field id="cp-gmin" label="حداقل فاصله نوبت اول و دوم (روز)" value={String(getPath(form.rules, 'secondCallGapDays.min') ?? '')} onChange={(value) => setRule('secondCallGapDays.min', toInt(value))} dir="ltr" />
        <Field id="cp-gmax" label="حداکثر فاصله نوبت اول و دوم (روز)" value={String(getPath(form.rules, 'secondCallGapDays.max') ?? '')} onChange={(value) => setRule('secondCallGapDays.max', toInt(value))} dir="ltr" />
        <Field id="cp-proxy" label="سقف نمایندگی هر شخص (خالی = بدون سقف)" value={getPath(form.rules, 'proxies.maxPerPerson') == null ? '' : String(getPath(form.rules, 'proxies.maxPerPerson'))} onChange={(value) => setRule('proxies.maxPerPerson', value.trim() ? toInt(value) : null)} dir="ltr" />
        <Field id="cp-recess" label="حداکثر مدت تنفس (روز)" value={String(getPath(form.rules, 'recess.maxDays') ?? '')} onChange={(value) => setRule('recess.maxDays', toInt(value))} dir="ltr" />
        <div className="flex flex-col justify-center gap-2">
          <CheckField label="رأی‌گیری تجمعی برای انتخاب مدیران" checked={getPath(form.rules, 'election.directorsCumulative')} onChange={(value) => setRule('election.directorsCumulative', value)} />
          <CheckField label="رأی‌گیری تجمعی برای انتخاب بازرسان" checked={getPath(form.rules, 'election.inspectorsCumulative')} onChange={(value) => setRule('election.inspectorsCumulative', value)} />
        </div>
      </div>
      <IssueList issues={data?.rulesErrors} />
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" isDisabled={pending} onPress={() => setForm((previous) => ({ ...previous, rules: data?.statutoryDefaults }))}>بازگشت به مقادیر قانونی</Button>
        <Button variant="primary" className="font-bold" isDisabled={pending || !form.companyName.trim()} onPress={save}>{pending ? <Spinner size="sm" /> : 'ذخیره پروفایل'}</Button>
        {profile && !profile.rulesConfirmedAt && (
          <Button variant="primary" isDisabled={pending} onPress={() => run(() => assemblyRegistryApi.confirmRules(parkId), 'قواعد تأیید شد')}>
            <ShieldCheck className="h-4 w-4" /> تأیید قواعد
          </Button>
        )}
      </div>
    </Section>
  );
};

const emptyMember = { memberCode: '', name: '', nationalId: '', phoneNumber: '', allocatedArea: '', votingShares: '', baseVotes: '', isActive: true };

const MembersRegistry = ({ parkId }) => {
  const { run, pending } = useAssemblyAction();
  const [form, setForm] = useState(emptyMember);
  const [editing, setEditing] = useState(null);
  const { data, isLoading } = useQuery({
    queryKey: ['assemblies', 'members', parkId],
    queryFn: () => assemblyRegistryApi.members(parkId).then((res) => res.data),
  });
  const set = (key) => (value) => setForm((previous) => ({ ...previous, [key]: value }));
  const reset = () => { setEditing(null); setForm(emptyMember); };
  const submit = () => {
    const payload = { ...form, nationalId: form.nationalId.trim() || undefined, factoryId: editing?.factoryId || undefined };
    run(
      () => (editing ? assemblyRegistryApi.updateMember(editing.id, payload) : assemblyRegistryApi.createMember(parkId, payload)),
      editing ? 'اطلاعات عضو به‌روز شد' : 'عضو ثبت شد',
      reset,
    );
  };
  const members = data?.members || [];

  return (
    <Section
      title="فهرست اعضا (سهامداران)"
      icon={<Users className="h-5 w-5 text-[var(--color-brand)]" />}
      actions={(
        <Button size="sm" variant="secondary" isDisabled={pending} onPress={() => run(() => assemblyRegistryApi.importFactories(parkId), 'واحدهای صنعتی فعال به فهرست اعضا افزوده شدند')}>
          <Download className="h-4 w-4" /> افزودن از واحدهای صنعتی
        </Button>
      )}
    >
      {data?.totals && (
        <div className="grid gap-2 sm:grid-cols-3">
          <KeyValue label="اعضای فعال">{faInteger(data.totals.members)}</KeyValue>
          <KeyValue label="جمع سهام دارای حق رأی">{faInteger(data.totals.votingShares)}</KeyValue>
          <KeyValue label="جمع آرای پایه">{faInteger(data.totals.baseVotes)}</KeyValue>
        </div>
      )}
      <Notice>مساحت تخصیصی، تعداد سهام دارای حق رأی و آرای پایه فیلدهای جدا هستند. شناسه عضو مستقل از شماره همراه است. در جریان برگزاری مجمع، سهام فقط از مسیر اعتراض و تصمیم هیئت‌رئیسه اصلاح می‌شود.</Notice>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field id="mb-code" label="شناسه عضو" value={form.memberCode} onChange={set('memberCode')} dir="ltr" />
        <Field id="mb-name" label="نام عضو / واحد" value={form.name} onChange={set('name')} />
        <Field id="mb-phone" label="شماره همراه (برای تأیید پیامکی)" value={form.phoneNumber} onChange={set('phoneNumber')} dir="ltr" inputMode="tel" />
        <Field id="mb-nid" label="کد / شناسه ملی" value={form.nationalId} onChange={set('nationalId')} dir="ltr" />
        <Field id="mb-area" label="مساحت تخصیصی (متر مربع)" value={form.allocatedArea} onChange={set('allocatedArea')} dir="ltr" inputMode="decimal" />
        <Field id="mb-shares" label="سهام دارای حق رأی" value={form.votingShares} onChange={set('votingShares')} dir="ltr" inputMode="numeric" />
        <Field id="mb-votes" label="آرای پایه" value={form.baseVotes} onChange={set('baseVotes')} dir="ltr" inputMode="numeric" />
        <div className="flex items-end pb-2"><CheckField label="عضو فعال" checked={form.isActive} onChange={set('isActive')} /></div>
      </div>
      <div className="flex justify-end gap-2">
        {editing && <Button variant="tertiary" onPress={reset}>انصراف</Button>}
        <Button variant="primary" className="font-bold" isDisabled={pending} onPress={submit}>
          {pending ? <Spinner size="sm" /> : <><UserPlus className="h-4 w-4" /> {editing ? 'ذخیره تغییرات' : 'ثبت عضو'}</>}
        </Button>
      </div>
      {isLoading ? (
        <Skeleton className="h-40 rounded-xl" />
      ) : members.length === 0 ? (
        <EmptyState icon={<Users className="h-6 w-6" />} title="عضوی ثبت نشده است" description="اعضا را دستی ثبت کنید یا از واحدهای صنعتی فعال شهرک بیفزایید." />
      ) : (
        <ResponsiveTable>
          <Table>
            <TableContent aria-label="اعضای شرکت">
              <TableHeader>
                <TableColumn isRowHeader>شناسه</TableColumn>
                <TableColumn>نام</TableColumn>
                <TableColumn>همراه</TableColumn>
                <TableColumn>مساحت</TableColumn>
                <TableColumn>سهام دارای حق رأی</TableColumn>
                <TableColumn>آرای پایه</TableColumn>
                <TableColumn>وضعیت</TableColumn>
                <TableColumn>ویرایش</TableColumn>
              </TableHeader>
              <TableBody>
                {members.map((member) => (
                  <TableRow key={member.id} id={member.id}>
                    <TableCell dir="ltr">{member.memberCode}</TableCell>
                    <TableCell>{member.name}{member.factory ? <span className="block text-[11px] text-foreground-500">{member.factory.name}</span> : null}</TableCell>
                    <TableCell dir="ltr">{member.phoneNumber}</TableCell>
                    <TableCell>{faInteger(member.allocatedArea)}</TableCell>
                    <TableCell>{faInteger(member.votingShares)}</TableCell>
                    <TableCell>{faInteger(member.baseVotes)}</TableCell>
                    <TableCell><Chip size="sm" variant="soft" color={member.isActive ? 'success' : 'default'}>{member.isActive ? 'فعال' : 'غیرفعال'}</Chip></TableCell>
                    <TableCell>
                      <Button isIconOnly size="sm" variant="ghost" aria-label="ویرایش" onPress={() => {
                        setEditing(member);
                        setForm({
                          memberCode: member.memberCode,
                          name: member.name,
                          nationalId: member.nationalId || '',
                          phoneNumber: member.phoneNumber,
                          allocatedArea: String(member.allocatedArea),
                          votingShares: String(member.votingShares),
                          baseVotes: String(member.baseVotes),
                          isActive: member.isActive,
                        });
                      }}>
                        <Edit2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </TableContent>
          </Table>
        </ResponsiveTable>
      )}
    </Section>
  );
};

export const AssemblyCompaniesPage = () => {
  const { user } = useAuth();
  const [parkId, setParkId] = useState('');
  const { data: companies = [], isLoading } = useQuery({
    queryKey: ['assemblies', 'companies'],
    queryFn: () => assemblyRegistryApi.companies().then((res) => res.data || []),
  });
  const selectedId = parkId || (companies.length === 1 ? companies[0].parkId : '');
  const { data: company } = useQuery({
    queryKey: ['assemblies', 'company', selectedId],
    queryFn: () => assemblyRegistryApi.company(selectedId).then((res) => res.data),
    enabled: Boolean(selectedId),
  });
  const options = useMemo(() => companies.map((item) => ({ id: item.parkId, label: `${item.profile?.companyName || item.parkName} (${faInteger(item.activeMembers)} عضو)` })), [companies]);

  return (
    <div className="flex flex-col gap-6 animate-fade-in">
      <div className="page-toolbar">
        <div>
          <h1 className="text-xl font-bold sm:text-2xl">پروفایل شرکت و اعضا</h1>
          <p className="mt-1 text-sm text-foreground-500">
            {user?.role === 'SUPER_ADMIN'
              ? 'انجمن: مدیریت شرکت‌ها و قواعد؛ رأی و مصوبه در اختیار مجمع هر شرکت است.'
              : 'قواعد مجمع، مراجع مجاز و فهرست اعضای شرکت خدماتی'}
          </p>
        </div>
      </div>
      {isLoading ? <Skeleton className="h-20 rounded-2xl" /> : companies.length === 0 ? (
        <EmptyState icon={<Building2 className="h-6 w-6" />} title="شرکتی در دسترس شما نیست" description="شرکت خدماتی هر شهرک توسط مدیر همان شهرک اداره می‌شود." />
      ) : (
        <>
          {companies.length > 1 && (
            <Section title="انتخاب شرکت">
              <SelectField id="company-select" label="شرکت خدماتی" value={selectedId} onChange={setParkId} options={options} />
            </Section>
          )}
          {selectedId && company && <CompanyProfile parkId={selectedId} data={company} />}
          {selectedId && <MembersRegistry parkId={selectedId} />}
        </>
      )}
    </div>
  );
};

export default AssemblyCompaniesPage;
