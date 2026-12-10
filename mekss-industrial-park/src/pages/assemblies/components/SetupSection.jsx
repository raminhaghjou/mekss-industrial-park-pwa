import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, Chip, Spinner } from '@heroui/react';
import { FileCheck2, FileText, ListChecks, Lock, Paperclip, PlayCircle, Plus, Trash2, UserCog, XCircle } from 'lucide-react';
import JalaliDatePicker from '../../../components/common/JalaliDatePicker';
import { FileUploader } from '../../../components/common/FileUploader';
import { ConfirmDialog } from '../../../components/common/ConfirmDialog';
import { saveResponseBlob } from '../../../services/api/files.api';
import { useAssemblyAction, useAssemblyApi } from '../AssemblyContext';
import { AGENDA_STATUS, AGENDA_TOPICS, DOCUMENT_KINDS, ELECTION_TOPICS, documentKindLabel, faDateTime } from '../assemblyLabels';
import { AreaField, CheckField, Field, IssueList, KeyValue, Notice, Section, SelectField, StatusChip } from './ui';

const editableFields = (assembly) => ({
  title: assembly.title || '',
  fiscalYear: assembly.fiscalYear || '',
  invitationReference: assembly.invitationReference || '',
  newspaperName: assembly.newspaperName || '',
  adPublishedAt: assembly.adPublishedAt || '',
  adText: assembly.adText || '',
  scheduledAt: assembly.scheduledAt || '',
  address: assembly.address || '',
  meetingUrl: assembly.meetingUrl || '',
  firstCallResultInAd: Boolean(assembly.firstCallResultInAd),
});

const FileDetails = ({ data, editable }) => {
  const { api } = useAssemblyApi();
  const { run, pending } = useAssemblyAction();
  const assembly = data.assembly;
  const [form, setForm] = useState(() => editableFields(assembly));
  // Reset only when the saved values change, not on every poll that returns an equal record.
  const savedKey = JSON.stringify(editableFields(assembly));
  useEffect(() => setForm(JSON.parse(savedKey)), [savedKey]);
  const set = (key) => (value) => setForm((previous) => ({ ...previous, [key]: value }));

  if (!editable) {
    return (
      <Section title="مشخصات پرونده" icon={<FileText className="h-5 w-5 text-[var(--color-brand)]" />}>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <KeyValue label="مرجع دعوت">{assembly.invitationReference}</KeyValue>
          <KeyValue label="روزنامه / تاریخ آگهی">{assembly.newspaperName || '—'} — {faDateTime(assembly.adPublishedAt)}</KeyValue>
          <KeyValue label="سال مالی">{assembly.fiscalYear || '—'}</KeyValue>
          <KeyValue label="زمان برگزاری">{faDateTime(assembly.scheduledAt)}</KeyValue>
          <KeyValue label="محل">{assembly.address}</KeyValue>
          <KeyValue label="تثبیت پرونده">{assembly.lockedAt ? faDateTime(assembly.lockedAt) : 'تثبیت نشده'}</KeyValue>
        </div>
        {assembly.adText && <Notice>{assembly.adText}</Notice>}
      </Section>
    );
  }
  return (
    <Section title="مشخصات پرونده (پیش‌نویس)" icon={<FileText className="h-5 w-5 text-[var(--color-brand)]" />}>
      <Notice>نوع، حالت و نوبت مجمع با ویرایش ساده تغییر نمی‌کند؛ برای نوع دیگر، پرونده جدید تشکیل دهید.</Notice>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field id="fd-title" label="عنوان" value={form.title} onChange={set('title')} />
        <Field id="fd-fiscal" label="سال مالی" value={form.fiscalYear} onChange={set('fiscalYear')} dir="ltr" />
        <Field id="fd-ref" label="مرجع دعوت" value={form.invitationReference} onChange={set('invitationReference')} />
        <Field id="fd-paper" label="روزنامه کثیرالانتشار" value={form.newspaperName} onChange={set('newspaperName')} />
        <JalaliDatePicker id="fd-ad-date" label="تاریخ نشر آگهی" value={form.adPublishedAt ? String(form.adPublishedAt).slice(0, 10) : ''} onChange={set('adPublishedAt')} />
        <JalaliDatePicker id="fd-date" label="زمان برگزاری" value={form.scheduledAt} onChange={set('scheduledAt')} includeTime />
        <Field id="fd-address" label="محل برگزاری" value={form.address} onChange={set('address')} />
        <Field id="fd-url" label="پیوند جلسه برخط" value={form.meetingUrl} onChange={set('meetingUrl')} dir="ltr" />
      </div>
      <AreaField id="fd-ad" label="متن آگهی دعوت" value={form.adText} onChange={set('adText')} rows={4} />
      {assembly.call === 'SECOND' && <CheckField label="نتیجه نوبت اول در آگهی درج شده است" checked={form.firstCallResultInAd} onChange={set('firstCallResultInAd')} />}
      <div className="flex justify-end">
        <Button variant="primary" isDisabled={pending} onPress={() => run(() => api.update(assembly.id, {
          title: form.title.trim() || undefined,
          fiscalYear: form.fiscalYear.trim() || undefined,
          invitationReference: form.invitationReference.trim() || undefined,
          newspaperName: form.newspaperName.trim() || undefined,
          adPublishedAt: form.adPublishedAt || undefined,
          adText: form.adText.trim() || undefined,
          scheduledAt: form.scheduledAt || undefined,
          address: form.address.trim() || undefined,
          meetingUrl: form.meetingUrl.trim() || undefined,
          firstCallResultInAd: assembly.call === 'SECOND' ? form.firstCallResultInAd : undefined,
        }), 'پرونده به‌روز شد')}>ذخیره مشخصات</Button>
      </div>
    </Section>
  );
};

const emptyItem = { topic: '', title: '', description: '', proposalText: '', seats: '1', candidates: '', validUntil: '' };

const AgendaEditor = ({ data, editable }) => {
  const { api } = useAssemblyApi();
  const { run, pending } = useAssemblyAction();
  const [form, setForm] = useState(emptyItem);
  const assembly = data.assembly;
  const set = (key) => (value) => setForm((previous) => ({ ...previous, [key]: value }));
  const topics = AGENDA_TOPICS[assembly.kind] || [];
  const election = ELECTION_TOPICS.includes(form.topic);

  const add = () => run(() => api.addAgenda(assembly.id, {
    topic: form.topic,
    title: form.title.trim() || undefined,
    description: form.description.trim() || undefined,
    proposalText: form.proposalText.trim(),
    seats: election ? Number(form.seats) || 1 : undefined,
    candidates: election ? form.candidates.split('\n').map((name) => name.trim()).filter(Boolean).map((name) => ({ name })) : undefined,
    validUntil: form.validUntil || undefined,
  }), 'دستور جلسه افزوده شد', () => setForm(emptyItem));

  return (
    <Section title="دستور جلسه (مطابق آگهی)" icon={<ListChecks className="h-5 w-5 text-[var(--color-brand)]" />}>
      {data.agenda.length === 0 && <Notice tone="warning">آگهی بدون دستور جلسه قابل تثبیت نیست.</Notice>}
      <ol className="flex flex-col gap-2">
        {data.agenda.map((item) => (
          <li key={item.id} className="flex items-start justify-between gap-2 rounded-xl border border-default-200 p-3 dark:border-white/10">
            <div>
              <p className="font-medium">{item.sequence}. {item.title}</p>
              <p className="text-xs text-foreground-500">{item.topicTitle}{item.seats ? ` — ${item.seats} کرسی${item.cumulative ? '، تجمعی' : ''}` : ''}</p>
            </div>
            <div className="flex items-center gap-2">
              <StatusChip meta={AGENDA_STATUS[item.status]} />
              {editable && (
                <Button isIconOnly size="sm" variant="danger-soft" aria-label="حذف دستور" isDisabled={pending} onPress={() => run(() => api.removeAgenda(assembly.id, item.id), 'دستور حذف شد')}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
          </li>
        ))}
      </ol>
      {editable && (
        <div className="flex flex-col gap-3 rounded-xl border border-dashed border-default-300 p-3 dark:border-white/15">
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectField id="ag-topic" label="موضوع (فقط موضوعات در صلاحیت این نوع مجمع)" value={form.topic} onChange={set('topic')} options={topics.map(([id, label]) => ({ id, label }))} />
            <Field id="ag-title" label="عنوان (اختیاری)" value={form.title} onChange={set('title')} />
            {election && <Field id="ag-seats" label="تعداد کرسی" value={form.seats} onChange={set('seats')} dir="ltr" inputMode="numeric" />}
            <JalaliDatePicker id="ag-valid" label="تاریخ اعتبار مصوبه (اختیاری)" value={form.validUntil} onChange={set('validUntil')} />
          </div>
          <AreaField id="ag-desc" label="شرح (برای «سایر» الزامی است)" value={form.description} onChange={set('description')} rows={2} />
          <AreaField id="ag-text" label="متن دقیق پیشنهاد" value={form.proposalText} onChange={set('proposalText')} rows={3} />
          {election && <AreaField id="ag-candidates" label="نامزدها (هر خط یک نفر)" value={form.candidates} onChange={set('candidates')} rows={3} />}
          <div className="flex justify-end">
            <Button variant="primary" isDisabled={pending || !form.topic || !form.proposalText.trim()} onPress={add}><Plus className="h-4 w-4" /> افزودن دستور</Button>
          </div>
        </div>
      )}
    </Section>
  );
};

export const DocumentsPanel = ({ data, canAttach }) => {
  const { api } = useAssemblyApi();
  const { run, pending } = useAssemblyAction();
  const [kind, setKind] = useState('ADVERTISEMENT');
  const [title, setTitle] = useState('');
  const [agendaItemId, setAgendaItemId] = useState('');
  const [file, setFile] = useState(null);
  const assembly = data.assembly;
  const download = async (document) => {
    const response = await api.documentBlob(assembly.id, document.id);
    saveResponseBlob(response, document.title);
  };
  return (
    <Section title="مستندات پرونده" icon={<Paperclip className="h-5 w-5 text-[var(--color-brand)]" />}>
      {data.documents.length === 0 ? <p className="text-sm text-foreground-500">مستندی ثبت نشده است.</p> : (
        <ul className="flex flex-col gap-2">
          {data.documents.map((document) => (
            <li key={document.id} className="flex items-center justify-between gap-2 rounded-xl bg-default-50 px-3 py-2 text-sm dark:bg-white/5">
              <span>{document.title} <span className="text-xs text-foreground-500">({documentKindLabel(document.kind)})</span></span>
              <div className="flex items-center gap-2">
                {document.restricted && <Chip size="sm" variant="soft" color="warning">محرمانه</Chip>}
                <Button size="sm" variant="ghost" onPress={() => download(document)}>دریافت</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {canAttach && (
        <div className="grid gap-3 rounded-xl border border-dashed border-default-300 p-3 sm:grid-cols-2 dark:border-white/15">
          <SelectField id="doc-kind" label="نوع مستند" value={kind} onChange={setKind} options={DOCUMENT_KINDS.map(([id, label]) => ({ id, label }))} />
          <Field id="doc-title" label="عنوان" value={title} onChange={setTitle} />
          <SelectField id="doc-item" label="مربوط به دستور (اختیاری)" value={agendaItemId} onChange={setAgendaItemId} options={data.agenda.map((item) => ({ id: item.id, label: `${item.sequence}. ${item.title}` }))} placeholder="—" />
          <FileUploader domain="document" parkId={assembly.parkId} factoryId={undefined} hint={null} accept={undefined} value={file} onUploaded={setFile} onCleared={() => setFile(null)} label="انتخاب فایل" preview={false} />
          <div className="flex justify-end sm:col-span-2">
            <Button variant="primary" isDisabled={pending || !file?.id || !kind} onPress={() => run(
              () => api.attachDocument(assembly.id, { fileId: file.id, kind, title: title.trim() || documentKindLabel(kind), agendaItemId: agendaItemId || undefined }),
              'مستند ثبت شد',
              () => { setFile(null); setTitle(''); },
            )}>ثبت مستند</Button>
          </div>
        </div>
      )}
    </Section>
  );
};

const Operators = ({ data }) => {
  const { api } = useAssemblyApi();
  const { run, pending } = useAssemblyAction();
  const assemblyId = data.assembly.id;
  const { data: loaded } = useQuery({
    queryKey: ['assemblies', 'operator-candidates', assemblyId],
    queryFn: () => api.operatorCandidates(assemblyId).then((res) => res.data || []),
  });
  const candidates = useMemo(() => loaded || [], [loaded]);
  // Starts from the server's assignment; re-synced only when the server's list itself changes.
  const [selected, setSelected] = useState(/** @type {string[]} */ ([]));
  useEffect(() => {
    if (loaded) setSelected(loaded.filter((item) => item.assigned).map((item) => item.id));
  }, [loaded]);
  return (
    <Section title="اپراتورهای پذیرش" icon={<UserCog className="h-5 w-5 text-[var(--color-brand)]" />}>
      {candidates.length === 0 ? <p className="text-sm text-foreground-500">کارمند یا مدیری برای این شهرک ثبت نشده است.</p> : (
        <div className="grid gap-2 sm:grid-cols-2">
          {candidates.map((candidate) => (
            <CheckField
              key={candidate.id}
              label={`${candidate.name} (${candidate.phoneNumber})`}
              checked={selected.includes(candidate.id)}
              onChange={(checked) => setSelected((previous) => (checked ? [...previous, candidate.id] : previous.filter((id) => id !== candidate.id)))}
            />
          ))}
        </div>
      )}
      <div className="flex justify-end">
        <Button variant="secondary" isDisabled={pending} onPress={() => run(() => api.setOperators(assemblyId, selected), 'اپراتورها تعیین شدند')}>ذخیره اپراتورها</Button>
      </div>
    </Section>
  );
};

/** Preparation of the file: details, agenda, documents, operators, lock and opening admission. */
export const SetupSection = ({ data }) => {
  const { api } = useAssemblyApi();
  const { run, pending } = useAssemblyAction();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const { assembly, me } = data;
  const manager = me.manager && !me.superAdmin;
  const draft = assembly.status === 'DRAFT' && !assembly.lockedAt;

  return (
    <div className="flex flex-col gap-4">
      {manager && assembly.status === 'DRAFT' && (
        <Section title="آمادگی پرونده" icon={<FileCheck2 className="h-5 w-5 text-[var(--color-brand)]" />}>
          {data.readiness?.length ? <IssueList issues={data.readiness} /> : <Notice tone="success">پرونده برای تثبیت آماده است.</Notice>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="danger-soft" isDisabled={pending} onPress={() => setCancelOpen(true)}><XCircle className="h-4 w-4" /> لغو پرونده</Button>
            {!assembly.lockedAt && (
              <Button variant="primary" isDisabled={pending || data.readiness?.length > 0} onPress={() => run(() => api.lock(assembly.id), 'پرونده تثبیت شد و مرجع دعوت تأیید شد')}>
                <Lock className="h-4 w-4" /> تثبیت پرونده و تأیید مرجع دعوت
              </Button>
            )}
            {assembly.lockedAt && (
              <Button variant="primary" isDisabled={pending} onPress={() => run(() => api.startAdmission(assembly.id), 'پذیرش آغاز شد')}>
                <PlayCircle className="h-4 w-4" /> آغاز پذیرش
              </Button>
            )}
          </div>
        </Section>
      )}
      {(me.manager || me.operator) && assembly.status === 'RECESS' && (
        <Section title="ادامه جلسه پس از تنفس">
          <Notice>جلسه بعدی در همین پرونده ادامه می‌یابد؛ چک‌لیست‌ها از ابتدا تکمیل می‌شوند و حد نصاب آن نباید کمتر از جلسه اعلام‌کننده تنفس باشد.</Notice>
          <div className="flex justify-end">
            <Button variant="primary" isDisabled={pending} onPress={() => run(() => api.startAdmission(assembly.id), 'پذیرش جلسه پس از تنفس آغاز شد')}><PlayCircle className="h-4 w-4" /> آغاز پذیرش</Button>
          </div>
        </Section>
      )}
      {manager && assembly.status === 'NO_QUORUM' && (
        <Section title="عدم حد نصاب">
          <Notice tone="warning">سامانه در انتظار مرجع مجاز است: گزارش عدم حد نصاب ثبت شود؛ سپس دعوت نوبت دوم به‌صورت پرونده جدید و مرتبط تشکیل می‌شود.</Notice>
          {assembly.noQuorumReport ? <Notice>{assembly.noQuorumReport}</Notice> : (
            <div className="flex justify-end"><Button variant="primary" onPress={() => setReportOpen(true)}>ثبت گزارش عدم حد نصاب</Button></div>
          )}
        </Section>
      )}
      <FileDetails data={data} editable={manager && draft} />
      <AgendaEditor data={data} editable={manager && draft} />
      <DocumentsPanel data={data} canAttach={!me.portal && (me.manager || me.operator) && !me.superAdmin} />
      {manager && ['DRAFT', 'ADMISSION', 'IN_SESSION', 'RECESS'].includes(assembly.status) && <Operators data={data} />}

      <ConfirmDialog open={cancelOpen} title="لغو پرونده" description="پرونده لغو و دلیل آن در سوابق ثبت می‌شود؛ این کار برگشت‌پذیر نیست." requireReason confirmColor="danger" confirmLabel="لغو پرونده" loading={pending}
        onConfirm={(reason) => run(() => api.cancel(assembly.id, reason), 'پرونده لغو شد', () => setCancelOpen(false))} onClose={() => setCancelOpen(false)} />
      <ConfirmDialog open={reportOpen} title="گزارش عدم حد نصاب" description="متن گزارش مرجع مجاز را وارد کنید." requireReason reasonLabel="متن گزارش" loading={pending}
        onConfirm={(reason) => run(() => api.noQuorumReport(assembly.id, reason), 'گزارش ثبت شد', () => setReportOpen(false))} onClose={() => setReportOpen(false)} />
    </div>
  );
};

export default SetupSection;
