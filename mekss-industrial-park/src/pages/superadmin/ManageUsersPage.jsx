import React from 'react';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import {
  Card,
  CardContent,
  Button,
  Chip,
  Spinner,
  ModalBackdrop,
  ModalContainer,
  ModalDialog,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Input,
  Table, TableContent, TableScrollContainer,
  TableHeader,
  TableColumn,
  TableBody,
  TableRow,
  TableCell,
  Alert,
  AlertContent,
  AlertTitle,
  AlertDescription,
  Select,
  SelectTrigger,
  SelectValue,
  SelectIndicator,
  SelectPopover,
  ListBox,
  ListBoxItem,
  Label,
} from '@heroui/react';
import {
  Plus,
  Edit2,
  Lock,
  Ban,
  CheckCircle,
  Trash2,
  Search,
} from 'lucide-react';
import { userApi } from '../../services/api/user.api';
import { accountPhone } from '../../utils/accountPhone';
import { parkApi } from '../../services/api/park.api';
import { factoryApi } from '../../services/api/factory.api';
import { roleLabels as sharedRoleLabels } from '../../constants/persianLabels';
import { usePermissions } from '../../hooks/usePermissions';
import { useNotification } from '../../providers/NotificationProvider';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { ImpactList } from '../../components/common/ImpactList';
import { useImpact } from '../../hooks/useImpact';
import { PasswordInput } from '../../components/common/PasswordInput';
import { getErrorMessage } from '../../utils/apiError';
import { ResponsiveTable } from '../../components/common/ResponsiveTable';
import { STAFF_PASSWORD_HINT, normalizeStaffPhone, validateStaffForm } from '../../utils/staffForm';

const roleLabels = { ...sharedRoleLabels, SUPER_ADMIN: 'ادمین کل' };
/** Guild accounts are created and edited on the guild page, never here. */
const roles = Object.keys(roleLabels).filter((role) => role !== 'GUILD');
const emptyAssignment = { employeeOfFactoryId: '', employeeOfParkId: '', guardParkId: '', managedParkIds: [], transferFactoriesToId: '' };
const emptyForm = { phoneNumber: '', name: '', password: '', email: '', role: 'EMPLOYEE', ...emptyAssignment };
const selectClass = 'h-11 w-full rounded-xl border border-default-200 bg-default-50 px-3 text-sm';
const asList = (data) => (Array.isArray(data) ? data : data?.items || []);
const PAGE_SIZE = 20;

/** Only the assignments that mean something for the chosen role are sent. */
const assignmentsFor = (form) => {
  if (form.role === 'PARK_MANAGER') return { managedParkIds: form.managedParkIds };
  if (form.role === 'COMPANY_OFFICER') return { employeeOfParkId: form.employeeOfParkId || null };
  if (form.role === 'SECURITY_GUARD') return form.guardParkId ? { guardParkId: form.guardParkId } : {};
  if (form.role !== 'EMPLOYEE') return {};
  if (form.employeeOfParkId) return { employeeOfParkId: form.employeeOfParkId, employeeOfFactoryId: null };
  return { employeeOfFactoryId: form.employeeOfFactoryId || null, employeeOfParkId: null };
};

const ManageUsersPage = () => {
  const { showNotification } = useNotification();
  const { can } = usePermissions();
  const queryClient = useQueryClient();
  const [search, setSearch] = React.useState('');
  const [page, setPage] = React.useState(1);
  const [forceDelete, setForceDelete] = React.useState(null);
  const [ownedFactories, setOwnedFactories] = React.useState([]);
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState(null);
  const [form, setForm] = React.useState(emptyForm);
  const [deleteTarget, setDeleteTarget] = React.useState(null);
  const [resetTarget, setResetTarget] = React.useState(null);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['users', 'managed', search, page],
    queryFn: () => userApi.getUsers({ search: search || undefined, ...(page > 1 ? { page } : {}) }).then((res) => res.data),
  });

  const parksQuery = useQuery({
    queryKey: ['users', 'form', 'parks'],
    queryFn: () => parkApi.getParks().then((res) => asList(res.data)),
    enabled: formOpen,
  });
  const factoriesQuery = useQuery({
    queryKey: ['users', 'form', 'factories'],
    queryFn: () => factoryApi.getFactories().then((res) => asList(res.data)),
    enabled: formOpen,
  });
  const ownersQuery = useQuery({
    queryKey: ['users', 'form', 'owners'],
    queryFn: () => userApi.getUsers({ pageSize: 100 }).then((res) => asList(res.data)),
    enabled: formOpen && ownedFactories.length > 0,
  });
  const parks = parksQuery.data || [];
  const factories = factoriesQuery.data || [];
  const newOwners = (ownersQuery.data || []).filter((item) => item.role === 'FACTORY_OWNER' && item.id !== editing?.id);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['users', 'managed'] });
  const closeForm = () => { setFormOpen(false); setEditing(null); setForm(emptyForm); setOwnedFactories([]); };

  const createMutation = useMutation({
    mutationFn: (/** @type {any} */ payload) => userApi.createUser(payload),
    onSuccess: () => { showNotification('کاربر ایجاد شد و نام کاربری برایش پیامک شد؛ رمز عبور را خودتان به او اعلام کنید.', 'success'); closeForm(); invalidate(); },
    onError: (err) => showNotification(getErrorMessage(err, 'ایجاد کاربر ناموفق بود.'), 'error'),
  });

  const updateMutation = useMutation({
    mutationFn: (/** @type {{id: string, payload: any}} */ { id, payload }) => userApi.updateUser(id, payload),
    onSuccess: () => { showNotification('کاربر با موفقیت ویرایش شد.', 'success'); closeForm(); invalidate(); },
    onError: (err) => showNotification(getErrorMessage(err, 'ویرایش کاربر ناموفق بود.'), 'error'),
  });

  const toggleActiveMutation = useMutation({
    mutationFn: (/** @type {{id: string, isActive: boolean}} */ { id, isActive }) => (isActive ? userApi.activateUser(id) : userApi.deactivateUser(id)),
    onSuccess: (_data, { isActive }) => { showNotification(isActive ? 'کاربر فعال شد.' : 'کاربر غیرفعال شد.', 'success'); invalidate(); },
    onError: (err) => showNotification(getErrorMessage(err, 'تغییر وضعیت کاربر ناموفق بود.'), 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (/** @type {{id: string, force?: boolean}} */ { id, force }) => userApi.deleteUser(id, { force }),
    onSuccess: (res) => {
      showNotification(res?.data?.archived ? 'کاربر حذف شد و سوابقش بایگانی ماند.' : 'کاربر حذف شد.', 'success');
      setDeleteTarget(null);
      setForceDelete(null);
      invalidate();
    },
    onError: (/** @type {any} */ err, { id, force }) => {
      // History blocks a plain delete; the super admin may archive the account instead.
      if (!force && err?.response?.status === 409) {
        setDeleteTarget(null);
        setForceDelete({ id, message: getErrorMessage(err, 'این کاربر سوابق ثبت‌شده دارد.') });
        return;
      }
      showNotification(getErrorMessage(err, 'حذف کاربر ناموفق بود.'), 'error');
    },
  });

  const resetPasswordMutation = useMutation({
    mutationFn: (/** @type {{id: string, newPassword: string}} */ { id, newPassword }) => userApi.resetPassword(id, newPassword),
    onSuccess: () => { showNotification('رمز عبور کاربر بازنشانی شد.', 'success'); setResetTarget(null); },
    onError: (err) => showNotification(getErrorMessage(err, 'بازنشانی رمز عبور ناموفق بود.'), 'error'),
  });

  const [roleChange, setRoleChange] = React.useState(null);
  const removalId = deleteTarget || forceDelete?.id;
  const { impact, loading: impactLoading } = useImpact(['user', removalId], () => userApi.getDeletionImpact?.(removalId), Boolean(removalId));
  const blocked = Boolean(impact?.items?.some((item) => item.effect === 'BLOCK'));

  /** A change of role is shown with its consequences before it is saved. */
  const saveUser = async (id, payload) => {
    if (payload.role && payload.role !== editing.role) {
      const preview = await Promise.resolve(userApi.getRoleImpact?.(id, payload.role)).then((res) => res?.data).catch(() => null);
      if (preview?.items?.length) { setRoleChange({ id, payload, ...preview }); return; }
    }
    updateMutation.mutate({ id, payload });
  };

  const startCreate = () => { setEditing(null); setForm(emptyForm); setOwnedFactories([]); setFormOpen(true); };
  const startEdit = (user) => {
    setEditing(user);
    setForm({
      ...emptyForm,
      phoneNumber: user.phoneNumber,
      name: user.name,
      email: user.email || '',
      role: user.role,
      employeeOfFactoryId: user.employeeOfFactoryId || '',
      employeeOfParkId: user.employeeOfParkId || '',
    });
    setOwnedFactories([]);
    setFormOpen(true);
    Promise.resolve(userApi.getUser?.(user.id)).then((res) => {
      const detail = res?.data;
      if (!detail) return;
      setOwnedFactories(detail.managedFactories || []);
      setForm((current) => ({
        ...current,
        managedParkIds: (detail.managedParks || []).map((park) => park.id),
        guardParkId: detail.securityShifts?.find((shift) => shift.isActive)?.parkId || '',
      }));
    }).catch((err) => showNotification(getErrorMessage(err, 'دریافت جزئیات کاربر ناموفق بود.'), 'error'));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const { phoneNumber, name, password, email, role } = form;
    if (editing) {
      const mustTransfer = role !== 'FACTORY_OWNER' && ownedFactories.length > 0;
      if (mustTransfer && !form.transferFactoriesToId) {
        showNotification('برای تغییر نقش، مدیر جدید واحدهای این کاربر را انتخاب کنید.', 'error');
        return;
      }
      const payload = /** @type {any} */ ({
        name,
        email,
        ...(editing.role === 'GUILD' ? {} : { role, ...assignmentsFor(form) }),
        ...(mustTransfer ? { transferFactoriesToId: form.transferFactoriesToId } : {}),
      });
      saveUser(editing.id, payload);
    } else {
      const assignments = Object.fromEntries(Object.entries(assignmentsFor(form)).filter(([, value]) => value && value.length));
      const payload = { phoneNumber: normalizeStaffPhone(phoneNumber), name: name.trim(), password, email, role, ...assignments };
      const errors = validateStaffForm(payload);
      if (Object.keys(errors).length) { showNotification(Object.values(errors)[0], 'error'); return; }
      createMutation.mutate(payload);
    }
  };

  const users = data?.items || [];
  const saving = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">مدیریت کاربران سامانه</h1>
          <p className="text-sm text-foreground-500 mt-1">مدیریت حساب‌ها، سطح دسترسی، فعال‌سازی و بازنشانی رمز عبور</p>
        </div>
        {can('users.create') && (
          <Button
            variant="primary"
            onPress={startCreate}
            className="rounded-xl font-bold shadow-md shadow-primary/20 flex items-center gap-2"
          >
            <Plus className="h-4 w-4" />
            افزودن کاربر جدید
          </Button>
        )}
      </div>

      <Card className="border border-default-200 shadow-sm rounded-2xl dark:border-white/10">
        <CardContent className="p-4">
          <div className="relative flex items-center">
            <Search className="absolute right-3 h-4 w-4 text-default-400 pointer-events-none" />
            <Input
              placeholder="جست‌وجوی کاربر بر اساس نام، تلفن یا ایمیل..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              variant="primary"
              className="w-full pr-9 rounded-xl"
            />
          </div>
        </CardContent>
      </Card>

      {isLoading && (
        <div className="flex min-h-[220px] flex-col items-center justify-center gap-3">
          <Spinner size="lg" />
          <p className="text-sm text-foreground-500">در حال دریافت لیست کاربران...</p>
        </div>
      )}

      {isError && (
        <Alert status="danger">
          <AlertContent>
            <AlertTitle>خطا</AlertTitle>
            <AlertDescription>{getErrorMessage(error, 'دریافت لیست کاربران ناموفق بود.')}</AlertDescription>
          </AlertContent>
        </Alert>
      )}

      {!isLoading && !isError && (
        <Card className="border border-default-200 shadow-sm rounded-2xl dark:border-white/10 overflow-hidden">
          <ResponsiveTable>
            <Table>
              <TableScrollContainer>
              <TableContent aria-label="جدول مدیریت کاربران" className="p-0 shadow-none">
              <TableHeader>
              <TableColumn className="text-right font-bold" isRowHeader>نام کاربر</TableColumn>
              <TableColumn className="text-right font-bold">تلفن</TableColumn>
              <TableColumn className="text-right font-bold">نقش</TableColumn>
              <TableColumn className="text-right font-bold">وضعیت</TableColumn>
              <TableColumn className="text-center font-bold">عملیات</TableColumn>
            </TableHeader>
            <TableBody>
              {users.map((user) => (
                <TableRow key={user.id} id={user.id}>
                  <TableCell className="font-bold text-foreground">{user.name}</TableCell>
                  <TableCell className="font-mono text-sm" dir="ltr">{accountPhone(user)}</TableCell>
                  <TableCell>
                    <Chip size="sm" variant="secondary" className="font-medium">
                      {roleLabels[user.role] || user.role}
                    </Chip>
                  </TableCell>
                  <TableCell>
                    <Chip size="sm" color={user.isActive ? 'success' : 'default'} variant="soft" className="font-semibold">
                      {user.isActive ? 'فعال' : 'غیرفعال'}
                    </Chip>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-center gap-1">
                      {can('users.update') && (
                        <Button isIconOnly size="sm" variant="ghost" onPress={() => startEdit(user)} aria-label="ویرایش">
                          <Edit2 className="h-4 w-4" />
                        </Button>
                      )}
                      {can('users.update') && (
                        <Button isIconOnly size="sm" variant="ghost" onPress={() => setResetTarget(user.id)} aria-label="بازنشانی رمز عبور">
                          <Lock className="h-4 w-4" />
                        </Button>
                      )}
                      {can('users.update') && (user.isActive ? (
                        <Button isIconOnly size="sm" variant="danger-soft" onPress={() => toggleActiveMutation.mutate({ id: user.id, isActive: false })} aria-label="غیرفعال کردن">
                          <Ban className="h-4 w-4" />
                        </Button>
                      ) : (
                        <Button isIconOnly size="sm" variant="ghost" onPress={() => toggleActiveMutation.mutate({ id: user.id, isActive: true })} aria-label="فعال کردن">
                          <CheckCircle className="h-4 w-4 text-success" />
                        </Button>
                      ))}
                      {can('users.delete') && (
                        <Button isIconOnly size="sm" variant="danger" onPress={() => setDeleteTarget(user.id)} aria-label="حذف">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
              </TableContent>
            </TableScrollContainer>
            </Table>
            </ResponsiveTable>
            {data?.total > PAGE_SIZE && (
              <div className="flex items-center justify-between gap-2 border-t border-default-200 p-3 text-sm dark:border-white/10">
                <Button size="sm" variant="tertiary" isDisabled={page <= 1} onPress={() => setPage((value) => value - 1)}>قبلی</Button>
                <span>صفحه {page.toLocaleString('fa-IR')} از {Math.ceil(data.total / PAGE_SIZE).toLocaleString('fa-IR')} · {data.total.toLocaleString('fa-IR')} کاربر</span>
                <Button size="sm" variant="tertiary" isDisabled={page * PAGE_SIZE >= data.total} onPress={() => setPage((value) => value + 1)}>بعدی</Button>
              </div>
            )}
        </Card>
      )}

      {formOpen && (
        <ModalBackdrop isOpen={formOpen} onOpenChange={(open) => !open && closeForm()} variant="blur">
          <ModalContainer size="lg">
            <ModalDialog className="rounded-2xl border border-default-200 dark:border-white/10 p-6 bg-background">
              <ModalHeader className="text-lg font-bold">
                {editing ? 'ویرایش کاربر' : 'افزودن کاربر جدید'}
              </ModalHeader>
              <form onSubmit={handleSubmit}>
                <ModalBody className="gap-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-medium text-foreground-600">شماره تلفن</label>
                      <Input
                        required
                        disabled={Boolean(editing)}
                        placeholder="۰۹۱۲۳۴۵۶۷۸۹"
                        value={editing ? accountPhone(editing) : form.phoneNumber}
                        onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
                        variant="primary"
                        dir="ltr"
                        className="rounded-xl"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-medium text-foreground-600">نام و نام خانوادگی</label>
                      <Input
                        required
                        placeholder="نام کامل"
                        value={form.name}
                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                        variant="primary"
                        className="rounded-xl"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <Label className="text-xs font-medium text-foreground-600">نقش کاربر</Label>
                      <Select
                        value={form.role}
                        onChange={(val) => setForm({ ...form, role: String(val || 'EMPLOYEE') })}
                        variant="primary"
                        isRequired
                        className="rounded-xl"
                      >
                        <SelectTrigger>
                          <SelectValue />
                          <SelectIndicator />
                        </SelectTrigger>
                        <SelectPopover>
                          <ListBox>
                            {roles.map((role) => (
                              <ListBoxItem key={role} id={role}>{roleLabels[role]}</ListBoxItem>
                            ))}
                          </ListBox>
                        </SelectPopover>
                      </Select>
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-medium text-foreground-600">ایمیل (اختیاری)</label>
                      <Input
                        type="email"
                        placeholder="email@example.com"
                        value={form.email}
                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                        variant="primary"
                        dir="ltr"
                        className="rounded-xl"
                      />
                    </div>
                  </div>

                  {(form.role === 'EMPLOYEE' || form.role === 'COMPANY_OFFICER' || form.role === 'SECURITY_GUARD' || form.role === 'PARK_MANAGER') && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {form.role === 'EMPLOYEE' && (
                        <label className="flex flex-col gap-1 text-xs font-medium text-foreground-600">واحد صنعتی محل کار
                          <select className={selectClass} value={form.employeeOfFactoryId} onChange={(e) => setForm({ ...form, employeeOfFactoryId: e.target.value, employeeOfParkId: '' })}>
                            <option value="">—</option>
                            {factories.map((factory) => <option key={factory.id} value={factory.id}>{factory.name}</option>)}
                          </select>
                        </label>
                      )}
                      {(form.role === 'EMPLOYEE' || form.role === 'COMPANY_OFFICER') && (
                        <label className="flex flex-col gap-1 text-xs font-medium text-foreground-600">{form.role === 'EMPLOYEE' ? 'یا دفتر شرکت خدماتی شهرک' : 'شرکت خدماتی شهرک'}
                          <select className={selectClass} value={form.employeeOfParkId} onChange={(e) => setForm({ ...form, employeeOfParkId: e.target.value, employeeOfFactoryId: '' })}>
                            <option value="">—</option>
                            {parks.map((park) => <option key={park.id} value={park.id}>{park.name}</option>)}
                          </select>
                        </label>
                      )}
                      {form.role === 'SECURITY_GUARD' && (
                        <label className="flex flex-col gap-1 text-xs font-medium text-foreground-600">محل نگهبانی (شهرک)
                          <select className={selectClass} value={form.guardParkId} onChange={(e) => setForm({ ...form, guardParkId: e.target.value })}>
                            <option value="">—</option>
                            {parks.map((park) => <option key={park.id} value={park.id}>{park.name}</option>)}
                          </select>
                        </label>
                      )}
                      {form.role === 'PARK_MANAGER' && (
                        <fieldset className="flex max-h-40 flex-col gap-1 overflow-y-auto text-sm sm:col-span-2">
                          <legend className="text-xs font-medium text-foreground-600">شهرک‌های تحت مدیریت</legend>
                          {parks.map((park) => (
                            <label key={park.id} className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={form.managedParkIds.includes(park.id)}
                                onChange={(e) => setForm({ ...form, managedParkIds: e.target.checked ? [...form.managedParkIds, park.id] : form.managedParkIds.filter((id) => id !== park.id) })}
                              />
                              {park.name}
                            </label>
                          ))}
                        </fieldset>
                      )}
                    </div>
                  )}

                  {editing && form.role !== 'FACTORY_OWNER' && ownedFactories.length > 0 && (
                    <label className="flex flex-col gap-1 text-xs font-medium text-foreground-600">
                      مدیر جدید واحدها ({ownedFactories.map((factory) => factory.name).join('، ')})
                      <select className={selectClass} value={form.transferFactoriesToId} onChange={(e) => setForm({ ...form, transferFactoriesToId: e.target.value })}>
                        <option value="">انتخاب کنید</option>
                        {newOwners.map((owner) => <option key={owner.id} value={owner.id}>{owner.name}</option>)}
                      </select>
                      {ownersQuery.isSuccess && newOwners.length === 0 && (
                        <span className="font-normal text-warning">مالک دیگری ثبت نشده است؛ ابتدا یک کاربر با نقش «مالک واحد صنعتی» بسازید.</span>
                      )}
                    </label>
                  )}

                  {!editing && (
                    <div className="flex flex-col gap-1 mt-2">
                      <label className="text-xs font-medium text-foreground-600">رمز عبور</label>
                      <PasswordInput
                        required
                        placeholder="رمز عبور کاربر"
                        value={form.password}
                        onChange={(e) => setForm({ ...form, password: e.target.value })}
                        variant="primary"
                        dir="ltr"
                        className="rounded-xl"
                      />
                      <p className="text-[11px] text-foreground-500">{STAFF_PASSWORD_HINT}</p>
                    </div>
                  )}
                </ModalBody>
                <ModalFooter className="mt-4">
                  <Button variant="tertiary" onPress={closeForm} isDisabled={saving} className="rounded-xl font-medium">
                    انصراف
                  </Button>
                  <Button type="submit" variant="primary" isDisabled={saving} className="rounded-xl font-bold px-6">
                    {saving ? <Spinner size="sm" /> : editing ? 'ذخیره تغییرات' : 'ایجاد کاربر'}
                  </Button>
                </ModalFooter>
              </form>
            </ModalDialog>
          </ModalContainer>
        </ModalBackdrop>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="حذف کاربر"
        description="حساب کاربر حذف می‌شود. اگر سوابق ثبت‌شده داشته باشد، پیش از بایگانی دوباره از شما تأیید گرفته می‌شود. حذف آخرین ادمین کل فعال مجاز نیست."
        confirmLabel="حذف"
        confirmColor="danger"
        loading={deleteMutation.isPending}
        disabled={blocked}
        onConfirm={() => deleteMutation.mutate({ id: deleteTarget })}
        onClose={() => setDeleteTarget(null)}
      >
        <ImpactList items={impact?.items} loading={impactLoading} />
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(forceDelete)}
        title="حذف و بایگانی کاربر"
        description={forceDelete ? `${forceDelete.message} با ادامه، حساب حذف و شماره و نام کاربری آن آزاد می‌شود؛ سوابق (نامه‌ها، قبض‌ها و درخواست‌ها) باقی می‌ماند. این کار قابل بازگشت نیست.` : ''}
        confirmLabel="حذف و بایگانی"
        confirmColor="danger"
        loading={deleteMutation.isPending}
        disabled={blocked}
        onConfirm={() => deleteMutation.mutate({ id: forceDelete.id, force: true })}
        onClose={() => setForceDelete(null)}
      >
        <ImpactList items={impact?.items} loading={impactLoading} />
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(roleChange)}
        title="تغییر نقش کاربر"
        description={roleChange ? `نقش «${roleChange.name}» به «${roleLabels[roleChange.payload.role]}» تغییر کند؟` : ''}
        confirmLabel="ثبت تغییر نقش"
        loading={updateMutation.isPending}
        disabled={roleChange?.allowed === false}
        onConfirm={() => { updateMutation.mutate({ id: roleChange.id, payload: roleChange.payload }); setRoleChange(null); }}
        onClose={() => setRoleChange(null)}
      >
        <ImpactList items={roleChange?.items} />
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(resetTarget)}
        title="بازنشانی رمز عبور"
        description="رمز عبور جدید کاربر را وارد کنید. کاربر پس از ورود موظف به تغییر آن خواهد بود."
        requireReason
        reasonLabel="رمز عبور جدید"
        confirmLabel="بازنشانی"
        loading={resetPasswordMutation.isPending}
        onConfirm={(newPassword) => resetPasswordMutation.mutate({ id: resetTarget, newPassword })}
        onClose={() => setResetTarget(null)}
      />
    </div>
  );
};

export default ManageUsersPage;

