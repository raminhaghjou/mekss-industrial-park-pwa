import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, AlertContent, AlertDescription, Button, Card, CardContent, Spinner } from '@heroui/react';
import { Lock, Plus, Trash2 } from 'lucide-react';
import { permissionsApi } from '../../services/api/organization.api';
import { userApi } from '../../services/api/user.api';
import { useNotification } from '../../providers/NotificationProvider';
import { getErrorMessage } from '../../utils/apiError';
import { roleLabels } from '../../constants/persianLabels';
import { PermissionSheet } from '../../components/permissions/PermissionSheet';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { inputClass } from '../../components/organization/fields';

const MATRIX_KEY = ['permissions', 'roles'];
const STANDARD_ACTIONS = [['view', 'نمایش'], ['create', 'ثبت'], ['update', 'ویرایش'], ['delete', 'حذف']];

/** The system roles in the order of the hierarchy, with what each one works on. */
const SYSTEM_ROLES = {
  GUILD_PRESIDENT: { name: 'مدیرعامل انجمن صنفی', scope: 'همه‌ی شهرک‌ها', level: 1 },
  GUILD: { name: 'اعضای انجمن صنفی', scope: 'همه‌ی شهرک‌ها', level: 1 },
  PARK_MANAGER: { name: 'مدیرعامل شهرک', scope: 'شهرک خودش', level: 2 },
  COMPANY_OFFICER: { name: 'مسئولان شرکت خدماتی', scope: 'شهرک خودش', level: 2 },
  FACTORY_OWNER: { name: 'مدیرعامل واحد صنعتی', scope: 'واحدهای خودش', level: 3 },
  EMPLOYEE: { name: 'کارمند', scope: 'محل کار خودش', level: 4 },
  SECURITY_GUARD: { name: 'نگهبان', scope: 'شهرک خودش', level: 4 },
  GOVERNMENT_OFFICIAL: { name: 'ناظر دولتی', scope: 'نظارت', level: 4 },
};

/** Levels a new role can be created at: what decides which data its holders see. */
const BASE_LEVELS = [
  ['GUILD', 'انجمن صنفی — داده‌های همه‌ی شهرک‌ها'],
  ['COMPANY_OFFICER', 'شرکت خدماتی — داده‌های یک شهرک'],
  ['EMPLOYEE', 'کارمند — داده‌های محل کار خودش'],
];

const roleName = (role) => (role.kind === 'custom' ? role.name : SYSTEM_ROLES[role.id]?.name || role.id);

const segment = (active) => `rounded-lg px-4 py-2 text-sm font-medium ${active ? 'bg-content1 text-[var(--color-brand)] shadow-sm' : 'text-foreground-600'}`;

const Cell = ({ action, label, module, grant, disabled, onToggle }) => {
  if (!grant) {
    return action ? <span className="hidden text-center text-foreground-400 lg:block" title="برای این نقش قابل تعریف نیست">—</span> : null;
  }
  return (
    <button
      type="button"
      aria-pressed={grant.allowed}
      aria-label={`${label}: ${module}`}
      disabled={disabled}
      onClick={() => onToggle(!grant.allowed)}
      className={`flex min-h-9 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-brand)] disabled:opacity-60 ${
        grant.allowed
          ? 'border-[var(--color-brand)] bg-[var(--color-brand-soft)] text-[var(--color-brand)]'
          : 'border-default-200 text-foreground-500 hover:border-default-400 dark:border-white/10'
      }`}
    >
      <span aria-hidden="true">{grant.allowed ? '✓' : '✕'}</span>
      {label}
    </button>
  );
};

const Matrix = ({ modules, role, busy, onChange }) => {
  const groups = [...new Set(modules.map((item) => item.group))];
  const change = (keys, allowed) => onChange(keys.filter((key) => role.grants[key]).map((permission) => ({ permission, allowed })));
  const allKeys = Object.keys(role.grants);
  const viewKeys = allKeys.filter((key) => key.endsWith('.view'));
  const columns = 'lg:grid lg:grid-cols-[minmax(0,1.4fr)_repeat(4,minmax(4.5rem,0.7fr))_minmax(0,1.4fr)] lg:items-center';

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="tertiary" isDisabled={busy} onPress={() => change(allKeys, true)}>دسترسی کامل</Button>
        <Button size="sm" variant="tertiary" isDisabled={busy} onPress={() => onChange(allKeys.map((permission) => ({ permission, allowed: viewKeys.includes(permission) })))}>فقط نمایش</Button>
        <Button size="sm" variant="tertiary" isDisabled={busy} onPress={() => change(allKeys, false)}>بستن همه</Button>
        {role.kind === 'system' && (
          <Button size="sm" variant="ghost" isDisabled={busy} onPress={() => change(allKeys, null)}>برگشت به پیش‌فرض</Button>
        )}
      </div>

      {groups.map((group) => {
        const rows = modules.filter((item) => item.group === group && item.actions.some((action) => role.grants[action.key]));
        if (!rows.length) return null;
        return (
          <section key={group} className="rounded-2xl border border-default-200 dark:border-white/10">
            <div className={`rounded-t-2xl bg-default-100/70 px-3 py-2 text-sm font-bold ${columns} gap-2`}>
              <h3>{group}</h3>
              {STANDARD_ACTIONS.map(([id, label]) => <span key={id} className="hidden text-center text-xs text-foreground-500 lg:block">{label}</span>)}
              <span className="hidden text-xs text-foreground-500 lg:block">سایر عملیات</span>
            </div>
            <ul className="divide-y divide-default-100 dark:divide-white/5">
              {rows.map((module) => {
                const keys = module.actions.map((action) => action.key).filter((key) => role.grants[key]);
                const everything = keys.every((key) => role.grants[key].allowed);
                const cell = (definition, column) => (
                  <Cell
                    key={definition?.key || column}
                    action={column}
                    label={definition?.label}
                    module={module.label}
                    grant={definition ? role.grants[definition.key] : undefined}
                    disabled={busy}
                    onToggle={(allowed) => change([definition.key], allowed)}
                  />
                );
                return (
                  <li key={module.key} className={`flex flex-wrap items-center gap-2 px-3 py-2.5 ${columns}`}>
                    <div className="flex w-full items-center justify-between gap-2 text-sm font-medium lg:w-auto lg:justify-start">
                      <span>{module.label}</span>
                      <button type="button" disabled={busy} onClick={() => change(keys, !everything)} className="shrink-0 text-xs text-foreground-500 underline-offset-4 hover:underline">
                        {everything ? 'هیچ' : 'همه'}
                      </button>
                    </div>
                    {STANDARD_ACTIONS.map(([id]) => cell(module.actions.find((action) => action.action === id), id))}
                    <div className="flex flex-wrap gap-1.5">
                      {module.actions.filter((action) => !STANDARD_ACTIONS.some(([id]) => id === action.action) && role.grants[action.key]).map((action) => cell(action, ''))}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
};

const emptyRole = { name: '', description: '', baseRole: 'GUILD', copyFrom: '' };

const RolesTab = () => {
  const queryClient = useQueryClient();
  const { showNotification } = useNotification();
  const [selected, setSelected] = useState('GUILD_PRESIDENT');
  const [draft, setDraft] = useState(null);
  const [removing, setRemoving] = useState(null);
  const matrix = useQuery({ queryKey: MATRIX_KEY, queryFn: () => permissionsApi.roles().then((res) => res.data) });

  const apply = (data) => {
    queryClient.setQueryData(MATRIX_KEY, data);
    queryClient.invalidateQueries({ queryKey: ['me', 'permissions'] });
  };
  const onError = (fallback) => (error) => showNotification(getErrorMessage(error, fallback), 'error');
  const update = useMutation({
    mutationFn: (/** @type {{ role: any, changes: any[] }} */ { role, changes }) => (role.kind === 'custom'
      ? permissionsApi.setCustomRole(role.id, changes)
      : permissionsApi.setRole(role.id, changes)),
    onSuccess: (res) => { apply(res.data); showNotification('دسترسی ذخیره شد', 'success'); },
    onError: onError('ذخیره دسترسی ناموفق بود'),
  });
  const create = useMutation({
    mutationFn: (/** @type {any} */ data) => permissionsApi.createRole(data),
    onSuccess: (/** @type {any} */ res) => {
      const { id, ...data } = res.data;
      apply(data);
      setSelected(id);
      setDraft(null);
      showNotification('نقش جدید ساخته شد. دسترسی‌هایش را تعیین کنید.', 'success');
    },
    onError: onError('ساخت نقش ناموفق بود'),
  });
  const remove = useMutation({
    mutationFn: (/** @type {string} */ id) => permissionsApi.deleteRole(id),
    onSuccess: (res) => { apply(res.data); setRemoving(null); setSelected('GUILD_PRESIDENT'); showNotification('نقش حذف شد', 'success'); },
    onError: onError('حذف نقش ناموفق بود'),
  });

  if (matrix.isLoading) return <div className="flex justify-center p-10"><Spinner size="lg" /></div>;
  if (matrix.isError) return <Alert status="danger"><AlertContent><AlertDescription>{getErrorMessage(matrix.error, 'دریافت دسترسی‌ها ناموفق بود.')}</AlertDescription></AlertContent></Alert>;

  const { roles, modules } = matrix.data;
  const role = roles.find((item) => item.id === selected) || roles[0];
  const system = roles.filter((item) => item.kind === 'system');
  const custom = roles.filter((item) => item.kind === 'custom');
  const item = (entry, note) => (
    <li key={entry.id}>
      <button
        type="button"
        aria-current={role.id === entry.id ? 'true' : undefined}
        onClick={() => setSelected(entry.id)}
        className={`flex w-full flex-col rounded-xl px-3 py-2 text-start ${role.id === entry.id ? 'bg-[var(--color-brand-soft)] text-[var(--color-brand)]' : 'hover:bg-default-100'}`}
        style={{ paddingInlineStart: `${0.75 + ((SYSTEM_ROLES[entry.id]?.level || 1) - 1) * 0.75}rem` }}
      >
        <span className="text-sm font-semibold">{roleName(entry)}</span>
        <span className="text-xs text-foreground-500">{note}</span>
      </button>
    </li>
  );

  return (
    <div className="grid items-start gap-4 md:grid-cols-[14rem_minmax(0,1fr)]">
      <Card className="rounded-2xl border border-default-200 md:sticky md:top-20 md:max-h-[calc(100vh-6rem)] md:overflow-y-auto dark:border-white/10">
        <CardContent className="flex flex-col gap-2 p-3">
          <ul className="grid grid-cols-2 gap-0.5 md:grid-cols-1">
            <li className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm">
              <Lock className="h-4 w-4 text-foreground-400" aria-hidden="true" />
              <span><b>مدیر کل سامانه</b><br /><span className="text-xs text-foreground-500">همیشه همه‌ی دسترسی‌ها</span></span>
            </li>
            {system.map((entry) => item(entry, SYSTEM_ROLES[entry.id]?.scope))}
          </ul>
          <h2 className="mt-2 border-t border-default-200 px-3 pt-3 text-sm font-bold dark:border-white/10">نقش‌های ساخته‌شده</h2>
          <ul className="flex flex-col gap-0.5">{custom.map((entry) => item(entry, `${entry.userCount.toLocaleString('fa-IR')} کاربر`))}</ul>
          <Button variant="tertiary" className="gap-1 rounded-xl" onPress={() => setDraft({ ...emptyRole })}>
            <Plus className="h-4 w-4" />
            نقش جدید
          </Button>
        </CardContent>
      </Card>

      <div className="flex min-w-0 flex-col gap-3">
        {draft && (
          <form
            className="grid gap-3 rounded-2xl border border-[var(--color-brand)] p-4 sm:grid-cols-2"
            onSubmit={(event) => { event.preventDefault(); create.mutate({ ...draft, copyFrom: draft.copyFrom || undefined }); }}
          >
            <label className="flex flex-col gap-1 text-xs">نام نقش
              <input className={inputClass} required minLength={2} maxLength={60} placeholder="مثلاً کارشناس مالی انجمن" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            </label>
            <label className="flex flex-col gap-1 text-xs">سطح نقش
              <select className={inputClass} value={draft.baseRole} onChange={(e) => setDraft({ ...draft, baseRole: e.target.value })}>
                {BASE_LEVELS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs">توضیح (اختیاری)
              <input className={inputClass} maxLength={300} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
            </label>
            <label className="flex flex-col gap-1 text-xs">شروع با دسترسی‌های
              <select className={inputClass} value={draft.copyFrom} onChange={(e) => setDraft({ ...draft, copyFrom: e.target.value })}>
                <option value="">هیچ دسترسی (خالی)</option>
                {roles.map((entry) => <option key={entry.id} value={entry.id}>{roleName(entry)}</option>)}
              </select>
            </label>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <Button type="button" variant="tertiary" onPress={() => setDraft(null)}>انصراف</Button>
              <Button type="submit" variant="primary" isDisabled={create.isPending}>ساخت نقش</Button>
            </div>
          </form>
        )}

        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold">{roleName(role)}</h2>
            <p className="text-sm text-foreground-500">
              {role.kind === 'custom'
                ? `${role.description ? `${role.description} — ` : ''}فقط مواردی که روشن باشند مجازند. این نقش را در برگه‌ی «کاربران» به افراد بدهید.`
                : `محدوده‌ی داده: ${SYSTEM_ROLES[role.id]?.scope}. تغییرها همان لحظه اعمال می‌شوند.`}
            </p>
          </div>
          {role.kind === 'custom' && (
            <Button size="sm" variant="danger-soft" className="gap-1" onPress={() => setRemoving(role)}>
              <Trash2 className="h-4 w-4" />
              حذف نقش
            </Button>
          )}
        </div>
        <Matrix modules={modules} role={role} busy={update.isPending} onChange={(changes) => update.mutate({ role, changes })} />
      </div>

      <ConfirmDialog
        open={Boolean(removing)}
        title="حذف نقش"
        description={removing ? `نقش «${removing.name}» حذف شود؟ ${removing.userCount.toLocaleString('fa-IR')} کاربر دارنده‌ی آن به دسترسی‌های نقش اصلی خود برمی‌گردند.` : ''}
        confirmLabel="حذف"
        confirmColor="danger"
        loading={remove.isPending}
        onConfirm={() => remove.mutate(removing.id)}
        onClose={() => setRemoving(null)}
      />
    </div>
  );
};

const UserDetail = ({ user }) => {
  const queryClient = useQueryClient();
  const { showNotification } = useNotification();
  const queryKey = ['permissions', 'user', user.id];
  const sheet = useQuery({ queryKey, queryFn: () => permissionsApi.user(user.id).then((res) => res.data) });
  const assign = useMutation({
    mutationFn: (/** @type {string|null} */ accessRoleId) => permissionsApi.assignRole(user.id, accessRoleId),
    onSuccess: (/** @type {any} */ res) => {
      queryClient.setQueryData(queryKey, res.data);
      queryClient.invalidateQueries({ queryKey: MATRIX_KEY });
      showNotification('نقش کاربر ذخیره شد', 'success');
    },
    onError: (error) => showNotification(getErrorMessage(error, 'تغییر نقش ناموفق بود'), 'error'),
  });
  const options = sheet.data?.customRoles || [];

  return (
    <>
      <h2 className="mb-2 font-bold">دسترسی‌های {user.name}</h2>
      <label className="mb-3 flex flex-col gap-1 text-xs">نقش ساخته‌شده
        <select
          className={inputClass}
          disabled={!options.length || assign.isPending}
          value={sheet.data?.user.accessRoleId || ''}
          onChange={(e) => assign.mutate(e.target.value || null)}
        >
          <option value="">ندارد — طبق {roleLabels[user.role] || user.role}</option>
          {options.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
        </select>
        {!sheet.isLoading && !options.length && <span className="text-foreground-500">برای سطح این کاربر هنوز نقشی ساخته نشده است.</span>}
      </label>
      <p className="mb-1 text-xs text-foreground-500">استثنا برای همین فرد (بر نقش او مقدم است):</p>
      <PermissionSheet queryKey={queryKey} load={() => permissionsApi.user(user.id)} save={(changes) => permissionsApi.setUser(user.id, changes)} />
    </>
  );
};

const UserTab = () => {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const users = useQuery({
    queryKey: ['users', 'managed', 'permissions', search],
    queryFn: () => userApi.getUsers({ search: search || undefined }).then((res) => res.data),
  });
  const rows = (users.data?.items || []).filter((user) => user.role !== 'SUPER_ADMIN');

  return (
    <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
      <Card className="rounded-2xl border border-default-200 dark:border-white/10">
        <CardContent className="flex flex-col gap-2 p-4">
          <input className={inputClass} aria-label="جستجوی کاربر" placeholder="نام یا شماره تلفن..." value={search} onChange={(e) => setSearch(e.target.value)} />
          {users.isLoading && <Spinner />}
          <ul className="max-h-[28rem] overflow-y-auto">
            {rows.map((user) => (
              <li key={user.id}>
                <button
                  type="button"
                  onClick={() => setSelected(user)}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-start text-sm ${selected?.id === user.id ? 'bg-[var(--color-brand-soft)]' : 'hover:bg-default-100'}`}
                >
                  <span className="truncate">{user.name}</span>
                  <span className="shrink-0 text-xs text-foreground-500">{roleLabels[user.role] || user.role}</span>
                </button>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
      <Card className="rounded-2xl border border-default-200 dark:border-white/10">
        <CardContent className="p-4">
          {selected ? <UserDetail key={selected.id} user={selected} /> : <p className="text-sm text-foreground-500">یک کاربر را از فهرست انتخاب کنید تا نقش و استثناهای او را ببینید.</p>}
        </CardContent>
      </Card>
    </div>
  );
};

const PermissionsPage = () => {
  const [tab, setTab] = useState('roles');
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-bold sm:text-2xl">سطح دسترسی</h1>
        <p className="mt-1 text-sm text-foreground-500">برای هر نقش تعیین کنید در هر بخش چه چیزی را ببیند، ثبت، ویرایش یا حذف کند. ترتیب نقش‌ها همان سلسله‌مراتب سامانه است: انجمن، سپس شهرک، سپس واحد.</p>
      </div>
      <div className="inline-flex gap-1 self-start rounded-xl bg-default-100 p-1">
        {[['roles', 'نقش‌ها'], ['users', 'کاربران']].map(([id, label]) => (
          <button key={id} type="button" onClick={() => setTab(id)} className={segment(tab === id)}>{label}</button>
        ))}
      </div>
      {tab === 'roles' ? <RolesTab /> : <UserTab />}
    </div>
  );
};

export default PermissionsPage;
