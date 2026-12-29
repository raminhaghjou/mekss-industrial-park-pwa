import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button, Card, CardContent, Spinner } from '@heroui/react';
import { Download, X } from 'lucide-react';
import { filesApi } from '../../services/api/files.api';
import { useNotification } from '../../providers/NotificationProvider';
import { getErrorMessage } from '../../utils/apiError';
import { FileUploader } from '../common/FileUploader';
import { inputClass } from './fields';

const MAX_NOTICES = 4;

const toForm = (profile) => ({
  newspaperName: profile?.newspaperName || '',
  fiscalYear: profile?.fiscalYear || '',
  budgetAmount: profile?.budgetAmount || '',
  budgetFile: profile?.budgetFile || null,
  electionNotices: profile?.electionNotices || [],
});

/** Gazette name, election notices and the current year's budget. Everything here is optional. */
export const OrganizationPapers = ({ profile, parkId, canManage, onSave, onChanged }) => {
  const { showNotification } = useNotification();
  const [form, setForm] = useState(() => toForm(profile));
  useEffect(() => { setForm(toForm(profile)); }, [profile]);

  const save = useMutation({
    mutationFn: () => onSave({
      newspaperName: form.newspaperName.trim() || null,
      fiscalYear: form.fiscalYear.trim() || null,
      budgetAmount: form.budgetAmount || null,
      budgetFileId: form.budgetFile?.id || null,
      electionNoticeFileIds: form.electionNotices.map((file) => file.id),
    }),
    onSuccess: () => { showNotification('اطلاعات ذخیره شد', 'success'); onChanged(); },
    onError: (error) => showNotification(getErrorMessage(error, 'ذخیره ناموفق بود'), 'error'),
  });

  const download = (file) => filesApi.download(file.id, file.originalName)
    .catch((error) => showNotification(getErrorMessage(error, 'دانلود فایل ناموفق بود'), 'error'));

  const fileRow = (file, onRemove) => (
    <li key={file.id} className="flex items-center gap-1">
      <Button size="sm" variant="tertiary" className="max-w-full gap-1 rounded-xl" onPress={() => download(file)}>
        <Download className="h-4 w-4 shrink-0" />
        <span className="truncate">{file.originalName}</span>
      </Button>
      {canManage && (
        <Button isIconOnly size="sm" variant="ghost" aria-label={`حذف ${file.originalName}`} onPress={onRemove}>
          <X className="h-4 w-4" />
        </Button>
      )}
    </li>
  );

  const rials = Number(form.budgetAmount || 0);

  return (
    <Card className="rounded-2xl border border-default-200 dark:border-white/10">
      <CardContent className="flex flex-col gap-4 p-4">
        <h2 className="font-bold">روزنامه رسمی، آگهی انتخابات و بودجه</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="flex flex-col gap-1 text-xs">نام روزنامه رسمی
            <input className={inputClass} disabled={!canManage} value={form.newspaperName} onChange={(e) => setForm((f) => ({ ...f, newspaperName: e.target.value }))} />
          </label>
          <label className="flex flex-col gap-1 text-xs">سال مالی
            <input className={inputClass} disabled={!canManage} placeholder="مثلاً ۱۴۰۵" value={form.fiscalYear} onChange={(e) => setForm((f) => ({ ...f, fiscalYear: e.target.value }))} />
          </label>
          <label className="flex flex-col gap-1 text-xs">بودجه سال جاری (ریال)
            <input
              className={inputClass}
              disabled={!canManage}
              dir="ltr"
              inputMode="numeric"
              value={form.budgetAmount}
              onChange={(e) => setForm((f) => ({
                ...f,
                budgetAmount: e.target.value.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/\D/g, '').slice(0, 20),
              }))}
            />
            {rials > 0 && <span className="text-foreground-500">{rials.toLocaleString('fa-IR')} ریال</span>}
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <p className="text-sm font-semibold">فایل بودجه (PDF)</p>
            <ul className="flex flex-col gap-1">{form.budgetFile && fileRow(form.budgetFile, () => setForm((f) => ({ ...f, budgetFile: null })))}</ul>
            {canManage && !form.budgetFile && (
              <FileUploader domain="organization" parkId={parkId} accept="application/pdf" preview={false} label="بارگذاری PDF بودجه" onUploaded={(file) => setForm((f) => ({ ...f, budgetFile: file }))} />
            )}
            {!canManage && !form.budgetFile && <p className="text-sm text-foreground-500">بارگذاری نشده</p>}
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-sm font-semibold">آگهی‌های رسمی انتخابات (حداکثر ۴)</p>
            <ul className="flex flex-col gap-1">
              {form.electionNotices.map((file) => fileRow(file, () => setForm((f) => ({ ...f, electionNotices: f.electionNotices.filter((item) => item.id !== file.id) }))))}
            </ul>
            {canManage && form.electionNotices.length < MAX_NOTICES && (
              <FileUploader domain="organization" parkId={parkId} accept="application/pdf,image/*" preview={false} label="بارگذاری آگهی" onUploaded={(file) => setForm((f) => ({ ...f, electionNotices: [...f.electionNotices, file].slice(0, MAX_NOTICES) }))} />
            )}
            {!canManage && !form.electionNotices.length && <p className="text-sm text-foreground-500">بارگذاری نشده</p>}
          </div>
        </div>

        {canManage && (
          <div className="flex justify-end">
            <Button variant="primary" className="rounded-xl font-bold" isDisabled={save.isPending} onPress={() => save.mutate()}>
              {save.isPending ? <Spinner size="sm" /> : 'ذخیره'}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default OrganizationPapers;
