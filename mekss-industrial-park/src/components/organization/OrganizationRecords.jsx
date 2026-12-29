import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button, Card, CardContent, Chip, Spinner } from '@heroui/react';
import { Download } from 'lucide-react';
import { DOCUMENT_KINDS, officerPositionLabels } from '../../constants/organization';
import { filesApi } from '../../services/api/files.api';
import { useNotification } from '../../providers/NotificationProvider';
import { getErrorMessage } from '../../utils/apiError';
import { FileUploader } from '../common/FileUploader';
import { inputClass, toFaDate } from './fields';

const card = 'rounded-2xl border border-default-200 dark:border-white/10';

/** Minutes, statements and inspector reports of every year. */
export const OrganizationDocuments = ({ documents = [], parkId, canManage, isInspector, onAdd, onChanged }) => {
  const { showNotification } = useNotification();
  const kinds = Object.entries(DOCUMENT_KINDS).filter(([kind]) => canManage || kind === 'INSPECTOR_REPORT');
  const empty = { kind: canManage ? 'ASSEMBLY_MINUTES' : 'INSPECTOR_REPORT', title: '', fiscalYear: '', file: null };
  const [form, setForm] = useState(empty);
  const add = useMutation({
    mutationFn: () => onAdd({ kind: form.kind, title: form.title.trim(), fiscalYear: form.fiscalYear.trim() || undefined, fileId: form.file.id }),
    onSuccess: () => { showNotification('سند ثبت شد', 'success'); setForm(empty); onChanged(); },
    onError: (error) => showNotification(getErrorMessage(error, 'ثبت سند ناموفق بود'), 'error'),
  });
  const download = (file) => filesApi.download(file.id, file.originalName)
    .catch((error) => showNotification(getErrorMessage(error, 'دانلود فایل ناموفق بود'), 'error'));
  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  return (
    <Card className={card}>
      <CardContent className="flex flex-col gap-4 p-4">
        <h2 className="font-bold">اسناد مجمع، هیئت مدیره و بازرس</h2>
        {(canManage || isInspector) && (
          <div className="grid gap-3 rounded-xl border border-default-200 p-3 sm:grid-cols-3 dark:border-white/10">
            <label className="flex flex-col gap-1 text-xs">نوع سند
              <select className={inputClass} value={form.kind} onChange={set('kind')}>
                {kinds.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs">عنوان
              <input className={inputClass} value={form.title} maxLength={200} onChange={set('title')} />
            </label>
            <label className="flex flex-col gap-1 text-xs">سال مالی
              <input className={inputClass} value={form.fiscalYear} maxLength={20} placeholder="مثلاً ۱۴۰۵" onChange={set('fiscalYear')} />
            </label>
            <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-3">
              {form.file
                ? <span className="text-sm">{form.file.originalName}</span>
                : <FileUploader domain="organization" parkId={parkId} accept="application/pdf,image/*" preview={false} label="انتخاب فایل (PDF یا تصویر)" onUploaded={(file) => setForm((current) => ({ ...current, file }))} />}
              <Button variant="primary" className="rounded-xl" isDisabled={!form.file || form.title.trim().length < 2 || add.isPending} onPress={() => add.mutate()}>
                {add.isPending ? <Spinner size="sm" /> : 'ثبت سند'}
              </Button>
            </div>
          </div>
        )}
        {documents.length === 0 ? <p className="text-sm text-foreground-500">هنوز سندی ثبت نشده است.</p> : (
          <ul className="divide-y divide-default-100 dark:divide-white/5">
            {documents.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <p className="flex flex-wrap items-center gap-2 font-semibold">{item.title}<Chip size="sm" variant="soft" color="accent">{item.kindLabel}</Chip></p>
                  <p className="mt-1 text-xs text-foreground-500">
                    {item.fiscalYear ? `سال مالی ${item.fiscalYear} · ` : ''}ثبت: {item.uploadedByName} در {toFaDate(item.createdAt)}
                  </p>
                </div>
                <Button size="sm" variant="tertiary" className="gap-1 rounded-xl" onPress={() => download(item.file)}>
                  <Download className="h-4 w-4" />دانلود
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
};

/** Who held each seat before, and every change made since. */
export const OrganizationHistory = ({ formerOfficers = [], history = [] }) => (
  <div className="flex flex-col gap-4">
    <Card className={card}>
      <CardContent className="p-4">
        <h2 className="mb-2 font-bold">متصدیان پیشین</h2>
        {formerOfficers.length === 0 ? <p className="text-sm text-foreground-500">هنوز سمتی پایان نیافته است.</p> : (
          <ul className="divide-y divide-default-100 dark:divide-white/5">
            {formerOfficers.map((officer) => (
              <li key={officer.id} className="py-3">
                <p className="flex flex-wrap items-center gap-2 font-semibold">
                  {officer.fullName}
                  <Chip size="sm" variant="soft">{officerPositionLabels[officer.position]}</Chip>
                  <Chip size="sm" variant="soft" color="warning">{officer.endReasonLabel}</Chip>
                </p>
                <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-foreground-500">
                  <span>دوره: {toFaDate(officer.termStart)} تا {toFaDate(officer.termEnd)}</span>
                  <span>پایان سمت: {toFaDate(officer.endedAt)}{officer.endedByName ? ` (ثبت: ${officer.endedByName})` : ''}</span>
                  <span>کد ملی: {officer.nationalId}</span>
                  <span>همراه: <bdi dir="ltr">{officer.mobile}</bdi></span>
                  {officer.endNote && <span>توضیح: {officer.endNote}</span>}
                </p>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
    <Card className={card}>
      <CardContent className="p-4">
        <h2 className="mb-2 font-bold">گزارش تغییرات</h2>
        {history.length === 0 ? <p className="text-sm text-foreground-500">تغییری ثبت نشده است.</p> : (
          <ol className="flex flex-col gap-3">
            {history.map((event) => (
              <li key={event.id} className="border-s-2 border-default-200 ps-3 dark:border-white/10">
                <p className="text-sm font-semibold">{event.title}</p>
                <p className="text-xs text-foreground-500">{event.actorName} · {new Date(event.createdAt).toLocaleString('fa-IR-u-ca-persian', { dateStyle: 'medium', timeStyle: 'short' })}</p>
                {event.details?.map((detail) => (
                  <p key={detail.label} className="text-xs text-foreground-600">
                    {detail.label}: {detail.from ? `${detail.from} ← ` : ''}{detail.to}
                  </p>
                ))}
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  </div>
);
