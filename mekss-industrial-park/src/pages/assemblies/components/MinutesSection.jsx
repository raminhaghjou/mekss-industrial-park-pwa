import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, Chip, Spinner } from '@heroui/react';
import { Download, FilePlus2, FileSignature, Megaphone, Printer, Stamp } from 'lucide-react';
import { FileUploader } from '../../../components/common/FileUploader';
import { ConfirmDialog } from '../../../components/common/ConfirmDialog';
import { saveResponseBlob } from '../../../services/api/files.api';
import { printHtml } from '../../../utils/printHtml';
import { MINUTES_PRINT_CSS, minutesHtml } from '../minutesHtml';
import { assemblyKeys, useAssemblyAction, useAssemblyApi } from '../AssemblyContext';
import { MINUTES_STATUS, boardRoleLabel, faDateTime, faDigits } from '../assemblyLabels';
import { Field, Notice, Section, StatusChip } from './ui';

const MinutesRow = ({ row, data }) => {
  const { api, portal } = useAssemblyApi();
  const { run, pending } = useAssemblyAction();
  const [signed, setSigned] = useState(/** @type {any} */ (null));
  const [registry, setRegistry] = useState({ reference: '', note: '' });
  const [receipt, setReceipt] = useState(/** @type {any} */ (null));
  const { me, assembly } = data;
  const id = assembly.id;
  const published = assembly.status === 'PUBLISHED';
  const managerOnly = me.manager && !me.superAdmin;
  const canDraft = (me.boardRoles.includes('SECRETARY') || managerOnly) && !portal;
  const mineMissing = me.boardRoles.find((role) => row.missingConfirmers.includes(role));
  const signable = row.status === 'BOARD_CONFIRMED' || (published && row.version > 1 && row.status === 'DRAFT');

  const print = async () => {
    const response = await api.minutesContent(id, row.id);
    await printHtml({ title: `صورتجلسه - نسخه ${row.version}`, bodyHtml: minutesHtml(response.data), css: MINUTES_PRINT_CSS });
  };
  const docx = async () => saveResponseBlob(await api.minutesDocx(id, row.id), `minutes-v${row.version}.docx`);

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-default-200 p-4 dark:border-white/10">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold">نسخه {faDigits(row.version)} <span className="text-xs font-normal text-foreground-500">({faDateTime(row.createdAt)})</span></span>
        <StatusChip meta={MINUTES_STATUS[row.status]} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" onPress={print}><Printer className="h-4 w-4" /> چاپ / PDF</Button>
        <Button size="sm" variant="secondary" onPress={docx}><Download className="h-4 w-4" /> فایل Word</Button>
      </div>
      {row.status !== 'SUPERSEDED' && (
        <div className="flex flex-wrap items-center gap-1 text-xs">
          {row.confirmations.map((item) => <Chip key={item.role} size="sm" variant="soft" color="success">{boardRoleLabel(item.role)}: {item.name} ✓</Chip>)}
          {row.status === 'DRAFT' && row.missingConfirmers.map((role) => <Chip key={role} size="sm" variant="soft">{boardRoleLabel(role)} …</Chip>)}
        </div>
      )}
      {row.status === 'DRAFT' && mineMissing && !published && (
        <div className="flex justify-end">
          <Button size="sm" variant="primary" isDisabled={pending} onPress={() => run(() => api.confirmMinutes(id, row.id), 'صورتجلسه تأیید شد')}><Stamp className="h-4 w-4" /> تأیید متن صورتجلسه</Button>
        </div>
      )}
      {signable && canDraft && (
        <div className="flex flex-col gap-2 rounded-xl bg-default-50 p-3 dark:bg-white/5">
          <span className="text-xs">بارگذاری فایل امضاشده (PDF){published ? ' — اصلاحیه پس از ابلاغ' : ''}</span>
          <FileUploader domain="document" parkId={assembly.parkId} factoryId={undefined} hint={null} value={signed} onUploaded={setSigned} onCleared={() => setSigned(null)} label="انتخاب فایل" preview={false} accept="application/pdf" />
          <div className="flex justify-end">
            <Button size="sm" variant="primary" isDisabled={pending || !signed?.id} onPress={() => run(() => api.signedMinutes(id, row.id, signed.id), 'نسخه امضاشده ثبت شد', () => setSigned(null))}><FileSignature className="h-4 w-4" /> ثبت نسخه امضاشده</Button>
          </div>
        </div>
      )}
      {['SIGNED', 'REGISTRY_REJECTED'].includes(row.status) && managerOnly && !portal && (
        <div className="flex flex-col gap-2 rounded-xl bg-default-50 p-3 dark:bg-white/5">
          <span className="text-xs font-medium">وضعیت اداره ثبت</span>
          <div className="grid gap-2 sm:grid-cols-2">
            <Field id={`reg-ref-${row.id}`} label="شماره / مرجع ثبت" value={registry.reference} onChange={(value) => setRegistry((previous) => ({ ...previous, reference: value }))} />
            <Field id={`reg-note-${row.id}`} label="توضیح" value={registry.note} onChange={(value) => setRegistry((previous) => ({ ...previous, note: value }))} />
          </div>
          <FileUploader domain="document" parkId={assembly.parkId} factoryId={undefined} hint={null} accept={undefined} value={receipt} onUploaded={setReceipt} onCleared={() => setReceipt(null)} label="رسید یا آگهی ثبت" preview={false} />
          <div className="flex flex-wrap justify-end gap-2">
            <Button size="sm" variant="danger" isDisabled={pending} onPress={() => run(() => api.minutesRegistry(id, row.id, { status: 'REGISTRY_REJECTED', note: registry.note.trim() || undefined }), 'رد اداره ثبت ثبت شد')}>رد اداره ثبت</Button>
            <Button size="sm" variant="primary" isDisabled={pending || !registry.reference.trim() || !receipt?.id} onPress={() => run(() => api.minutesRegistry(id, row.id, { status: 'REGISTERED', registryReference: registry.reference.trim(), receiptFileId: receipt.id, note: registry.note.trim() || undefined }), 'ثبت در اداره ثبت ثبت شد')}>ثبت‌شده</Button>
          </div>
        </div>
      )}
      {row.registryReference && <Notice tone="success">مرجع ثبت: {row.registryReference}{row.registryNote ? ` — ${row.registryNote}` : ''}</Notice>}
      {row.status === 'REGISTRY_REJECTED' && row.registryNote && <Notice tone="danger">{row.registryNote}</Notice>}
    </div>
  );
};

/** Minutes versions, the chair's publication of results, and the manager's correction path. */
export const MinutesSection = ({ data }) => {
  const { api, portal } = useAssemblyApi();
  const { run, pending } = useAssemblyAction();
  const [publishOpen, setPublishOpen] = useState(false);
  const { assembly, me } = data;
  const { data: rows = [], isLoading } = useQuery({
    queryKey: assemblyKeys.minutes(assembly.id, portal),
    queryFn: () => api.minutes(assembly.id).then((res) => res.data),
  });
  const after = ['ENDED', 'PUBLISHED'].includes(assembly.status) || assembly.status === 'NO_QUORUM';
  const managerOnly = me.manager && !me.superAdmin;
  const canDraft = me.boardRoles.includes('SECRETARY') || managerOnly;
  const ready = rows.some((row) => ['BOARD_CONFIRMED', 'SIGNED', 'REGISTERED'].includes(row.status));
  const chair = me.boardRoles.includes('CHAIR');

  return (
    <Section title="صورتجلسه" icon={<FileSignature className="h-5 w-5 text-[var(--color-brand)]" />}
      actions={canDraft && after && (
        <Button size="sm" variant="secondary" isDisabled={pending} onPress={() => run(() => api.generateMinutes(assembly.id), assembly.status === 'PUBLISHED' ? 'نسخه اصلاحی ایجاد شد' : 'پیش‌نویس صورتجلسه تهیه شد')}>
          <FilePlus2 className="h-4 w-4" /> {rows.length ? (assembly.status === 'PUBLISHED' ? 'نسخه اصلاحی' : 'نسخه جدید از سوابق') : 'تهیه پیش‌نویس'}
        </Button>
      )}>
      {!after && <Notice>صورتجلسه پس از ختم جلسه از روی سوابق ثبت‌شده تهیه می‌شود.</Notice>}
      {assembly.status === 'PUBLISHED' && managerOnly && <Notice>پس از ابلاغ، دسترسی هیئت‌رئیسه بسته است؛ اصلاح با نسخه جدید و بارگذاری PDF امضاشده توسط مدیر شرکت انجام می‌شود و نسخه قبلی حفظ می‌شود.</Notice>}
      {isLoading ? <Spinner size="sm" /> : rows.map((row) => <MinutesRow key={row.id} row={row} data={data} />)}
      {chair && assembly.status === 'ENDED' && (
        <div className="flex flex-col gap-2">
          {!ready && <Notice tone="warning">ابلاغ پس از تأیید صورتجلسه توسط همه اعضای هیئت‌رئیسه ممکن است.</Notice>}
          <div className="flex justify-end">
            <Button variant="primary" isDisabled={pending || !ready} onPress={() => setPublishOpen(true)}><Megaphone className="h-4 w-4" /> اعلام و ابلاغ نتایج به اعضا</Button>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={publishOpen}
        onClose={() => setPublishOpen(false)}
        onConfirm={() => run(() => api.publish(assembly.id), 'نتایج به همه اعضا ابلاغ شد', () => setPublishOpen(false))}
        title="ابلاغ نتایج"
        description="پس از ابلاغ، نتایج و مصوبات برای همه اعضا (حاضر و غایب) نمایش داده می‌شود و دسترسی‌های موقت جلسه بسته می‌شود. ادامه می‌دهید؟"
        confirmLabel="ابلاغ"
        loading={pending}
      />
    </Section>
  );
};

export default MinutesSection;
