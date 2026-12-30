import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
  TextArea,
  Select,
  SelectTrigger,
  SelectValue,
  SelectIndicator,
  SelectPopover,
  ListBox,
  ListBoxItem,
  Label,
  Table, TableContent, TableScrollContainer,
  TableHeader,
  TableColumn,
  TableBody,
  TableRow,
  TableCell,
  Pagination,
  Alert,
  AlertContent,
  AlertTitle,
  AlertDescription,
} from '@heroui/react';
import {
  Plus,
  Check,
  Edit2,
  RotateCw,
  Eye,
  Search,
  X,
  Wallet,
  Ban,
  LockOpen,
  Trash2,
  UserCog,
} from 'lucide-react';
import { factoryApi } from '../../services/api/factory.api';
import { usePermissions } from '../../hooks/usePermissions';
import { useNotification } from '../../providers/NotificationProvider';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { ImpactList } from '../../components/common/ImpactList';
import { useImpact } from '../../hooks/useImpact';
import { getErrorMessage } from '../../utils/apiError';
import { toAsciiDigits } from '../../utils/digits';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { ResponsiveTable } from '../../components/common/ResponsiveTable';
import { useAuth } from '../../providers/AuthProvider';
import { useGatePassWallet } from '../../hooks/useGatePassWallet';
import { PhoneListInput } from '../../components/common/PhoneListInput';
import { allPhones, cleanPhoneList, phoneListProblem, phoneRows } from '../../utils/phoneList';
import { PhoneLinks } from '../../components/common/PhoneLinks';
import { SearchablePicker } from '../../components/common/SearchablePicker';

const PAGE_SIZE = 12;
const statusMeta = {
  PENDING: { label: 'در انتظار تایید', color: 'warning' },
  ACTIVE: { label: 'فعال', color: 'success' },
  INACTIVE: { label: 'غیرفعال', color: 'default' },
  SUSPENDED: { label: 'معلق', color: 'danger' },
};

const requiredCreateFields = [
  'name', 'licenseNumber', 'nationalId', 'activityType', 'address', 'parkId',
];
const REQUIRED_FIELD_LABELS = {
  name: 'نام واحد صنعتی',
  licenseNumber: 'شماره قرارداد / مجوز',
  nationalId: 'شناسه / شماره ملی',
  activityType: 'نوع فعالیت',
  address: 'نشانی',
  parkId: 'شهرک صنعتی',
};
const requiredProfileFields = ['name', 'licenseNumber', 'nationalId', 'activityType', 'address'];
const optionalTextFields = ['fax', 'email', 'website', 'description', 'ceoName'];
const profileFields = [...requiredProfileFields, ...optionalTextFields, 'employees'];
const createFields = [...profileFields, 'parkId', 'managerId'];
/** @typedef {{ type: 'create' | 'update' | 'approve' | 'reject' | 'approvePending' | 'rejectPending' | 'suspend' | 'unsuspend' | 'delete' | 'changeOwner', id?: string, payload?: Record<string, any>, reason?: string, managerId?: string, force?: boolean }} FactoryOperation */
/** Operations whose server errors are already specific Persian messages. */
const SERVER_WORDED_OPERATIONS = ['delete', 'changeOwner'];
const emptyForm = {
  name: '',
  licenseNumber: '',
  nationalId: '',
  activityType: '',
  address: '',
  phoneNumbers: [''],
  landlines: [''],
  tenantPhones: [''],
  ceoName: '',
  ceoPhones: [''],
  fax: '',
  email: '',
  website: '',
  description: '',
  employees: '',
  parkId: '',
  managerId: '',
};

const factoryError = (error, fallback) => {
  const status = error?.response?.status;
  if (status === 409 && error?.response?.data?.code === 'UNIQUE_CONFLICT') {
    return 'واحد صنعتی دیگری با همین شناسه ملی یا شماره قرارداد ثبت شده است.';
  }
  if (status === 409) return 'اطلاعات این واحد صنعتی هم‌زمان تغییر کرده است. داده‌های معتبر دوباره دریافت شد؛ لطفاً بررسی و دوباره تلاش کنید.';
  if (status === 404) return 'واحد صنعتی پیدا نشد یا دیگر در محدوده دسترسی شما نیست. فهرست دوباره دریافت شد.';
  if (status === 403) return 'اجازه انجام این عملیات برای واحد صنعتی یا شهرک انتخاب‌شده را ندارید.';
  return getErrorMessage(error, fallback);
};

const compactPayload = (form, fields) => fields.reduce((payload, field) => {
  const value = form[field];
  if (field === 'employees') {
    if (String(value).trim() !== '') payload.employees = Number(toAsciiDigits(value).trim());
  } else if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed) payload[field] = trimmed;
  }
  return payload;
}, {});

/** The number lists; the first mobile / landline also fill the older single fields. */
const phonePayload = (form) => {
  const phoneNumbers = cleanPhoneList(form.phoneNumbers);
  return {
    phoneNumber: phoneNumbers[0],
    phoneNumbers,
    landlines: cleanPhoneList(form.landlines),
    tenantPhones: cleanPhoneList(form.tenantPhones),
    ceoPhones: cleanPhoneList(form.ceoPhones),
  };
};

const profilePayload = (form) => ({
  ...requiredProfileFields.reduce((payload, field) => ({ ...payload, [field]: form[field].trim() }), {}),
  ...optionalTextFields.reduce((payload, field) => ({ ...payload, [field]: form[field].trim() || null }), {}),
  employees: String(form.employees).trim() === '' ? 0 : Number(toAsciiDigits(form.employees).trim()),
  ...phonePayload(form),
});

const toForm = (factory) => ({
  ...profileFields.reduce((form, field) => ({
    ...form,
    [field]: factory?.[field] === null || factory?.[field] === undefined ? '' : String(factory[field]),
  }), { ...emptyForm }),
  phoneNumbers: phoneRows(factory?.phoneNumbers, factory?.phoneNumber, factory?.phoneNumber2),
  landlines: phoneRows(factory?.landlines, factory?.landline),
  tenantPhones: phoneRows(factory?.tenantPhones),
  ceoPhones: phoneRows(factory?.ceoPhones),
});

const formatDate = (value) => value
  ? new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
  : '—';

const DetailRow = ({ label, children, ltr = false }) => (
  <div className="flex flex-col gap-0.5">
    <span className="text-xs text-foreground-500 font-medium">{label}</span>
    <span className={`text-sm font-semibold ${ltr ? 'text-left' : 'text-right'} break-words text-foreground`}>
      {children || '—'}
    </span>
  </div>
);

const FormSelect = ({ label, value, onChange, options, isDisabled = false, placeholder, required = false }) => (
  <div className="flex flex-col gap-1">
    <Label className="text-xs font-medium text-foreground-600">{label}{required && <span className="text-danger"> *</span>}</Label>
    <Select
      value={value}
      onChange={(key) => onChange(key == null ? '' : String(key))}
      placeholder={placeholder}
      variant="primary"
      isDisabled={isDisabled}
      className="rounded-xl"
    >
      <SelectTrigger>
        <SelectValue />
        <SelectIndicator />
      </SelectTrigger>
      <SelectPopover>
        <ListBox>
          {options.map((item) => (
            <ListBoxItem key={item.value} id={item.value}>{item.label}</ListBoxItem>
          ))}
        </ListBox>
      </SelectPopover>
    </Select>
  </div>
);

const FactoryFormFields = ({ form, setForm, editing, parks, owners, disabled }) => {
  const setField = (field, val) => setForm((current) => ({ ...current, [field]: val }));
  const fieldId = (name) => `factory-${name}`;
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div className="flex flex-col gap-1">
        <label htmlFor={fieldId('name')} className="text-xs font-medium text-foreground-600">نام واحد صنعتی<span className="text-danger"> *</span></label>
        <Input id={fieldId('name')} value={form.name} onChange={(e) => setField('name', e.target.value)} disabled={disabled} maxLength={160} variant="primary" className="rounded-xl" />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={fieldId('licenseNumber')} className="text-xs font-medium text-foreground-600">شماره قرارداد / مجوز<span className="text-danger"> *</span></label>
        <Input id={fieldId('licenseNumber')} value={form.licenseNumber} onChange={(e) => setField('licenseNumber', e.target.value)} disabled={disabled} maxLength={80} variant="primary" className="rounded-xl" />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={fieldId('nationalId')} className="text-xs font-medium text-foreground-600">شناسه / شماره ملی<span className="text-danger"> *</span></label>
        <Input id={fieldId('nationalId')} value={form.nationalId} onChange={(e) => setField('nationalId', e.target.value)} disabled={disabled} maxLength={11} variant="primary" dir="ltr" className="rounded-xl" />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={fieldId('activityType')} className="text-xs font-medium text-foreground-600">نوع فعالیت<span className="text-danger"> *</span></label>
        <Input id={fieldId('activityType')} value={form.activityType} onChange={(e) => setField('activityType', e.target.value)} disabled={disabled} maxLength={120} variant="primary" className="rounded-xl" />
      </div>
      <div className="sm:col-span-2">
        <PhoneListInput
          id={fieldId('phoneNumber')}
          label="تلفن همراه"
          required
          values={form.phoneNumbers}
          onChange={(values) => setField('phoneNumbers', values)}
          addLabel="افزودن تلفن همراه"
          hint="پیامک‌های برگ خروج به همه شماره‌های این فهرست ارسال می‌شود."
          disabled={disabled}
        />
      </div>
      <div className="sm:col-span-2">
        <PhoneListInput
          id={fieldId('tenantPhones')}
          label="تلفن همراه مستاجر"
          values={form.tenantPhones}
          onChange={(values) => setField('tenantPhones', values)}
          addLabel="افزودن تلفن همراه مستاجر"
          hint="اختیاری"
          disabled={disabled}
        />
      </div>
      <div className="sm:col-span-2">
        <PhoneListInput
          id={fieldId('landline')}
          label="تلفن‌های ثابت"
          values={form.landlines}
          onChange={(values) => setField('landlines', values)}
          placeholder="02112345678"
          addLabel="افزودن تلفن ثابت"
          disabled={disabled}
        />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={fieldId('ceoName')} className="text-xs font-medium text-foreground-600">نام مدیر عامل</label>
        <Input id={fieldId('ceoName')} value={form.ceoName} onChange={(e) => setField('ceoName', e.target.value)} disabled={disabled} maxLength={120} variant="primary" className="rounded-xl" />
      </div>
      <div className="sm:col-span-2">
        <PhoneListInput
          id={fieldId('ceoPhones')}
          label="شماره‌های مدیر عامل"
          values={form.ceoPhones}
          onChange={(values) => setField('ceoPhones', values)}
          addLabel="افزودن شماره مدیر عامل"
          disabled={disabled}
        />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={fieldId('fax')} className="text-xs font-medium text-foreground-600">نمابر</label>
        <Input id={fieldId('fax')} value={form.fax} onChange={(e) => setField('fax', e.target.value)} disabled={disabled} maxLength={20} variant="primary" dir="ltr" className="rounded-xl" />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={fieldId('email')} className="text-xs font-medium text-foreground-600">ایمیل</label>
        <Input id={fieldId('email')} type="email" value={form.email} onChange={(e) => setField('email', e.target.value)} disabled={disabled} maxLength={254} variant="primary" dir="ltr" className="rounded-xl" />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={fieldId('website')} className="text-xs font-medium text-foreground-600">وب‌سایت</label>
        <Input
          id={fieldId('website')}
          type="url"
          value={form.website}
          onChange={(e) => setField('website', e.target.value)}
          onBlur={() => {
            const raw = String(form.website || '').trim();
            if (raw && !/^https?:\/\//i.test(raw)) setField('website', `https://${raw}`);
          }}
          disabled={disabled}
          maxLength={300}
          variant="primary"
          dir="ltr"
          placeholder="https://example.com"
          className="rounded-xl"
        />
        <p className="text-[11px] text-foreground-400">باید با http:// یا https:// شروع شود</p>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={fieldId('employees')} className="text-xs font-medium text-foreground-600">تعداد کارکنان</label>
        <Input id={fieldId('employees')} type="number" value={form.employees} onChange={(e) => setField('employees', e.target.value)} disabled={disabled} variant="primary" className="rounded-xl" />
      </div>
      {!editing && (
        <SearchablePicker
          label="شهرک صنعتی"
          required
          value={form.parkId}
          onChange={(value) => setField('parkId', String(value || ''))}
          options={parks.map((park) => ({ value: park.id, label: park.name, hint: park.city || undefined }))}
          disabled={disabled}
          placeholder="انتخاب شهرک..."
          searchPlaceholder="جستجوی شهرک..."
          testId="factory-park-picker"
        />
      )}
      {!editing && (
        <SearchablePicker
          label="مالک / مدیر واحد"
          value={form.managerId}
          onChange={(value) => setField('managerId', String(value || ''))}
          options={[
            { value: '', label: 'بدون انتخاب', hint: 'حساب مالک با تلفن همراه اول ساخته یا پیدا می‌شود' },
            ...owners.map((owner) => ({ value: owner.id, label: owner.name || owner.phoneNumber, hint: owner.name ? owner.phoneNumber : undefined, keywords: [owner.phoneNumber].filter(Boolean) })),
          ]}
          disabled={disabled}
          placeholder="اختیاری"
          searchPlaceholder="جستجوی نام یا شماره..."
          helper="اگر انتخاب نشود، حساب مالک با «تلفن همراه» اول ساخته یا پیدا می‌شود."
          testId="factory-owner-picker"
        />
      )}
      <div className="sm:col-span-2 flex flex-col gap-1">
        <label htmlFor={fieldId('address')} className="text-xs font-medium text-foreground-600">نشانی<span className="text-danger"> *</span></label>
        <TextArea
          id={fieldId('address')}
          rows={2}
          value={form.address}
          onChange={(e) => setField('address', e.target.value)}
          disabled={disabled}
          maxLength={240}
          variant="primary"
          className="rounded-xl"
        />
      </div>
      <div className="sm:col-span-2 flex flex-col gap-1">
        <label htmlFor={fieldId('description')} className="text-xs font-medium text-foreground-600">توضیحات</label>
        <TextArea
          id={fieldId('description')}
          rows={3}
          value={form.description}
          onChange={(e) => setField('description', e.target.value)}
          disabled={disabled}
          maxLength={2000}
          variant="primary"
          className="rounded-xl"
        />
      </div>
    </div>
  );
};

const ManageFactoriesPage = () => {
  const [page, setPage] = React.useState(1);
  const [draftSearch, setDraftSearch] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [status, setStatus] = React.useState('');
  const [parkId, setParkId] = React.useState('');
  const [detailId, setDetailId] = React.useState(null);
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState(null);
  const [editLoadingId, setEditLoadingId] = React.useState(null);
  const [form, setForm] = React.useState(emptyForm);
  const [approveTarget, setApproveTarget] = React.useState(null);
  const [rejectTarget, setRejectTarget] = React.useState(null);
  const [suspendTarget, setSuspendTarget] = React.useState(null);
  const [unsuspendTarget, setUnsuspendTarget] = React.useState(null);
  const [deleteTarget, setDeleteTarget] = React.useState(null);
  const [forceTarget, setForceTarget] = React.useState(null);
  const [ownerTarget, setOwnerTarget] = React.useState(null);
  const [nextOwnerId, setNextOwnerId] = React.useState('');
  const [mutationLocked, setMutationLocked] = React.useState(false);
  const mutationLockRef = React.useRef(false);
  const detail404Ref = React.useRef(null);
  const online = useOnlineStatus();
  const { showNotification } = useNotification();
  const { can } = usePermissions();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { showWalletUi } = useGatePassWallet(user?.role);

  const params = React.useMemo(() => ({
    page,
    pageSize: PAGE_SIZE,
    ...(search ? { search } : {}),
    ...(status ? { status } : {}),
    ...(parkId ? { parkId } : {}),
  }), [page, parkId, search, status]);

  const factoriesQuery = useQuery({
    queryKey: ['factories', 'managed', params],
    queryFn: () => factoryApi.getManagedFactories(params).then((response) => response.data),
  });
  const detailQuery = useQuery({
    queryKey: ['factories', 'managed', 'detail', detailId],
    queryFn: () => factoryApi.getManagedFactory(detailId).then((response) => response.data),
    enabled: Boolean(detailId),
  });
  const scopeQuery = useQuery({
    queryKey: ['factories', 'management-scope'],
    queryFn: () => factoryApi.getManagementScope().then((response) => response.data),
  });

  const reconcile = React.useCallback(async (id) => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['factories', 'managed'] }),
      id ? queryClient.invalidateQueries({ queryKey: ['factories', 'managed', 'detail', id] }) : Promise.resolve(),
      queryClient.invalidateQueries({ queryKey: ['analytics', 'dashboard'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      queryClient.invalidateQueries({ queryKey: ['factories', 'management-scope'] }),
      queryClient.invalidateQueries({ queryKey: ['factories', 'managed'], exact: true }),
    ]);
  }, [queryClient]);

  React.useEffect(() => {
    if (!detailId) {
      detail404Ref.current = null;
      return;
    }
    if ((/** @type {any} */ (detailQuery.error))?.response?.status === 404 && detail404Ref.current !== detailId) {
      detail404Ref.current = detailId;
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ['factories', 'managed', params], exact: true }),
        queryClient.invalidateQueries({ queryKey: ['factories', 'managed'], exact: true }),
      ]);
    }
  }, [detailId, detailQuery.error, params, queryClient]);

  const closeForm = () => {
    if (mutationLockRef.current) return;
    setFormOpen(false);
    setEditing(null);
    setForm(emptyForm);
  };

  const mutation = useMutation({
    mutationFn: (/** @type {FactoryOperation} */ operation) => {
      if (operation.type === 'create') return factoryApi.createFactory(operation.payload);
      if (operation.type === 'update') return factoryApi.updateFactory(operation.id, operation.payload);
      if (operation.type === 'approve') return factoryApi.approveFactory(operation.id);
      if (operation.type === 'approvePending') return factoryApi.approvePendingChanges(operation.id);
      if (operation.type === 'rejectPending') return factoryApi.rejectPendingChanges(operation.id);
      if (operation.type === 'suspend') return factoryApi.suspendFactory(operation.id, operation.reason);
      if (operation.type === 'unsuspend') return factoryApi.unsuspendFactory(operation.id);
      if (operation.type === 'delete') return operation.force ? factoryApi.deleteFactory(operation.id, { force: true }) : factoryApi.deleteFactory(operation.id);
      if (operation.type === 'changeOwner') return factoryApi.changeOwner(operation.id, operation.managerId);
      return factoryApi.rejectFactory(operation.id, operation.reason);
    },
    onSuccess: async (response, /** @type {FactoryOperation} */ operation) => {
      const targetId = operation.id || response?.data?.id;
      await reconcile(targetId);
      if (operation.type === 'create' || operation.type === 'update') {
        setFormOpen(false);
        setEditing(null);
        setForm(emptyForm);
      }
      if (operation.type === 'approve') setApproveTarget(null);
      if (operation.type === 'reject') setRejectTarget(null);
      if (operation.type === 'suspend') setSuspendTarget(null);
      if (operation.type === 'unsuspend') setUnsuspendTarget(null);
      if (operation.type === 'delete') {
        setDeleteTarget(null);
        setForceTarget(null);
        if (detailId === operation.id) setDetailId(null);
      }
      if (operation.type === 'changeOwner') setOwnerTarget(null);
      const messages = {
        create: 'واحد صنعتی ثبت و داده‌های مدیریتی به‌روزرسانی شد.',
        update: 'اطلاعات واحد صنعتی ذخیره و دوباره دریافت شد.',
        approve: 'تایید واحد صنعتی ثبت و فهرست به‌روزرسانی شد.',
        reject: 'رد واحد صنعتی ثبت و فهرست به‌روزرسانی شد.',
        approvePending: 'تغییرات حساس واحد صنعتی تایید شد.',
        rejectPending: 'تغییرات حساس واحد صنعتی رد شد.',
        suspend: 'واحد صنعتی مسدود شد و به مالک اطلاع داده شد.',
        unsuspend: 'مسدودی واحد صنعتی برداشته شد.',
        delete: 'واحد صنعتی حذف شد.',
        changeOwner: 'مدیر واحد صنعتی تغییر کرد و به هر دو نفر اطلاع داده شد.',
      };
      showNotification(messages[operation.type], 'success');
    },
    onError: async (/** @type {any} */ error, /** @type {FactoryOperation} */ operation) => {
      if ([404, 409].includes(error?.response?.status)) await reconcile(operation.id);
      // Only the super admin may go past the history check, and only after a second confirmation.
      if (operation.type === 'delete' && !operation.force && error?.response?.status === 409 && user?.role === 'SUPER_ADMIN' && deleteTarget) {
        setForceTarget({ ...deleteTarget, message: getErrorMessage(error, 'این واحد سابقهٔ ثبت‌شده دارد.') });
        setDeleteTarget(null);
        return;
      }
      const fallbacks = {
        create: 'ثبت واحد صنعتی ناموفق بود.',
        update: 'ویرایش واحد صنعتی ناموفق بود.',
        approve: 'تایید واحد صنعتی ناموفق بود.',
        reject: 'رد واحد صنعتی ناموفق بود.',
        approvePending: 'تایید تغییرات حساس ناموفق بود.',
        rejectPending: 'رد تغییرات حساس ناموفق بود.',
        suspend: 'مسدودسازی واحد صنعتی ناموفق بود.',
        unsuspend: 'رفع مسدودی واحد صنعتی ناموفق بود.',
        delete: 'حذف واحد صنعتی ناموفق بود.',
        changeOwner: 'تغییر مدیر واحد صنعتی ناموفق بود.',
      };
      const describe = SERVER_WORDED_OPERATIONS.includes(operation.type) ? getErrorMessage : factoryError;
      showNotification(describe(error, fallbacks[operation.type]), 'error');
    },
    onSettled: () => {
      mutationLockRef.current = false;
      setMutationLocked(false);
    },
  });

  const mutationPending = mutation.isPending || mutationLocked;
  // The same preview serves the delete, the forced delete and the change of manager.
  const impactTarget = deleteTarget || forceTarget || ownerTarget;
  const { impact, loading: impactLoading } = useImpact(
    ['factory', impactTarget?.id],
    () => factoryApi.getDeletionImpact?.(impactTarget.id),
    Boolean(impactTarget),
  );
  const movedWithOwner = (impact?.items || [])
    .filter((item) => item.effect === 'DELETE' && item.count)
    .map((item) => ({ effect: 'TRANSFER', label: item.label, count: item.count, detail: 'همراه واحد در اختیار مدیر جدید قرار می‌گیرد.' }));
  const runMutation = (/** @type {FactoryOperation} */ operation) => {
    if (!online || mutationLockRef.current) return;
    mutationLockRef.current = true;
    setMutationLocked(true);
    mutation.mutate(operation);
  };

  const submitSearch = (event) => {
    event.preventDefault();
    setPage(1);
    setSearch(draftSearch.trim());
  };
  const startCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormOpen(true);
  };
  const startEdit = async (factory) => {
    if (editLoadingId) return;
    setEditLoadingId(factory.id);
    try {
      const authoritativeFactory = await queryClient.fetchQuery({
        queryKey: ['factories', 'managed', 'detail', factory.id],
        queryFn: () => factoryApi.getManagedFactory(factory.id).then((response) => response.data),
      });
      setEditing(authoritativeFactory);
      setForm(toForm(authoritativeFactory));
      setFormOpen(true);
    } catch (error) {
      if ([404, 409].includes((/** @type {any} */ (error))?.response?.status)) await reconcile(factory.id);
      showNotification(factoryError(error, 'دریافت اطلاعات قابل ویرایش واحد صنعتی ناموفق بود.'), 'error');
    } finally {
      setEditLoadingId(null);
    }
  };
  const submitForm = (event) => {
    event.preventDefault();
    if (!online || mutationLockRef.current) return;
    const missingRequired = requiredCreateFields
      .filter((field) => !editing || field !== 'parkId')
      .filter((field) => !String(form[field] || '').trim());
    if (missingRequired.length) {
      showNotification(`لطفاً این فیلدها را تکمیل کنید: ${missingRequired.map((field) => REQUIRED_FIELD_LABELS[field]).join('، ')}`, 'error');
      return;
    }
    const phoneProblem = phoneListProblem(form.phoneNumbers, { required: true, label: 'تلفن همراه' })
      || phoneListProblem(form.tenantPhones, { label: 'تلفن همراه مستاجر' })
      || phoneListProblem(form.landlines, { label: 'تلفن ثابت' })
      || phoneListProblem(form.ceoPhones, { label: 'شماره مدیر عامل' });
    if (phoneProblem) {
      showNotification(phoneProblem, 'error');
      return;
    }
    const website = String(form.website || '').trim();
    if (website && !/^https?:\/\//i.test(website)) {
      showNotification('آدرس وب‌سایت باید با http:// یا https:// شروع شود', 'error');
      return;
    }
    if (editing) runMutation({ type: 'update', id: editing.id, payload: profilePayload(form) });
    else runMutation({ type: 'create', payload: { ...compactPayload(form, createFields), ...phonePayload(form) } });
  };

  const data = factoriesQuery.data || { items: [], total: 0, page: 1, pageSize: PAGE_SIZE };
  const factories = Array.isArray(data) ? data : data.items || [];
  const total = Array.isArray(data) ? data.length : data.total || 0;
  const pageSize = Array.isArray(data) ? PAGE_SIZE : data.pageSize || PAGE_SIZE;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const scope = scopeQuery.data || { parks: [], owners: [] };
  const parks = scope.parks || [];
  const owners = scope.owners || [];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">مدیریت واحدهای صنعتی</h1>
          <p className="text-sm text-foreground-500 mt-1">ثبت، ویرایش پروفایل و بررسی درخواست‌ها در محدوده مدیریتی شما</p>
        </div>
        {can('factories.create') && (
          <Button
            variant="primary"
            onPress={startCreate}
            isDisabled={!online || mutationPending || scopeQuery.isLoading}
            className="rounded-xl font-bold shadow-md shadow-primary/20 flex items-center gap-2"
          >
            <Plus className="h-4 w-4" />
            ثبت واحد جدید
          </Button>
        )}
      </div>

      {!online && (
        <Alert status="warning">
          <AlertContent>
            <AlertTitle>حالت آفلاین</AlertTitle>
            <AlertDescription>اتصال اینترنت برقرار نیست. اطلاعات فعلی فقط برای مشاهده است و همه عملیات ثبت و تصمیم‌گیری غیرفعال شده‌اند.</AlertDescription>
          </AlertContent>
        </Alert>
      )}

      {scopeQuery.isError && (
        <Alert status="danger">
          <AlertContent>
            <AlertTitle>خطا</AlertTitle>
            <AlertDescription>{factoryError(scopeQuery.error, 'دریافت شهرک‌ها و مالکان مجاز ناموفق بود.')}</AlertDescription>
          </AlertContent>
        </Alert>
      )}

      <Card className="border border-default-200 shadow-sm rounded-2xl dark:border-white/10">
        <CardContent className="p-4">
          <form onSubmit={submitSearch} role="search" className="grid grid-cols-1 md:grid-cols-4 gap-3 items-center">
            <div className="relative flex items-center">
              <Search className="absolute right-3 h-4 w-4 text-default-400 pointer-events-none" />
              <Input
                placeholder="نام، شماره قرارداد یا شناسه ملی..."
                value={draftSearch}
                onChange={(e) => setDraftSearch(e.target.value)}
                maxLength={200}
                variant="primary"
                className="w-full pr-9 rounded-xl"
              />
            </div>

            <FormSelect
              label="وضعیت"
              value={status}
              onChange={(value) => { setStatus(String(value || '')); setPage(1); }}
              options={Object.entries(statusMeta).map(([val, meta]) => ({ value: val, label: meta.label }))}
              placeholder="همه وضعیت‌ها"
            />

            <FormSelect
              label="شهرک"
              value={parkId}
              onChange={(value) => { setParkId(String(value || '')); setPage(1); }}
              options={parks.map((park) => ({ value: park.id, label: park.name }))}
              placeholder="همه شهرک‌ها"
            />

            <Button type="submit" variant="primary" className="rounded-xl font-bold">
              اعمال جست‌وجو
            </Button>
          </form>
        </CardContent>
      </Card>

      {factoriesQuery.isLoading && (
        <div className="flex min-h-[240px] flex-col items-center justify-center gap-3">
          <Spinner size="lg" />
          <p className="text-sm text-foreground-500">در حال دریافت واحدهای صنعتی...</p>
        </div>
      )}

      {factoriesQuery.isError && (
        <Alert status="danger">
          <AlertContent>
            <AlertTitle>خطا</AlertTitle>
            <AlertDescription>{factoryError(factoriesQuery.error, 'دریافت فهرست واحدهای صنعتی ناموفق بود.')}</AlertDescription>
          </AlertContent>
        </Alert>
      )}

      {!factoriesQuery.isLoading && !factoriesQuery.isError && factories.length === 0 && (
        <Card className="p-8 text-center border border-default-200 rounded-2xl">
          <h3 className="text-lg font-bold text-foreground">واحد صنعتی‌ای پیدا نشد</h3>
          <p className="mt-2 text-sm text-foreground-500">فیلترها را تغییر دهید یا یک واحد صنعتی جدید ثبت کنید.</p>
        </Card>
      )}

      {!factoriesQuery.isLoading && !factoriesQuery.isError && factories.length > 0 && (
        <Card className="border border-default-200 shadow-sm rounded-2xl dark:border-white/10 overflow-hidden">
          <ResponsiveTable minWidth="720px">
            <Table>
              <TableScrollContainer>
              <TableContent aria-label="فهرست واحدهای صنعتی" className="p-0 shadow-none">
              <TableHeader>
              <TableColumn className="text-right font-bold" isRowHeader>واحد صنعتی</TableColumn>
              <TableColumn className="text-right font-bold">مالک / مدیر</TableColumn>
              <TableColumn className="text-right font-bold">شهرک</TableColumn>
              <TableColumn className="text-right font-bold">وضعیت</TableColumn>
              <TableColumn className="text-center font-bold">عملیات</TableColumn>
            </TableHeader>
            <TableBody>
              {factories.map((factory) => {
                const meta = statusMeta[factory.status] || { label: factory.status, color: 'default' };
                return (
                  <TableRow key={factory.id} id={factory.id}>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="font-bold text-foreground">{factory.name}</span>
                        <span className="text-xs text-foreground-500">قرارداد: {factory.licenseNumber || '—'}</span>
                      </div>
                    </TableCell>
                    <TableCell>{factory.manager?.name || factory.owner?.name || '—'}</TableCell>
                    <TableCell>{factory.park?.name || '—'}</TableCell>
                    <TableCell>
                      <Chip size="sm" color={meta.color} variant="soft" className="font-semibold">
                        {meta.label}
                      </Chip>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-center gap-1.5 flex-wrap">
                        <Button size="sm" variant="ghost" onPress={() => setDetailId(factory.id)} className="rounded-xl font-medium flex items-center gap-1">
                          <Eye className="h-4 w-4" />
                          جزئیات
                        </Button>
                        {showWalletUi && (
                          <a
                            href={`/factory/wallet?factoryId=${factory.id}`}
                            className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-sm font-medium text-foreground-700 hover:bg-default-100"
                          >
                            <Wallet className="h-4 w-4" />
                            کیف پول
                          </a>
                        )}
                        {can('factories.update') && (
                          <Button
                            size="sm"
                            variant="tertiary"
                            onPress={() => startEdit(factory)}
                            isDisabled={!online || mutationPending || Boolean(editLoadingId)}
                            className="rounded-xl font-medium flex items-center gap-1"
                          >
                            {editLoadingId === factory.id ? <Spinner size="sm" /> : <Edit2 className="h-4 w-4" />}
                            {editLoadingId === factory.id ? 'در حال دریافت' : 'ویرایش'}
                          </Button>
                        )}
                        {factory.status === 'PENDING' && (
                          <>
                            {can('factories.approve') && (
                              <Button
                                size="sm"
                                variant="primary"
                                onPress={() => setApproveTarget(factory)}
                                isDisabled={!online || mutationPending}
                                className="rounded-xl font-bold flex items-center gap-1"
                              >
                                <Check className="h-4 w-4" />
                                تایید
                              </Button>
                            )}
                            {can('factories.approve') && (
                              <Button
                                size="sm"
                                variant="danger-soft"
                                onPress={() => setRejectTarget(factory)}
                                isDisabled={!online || mutationPending}
                                className="rounded-xl font-bold flex items-center gap-1"
                              >
                                <X className="h-4 w-4" />
                                رد
                              </Button>
                            )}
                          </>
                        )}
                        {factory.status === 'ACTIVE' && (
                          <>
                          {can('factories.suspend') && (
                            <Button
                              size="sm"
                              variant="danger-soft"
                              onPress={() => setSuspendTarget(factory)}
                              isDisabled={!online || mutationPending}
                              className="rounded-xl font-medium flex items-center gap-1"
                            >
                              <Ban className="h-4 w-4" />
                              مسدودسازی
                            </Button>
                          )}
                          </>
                        )}
                        {factory.status === 'SUSPENDED' && (
                          <>
                          {can('factories.suspend') && (
                            <Button
                              size="sm"
                              variant="secondary"
                              onPress={() => setUnsuspendTarget(factory)}
                              isDisabled={!online || mutationPending}
                              className="rounded-xl font-medium flex items-center gap-1"
                            >
                              <LockOpen className="h-4 w-4" />
                              رفع مسدودی
                            </Button>
                          )}
                          </>
                        )}
                        {can('factories.changeOwner') && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onPress={() => { setNextOwnerId(''); setOwnerTarget(factory); }}
                            isDisabled={!online || mutationPending}
                            className="rounded-xl font-medium flex items-center gap-1"
                          >
                            <UserCog className="h-4 w-4" />
                            تغییر مدیر
                          </Button>
                        )}
                        {can('factories.delete') && (
                          <Button
                            size="sm"
                            variant="danger-soft"
                            isIconOnly
                            aria-label={`حذف واحد ${factory.name}`}
                            onPress={() => setDeleteTarget(factory)}
                            isDisabled={!online || mutationPending}
                            className="rounded-xl"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                      {factory.status === 'SUSPENDED' && factory.suspendedReason && (
                        <p className="mt-1 text-center text-xs text-danger" title={factory.suspendedReason}>
                          دلیل مسدودی: {factory.suspendedReason.length > 60 ? `${factory.suspendedReason.slice(0, 60)}…` : factory.suspendedReason}
                        </p>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
              </TableContent>
            </TableScrollContainer>
            </Table>
            </ResponsiveTable>
        </Card>
      )}

      {!factoriesQuery.isError && total > pageSize && (
        <div className="flex justify-center mt-4">
          <Pagination className="rounded-2xl">
            <Pagination.Content>
              <Pagination.Item>
                <Pagination.Previous
                  onPress={() => setPage((current) => Math.max(1, current - 1))}
                  isDisabled={page <= 1}
                >
                  <Pagination.PreviousIcon />
                </Pagination.Previous>
              </Pagination.Item>
              {Array.from({ length: pageCount }, (_, index) => index + 1).map((pageNumber) => (
                <Pagination.Item key={pageNumber}>
                  <Pagination.Link
                    isActive={pageNumber === page}
                    onPress={() => setPage(pageNumber)}
                  >
                    {pageNumber}
                  </Pagination.Link>
                </Pagination.Item>
              ))}
              <Pagination.Item>
                <Pagination.Next
                  onPress={() => setPage((current) => Math.min(pageCount, current + 1))}
                  isDisabled={page >= pageCount}
                >
                  <Pagination.NextIcon />
                </Pagination.Next>
              </Pagination.Item>
            </Pagination.Content>
          </Pagination>
        </div>
      )}

      {Boolean(detailId) && (
        <ModalBackdrop isOpen={Boolean(detailId)} onOpenChange={(open) => !open && setDetailId(null)} variant="blur">
          <ModalContainer size="lg">
            <ModalDialog className="rounded-2xl border border-default-200 dark:border-white/10 p-6 bg-background">
              <ModalHeader className="text-lg font-bold">جزئیات واحد صنعتی</ModalHeader>
              <ModalBody className="gap-4 max-h-[min(70dvh,48rem)] overflow-y-auto overscroll-contain">
                {detailQuery.isLoading && (
                  <div className="flex min-h-[200px] flex-col items-center justify-center gap-3">
                    <Spinner size="lg" />
                  </div>
                )}
                {detailQuery.isError && (
                  <Alert status="danger">
                    <AlertContent>
                      <AlertTitle>خطا</AlertTitle>
                      <AlertDescription>{factoryError(detailQuery.error, 'دریافت جزئیات واحد صنعتی ناموفق بود.')}</AlertDescription>
                    </AlertContent>
                  </Alert>
                )}
                {detailQuery.data && (
                  <div className="flex flex-col gap-4">
                    <div className="flex items-center gap-3 flex-wrap">
                      <h2 className="text-xl font-bold text-foreground">{detailQuery.data.name}</h2>
                      <Chip size="sm" color={(statusMeta[detailQuery.data.status] || { color: 'default' }).color} variant="soft" className="font-semibold">
                        {(statusMeta[detailQuery.data.status] || { label: detailQuery.data.status }).label}
                      </Chip>
                    </div>
                    <p className="text-sm text-foreground-600 leading-relaxed">{detailQuery.data.description || 'توضیحی ثبت نشده است.'}</p>
                    {detailQuery.data.rejectionReason && (
                      <Alert status="danger">
                        <AlertContent>
                          <AlertTitle>دلیل رد</AlertTitle>
                          <AlertDescription>{detailQuery.data.rejectionReason}</AlertDescription>
                        </AlertContent>
                      </Alert>
                    )}
                    {detailQuery.data.pendingChanges && typeof detailQuery.data.pendingChanges === 'object' && (
                      <Alert status="warning">
                        <AlertContent>
                          <AlertTitle>تغییرات در انتظار تایید</AlertTitle>
                          <AlertDescription>
                            <pre className="mt-2 overflow-x-auto text-xs whitespace-pre-wrap" dir="ltr">
                              {JSON.stringify(detailQuery.data.pendingChanges, null, 2)}
                            </pre>
                            <div className="mt-3 flex gap-2">
                              {can('factories.approve') && (
                                <Button
                                  size="sm"
                                  variant="primary"
                                  isDisabled={!online || mutationPending}
                                  onPress={() => runMutation({ type: 'approvePending', id: detailQuery.data.id })}
                                >
                                  تایید تغییرات
                                </Button>
                              )}
                              {can('factories.approve') && (
                                <Button
                                  size="sm"
                                  variant="danger-soft"
                                  isDisabled={!online || mutationPending}
                                  onPress={() => runMutation({ type: 'rejectPending', id: detailQuery.data.id })}
                                >
                                  رد تغییرات
                                </Button>
                              )}
                            </div>
                          </AlertDescription>
                        </AlertContent>
                      </Alert>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-default-50 dark:bg-default-100/30">
                      <DetailRow label="شماره قرارداد / مجوز">{detailQuery.data.licenseNumber}</DetailRow>
                      <DetailRow label="شناسه / شماره ملی">{detailQuery.data.nationalId}</DetailRow>
                      <DetailRow label="نوع فعالیت">{detailQuery.data.activityType}</DetailRow>
                      <DetailRow label="تعداد کارکنان">{detailQuery.data.employees === 0 ? '۰' : detailQuery.data.employees}</DetailRow>
                      <DetailRow label="شهرک صنعتی">{detailQuery.data.park?.name}</DetailRow>
                      <DetailRow label="مالک / مدیر">{detailQuery.data.manager?.name || detailQuery.data.owner?.name}</DetailRow>
                      <DetailRow label="تلفن همراه"><PhoneLinks phones={allPhones(detailQuery.data.phoneNumbers, detailQuery.data.phoneNumber, detailQuery.data.phoneNumber2)} /></DetailRow>
                      <DetailRow label="تلفن همراه مستاجر"><PhoneLinks phones={allPhones(detailQuery.data.tenantPhones)} /></DetailRow>
                      <DetailRow label="تلفن‌های ثابت"><PhoneLinks phones={allPhones(detailQuery.data.landlines, detailQuery.data.landline)} /></DetailRow>
                      <DetailRow label="مدیر عامل">{detailQuery.data.ceoName}</DetailRow>
                      <DetailRow label="شماره‌های مدیر عامل"><PhoneLinks phones={allPhones(detailQuery.data.ceoPhones)} /></DetailRow>
                      <DetailRow label="نمابر" ltr>{detailQuery.data.fax}</DetailRow>
                      <DetailRow label="ایمیل" ltr>{detailQuery.data.email}</DetailRow>
                      <DetailRow label="وب‌سایت" ltr>{detailQuery.data.website}</DetailRow>
                      <div className="sm:col-span-2"><DetailRow label="نشانی">{detailQuery.data.address}</DetailRow></div>
                      {detailQuery.data.reviewedBy && <DetailRow label="بررسی‌کننده">{detailQuery.data.reviewedBy.name}</DetailRow>}
                      {detailQuery.data.reviewedAt && <DetailRow label="زمان بررسی">{formatDate(detailQuery.data.reviewedAt)}</DetailRow>}
                    </div>
                  </div>
                )}
              </ModalBody>
              <ModalFooter>
                <Button variant="tertiary" onPress={() => setDetailId(null)} className="rounded-xl font-medium">
                  بستن
                </Button>
              </ModalFooter>
            </ModalDialog>
          </ModalContainer>
        </ModalBackdrop>
      )}

      {formOpen && (
        <ModalBackdrop isOpen={formOpen} onOpenChange={(open) => !open && closeForm()} variant="blur">
          <ModalContainer size="lg">
            <ModalDialog className="rounded-2xl border border-default-200 dark:border-white/10 p-6 bg-background">
              <ModalHeader className="text-lg font-bold">
                {editing ? `ویرایش پروفایل «${editing.name}»` : 'ثبت واحد صنعتی جدید'}
              </ModalHeader>
              <form onSubmit={submitForm}>
                <ModalBody className="gap-4 max-h-[min(70dvh,48rem)] overflow-y-auto overscroll-contain">
                  {!online && (
                    <Alert status="warning">
                      <AlertContent>
                        <AlertTitle>آفلاین</AlertTitle>
                        <AlertDescription>برای ثبت اطلاعات باید دوباره به اینترنت متصل شوید. ورودی‌های شما حفظ می‌شوند.</AlertDescription>
                      </AlertContent>
                    </Alert>
                  )}
                  {!editing && scopeQuery.isLoading && (
                    <Alert status="accent">
                      <AlertContent>
                        <AlertTitle>در حال دریافت</AlertTitle>
                        <AlertDescription>در حال دریافت شهرک‌ها و مالکان مجاز…</AlertDescription>
                      </AlertContent>
                    </Alert>
                  )}
                  {!editing && !scopeQuery.isLoading && parks.length === 0 && (
                    <Alert status="warning">
                      <AlertContent>
                        <AlertTitle>هشدار</AlertTitle>
                        <AlertDescription>شهرک فعالی برای ثبت واحد جدید در محدوده شما وجود ندارد.</AlertDescription>
                      </AlertContent>
                    </Alert>
                  )}
                  <FactoryFormFields form={form} setForm={setForm} editing={Boolean(editing)} parks={parks} owners={owners} disabled={mutationPending} />
                </ModalBody>
                <ModalFooter className="mt-4">
                  <Button variant="tertiary" onPress={closeForm} isDisabled={mutationPending} className="rounded-xl font-medium">
                    انصراف
                  </Button>
                  <Button type="submit" variant="primary" isDisabled={!online || (!editing && scopeQuery.isLoading) || mutationPending} className="rounded-xl font-bold px-6">
                    {mutationPending ? <Spinner size="sm" /> : (editing ? 'ذخیره تغییرات' : 'ثبت واحد صنعتی')}
                  </Button>
                </ModalFooter>
              </form>
            </ModalDialog>
          </ModalContainer>
        </ModalBackdrop>
      )}

      <ConfirmDialog
        open={Boolean(approveTarget)}
        title="تایید واحد صنعتی"
        description={approveTarget ? `درخواست واحد صنعتی «${approveTarget.name}» تایید شود؟ این تصمیم فقط برای همین واحد ثبت خواهد شد.` : ''}
        confirmLabel="تایید واحد صنعتی"
        loading={mutationPending}
        disabled={!online}
        onConfirm={() => { if (approveTarget) runMutation({ type: 'approve', id: approveTarget.id }); }}
        onClose={() => { if (!mutationPending) setApproveTarget(null); }}
      />
      <ConfirmDialog
        open={Boolean(rejectTarget)}
        title="رد واحد صنعتی"
        description={rejectTarget ? `دلیل رد درخواست «${rejectTarget.name}» را ثبت کنید. دلیل برای مالک قابل پیگیری خواهد بود.` : ''}
        requireReason
        reasonLabel="دلیل رد"
        confirmLabel="ثبت رد واحد صنعتی"
        confirmColor="danger"
        loading={mutationPending}
        disabled={!online}
        onConfirm={(reason) => { if (rejectTarget) runMutation({ type: 'reject', id: rejectTarget.id, reason }); }}
        onClose={() => { if (!mutationPending) setRejectTarget(null); }}
      />
      <ConfirmDialog
        open={Boolean(suspendTarget)}
        title="مسدودسازی واحد صنعتی"
        description={suspendTarget ? `با مسدودسازی «${suspendTarget.name}»، ثبت برگ خروج، درخواست جدید و مدیریت کارکنان برای این واحد متوقف می‌شود و دلیل برای مالک ارسال خواهد شد.` : ''}
        requireReason
        reasonLabel="دلیل مسدودسازی"
        confirmLabel="مسدود شود"
        confirmColor="danger"
        loading={mutationPending}
        disabled={!online}
        onConfirm={(reason) => { if (suspendTarget) runMutation({ type: 'suspend', id: suspendTarget.id, reason }); }}
        onClose={() => { if (!mutationPending) setSuspendTarget(null); }}
      />
      <ConfirmDialog
        open={Boolean(unsuspendTarget)}
        title="رفع مسدودی واحد صنعتی"
        description={unsuspendTarget ? `مسدودی «${unsuspendTarget.name}» برداشته شود؟ واحد دوباره به وضعیت فعال برمی‌گردد.` : ''}
        confirmLabel="رفع مسدودی"
        loading={mutationPending}
        disabled={!online}
        onConfirm={() => { if (unsuspendTarget) runMutation({ type: 'unsuspend', id: unsuspendTarget.id }); }}
        onClose={() => { if (!mutationPending) setUnsuspendTarget(null); }}
      />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="حذف واحد صنعتی"
        description={deleteTarget ? `«${deleteTarget.name}» برای همیشه حذف شود؟ اگر واحد سابقه داشته باشد، حذف فقط با تأیید دوبارهٔ مدیر سامانه انجام می‌شود؛ برای توقف موقت از «مسدودسازی» استفاده کنید.` : ''}
        confirmLabel="حذف دائمی"
        confirmColor="danger"
        loading={mutationPending}
        disabled={!online}
        onConfirm={() => { if (deleteTarget) runMutation({ type: 'delete', id: deleteTarget.id }); }}
        onClose={() => { if (!mutationPending) setDeleteTarget(null); }}
      >
        <ImpactList items={impact?.items} loading={impactLoading} />
      </ConfirmDialog>
      <ConfirmDialog
        open={Boolean(forceTarget)}
        title="حذف کامل واحد همراه با سوابق"
        description={forceTarget ? `${forceTarget.message} با ادامه، «${forceTarget.name}» همراه با برگ‌های خروج، قبض‌ها، درخواست‌ها، اطلاعیه‌ها و حساب کارمندانش از سامانه حذف می‌شود؛ فقط یک نسخهٔ بایگانی باقی می‌ماند و بازگرداندن خودکار ندارد.` : ''}
        confirmLabel="حذف همه"
        confirmColor="danger"
        loading={mutationPending}
        disabled={!online}
        onConfirm={() => { if (forceTarget) runMutation({ type: 'delete', id: forceTarget.id, force: true }); }}
        onClose={() => { if (!mutationPending) setForceTarget(null); }}
      >
        <ImpactList items={impact?.items} loading={impactLoading} />
      </ConfirmDialog>
      <ConfirmDialog
        open={Boolean(ownerTarget)}
        title="تغییر مالک / مدیر واحد"
        description={ownerTarget ? `مدیر فعلی «${ownerTarget.name}»: ${ownerTarget.manager?.name || ownerTarget.manager?.phoneNumber || '—'}. پس از تغییر، دسترسی مدیریت واحد به مدیر جدید منتقل می‌شود و به هر دو نفر پیامک ارسال خواهد شد.` : ''}
        confirmLabel="ثبت مدیر جدید"
        loading={mutationPending}
        disabled={!online || !nextOwnerId}
        onConfirm={() => { if (ownerTarget && nextOwnerId) runMutation({ type: 'changeOwner', id: ownerTarget.id, managerId: nextOwnerId }); }}
        onClose={() => { if (!mutationPending) setOwnerTarget(null); }}
      >
        {ownerTarget && impact && (
          <ImpactList items={[
            { effect: 'REMOVE', label: 'دسترسی مدیر فعلی', detail: `«${ownerTarget.manager?.name || '—'}» دیگر این واحد را نمی‌بیند و مدیریت نمی‌کند.` },
            ...movedWithOwner,
            { effect: 'KEEP', label: 'حساب مدیر فعلی', detail: 'حساب کاربری او حذف نمی‌شود.' },
          ]} />
        )}
        {ownerTarget && (
          owners.filter((owner) => owner.id !== ownerTarget.managerId).length === 0 ? (
            <p className="text-sm text-warning">کاربر «مالک واحد» تاییدشده دیگری در محدوده شما وجود ندارد؛ ابتدا حساب مالک جدید را ایجاد و تایید کنید.</p>
          ) : (
            <FormSelect
              label="مدیر جدید"
              value={nextOwnerId}
              onChange={setNextOwnerId}
              options={owners
                .filter((owner) => owner.id !== ownerTarget.managerId)
                .map((owner) => ({ value: owner.id, label: owner.name ? `${owner.name} (${owner.phoneNumber})` : owner.phoneNumber }))}
              isDisabled={mutationPending}
              placeholder="انتخاب مالک جدید..."
            />
          )
        )}
      </ConfirmDialog>
    </div>
  );
};

export default ManageFactoriesPage;

