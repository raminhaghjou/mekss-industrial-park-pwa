import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button, Card, CardContent, Chip, Spinner } from '@heroui/react';
import { Edit2, Plus, Trash2 } from 'lucide-react';
import { DIRECTOR_POSITIONS, INSPECTOR_POSITIONS, officerPositionLabels } from '../../constants/organization';
import { useNotification } from '../../providers/NotificationProvider';
import { getErrorMessage } from '../../utils/apiError';
import { ConfirmDialog } from '../common/ConfirmDialog';
import JalaliDatePicker from '../common/JalaliDatePicker';
import { inputClass, toFaDate } from './fields';

const emptyOfficer = (position) => ({ fullName: '', nationalId: '', mobile: '', position, termStart: '', termEnd: '' });

const groups = [
  { key: 'directors', title: 'مدیران و هیئت مدیره', addLabel: 'افزودن مدیر', positions: DIRECTOR_POSITIONS, first: 'CEO' },
  { key: 'inspectors', title: 'بازرسان (حسابرسان)', addLabel: 'افزودن بازرس', positions: INSPECTOR_POSITIONS, first: 'INSPECTOR_MAIN' },
];

/**
 * Board members and inspectors of a service company or the guild. Both use the same fields;
 * terms are renewed every few years, so every row stays editable.
 */
export const OfficersBoard = ({ officers = [], limits, canManage, onSave, onDelete, onChanged }) => {
  const { showNotification } = useNotification();
  const [editor, setEditor] = useState(null);
  const [removing, setRemoving] = useState(null);

  const save = useMutation({
    mutationFn: (/** @type {any} */ { id, ...data }) => onSave(data, id),
    onSuccess: () => { showNotification('اطلاعات ذخیره شد', 'success'); setEditor(null); onChanged(); },
    onError: (error) => showNotification(getErrorMessage(error, 'ذخیره ناموفق بود'), 'error'),
  });
  const remove = useMutation({
    mutationFn: (/** @type {string} */ id) => onDelete(id),
    onSuccess: () => { showNotification('حذف شد', 'success'); setRemoving(null); onChanged(); },
    onError: (error) => showNotification(getErrorMessage(error, 'حذف ناموفق بود'), 'error'),
  });

  const set = (key) => (event) => setEditor((current) => ({ ...current, [key]: event.target.value }));
  const submit = (event) => {
    event.preventDefault();
    if (!editor.termStart || !editor.termEnd) {
      showNotification('تاریخ شروع و پایان مأموریت را انتخاب کنید', 'error');
      return;
    }
    const { id, fullName, nationalId, mobile, position, termStart, termEnd } = editor;
    save.mutate({ id, fullName, nationalId, mobile, position, termStart: termStart.slice(0, 10), termEnd: termEnd.slice(0, 10) });
  };

  return (
    <div className="flex flex-col gap-4">
      {groups.map((group) => {
        const rows = officers.filter((officer) => officer.position in group.positions);
        const max = limits?.[group.key];
        const editing = editor && editor.position in group.positions;
        return (
          <Card key={group.key} className="rounded-2xl border border-default-200 dark:border-white/10">
            <CardContent className="flex flex-col gap-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-bold">
                  {group.title}
                  {max ? <span className="ms-2 text-xs font-normal text-foreground-500">{rows.length.toLocaleString('fa-IR')} از {max.toLocaleString('fa-IR')}</span> : null}
                </h2>
                {canManage && (
                  <Button size="sm" variant="primary" className="gap-1 rounded-xl" isDisabled={Boolean(max) && rows.length >= max} onPress={() => setEditor(emptyOfficer(group.first))}>
                    <Plus className="h-4 w-4" />
                    {group.addLabel}
                  </Button>
                )}
              </div>

              {editing && (
                <form onSubmit={submit} className="grid gap-3 rounded-xl border border-default-200 p-3 sm:grid-cols-2 lg:grid-cols-3 dark:border-white/10">
                  <label className="flex flex-col gap-1 text-xs">نام و نام خانوادگی
                    <input className={inputClass} required minLength={2} value={editor.fullName} onChange={set('fullName')} />
                  </label>
                  <label className="flex flex-col gap-1 text-xs">کد ملی
                    <input className={inputClass} required dir="ltr" inputMode="numeric" maxLength={10} value={editor.nationalId} onChange={set('nationalId')} />
                  </label>
                  <label className="flex flex-col gap-1 text-xs">تلفن همراه
                    <input className={inputClass} required dir="ltr" inputMode="tel" maxLength={11} placeholder="09xxxxxxxxx" value={editor.mobile} onChange={set('mobile')} />
                  </label>
                  <label className="flex flex-col gap-1 text-xs">سمت
                    <select className={inputClass} value={editor.position} onChange={set('position')}>
                      {Object.entries(group.positions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </label>
                  <div className="flex flex-col gap-1 text-xs">تاریخ شروع مأموریت
                    <JalaliDatePicker compact value={editor.termStart} onChange={(value) => setEditor((current) => ({ ...current, termStart: value }))} />
                  </div>
                  <div className="flex flex-col gap-1 text-xs">تاریخ پایان مأموریت
                    <JalaliDatePicker compact value={editor.termEnd} onChange={(value) => setEditor((current) => ({ ...current, termEnd: value }))} />
                  </div>
                  <div className="flex justify-end gap-2 sm:col-span-2 lg:col-span-3">
                    <Button type="button" variant="tertiary" onPress={() => setEditor(null)}>انصراف</Button>
                    <Button type="submit" variant="primary" isDisabled={save.isPending}>
                      {save.isPending ? <Spinner size="sm" /> : editor.id ? 'ذخیره تغییرات' : 'ثبت'}
                    </Button>
                  </div>
                </form>
              )}

              {rows.length === 0 ? (
                <p className="text-sm text-foreground-500">هنوز موردی ثبت نشده است.</p>
              ) : (
                <ul className="divide-y divide-default-100 dark:divide-white/5">
                  {rows.map((officer) => (
                    <li key={officer.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 font-semibold">
                          {officer.fullName}
                          <Chip size="sm" variant="soft" color="accent">{officerPositionLabels[officer.position]}</Chip>
                          {officer.expired && <Chip size="sm" variant="soft" color="warning">پایان مأموریت</Chip>}
                        </p>
                        <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-foreground-500">
                          <span>کد ملی: {officer.nationalId}</span>
                          <span>همراه: <bdi dir="ltr">{officer.mobile}</bdi></span>
                          <span>از {toFaDate(officer.termStart)} تا {toFaDate(officer.termEnd)}</span>
                        </p>
                      </div>
                      {canManage && (
                        <div className="flex gap-1">
                          <Button isIconOnly size="sm" variant="ghost" aria-label={`ویرایش ${officer.fullName}`} onPress={() => setEditor({ ...officer, termStart: officer.termStart.slice(0, 10), termEnd: officer.termEnd.slice(0, 10) })}>
                            <Edit2 className="h-4 w-4" />
                          </Button>
                          <Button isIconOnly size="sm" variant="danger-soft" aria-label={`حذف ${officer.fullName}`} onPress={() => setRemoving(officer)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        );
      })}
      <ConfirmDialog
        open={Boolean(removing)}
        title="حذف عضو"
        description={removing ? `«${removing.fullName}» (${officerPositionLabels[removing.position]}) حذف شود؟` : ''}
        confirmLabel="حذف"
        confirmColor="danger"
        loading={remove.isPending}
        onConfirm={() => remove.mutate(removing.id)}
        onClose={() => setRemoving(null)}
      />
    </div>
  );
};

export default OfficersBoard;
