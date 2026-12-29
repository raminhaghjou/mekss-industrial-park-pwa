import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, AlertContent, AlertDescription, Button, Card, CardContent, Chip, Spinner } from '@heroui/react';
import { Edit2, KeyRound, Plus, Trash2 } from 'lucide-react';
import { organizationApi } from '../../services/api/organization.api';
import { usePermissions } from '../../hooks/usePermissions';
import { useNotification } from '../../providers/NotificationProvider';
import { getErrorMessage } from '../../utils/apiError';
import { guildPositionLabels, officerPositionLabels } from '../../constants/organization';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { OfficersBoard } from '../../components/organization/OfficersBoard';
import { OrganizationPapers } from '../../components/organization/OrganizationPapers';
import { OrganizationDocuments, OrganizationHistory } from '../../components/organization/OrganizationRecords';
import { PermissionSheet } from '../../components/permissions/PermissionSheet';
import { inputClass } from '../../components/organization/fields';

const loading = <div className="flex justify-center p-10"><Spinner size="lg" /></div>;
const failed = (error, fallback) => (
  <Alert status="danger"><AlertContent><AlertDescription>{getErrorMessage(error, fallback)}</AlertDescription></AlertContent></Alert>
);

const ParksTab = () => {
  const [search, setSearch] = useState('');
  const parks = useQuery({ queryKey: ['organization', 'guild-parks'], queryFn: () => organizationApi.guildParks().then((res) => res.data) });
  if (parks.isLoading) return loading;
  if (parks.isError) return failed(parks.error, 'دریافت فهرست شهرک‌ها ناموفق بود.');
  const term = search.trim();
  const rows = parks.data.filter((park) => !term || [park.name, park.province, park.city].join(' ').includes(term));

  return (
    <div className="flex flex-col gap-3">
      <input className={inputClass} aria-label="جستجوی شهرک" placeholder="جستجوی نام، استان یا شهر..." value={search} onChange={(e) => setSearch(e.target.value)} />
      <div className="grid gap-3 lg:grid-cols-2">
        {rows.map((park) => (
          <Card key={park.id} className="rounded-2xl border border-default-200 dark:border-white/10">
            <CardContent className="flex flex-col gap-1.5 p-4 text-sm">
              <h3 className="font-bold">{park.name}</h3>
              <p className="text-foreground-500">{[park.province, park.city, park.address].filter(Boolean).join('، ')}</p>
              <p>واحدهای صنعتی: {park.factoryCount.toLocaleString('fa-IR')}</p>
              <p>مدیرعامل: {park.ceoName || 'ثبت نشده'}</p>
              {park.phoneNumber && <p>تلفن: <bdi dir="ltr">{park.phoneNumber}</bdi></p>}
              {park.email && <p><bdi dir="ltr">{park.email}</bdi></p>}
              {park.officers.length > 0 && (
                <ul className="mt-1 text-xs text-foreground-500">
                  {park.officers.map((officer) => <li key={`${officer.fullName}-${officer.position}`}>{officerPositionLabels[officer.position]}: {officer.fullName}</li>)}
                </ul>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
      {!rows.length && <p className="text-sm text-foreground-500">شهرکی یافت نشد.</p>}
    </div>
  );
};

const emptyAccount = { name: '', username: '', password: '', mobile: '', guildPosition: 'STAFF' };

const AccountsTab = () => {
  const queryClient = useQueryClient();
  const { showNotification } = useNotification();
  const [editor, setEditor] = useState(null);
  const [permissionsFor, setPermissionsFor] = useState(null);
  const [removing, setRemoving] = useState(null);
  const users = useQuery({ queryKey: ['organization', 'guild-users'], queryFn: () => organizationApi.guildUsers().then((res) => res.data) });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['organization', 'guild-users'] });
  const onError = (fallback) => (error) => showNotification(getErrorMessage(error, fallback), 'error');

  const save = useMutation({
    mutationFn: (/** @type {any} */ { id, ...data }) => (id ? organizationApi.updateGuildUser(id, data) : organizationApi.createGuildUser(data)),
    onSuccess: () => { showNotification('حساب ذخیره شد', 'success'); setEditor(null); refresh(); },
    onError: onError('ذخیره حساب ناموفق بود'),
  });
  const remove = useMutation({
    mutationFn: (/** @type {string} */ id) => organizationApi.deleteGuildUser(id),
    onSuccess: () => { showNotification('حساب حذف شد', 'success'); setRemoving(null); refresh(); },
    onError: onError('حذف حساب ناموفق بود'),
  });

  if (users.isLoading) return loading;
  if (users.isError) return failed(users.error, 'دریافت کاربران انجمن ناموفق بود.');

  const set = (key) => (event) => setEditor((current) => ({ ...current, [key]: event.target.value }));
  const submit = (event) => {
    event.preventDefault();
    const { id, name, username, password, mobile, guildPosition, isActive } = editor;
    save.mutate({
      id, name, username, mobile, guildPosition,
      ...(password ? { password } : {}),
      ...(id ? { isActive } : {}),
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-end">
        <Button variant="primary" className="gap-1 rounded-xl" onPress={() => setEditor({ ...emptyAccount })}>
          <Plus className="h-4 w-4" />
          حساب جدید
        </Button>
      </div>

      {editor && (
        <form onSubmit={submit} className="grid gap-3 rounded-2xl border border-default-200 p-4 sm:grid-cols-2 lg:grid-cols-3 dark:border-white/10">
          <label className="flex flex-col gap-1 text-xs">نام و نام خانوادگی
            <input className={inputClass} required minLength={2} value={editor.name} onChange={set('name')} />
          </label>
          <label className="flex flex-col gap-1 text-xs">نام کاربری (انگلیسی)
            <input className={inputClass} required dir="ltr" autoComplete="off" value={editor.username} onChange={set('username')} />
          </label>
          <label className="flex flex-col gap-1 text-xs">{editor.id ? 'رمز عبور جدید (اختیاری)' : 'رمز عبور'}
            <input className={inputClass} required={!editor.id} dir="ltr" type="password" autoComplete="new-password" minLength={10} value={editor.password} onChange={set('password')} />
            <span className="text-foreground-500">حداقل ۱۰ کاراکتر، شامل حرف انگلیسی و عدد</span>
          </label>
          <label className="flex flex-col gap-1 text-xs">تلفن همراه
            <input className={inputClass} required dir="ltr" inputMode="tel" maxLength={11} value={editor.mobile} onChange={set('mobile')} />
          </label>
          <label className="flex flex-col gap-1 text-xs">سمت
            <select className={inputClass} value={editor.guildPosition} onChange={set('guildPosition')}>
              {Object.entries(guildPositionLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          {editor.id && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={editor.isActive} onChange={(e) => setEditor((c) => ({ ...c, isActive: e.target.checked }))} />
              حساب فعال است
            </label>
          )}
          <div className="flex justify-end gap-2 sm:col-span-2 lg:col-span-3">
            <Button type="button" variant="tertiary" onPress={() => setEditor(null)}>انصراف</Button>
            <Button type="submit" variant="primary" isDisabled={save.isPending}>{save.isPending ? <Spinner size="sm" /> : 'ذخیره'}</Button>
          </div>
        </form>
      )}

      <Card className="rounded-2xl border border-default-200 dark:border-white/10">
        <CardContent className="divide-y divide-default-100 p-4 dark:divide-white/5">
          {users.data.length === 0 && <p className="text-sm text-foreground-500">هنوز حسابی ساخته نشده است.</p>}
          {users.data.map((account) => (
            <div key={account.id} className="py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="flex flex-wrap items-center gap-2 font-semibold">
                    {account.name}
                    <Chip size="sm" variant="soft" color="accent">{guildPositionLabels[account.guildPosition]}</Chip>
                    {!account.isActive && <Chip size="sm" variant="soft">غیرفعال</Chip>}
                  </p>
                  <p className="mt-1 text-xs text-foreground-500">
                    نام کاربری: <bdi dir="ltr">{account.username}</bdi> · همراه: <bdi dir="ltr">{account.contactPhone}</bdi>
                  </p>
                </div>
                <div className="flex gap-1">
                  <Button isIconOnly size="sm" variant="ghost" aria-label={`ویرایش ${account.name}`} onPress={() => setEditor({
                    id: account.id, name: account.name, username: account.username || '', password: '', mobile: account.contactPhone || '', guildPosition: account.guildPosition, isActive: account.isActive,
                  })}>
                    <Edit2 className="h-4 w-4" />
                  </Button>
                  <Button isIconOnly size="sm" variant="ghost" aria-label={`دسترسی‌های ${account.name}`} onPress={() => setPermissionsFor((current) => (current === account.id ? null : account.id))}>
                    <KeyRound className="h-4 w-4" />
                  </Button>
                  <Button isIconOnly size="sm" variant="danger-soft" aria-label={`حذف ${account.name}`} onPress={() => setRemoving(account)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              {permissionsFor === account.id && (
                <div className="mt-2 rounded-xl border border-default-200 px-3 dark:border-white/10">
                  <PermissionSheet
                    queryKey={['organization', 'guild-permissions', account.id]}
                    load={() => organizationApi.guildUserPermissions(account.id)}
                    save={(changes) => organizationApi.setGuildUserPermissions(account.id, changes)}
                  />
                </div>
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(removing)}
        title="حذف حساب انجمن"
        description={removing ? `حساب «${removing.name}» حذف شود؟ نامه‌های ثبت‌شده باقی می‌مانند.` : ''}
        confirmLabel="حذف"
        confirmColor="danger"
        loading={remove.isPending}
        onConfirm={() => remove.mutate(removing.id)}
        onClose={() => setRemoving(null)}
      />
    </div>
  );
};

const BoardTab = () => {
  const queryClient = useQueryClient();
  const { permissions } = usePermissions();
  const guild = useQuery({ queryKey: ['organization', 'guild'], queryFn: () => organizationApi.guild().then((res) => res.data) });
  if (guild.isLoading) return loading;
  if (guild.isError) return failed(guild.error, 'دریافت اطلاعات انجمن ناموفق بود.');
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['organization', 'guild'] });
  const { officers, formerOfficers, documents, history, limits, profile, canManageBoard, isInspector } = guild.data;

  return (
    <div className="flex flex-col gap-4">
      <OfficersBoard
        officers={officers}
        limits={limits}
        canManage={canManageBoard}
        canSetAccounts={canManageBoard && Boolean(permissions?.includes('guild.users.manage'))}
        onSave={(data, id) => organizationApi.saveGuildOfficer(data, id)}
        onEnd={(id, data) => organizationApi.endGuildOfficer(id, data)}
        onChanged={refresh}
      />
      <OrganizationPapers profile={profile} parkId={undefined} canManage={canManageBoard} onSave={(data) => organizationApi.saveGuildProfile(data)} onChanged={refresh} />
      <OrganizationDocuments documents={documents} canManage={canManageBoard} isInspector={isInspector} onAdd={(data) => organizationApi.addGuildDocument(data)} onChanged={refresh} />
      <OrganizationHistory formerOfficers={formerOfficers} history={history} />
    </div>
  );
};

const GuildPage = () => {
  const { permissions, can } = usePermissions();
  const [tab, setTab] = useState('');
  const tabs = [
    { id: 'parks', label: 'شهرک‌ها', show: can('guild.parks.view'), view: <ParksTab /> },
    { id: 'board', label: 'هیئت مدیره و بازرسان', show: true, view: <BoardTab /> },
    // Accounts are hidden until the permission list is known: most guild members may not see them.
    { id: 'accounts', label: 'کاربران و دسترسی‌ها', show: Boolean(permissions?.includes('guild.users.manage')), view: <AccountsTab /> },
  ].filter((item) => item.show);
  const active = tabs.find((item) => item.id === tab) || tabs[0];

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-bold sm:text-2xl">انجمن صنفی اداره‌کنندگان شهرک‌های صنعتی</h1>
        <p className="mt-1 text-sm text-foreground-500">اطلاعات عمومی شهرک‌ها، ارکان انجمن و حساب‌های کاربری آن</p>
      </div>
      <div className="inline-flex flex-wrap gap-1 self-start rounded-xl bg-default-100 p-1">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`rounded-lg px-4 py-2 text-sm font-medium ${active.id === item.id ? 'bg-content1 text-[var(--color-brand)] shadow-sm' : 'text-foreground-600'}`}
          >
            {item.label}
          </button>
        ))}
      </div>
      {active.view}
    </div>
  );
};

export default GuildPage;
