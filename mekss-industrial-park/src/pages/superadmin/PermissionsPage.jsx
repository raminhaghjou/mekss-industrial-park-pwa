import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, AlertContent, AlertDescription, Card, CardContent, Spinner } from '@heroui/react';
import { permissionsApi } from '../../services/api/organization.api';
import { userApi } from '../../services/api/user.api';
import { useNotification } from '../../providers/NotificationProvider';
import { getErrorMessage } from '../../utils/apiError';
import { roleLabels } from '../../constants/persianLabels';
import { PermissionSheet } from '../../components/permissions/PermissionSheet';
import { inputClass } from '../../components/organization/fields';

const RoleTab = () => {
  const queryClient = useQueryClient();
  const { showNotification } = useNotification();
  const [role, setRole] = useState('PARK_MANAGER');
  const matrix = useQuery({ queryKey: ['permissions', 'roles'], queryFn: () => permissionsApi.roles().then((res) => res.data) });
  const update = useMutation({
    mutationFn: (/** @type {any} */ change) => permissionsApi.setRole(role, [change]),
    onSuccess: (res) => {
      queryClient.setQueryData(['permissions', 'roles'], res.data);
      queryClient.invalidateQueries({ queryKey: ['me', 'permissions'] });
      showNotification('دسترسی نقش ذخیره شد', 'success');
    },
    onError: (error) => showNotification(getErrorMessage(error, 'ذخیره دسترسی ناموفق بود'), 'error'),
  });

  if (matrix.isLoading) return <div className="flex justify-center p-10"><Spinner size="lg" /></div>;
  if (matrix.isError) return <Alert status="danger"><AlertContent><AlertDescription>{getErrorMessage(matrix.error, 'دریافت دسترسی‌ها ناموفق بود.')}</AlertDescription></AlertContent></Alert>;

  const rows = matrix.data.permissions.filter((item) => item.roles[role]);
  const groups = [...new Set(rows.map((item) => item.group))];

  return (
    <div className="flex flex-col gap-3">
      <label className="flex max-w-sm flex-col gap-1 text-xs">نقش
        <select className={inputClass} value={role} onChange={(e) => setRole(e.target.value)}>
          {matrix.data.roles.map((value) => <option key={value} value={value}>{roleLabels[value] || value}</option>)}
        </select>
      </label>
      <div className="grid gap-3 lg:grid-cols-2">
        {groups.map((group) => (
          <Card key={group} className="rounded-2xl border border-default-200 dark:border-white/10">
            <CardContent className="flex flex-col gap-1 p-4">
              <h2 className="font-bold">{group}</h2>
              {rows.filter((item) => item.group === group).map((item) => (
                <label key={item.key} className="flex cursor-pointer items-center justify-between gap-3 py-2 text-sm">
                  <span>
                    {item.label}
                    {!item.roles[role].isDefault && <span className="ms-2 text-xs text-warning-600">تغییر داده شده</span>}
                  </span>
                  <input
                    type="checkbox"
                    className="h-5 w-5"
                    checked={item.roles[role].allowed}
                    disabled={update.isPending}
                    onChange={(e) => update.mutate({ permission: item.key, allowed: e.target.checked })}
                  />
                </label>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>
      {!rows.length && <p className="text-sm text-foreground-500">برای این نقش دسترسی قابل تنظیمی وجود ندارد.</p>}
    </div>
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
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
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
          {selected ? (
            <>
              <h2 className="mb-2 font-bold">دسترسی‌های {selected.name}</h2>
              <PermissionSheet
                queryKey={['permissions', 'user', selected.id]}
                load={() => permissionsApi.user(selected.id)}
                save={(changes) => permissionsApi.setUser(selected.id, changes)}
              />
            </>
          ) : <p className="text-sm text-foreground-500">یک کاربر را از فهرست انتخاب کنید.</p>}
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
        <p className="mt-1 text-sm text-foreground-500">دسترسی هر نقش را تعیین کنید؛ تنظیم اختصاصی هر کاربر بر تنظیم نقش مقدم است. ادمین کل همیشه همه دسترسی‌ها را دارد.</p>
      </div>
      <div className="inline-flex gap-1 self-start rounded-xl bg-default-100 p-1">
        {[['roles', 'بر اساس نقش'], ['users', 'برای هر کاربر']].map(([id, label]) => (
          <button key={id} type="button" onClick={() => setTab(id)} className={`rounded-lg px-4 py-2 text-sm font-medium ${tab === id ? 'bg-content1 text-[var(--color-brand)] shadow-sm' : 'text-foreground-600'}`}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'roles' ? <RoleTab /> : <UserTab />}
    </div>
  );
};

export default PermissionsPage;
