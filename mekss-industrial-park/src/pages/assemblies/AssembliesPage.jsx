import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Button, Skeleton, Spinner } from '@heroui/react';
import { Building2, CalendarClock, FilePlus2, Gavel, Landmark } from 'lucide-react';
import { assemblyApi, assemblyRegistryApi } from '../../services/api/assembly.api';
import { useAuth } from '../../providers/AuthProvider';
import { EmptyState } from '../../components/common/EmptyState';
import JalaliDatePicker from '../../components/common/JalaliDatePicker';
import { assemblyKeys, useAssemblyAction } from './AssemblyContext';
import { AreaField, CheckField, Field, Notice, Section, SelectField, StatusChip } from './components/ui';
import { ASSEMBLY_STATUS, KIND_OPTIONS, faDateTime } from './assemblyLabels';
import { BannerCarousel } from '../../components/dashboard/BannerCarousel';

const emptyForm = {
  parkId: '',
  kindOption: 'ORDINARY:ANNUAL',
  call: 'FIRST',
  firstCallId: '',
  title: '',
  fiscalYear: '',
  invitationReference: '',
  newspaperName: '',
  adPublishedAt: '',
  adText: '',
  scheduledAt: '',
  address: '',
  meetingUrl: '',
  firstCallResultInAd: false,
};

const CreateAssemblyForm = ({ companies, assemblies, onCreated }) => {
  const [form, setForm] = useState(() => ({ ...emptyForm, parkId: companies.length === 1 ? companies[0].parkId : '' }));
  const { run, pending } = useAssemblyAction();
  const set = (key) => (value) => setForm((previous) => ({ ...previous, [key]: value }));
  const option = KIND_OPTIONS.find((item) => item.id === form.kindOption) || KIND_OPTIONS[0];
  const company = companies.find((item) => item.parkId === form.parkId);
  const firstCalls = assemblies.filter((item) => item.parkId === form.parkId && item.call === 'FIRST' && item.status === 'NO_QUORUM' && !item.secondCall
    && item.kind === option.kind && (item.ordinaryMode || undefined) === option.ordinaryMode);

  const submit = () => run(
    () => assemblyApi.create({
      parkId: form.parkId,
      kind: option.kind,
      ordinaryMode: option.ordinaryMode,
      call: form.call,
      firstCallId: form.call === 'SECOND' ? form.firstCallId || undefined : undefined,
      title: form.title.trim() || undefined,
      fiscalYear: form.fiscalYear.trim() || undefined,
      invitationReference: form.invitationReference.trim(),
      newspaperName: form.newspaperName.trim() || undefined,
      adPublishedAt: form.adPublishedAt || undefined,
      adText: form.adText.trim() || undefined,
      scheduledAt: form.scheduledAt,
      address: form.address.trim(),
      meetingUrl: form.meetingUrl.trim() || undefined,
      firstCallResultInAd: form.call === 'SECOND' ? form.firstCallResultInAd : undefined,
    }),
    'پرونده مجمع تشکیل شد',
    (created) => onCreated(created?.id),
  );

  return (
    <Section title="تشکیل پرونده مجمع" icon={<FilePlus2 className="h-5 w-5 text-[var(--color-brand)]" />}>
      {company && (!company.profile?.rulesConfirmedAt || !company.rulesValid) && (
        <Notice tone="warning">پروفایل قواعد این شرکت هنوز تأیید نشده است؛ پیش از تشکیل پرونده آن را در «پروفایل شرکت و اعضا» تکمیل و تأیید کنید.</Notice>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <SelectField id="asm-park" label="شرکت خدماتی" value={form.parkId} onChange={set('parkId')} options={companies.map((item) => ({ id: item.parkId, label: item.profile?.companyName || item.parkName }))} />
        <SelectField id="asm-kind" label="نوع مجمع" value={form.kindOption} onChange={set('kindOption')} options={KIND_OPTIONS.map((item) => ({ id: item.id, label: item.label }))} placeholder="نوع مجمع" />
        <SelectField id="asm-call" label="نوبت" value={form.call} onChange={set('call')} options={[{ id: 'FIRST', label: 'نوبت اول' }, { id: 'SECOND', label: 'نوبت دوم' }]} placeholder="نوبت" />
        {form.call === 'SECOND' && (
          <SelectField id="asm-first" label="مجمع نوبت اول (بدون حد نصاب)" value={form.firstCallId} onChange={set('firstCallId')} options={firstCalls.map((item) => ({ id: item.id, label: `${item.title} — ${faDateTime(item.scheduledAt)}` }))} />
        )}
        <Field id="asm-title" label="عنوان (اختیاری؛ پیش‌فرض: عنوان یکسان نوع مجمع)" value={form.title} onChange={set('title')} />
        <Field id="asm-fiscal" label="سال مالی" value={form.fiscalYear} onChange={set('fiscalYear')} dir="ltr" inputMode="numeric" />
        <Field id="asm-ref" label="مرجع دعوت" value={form.invitationReference} onChange={set('invitationReference')} placeholder="مثلاً هیئت‌مدیره" />
        <Field id="asm-paper" label="روزنامه کثیرالانتشار" value={form.newspaperName} onChange={set('newspaperName')} />
        <JalaliDatePicker id="asm-ad-date" label="تاریخ نشر آگهی" value={form.adPublishedAt} onChange={set('adPublishedAt')} />
        <JalaliDatePicker id="asm-date" label="زمان برگزاری" value={form.scheduledAt} onChange={set('scheduledAt')} includeTime required />
        <Field id="asm-address" label="محل برگزاری" value={form.address} onChange={set('address')} />
        <Field id="asm-url" label="پیوند جلسه برخط (اختیاری)" value={form.meetingUrl} onChange={set('meetingUrl')} dir="ltr" />
      </div>
      <AreaField id="asm-ad" label="متن آگهی دعوت (شامل دستور جلسه)" value={form.adText} onChange={set('adText')} rows={4} />
      {form.call === 'SECOND' && (
        <CheckField label="نتیجه جلسه نوبت اول (عدم حد نصاب) در آگهی نوبت دوم درج شده است" checked={form.firstCallResultInAd} onChange={set('firstCallResultInAd')} />
      )}
      <div className="flex justify-end">
        <Button variant="primary" className="font-bold" isDisabled={pending || !form.parkId || !form.scheduledAt} onPress={submit}>
          {pending ? <Spinner size="sm" /> : 'تشکیل پرونده'}
        </Button>
      </div>
    </Section>
  );
};

export const AssembliesPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const isAdmin = user?.role === 'SUPER_ADMIN' || user?.role === 'PARK_MANAGER';

  const { data: assemblies = [], isLoading } = useQuery({
    queryKey: assemblyKeys.list(false),
    queryFn: () => assemblyApi.list().then((res) => res.data || []),
    refetchInterval: 30_000,
  });
  const { data: companies = [] } = useQuery({
    queryKey: ['assemblies', 'companies'],
    queryFn: () => assemblyRegistryApi.companies().then((res) => res.data || []),
    enabled: isAdmin,
  });
  const canCreate = user?.role === 'PARK_MANAGER' && companies.length > 0;
  const sorted = useMemo(() => [...assemblies].sort((a, b) => String(b.scheduledAt).localeCompare(String(a.scheduledAt))), [assemblies]);

  return (
    <div className="flex flex-col gap-6 animate-fade-in">
      <div className="page-toolbar">
        <div>
          <h1 className="text-xl font-bold sm:text-2xl">مجامع عمومی</h1>
          <p className="mt-1 text-sm text-foreground-500">تشکیل پرونده، پذیرش، برگزاری، رأی‌گیری وزنی و صورتجلسه مجامع شرکت‌های خدماتی</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isAdmin && (
            <Button variant="secondary" onPress={() => navigate('/assemblies/companies')}>
              <Building2 className="h-4 w-4" /> پروفایل شرکت و اعضا
            </Button>
          )}
          {canCreate && (
            <Button variant="primary" className="font-bold" onPress={() => setCreating((value) => !value)}>
              <FilePlus2 className="h-4 w-4" /> {creating ? 'بستن فرم' : 'پرونده جدید'}
            </Button>
          )}
        </div>
      </div>

      <BannerCarousel placement="ASSEMBLY_LIST" />

      {creating && canCreate && (
        <CreateAssemblyForm companies={companies} assemblies={assemblies} onCreated={(id) => { setCreating(false); if (id) navigate(`/assemblies/${id}`); }} />
      )}

      {isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2">{[...Array(4)].map((_, index) => <Skeleton key={index} className="h-28 rounded-2xl" />)}</div>
      ) : sorted.length === 0 ? (
        <EmptyState icon={<Landmark className="h-6 w-6" />} title="مجمعی برای شما ثبت نشده است" description="مجامعی که در آن نقش دارید (مدیر، اپراتور، هیئت‌رئیسه، عضو یا نماینده) اینجا نمایش داده می‌شود." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {sorted.map((assembly) => (
            <Link key={assembly.id} to={`/assemblies/${assembly.id}`} className="rounded-2xl border border-default-200 bg-background p-4 transition hover:border-[var(--color-brand)] dark:border-white/10">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Gavel className="h-5 w-5 shrink-0 text-[var(--color-brand)]" />
                  <div>
                    <p className="font-semibold">{assembly.title}</p>
                    <p className="text-xs text-foreground-500">{assembly.park?.name} — {assembly.callTitle || (assembly.call === 'SECOND' ? 'نوبت دوم' : 'نوبت اول')}</p>
                  </div>
                </div>
                <StatusChip meta={ASSEMBLY_STATUS[assembly.status]} fallback={assembly.status} />
              </div>
              <p className="mt-3 flex items-center gap-1.5 text-xs text-foreground-500">
                <CalendarClock className="h-3.5 w-3.5" /> {faDateTime(assembly.scheduledAt)} — {assembly.address}
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
};

export default AssembliesPage;
