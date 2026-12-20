import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Card,
  CardContent,
  Input,
  TextArea,
  Button,
  Label,
  Spinner,
} from '@heroui/react';
import { Building2 } from 'lucide-react';
import { factoryApi } from '../../services/api/factory.api';
import { publicApi } from '../../services/api/public.api';
import { useNotification } from '../../providers/NotificationProvider';
import { getErrorMessage } from '../../utils/apiError';
import { digitsOnly } from '../../utils/digits';
import { PhoneListInput } from '../../components/common/PhoneListInput';
import { cleanPhoneList, phoneListProblem } from '../../utils/phoneList';
import { SearchablePicker } from '../../components/common/SearchablePicker';

const emptyForm = {
  name: '',
  licenseNumber: '',
  nationalId: '',
  activityType: '',
  address: '',
  phoneNumbers: [''],
  tenantPhones: [''],
  landlines: [''],
  ceoPhones: [''],
  fax: '',
  email: '',
  website: '',
  description: '',
  ceoName: '',
  shopUrl: '',
  employees: '',
  parkId: '',
};

export const RegisterFactoryPage = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showNotification } = useNotification();
  const [form, setForm] = useState(emptyForm);

  const { data: parks = [], isLoading: loadingParks } = useQuery({
    queryKey: ['public', 'parks'],
    queryFn: () => publicApi.getParks().then((res) => res.data),
  });

  const mutation = useMutation({
    mutationFn: (payload) => factoryApi.registerFactory(payload),
    onSuccess: () => {
      showNotification('درخواست ثبت واحد صنعتی ارسال شد', 'success');
      queryClient.invalidateQueries({ queryKey: ['factories'] });
      navigate('/dashboard');
    },
    onError: (error) => showNotification(getErrorMessage(error, 'ثبت واحد صنعتی ناموفق بود'), 'error'),
  });

  const update = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const submit = (e) => {
    e.preventDefault();
    const required = ['name', 'licenseNumber', 'nationalId', 'activityType', 'address', 'parkId'];
    if (required.some((key) => !String(form[key] || '').trim())) {
      showNotification('لطفاً فیلدهای الزامی را تکمیل کنید', 'error');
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
    const phoneNumbers = cleanPhoneList(form.phoneNumbers);

    const ensureHttpUrl = (value, label) => {
      const trimmed = String(value || '').trim();
      if (!trimmed) return '';
      if (!/^https?:\/\//i.test(trimmed)) {
        showNotification(`آدرس ${label} باید با http:// یا https:// شروع شود`, 'error');
        return null;
      }
      try {
        // eslint-disable-next-line no-new
        new URL(trimmed);
      } catch {
        showNotification(`آدرس ${label} معتبر نیست`, 'error');
        return null;
      }
      return trimmed;
    };

    const website = ensureHttpUrl(form.website, 'وب‌سایت');
    if (website === null) return;
    const shopUrl = ensureHttpUrl(form.shopUrl, 'فروشگاه آنلاین');
    if (shopUrl === null) return;

    const payload = {
      name: form.name.trim(),
      licenseNumber: form.licenseNumber.trim(),
      nationalId: form.nationalId.trim(),
      activityType: form.activityType.trim(),
      address: form.address.trim(),
      phoneNumber: phoneNumbers[0],
      phoneNumbers,
      landlines: cleanPhoneList(form.landlines),
      ceoPhones: cleanPhoneList(form.ceoPhones),
      tenantPhones: cleanPhoneList(form.tenantPhones),
      parkId: form.parkId,
    };
    ['fax', 'email', 'description', 'ceoName'].forEach((key) => {
      const value = form[key]?.trim();
      if (value) payload[key] = value;
    });
    if (website) payload.website = website;
    if (shopUrl) payload.shopUrl = shopUrl;
    if (form.employees !== '') payload.employees = Number(form.employees);
    mutation.mutate(payload);
  };

  const normalizeUrlField = (key) => {
    const raw = String(form[key] || '').trim();
    if (!raw || /^https?:\/\//i.test(raw)) return;
    update(key, `https://${raw}`);
  };

  return (
    <div className="mx-auto max-w-3xl animate-fade-in">

      <Card className="rounded-3xl border border-default-200 shadow-sm">
        <CardContent className="gap-6 p-5 sm:p-7">
          <div className="flex items-center gap-3 border-b border-default-100 pb-4">
            <div className="rounded-2xl bg-[var(--color-brand-soft)] p-2.5 text-[var(--color-brand)]">
              <Building2 className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold">ثبت واحد صنعتی جدید</h1>
              <p className="mt-0.5 text-xs text-foreground-500">پس از ارسال، درخواست شما توسط مدیریت شهرک بررسی می‌شود.</p>
            </div>
          </div>

          <form onSubmit={submit} className="flex flex-col gap-6">
            <section className="grid gap-4 sm:grid-cols-2">
              <h2 className="sm:col-span-2 text-sm font-semibold text-[var(--color-brand)]">اطلاعات اصلی</h2>
              <Field label="نام واحد صنعتی" required>
                <Input value={form.name} onChange={(e) => update('name', e.target.value)} required className="rounded-xl" />
              </Field>
              <SearchablePicker
                label="شهرک صنعتی"
                required
                value={form.parkId}
                onChange={(value) => update('parkId', String(value || ''))}
                options={parks.map((park) => ({ value: park.id, label: park.name, hint: park.city || undefined }))}
                disabled={loadingParks}
                placeholder="انتخاب شهرک"
                searchPlaceholder="جستجوی شهرک..."
              />
              <Field label="شماره قرارداد / مجوز" required>
                <Input value={form.licenseNumber} onChange={(e) => update('licenseNumber', e.target.value)} required className="rounded-xl" />
              </Field>
              <Field label="شناسه / شماره ملی" required>
                <Input dir="ltr" value={form.nationalId} onChange={(e) => update('nationalId', digitsOnly(e.target.value, 11))} required className="rounded-xl" />
              </Field>
              <Field label="نوع فعالیت" required>
                <Input value={form.activityType} onChange={(e) => update('activityType', e.target.value)} required className="rounded-xl" />
              </Field>
              <Field label="نام مدیرعامل">
                <Input value={form.ceoName} onChange={(e) => update('ceoName', e.target.value)} className="rounded-xl" />
              </Field>
            </section>

            <section className="grid gap-4 sm:grid-cols-2">
              <h2 className="sm:col-span-2 text-sm font-semibold text-[var(--color-brand)]">تماس و آدرس</h2>
              <Field label="نشانی" required className="sm:col-span-2">
                <TextArea value={form.address} onChange={(e) => update('address', e.target.value)} required rows={2} className="rounded-xl" />
              </Field>
              <div className="sm:col-span-2">
                <PhoneListInput
                  label="تلفن همراه"
                  required
                  values={form.phoneNumbers}
                  onChange={(values) => update('phoneNumbers', values)}
                  addLabel="افزودن تلفن همراه"
                />
              </div>
              <div className="sm:col-span-2">
                <PhoneListInput
                  label="تلفن همراه مستاجر"
                  values={form.tenantPhones}
                  onChange={(values) => update('tenantPhones', values)}
                  addLabel="افزودن تلفن همراه مستاجر"
                  hint="اختیاری"
                />
              </div>
              <div className="sm:col-span-2">
                <PhoneListInput
                  label="تلفن‌های ثابت"
                  values={form.landlines}
                  onChange={(values) => update('landlines', values)}
                  placeholder="02112345678"
                  addLabel="افزودن تلفن ثابت"
                />
              </div>
              <div className="sm:col-span-2">
                <PhoneListInput
                  label="شماره‌های مدیر عامل"
                  values={form.ceoPhones}
                  onChange={(values) => update('ceoPhones', values)}
                  addLabel="افزودن شماره مدیر عامل"
                />
              </div>
              <Field label="فکس">
                <Input dir="ltr" value={form.fax} onChange={(e) => update('fax', e.target.value)} className="rounded-xl" />
              </Field>
              <Field label="ایمیل">
                <Input dir="ltr" type="email" value={form.email} onChange={(e) => update('email', e.target.value)} className="rounded-xl" />
              </Field>
              <Field label="تعداد پرسنل">
                <Input type="number" min="0" value={form.employees} onChange={(e) => update('employees', e.target.value)} className="rounded-xl" />
              </Field>
            </section>

            <section className="grid gap-4">
              <h2 className="text-sm font-semibold text-[var(--color-brand)]">اطلاعات تکمیلی</h2>
              <Field label="وب‌سایت">
                <Input
                  dir="ltr"
                  type="url"
                  value={form.website}
                  onChange={(e) => update('website', e.target.value)}
                  onBlur={() => normalizeUrlField('website')}
                  placeholder="https://example.com"
                  className="rounded-xl"
                />
                <p className="mt-1 text-[11px] text-foreground-400">باید با http:// یا https:// شروع شود</p>
              </Field>
              <Field label="آدرس فروشگاه آنلاین">
                <Input
                  dir="ltr"
                  type="url"
                  value={form.shopUrl}
                  onChange={(e) => update('shopUrl', e.target.value)}
                  onBlur={() => normalizeUrlField('shopUrl')}
                  placeholder="https://shop.example.com"
                  className="rounded-xl"
                />
                <p className="mt-1 text-[11px] text-foreground-400">باید با http:// یا https:// شروع شود</p>
              </Field>
              <Field label="توضیحات">
                <TextArea value={form.description} onChange={(e) => update('description', e.target.value)} rows={3} className="rounded-xl" />
              </Field>
            </section>

            <div className="flex justify-end gap-3">
              <Button variant="tertiary" onPress={() => navigate('/dashboard')} isDisabled={mutation.isPending}>انصراف</Button>
              <Button type="submit" variant="primary" className="min-w-32 font-bold" isDisabled={mutation.isPending}>
                {mutation.isPending ? <Spinner size="sm" /> : 'ثبت درخواست'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};

const Field = ({ label, required, children, className = '' }) => (
  <div className={`flex flex-col gap-1 ${className}`}>
    <Label className="text-xs font-medium text-foreground-600">
      {label}{required ? ' *' : ''}
    </Label>
    {children}
  </div>
);

export default RegisterFactoryPage;
