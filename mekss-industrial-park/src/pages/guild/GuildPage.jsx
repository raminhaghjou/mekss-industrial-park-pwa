import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, AlertContent, AlertDescription, Button, Card, CardContent, Chip, Spinner } from '@heroui/react';
import { Check, Edit2, KeyRound, Plus, Trash2 } from 'lucide-react';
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

const AccountsTab = ({ draft, onDraftUsed }) => {
  const { can } = usePermissions();
  const queryClient = useQueryClient();
  const { showNotification } = useNotification();
  const [editor, setEditor] = useState(() => (draft ? { ...emptyAccount, ...draft } : null));
  const [permissionsFor, setPermissionsFor] = useState(null);
  const [removing, setRemoving] = useState(null);
  const users = useQuery({ queryKey: ['organization', 'guild-users'], queryFn: () => organizationApi.guildUsers().then((res) => res.data) });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['organization', 'guild-users'] });
  const onError = (fallback) => (error) => showNotification(getErrorMessage(error, fallback), 'error');

  const save = useMutation({
    mutationFn: (/** @type {any} */ { id, ...data }) => (id ? organizationApi.updateGuildUser(id, data) : organizationApi.createGuildUser(data)),
    onSuccess: () => { showNotification('حساب ذخیره شد', 'success'); setEditor(null); onDraftUsed(); refresh(); },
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
      {can('guildUsers.create') && (
        <div className="flex justify-end">
          <Button variant="primary" className="gap-1 rounded-xl" onPress={() => setEditor({ ...emptyAccount })}>
            <Plus className="h-4 w-4" />
            حساب جدید
          </Button>
        </div>
      )}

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
            <Button type="button" variant="tertiary" onPress={() => { setEditor(null); onDraftUsed(); }}>انصراف</Button>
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
                  {can('guildUsers.update') && (
                    <Button isIconOnly size="sm" variant="ghost" aria-label={`ویرایش ${account.name}`} onPress={() => setEditor({
                      id: account.id, name: account.name, username: account.username || '', password: '', mobile: account.contactPhone || '', guildPosition: account.guildPosition, isActive: account.isActive,
                    })}>
                      <Edit2 className="h-4 w-4" />
                    </Button>
                  )}
                  {can('guildUsers.update') && (
                    <Button isIconOnly size="sm" variant="ghost" aria-label={`دسترسی‌های ${account.name}`} onPress={() => setPermissionsFor((current) => (current === account.id ? null : account.id))}>
                      <KeyRound className="h-4 w-4" />
                    </Button>
                  )}
                  {can('guildUsers.delete') && (
                    <Button isIconOnly size="sm" variant="danger-soft" aria-label={`حذف ${account.name}`} onPress={() => setRemoving(account)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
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
        canSetAccounts={canManageBoard && Boolean(permissions?.includes('guildUsers.create'))}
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

/** One link in the chain of who registers whom, with what has been done and what can be done. */
const Step = ({ number, who, what, state, done, actions = [] }) => (
  <li className="flex flex-col gap-2 rounded-2xl border border-default-200 p-4 dark:border-white/10">
    <div className="flex items-center gap-2">
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${done ? 'bg-[var(--color-brand)] text-white' : 'bg-default-100 text-foreground-600'}`}>
        {done ? <Check className="h-4 w-4" aria-label="انجام شده" /> : number.toLocaleString('fa-IR')}
      </span>
      <h3 className="text-sm font-bold">{who}</h3>
    </div>
    <p className="text-sm text-foreground-600">{what}</p>
    {state && <p className="text-xs font-semibold text-foreground-500">{state}</p>}
    <div className="mt-auto flex flex-wrap gap-2">
      {actions.filter((action) => action.show).map((action) => (
        <Button key={action.label} size="sm" variant={action.primary ? 'primary' : 'tertiary'} className="rounded-xl" onPress={action.onPress}>
          {action.label}
        </Button>
      ))}
    </div>
  </li>
);

const WorkChain = ({ onCreatePresident, onOpenAccounts }) => {
  const navigate = useNavigate();
  const { permissions } = usePermissions();
  const has = (key) => Boolean(permissions?.includes(key));
  const parks = useQuery({ queryKey: ['organization', 'guild-parks'], enabled: has('parks.view'), queryFn: () => organizationApi.guildParks().then((res) => res.data) });
  const users = useQuery({ queryKey: ['organization', 'guild-users'], enabled: has('guildUsers.view'), queryFn: () => organizationApi.guildUsers().then((res) => res.data) });
  const count = (value) => value.toLocaleString('fa-IR');
  const president = users.data?.find((user) => user.guildPosition === 'PRESIDENT' && user.isActive);
  const list = parks.data || [];
  const withCeo = list.filter((park) => park.ceoName).length;
  const units = list.reduce((sum, park) => sum + park.factoryCount, 0);

  return (
    <section aria-labelledby="guild-chain">
      <h2 id="guild-chain" className="mb-2 text-base font-bold">کار از کجا شروع می‌شود؟</h2>
      <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Step
          number={1}
          who="مدیر کل سامانه"
          what="حساب مدیرعامل انجمن را می‌سازد و دسترسی‌ها را تعیین می‌کند."
          state={users.data ? (president ? `مدیرعامل انجمن: ${president.name}` : 'هنوز مدیرعامل انجمن تعیین نشده است') : null}
          done={Boolean(president)}
          actions={[
            { label: 'ساخت حساب مدیرعامل', primary: true, show: Boolean(users.data) && !president && has('guildUsers.create'), onPress: onCreatePresident },
            { label: 'اعضای انجمن', show: Boolean(president), onPress: onOpenAccounts },
          ]}
        />
        <Step
          number={2}
          who="مدیرعامل انجمن"
          what="شهرک‌های صنعتی را ثبت می‌کند و برای هر شهرک مدیرعامل می‌گذارد."
          state={parks.data ? `${count(list.length)} شهرک، ${count(withCeo)} دارای مدیرعامل` : null}
          done={list.length > 0 && withCeo === list.length}
          actions={[
            { label: 'ثبت شهرک', primary: true, show: has('parks.create'), onPress: () => navigate('/superadmin/parks') },
            { label: 'تعیین مدیرعامل شهرک', show: has('company.create'), onPress: () => navigate('/company') },
          ]}
        />
        <Step
          number={3}
          who="مدیرعامل شهرک"
          what="واحدهای صنعتی شهرک خود و مدیرانشان را ثبت و مدیریت می‌کند."
          state={parks.data ? `${count(units)} واحد صنعتی ثبت شده` : null}
          done={units > 0}
          actions={[{ label: 'واحدهای صنعتی', show: has('factories.view'), onPress: () => navigate('/admin/factories') }]}
        />
        <Step
          number={4}
          who="گزارش‌ها"
          what="آمار هر واحد در شهرک خودش و آمار شهرک‌ها در انجمن جمع می‌شود."
          actions={[{ label: 'دیدن گزارش تجمیعی', show: has('reports.view'), onPress: () => navigate('/admin/reports') }]}
        />
      </ol>
    </section>
  );
};

const GuildPage = () => {
  const { permissions, can } = usePermissions();
  const [tab, setTab] = useState('');
  const [draft, setDraft] = useState(null);
  const tabs = [
    { id: 'parks', label: 'شهرک‌ها', hint: 'مشخصات و مسئولان هر شهرک صنعتی.', show: can('parks.view'), view: <ParksTab /> },
    { id: 'board', label: 'ارکان انجمن', hint: 'هیئت مدیره، بازرسان، اسناد، بودجه و سوابق خود انجمن.', show: can('guild.view'), view: <BoardTab /> },
    // Accounts are hidden until the permission list is known: most guild members may not see them.
    { id: 'accounts', label: 'کاربران و دسترسی‌ها', hint: 'کسانی که با حساب انجمن وارد سامانه می‌شوند و دسترسی هر کدام.', show: Boolean(permissions?.includes('guildUsers.view')), view: <AccountsTab draft={draft} onDraftUsed={() => setDraft(null)} /> },
  ].filter((item) => item.show);
  const active = tabs.find((item) => item.id === tab) || tabs[0];

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-xl font-bold sm:text-2xl">انجمن صنفی اداره‌کنندگان شهرک‌های صنعتی</h1>
        <p className="mt-1 max-w-3xl text-sm text-foreground-500">انجمن بالاترین سطح بعد از مدیر کل است: شهرک‌ها را ثبت می‌کند، برایشان مدیرعامل می‌گذارد و آمار همه‌ی آن‌ها را یک‌جا می‌بیند.</p>
      </div>
      <WorkChain
        onOpenAccounts={() => setTab('accounts')}
        onCreatePresident={() => { setDraft({ guildPosition: 'PRESIDENT' }); setTab('accounts'); }}
      />
      {active && (
        <div className="flex flex-col gap-3">
          <div>
            <div className="inline-flex flex-wrap gap-1 rounded-xl bg-default-100 p-1">
              {tabs.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active.id === item.id}
                  onClick={() => setTab(item.id)}
                  className={`rounded-lg px-4 py-2 text-sm font-medium ${active.id === item.id ? 'bg-content1 text-[var(--color-brand)] shadow-sm' : 'text-foreground-600'}`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-xs text-foreground-500">{active.hint}</p>
          </div>
          {active.view}
        </div>
      )}
    </div>
  );
};

export default GuildPage;
