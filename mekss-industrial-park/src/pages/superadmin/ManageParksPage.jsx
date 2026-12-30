import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, Table, TableContent, TableScrollContainer, TableHeader, TableColumn, TableBody, TableRow, TableCell, Button, Chip, Input, ModalBackdrop, ModalContainer, ModalDialog, ModalHeader, ModalBody, ModalFooter, Skeleton, Alert, AlertContent, AlertTitle, AlertDescription, Spinner } from '@heroui/react';
import { Plus, Pencil, Trash2, MapPin, Power } from 'lucide-react';
import { parkApi } from '../../services/api/park.api';
import { usePermissions } from '../../hooks/usePermissions';
import { useNotification } from '../../providers/NotificationProvider';
import { getErrorMessage } from '../../utils/apiError';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { EmptyState } from '../../components/common/EmptyState';
import IranProvinceCityFields from '../../components/common/IranProvinceCityFields';
import { toPersistedLocation } from '../../utils/iranLocations';
import { ResponsiveTable } from '../../components/common/ResponsiveTable';
import { PhoneListInput } from '../../components/common/PhoneListInput';
import { allPhones, cleanPhoneList, phoneRows } from '../../utils/phoneList';
import { validateParkForm } from '../../utils/parkForm';

const EMPTY_FORM = { name: '', province: '', city: '', address: '', phoneNumbers: [''], guardPhones: [''], ceoName: '', ceoPhones: [''] };

const PhoneLines = ({ phones, gate }) => (
  <div className="flex flex-col gap-0.5" dir="ltr">
    {phones.length ? phones.map((phone) => <span key={phone} className="tabular-nums">{phone}</span>) : <span>—</span>}
    {gate.map((phone) => (
      <span key={`gate-${phone}`} className="text-[11px] text-foreground-500 tabular-nums" dir="rtl">نگهبانی: <span dir="ltr">{phone}</span></span>
    ))}
  </div>
);

const FieldError = ({ message }) => (message ? <span className="text-[11px] font-medium text-danger">{message}</span> : null);

export const ManageParksPage = () => {
  const [formOpen, setFormOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [statusTarget, setStatusTarget] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [showErrors, setShowErrors] = useState(false);
  const { showNotification } = useNotification();
  const { can } = usePermissions();
  const queryClient = useQueryClient();

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['parks'],
    queryFn: () => parkApi.getParks({ pageSize: 100 }).then((res) => res.data),
  });

  const createMutation = useMutation({
    mutationFn: (/** @type {typeof formData} */ payload) => parkApi.createPark(payload),
    onSuccess: () => {
      showNotification('شهرک صنعتی با موفقیت ایجاد شد', 'success');
      setFormOpen(false);
      resetForm();
      queryClient.invalidateQueries({ queryKey: ['parks'] });
    },
    onError: (err) => showNotification(getErrorMessage(err, 'ایجاد شهرک ناموفق بود'), 'error'),
  });

  const updateMutation = useMutation({
    mutationFn: (/** @type {{id: string, data: typeof formData}} */ { id, data }) => parkApi.updatePark(id, data),
    onSuccess: () => {
      showNotification('شهرک صنعتی با موفقیت ویرایش شد', 'success');
      setFormOpen(false);
      resetForm();
      queryClient.invalidateQueries({ queryKey: ['parks'] });
    },
    onError: (err) => showNotification(getErrorMessage(err, 'ویرایش شهرک ناموفق بود'), 'error'),
  });

  const statusMutation = useMutation({
    mutationFn: (/** @type {{id: string, status: 'ACTIVE' | 'INACTIVE'}} */ { id, status }) => parkApi.updatePark(id, { status }),
    onSuccess: (_res, { status }) => {
      showNotification(status === 'ACTIVE' ? 'شهرک فعال شد' : 'شهرک غیرفعال شد', 'success');
      setStatusTarget(null);
      queryClient.invalidateQueries({ queryKey: ['parks'] });
    },
    onError: (err) => showNotification(getErrorMessage(err, 'تغییر وضعیت شهرک ناموفق بود'), 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => parkApi.deletePark(id),
    onSuccess: () => {
      showNotification('شهرک صنعتی حذف شد', 'success');
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ['parks'] });
    },
    onError: (err) => showNotification(getErrorMessage(err, 'حذف شهرک ناموفق بود'), 'error'),
  });

  const parks = Array.isArray(data) ? data : data?.items || [];

  const resetForm = () => {
    setFormData(EMPTY_FORM);
    setEditTarget(null);
    setShowErrors(false);
  };

  const startEdit = (park) => {
    setFormData({
      name: park.name || '',
      province: park.province || '',
      city: park.city || '',
      address: park.address || '',
      phoneNumbers: phoneRows(park.phoneNumbers, park.phoneNumber),
      // A gate number equal to the office number was the old "same as park" default: show it empty.
      guardPhones: phoneRows(
        (park.guardPhones || []).filter((phone) => !(park.guardPhones.length === 1 && phone === park.phoneNumber)),
        park.guardPhone && park.guardPhone !== park.phoneNumber ? park.guardPhone : null,
      ),
      ceoName: park.ceoName || '',
      ceoPhones: phoneRows(park.ceoPhones),
    });
    setEditTarget(park.id);
    setShowErrors(false);
    setFormOpen(true);
  };

  const formErrors = validateParkForm(formData);
  const visibleErrors = showErrors ? formErrors : {};
  const setField = (field, value) => setFormData((current) => ({ ...current, [field]: value }));

  const handleSubmit = () => {
    if (Object.keys(formErrors).length > 0) {
      setShowErrors(true);
      showNotification(Object.values(formErrors)[0], 'error');
      return;
    }
    const location = toPersistedLocation(formData.province, formData.city);
    const phoneNumbers = cleanPhoneList(formData.phoneNumbers);
    const guardPhones = cleanPhoneList(formData.guardPhones);
    const payload = {
      name: formData.name.trim(),
      province: location.province,
      city: location.city,
      address: formData.address.trim(),
      phoneNumbers,
      phoneNumber: phoneNumbers[0],
      // No gate number: the park office number answers the gate, as before.
      guardPhones: guardPhones.length ? guardPhones : [phoneNumbers[0]],
      guardPhone: guardPhones[0] || phoneNumbers[0],
      ceoName: formData.ceoName.trim() || null,
      ceoPhones: cleanPhoneList(formData.ceoPhones),
    };
    if (editTarget) {
      updateMutation.mutate({ id: editTarget, data: payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const saving = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="flex flex-col gap-6 animate-fade-in">
      <div className="page-toolbar">
        <h1 className="text-xl font-bold text-foreground sm:text-2xl">مدیریت شهرک‌های صنعتی</h1>
        {can('parks.create') && (
          <Button variant="primary" onPress={() => { resetForm(); setFormOpen(true); }} className="flex w-full items-center justify-center gap-2 sm:w-auto">
            <Plus className="h-4 w-4" />
            افزودن شهرک جدید
          </Button>
        )}
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex flex-col gap-2 p-4">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-12 rounded-lg" />
              ))}
            </div>
          ) : isError ? (
            <Alert status="danger">
              <AlertContent>
                <AlertTitle>خطا در دریافت اطلاعات</AlertTitle>
                <AlertDescription>{getErrorMessage(error, 'دریافت لیست شهرک‌ها ناموفق بود.')}</AlertDescription>
              </AlertContent>
            </Alert>
          ) : parks.length === 0 ? (
            <EmptyState
              icon={<MapPin className="h-6 w-6" />}
              title="هنوز شهرک صنعتی ثبت نشده است"
              description="با دکمه «افزودن شهرک جدید» می‌توانید اولین شهرک صنعتی را ثبت کنید."
            />
          ) : (
            <ResponsiveTable>
            <Table>
              <TableScrollContainer>
              <TableContent aria-label="شهرک‌های صنعتی">
              <TableHeader>
                <TableColumn isRowHeader>نام شهرک</TableColumn>
                <TableColumn>موقعیت</TableColumn>
                <TableColumn>تلفن‌ها</TableColumn>
                <TableColumn>وضعیت</TableColumn>
                <TableColumn>عملیات</TableColumn>
              </TableHeader>
              <TableBody>
                {parks.map((park) => (
                  <TableRow key={park.id} id={park.id}>
                    <TableCell>{park.name}</TableCell>
                    <TableCell>{park.province} - {park.city}</TableCell>
                    <TableCell><PhoneLines phones={allPhones(park.phoneNumbers, park.phoneNumber)} gate={allPhones(park.guardPhones, park.guardPhone).filter((phone) => phone !== park.phoneNumber)} /></TableCell>
                    <TableCell>
                      <Chip color={park.status === 'ACTIVE' ? 'success' : 'default'} size="sm" variant="soft">
                        {park.status === 'ACTIVE' ? 'فعال' : 'غیرفعال'}
                      </Chip>
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        {can('parks.update') && (
                          <Button variant="tertiary" size="sm" isIconOnly aria-label={`ویرایش ${park.name}`} onPress={() => startEdit(park)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                        )}
                        {can('parks.update') && (
                          <Button
                            variant="tertiary"
                            size="sm"
                            isIconOnly
                            aria-label={park.status === 'ACTIVE' ? `غیرفعال کردن ${park.name}` : `فعال کردن ${park.name}`}
                            onPress={() => setStatusTarget(park)}
                          >
                            <Power className={`h-4 w-4 ${park.status === 'ACTIVE' ? 'text-warning-600' : 'text-success-600'}`} />
                          </Button>
                        )}
                        {can('parks.delete') && (
                          <Button variant="danger-soft" size="sm" isIconOnly aria-label={`حذف ${park.name}`} onPress={() => setDeleteTarget(park.id)}>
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
          )}
        </CardContent>
      </Card>

      {formOpen && (
        <ModalBackdrop isOpen={formOpen} onOpenChange={(open) => !open && setFormOpen(false)} variant="blur">
          <ModalContainer size="lg">
            <ModalDialog className="max-h-[min(92dvh,44rem)] overflow-y-auto rounded-2xl border border-default-200 bg-background p-4 sm:p-6 dark:border-white/10">
              <ModalHeader className="text-lg font-bold">{editTarget ? 'ویرایش شهرک صنعتی' : 'افزودن شهرک صنعتی جدید'}</ModalHeader>
              <ModalBody>
                <form
                  noValidate
                  className="flex flex-col gap-4"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (!saving) handleSubmit();
                  }}
                >
                  <div className="flex flex-col gap-1">
                    <label htmlFor="park-name" className="text-xs font-medium text-foreground-600">نام شهرک<span className="ms-0.5 text-danger" aria-hidden="true">*</span></label>
                    <Input id="park-name" value={formData.name} onChange={(e) => setField('name', e.target.value)} variant="primary" maxLength={160} placeholder="مثلاً شهرک صنعتی شمس‌آباد" aria-invalid={visibleErrors.name ? true : undefined} />
                    <FieldError message={visibleErrors.name} />
                  </div>
                  <IranProvinceCityFields
                    province={formData.province}
                    city={formData.city}
                    provinceError={visibleErrors.province}
                    cityError={visibleErrors.city}
                    onProvinceChange={(province) => setField('province', province)}
                    onCityChange={(city) => setField('city', city)}
                  />
                  <div className="flex flex-col gap-1">
                    <label htmlFor="park-address" className="text-xs font-medium text-foreground-600">آدرس<span className="ms-0.5 text-danger" aria-hidden="true">*</span></label>
                    <Input id="park-address" value={formData.address} onChange={(e) => setField('address', e.target.value)} variant="primary" maxLength={240} placeholder="کیلومتر ...، جاده ..." aria-invalid={visibleErrors.address ? true : undefined} />
                    <FieldError message={visibleErrors.address} />
                  </div>
                  <PhoneListInput
                    id="park-phone"
                    label="شماره‌های تماس شهرک"
                    required
                    values={formData.phoneNumbers}
                    onChange={(values) => setField('phoneNumbers', values)}
                    placeholder="02112345678"
                    addLabel="افزودن شماره شهرک"
                    error={visibleErrors.phoneNumbers}
                  />
                  <PhoneListInput
                    id="park-guard-phone"
                    label="شماره‌های نگهبانی"
                    values={formData.guardPhones}
                    onChange={(values) => setField('guardPhones', values)}
                    placeholder="همان شماره شهرک"
                    addLabel="افزودن شماره نگهبانی"
                    hint="اختیاری؛ اگر خالی بماند شماره اول شهرک برای نگهبانی استفاده می‌شود. پیامک‌های نگهبانی به همه شماره‌های موبایل این فهرست ارسال می‌شود."
                    error={visibleErrors.guardPhones}
                  />
                  <div className="flex flex-col gap-3 rounded-2xl border border-default-200 p-3 dark:border-white/10">
                    <div className="flex flex-col gap-1">
                      <label htmlFor="park-ceo-name" className="text-xs font-medium text-foreground-600">نام شرکت خدماتی شهرک</label>
                      <Input id="park-ceo-name" value={formData.ceoName} onChange={(e) => setField('ceoName', e.target.value)} variant="primary" maxLength={120} placeholder="اختیاری" aria-invalid={visibleErrors.ceoName ? true : undefined} />
                      <FieldError message={visibleErrors.ceoName} />
                    </div>
                    <PhoneListInput
                      id="park-ceo-phone"
                      label="شماره‌های شرکت خدماتی شهرک"
                      values={formData.ceoPhones}
                      onChange={(values) => setField('ceoPhones', values)}
                      addLabel="افزودن شماره مدیر عامل"
                      error={visibleErrors.ceoPhones}
                    />
                  </div>
                  <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
                </form>
              </ModalBody>
              <ModalFooter className="mt-4">
                <Button variant="tertiary" onPress={() => setFormOpen(false)} isDisabled={saving}>انصراف</Button>
                <Button variant="primary" onPress={handleSubmit} isDisabled={saving}>
                  {saving ? <Spinner size="sm" /> : editTarget ? 'ذخیره تغییرات' : 'افزودن'}
                </Button>
              </ModalFooter>
            </ModalDialog>
          </ModalContainer>
        </ModalBackdrop>
      )}

      <ConfirmDialog
        open={Boolean(statusTarget)}
        title={statusTarget?.status === 'ACTIVE' ? 'غیرفعال کردن شهرک' : 'فعال کردن شهرک'}
        description={statusTarget?.status === 'ACTIVE'
          ? `با غیرفعال شدن «${statusTarget?.name}»، ثبت واحد صنعتی جدید در آن و انتخاب آن در فرم‌ها ممکن نیست. اطلاعات و واحدهای فعلی دست نمی‌خورند و هر زمان می‌توانید دوباره فعالش کنید.`
          : `«${statusTarget?.name || ''}» دوباره فعال می‌شود و در فرم‌ها قابل انتخاب خواهد بود.`}
        confirmLabel={statusTarget?.status === 'ACTIVE' ? 'غیرفعال کن' : 'فعال کن'}
        confirmColor={statusTarget?.status === 'ACTIVE' ? 'danger' : 'primary'}
        loading={statusMutation.isPending}
        onConfirm={() => statusTarget && statusMutation.mutate({ id: statusTarget.id, status: statusTarget.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' })}
        onClose={() => setStatusTarget(null)}
      />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="حذف شهرک صنعتی"
        description="آیا از حذف این شهرک صنعتی اطمینان دارید؟ این عمل قابل بازگشت نیست."
        confirmLabel="حذف"
        confirmColor="danger"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
};

export default ManageParksPage;
