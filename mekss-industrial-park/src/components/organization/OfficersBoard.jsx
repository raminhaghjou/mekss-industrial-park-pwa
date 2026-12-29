import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button, Card, CardContent, Chip, Spinner } from '@heroui/react';
import { Edit2, Plus, UserMinus } from 'lucide-react';
import { DIRECTOR_POSITIONS, END_REASONS, INSPECTOR_POSITIONS, officerPositionLabels } from '../../constants/organization';
import { useNotification } from '../../providers/NotificationProvider';
import { getErrorMessage } from '../../utils/apiError';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { ImpactList } from '../common/ImpactList';
import JalaliDatePicker from '../common/JalaliDatePicker';
import { inputClass, toFaDate } from './fields';

const emptyOfficer = (position) => ({ fullName: '', nationalId: '', mobile: '', position, termStart: '', termEnd: '', username: '', password: '' });

/** Seats that must be given their own sign-in. */
const NEEDS_ACCOUNT = ['CEO', 'CHAIRMAN', 'INSPECTOR_MAIN', 'INSPECTOR_ALTERNATE'];

const addYears = (date, years) => {
  const next = new Date(date);
  next.setUTCFullYear(next.getUTCFullYear() + years);
  return next.toISOString().slice(0, 10);
};

/** What closing a seat changes, said before it is done. */
const endingImpact = (officer, officers, company) => {
  const items = [{ effect: 'REMOVE', label: 'سمت فعال', detail: `«${officer.fullName}» دیگر ${officerPositionLabels[officer.position]} نیست.` }];
  const others = officers.filter((item) => item.id !== officer.id && item.nationalId === officer.nationalId);
  if (officer.hasAccount) {
    items.push(others.length
      ? { effect: 'KEEP', label: 'حساب ورود', detail: `برای سمت ${others.map((item) => officerPositionLabels[item.position]).join('، ')} فعال می‌ماند و اختیارات این سمت از آن برداشته می‌شود.` }
      : { effect: 'REMOVE', label: 'حساب ورود', detail: `ورود با نام کاربری «${officer.username || '—'}» بسته می‌شود.` });
  }
  if (officer.position === 'CEO' && company) items.push({ effect: 'REMOVE', label: 'مشخصات شهرک', detail: 'نام و همراه مدیرعامل شهرک تا ثبت مدیرعامل جدید خالی می‌ماند.' });
  if (NEEDS_ACCOUNT.includes(officer.position)) items.push({ effect: 'REMOVE', label: 'مکاتبات', detail: 'نامهٔ جدید به نام او ارسال نمی‌شود.' });
  items.push({ effect: 'KEEP', label: 'سوابق', detail: 'نام، دوره و دلیل پایان سمت در «سوابق» برای همیشه می‌ماند.' });
  return items;
};

const groups = [
  { key: 'directors', title: 'مدیران و هیئت مدیره', addLabel: 'افزودن مدیر', positions: DIRECTOR_POSITIONS, first: 'CEO' },
  { key: 'inspectors', title: 'بازرسان (حسابرسان)', addLabel: 'افزودن بازرس', positions: INSPECTOR_POSITIONS, first: 'INSPECTOR_MAIN' },
];

/**
 * Board members and inspectors of a service company or the guild. A seat is never deleted:
 * it is ended, and stays in the history. Each seat signs in with its own account.
 */
export const OfficersBoard = ({
  officers = [], limits, canManage, canSetAccounts = canManage, company = false, termYears = { directors: 3, inspectors: 3 },
  onSave, onEnd, onChanged,
}) => {
  const { showNotification } = useNotification();
  const [editor, setEditor] = useState(null);
  const [ending, setEnding] = useState(null);
  const [endReason, setEndReason] = useState('TERM_ENDED');

  const save = useMutation({
    mutationFn: (/** @type {any} */ { id, ...data }) => onSave(data, id),
    onSuccess: () => { showNotification('اطلاعات ذخیره شد', 'success'); setEditor(null); onChanged(); },
    onError: (error) => showNotification(getErrorMessage(error, 'ذخیره ناموفق بود'), 'error'),
  });
  const end = useMutation({
    mutationFn: (/** @type {{id: string, reason: string, note: string}} */ { id, ...data }) => onEnd(id, data),
    onSuccess: () => { showNotification('سمت پایان یافت و در سوابق ثبت شد', 'success'); setEnding(null); onChanged(); },
    onError: (error) => showNotification(getErrorMessage(error, 'ثبت پایان سمت ناموفق بود'), 'error'),
  });

  const set = (key) => (event) => setEditor((current) => ({ ...current, [key]: event.target.value }));
  const submit = (event) => {
    event.preventDefault();
    if (!editor.termStart || !editor.termEnd) {
      showNotification('تاریخ شروع و پایان مأموریت را انتخاب کنید', 'error');
      return;
    }
    const { id, fullName, nationalId, mobile, position, termStart, termEnd, username, password, savedUsername } = editor;
    save.mutate({
      id, fullName, nationalId, mobile, position, termStart: termStart.slice(0, 10), termEnd: termEnd.slice(0, 10),
      ...(username && username !== savedUsername ? { username } : {}),
      ...(password ? { password } : {}),
    });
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
                    <select className={inputClass} disabled={Boolean(editor.id)} value={editor.position} onChange={set('position')}>
                      {Object.entries(group.positions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </label>
                  <div className="flex flex-col gap-1 text-xs">تاریخ شروع مأموریت
                    <JalaliDatePicker compact value={editor.termStart} onChange={(value) => setEditor((current) => ({ ...current, termStart: value, termEnd: current.termEnd || (value ? addYears(value, termYears[group.key]) : '') }))} />
                  </div>
                  <div className="flex flex-col gap-1 text-xs">تاریخ پایان مأموریت
                    <JalaliDatePicker compact value={editor.termEnd} onChange={(value) => setEditor((current) => ({ ...current, termEnd: value }))} />
                  </div>
                  {canSetAccounts && (
                    <fieldset className="grid gap-3 rounded-xl border border-dashed border-default-300 p-3 sm:col-span-2 sm:grid-cols-2 lg:col-span-3">
                      <legend className="px-1 text-xs font-bold">حساب ورود اختصاصی این سمت</legend>
                      <label className="flex flex-col gap-1 text-xs">نام کاربری (انگلیسی)
                        <input className={inputClass} dir="ltr" autoComplete="off" value={editor.username} onChange={set('username')} />
                      </label>
                      <label className="flex flex-col gap-1 text-xs">{editor.hasAccount ? 'رمز عبور جدید (اختیاری)' : 'رمز عبور'}
                        <input className={inputClass} dir="ltr" type="password" autoComplete="new-password" minLength={10} value={editor.password} onChange={set('password')} />
                      </label>
                      <p className="text-xs text-foreground-500 sm:col-span-2">
                        این حساب از حساب شخصی یا واحد صنعتی فرد جداست. {NEEDS_ACCOUNT.includes(editor.position) ? 'برای این سمت الزامی است' : 'برای این سمت اختیاری است'}
                        {' '}(اگر همین فرد سمت دیگری با حساب دارد، خالی بگذارید).{company ? '' : ' اگر از قبل حساب انجمن دارد، همان نام کاربری را با همان شمارهٔ همراه بنویسید.'} رمز حداقل ۱۰ کاراکتر شامل حرف انگلیسی و عدد است و در اولین ورود باید عوض شود.
                      </p>
                    </fieldset>
                  )}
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
                          {officer.expired && <Chip size="sm" variant="soft" color="warning">دوره تمام شده؛ تا تعیین جانشین ادامه دارد</Chip>}
                        </p>
                        <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-foreground-500">
                          <span>کد ملی: {officer.nationalId}</span>
                          <span>همراه: <bdi dir="ltr">{officer.mobile}</bdi></span>
                          <span>از {toFaDate(officer.termStart)} تا {toFaDate(officer.termEnd)}</span>
                          {officer.username && <span>نام کاربری: <bdi dir="ltr">{officer.username}</bdi></span>}
                        </p>
                      </div>
                      {canManage && (
                        <div className="flex gap-1">
                          <Button isIconOnly size="sm" variant="ghost" aria-label={`ویرایش ${officer.fullName}`} onPress={() => setEditor({ ...officer, termStart: officer.termStart.slice(0, 10), termEnd: officer.termEnd.slice(0, 10), username: officer.username || '', savedUsername: officer.username || '', password: '' })}>
                            <Edit2 className="h-4 w-4" />
                          </Button>
                          <Button isIconOnly size="sm" variant="danger-soft" aria-label={`پایان سمت ${officer.fullName}`} onPress={() => { setEndReason(officer.expired ? 'TERM_ENDED' : 'RESIGNED'); setEnding(officer); }}>
                            <UserMinus className="h-4 w-4" />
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
        open={Boolean(ending)}
        title={ending ? `پایان سمت «${ending.fullName}»` : ''}
        confirmLabel="ثبت پایان سمت"
        confirmColor="danger"
        showReason
        reasonLabel="توضیح"
        loading={end.isPending}
        onConfirm={(note) => end.mutate({ id: ending.id, reason: endReason, note })}
        onClose={() => setEnding(null)}
      >
        {ending && (
          <>
            <label className="flex flex-col gap-1 text-xs">دلیل پایان
              <select className={inputClass} value={endReason} onChange={(e) => setEndReason(e.target.value)}>
                {Object.entries(END_REASONS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <ImpactList items={endingImpact(ending, officers, company)} />
          </>
        )}
      </ConfirmDialog>
    </div>
  );
};

export default OfficersBoard;
