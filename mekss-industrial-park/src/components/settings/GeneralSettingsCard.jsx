import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Input, Spinner } from '@heroui/react';
import { Globe2 } from 'lucide-react';
import { settingsApi } from '../../services/api/settings.api';
import { useNotification } from '../../providers/NotificationProvider';
import { getErrorMessage } from '../../utils/apiError';
import { SettingsField, SettingsQueryState, SettingsSection } from './SettingsSection';
import { PhoneListInput } from '../common/PhoneListInput';
import { cleanPhoneList, phoneRows, splitPhones } from '../../utils/phoneList';

/** @type {Array<{ key: string, label: string, dir?: string, inputMode?: any, placeholder: string }>} */
const CONTACT_FIELDS = [
  { key: 'email', label: 'ایمیل پشتیبانی', dir: 'ltr', inputMode: 'email', placeholder: 'support@karoum.ir' },
  { key: 'instagram', label: 'اینستاگرام (آدرس کامل)', dir: 'ltr', placeholder: 'https://instagram.com/...' },
  { key: 'telegram', label: 'تلگرام (آدرس کامل)', dir: 'ltr', placeholder: 'https://t.me/...' },
  { key: 'address', label: 'نشانی دفتر', placeholder: '' },
];

/** Several numbers in one stored text field, separated by commas. */
const PHONE_FIELDS = [
  { key: 'phone', label: 'تلفن‌های ثابت', placeholder: '07100000000', addLabel: 'افزودن تلفن ثابت' },
  { key: 'mobile', label: 'تلفن‌های همراه پشتیبانی', placeholder: '09123456789', addLabel: 'افزودن تلفن همراه' },
];
const joinPhones = (values) => cleanPhoneList(values).join('، ') || null;

const GeneralForm = ({ settings }) => {
  const { showNotification } = useNotification();
  const queryClient = useQueryClient();
  const initial = {
    siteUrl: settings.siteUrlSource === 'database' ? settings.siteUrl : '',
    ...Object.fromEntries(CONTACT_FIELDS.map(({ key }) => [key, settings.contact?.[key] || ''])),
    ...Object.fromEntries(PHONE_FIELDS.map(({ key }) => [key, phoneRows(splitPhones(settings.contact?.[key]))])),
  };
  const [form, setForm] = useState(initial);
  const dirty = Object.keys(initial).some((key) => JSON.stringify(form[key]) !== JSON.stringify(initial[key]));
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const save = useMutation({
    mutationFn: () => settingsApi.updateGeneral({
      siteUrl: form.siteUrl.trim() || null,
      contact: {
        ...Object.fromEntries(CONTACT_FIELDS.map(({ key }) => [key, form[key].trim() || null])),
        ...Object.fromEntries(PHONE_FIELDS.map(({ key }) => [key, joinPhones(form[key])])),
      },
    }),
    onSuccess: (res) => {
      queryClient.setQueryData(['settings', 'general'], res.data);
      queryClient.invalidateQueries({ queryKey: ['settings', 'payment'] });
      queryClient.invalidateQueries({ queryKey: ['public', 'site-info'] });
      showNotification('اطلاعات سایت ذخیره شد', 'success');
    },
    onError: (err) => {
      const data = /** @type {any} */ (err)?.response?.data;
      const details = Array.isArray(data?.message) ? data.message.join('، ') : null;
      showNotification(details || getErrorMessage(err, 'ذخیره اطلاعات سایت ناموفق بود'), 'error');
    },
  });

  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <SettingsField
        label="آدرس سایت"
        hint={`برای بازگشت از درگاه پرداخت و لینک‌ها استفاده می‌شود. خالی = مقدار سرور (${settings.siteUrlSource === 'env' ? settings.siteUrl : 'FRONTEND_URL'}).`}
      >
        <Input aria-label="آدرس سایت" value={form.siteUrl} onChange={set('siteUrl')} dir="ltr" placeholder="https://karoum.ir" className="rounded-xl" />
      </SettingsField>

      <div>
        <h3 className="text-sm font-bold text-foreground">اطلاعات تماس</h3>
        <p className="mt-1 text-xs text-foreground-500">در صفحه «درباره ما» به کاربران نمایش داده می‌شود؛ فیلد خالی نمایش داده نمی‌شود.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {PHONE_FIELDS.map(({ key, label, placeholder, addLabel }) => (
          <PhoneListInput
            key={key}
            label={label}
            values={form[key]}
            onChange={(values) => setForm((f) => ({ ...f, [key]: values }))}
            placeholder={placeholder}
            addLabel={addLabel}
          />
        ))}
        {CONTACT_FIELDS.map(({ key, label, dir, inputMode, placeholder }) => (
          <SettingsField key={key} label={label}>
            <Input aria-label={label} value={form[key]} onChange={set(key)} dir={dir} inputMode={inputMode} placeholder={placeholder} className="rounded-xl" />
          </SettingsField>
        ))}
      </div>

      <div className="flex justify-end">
        <Button type="submit" variant="primary" className="font-bold" isDisabled={!dirty || save.isPending}>
          {save.isPending ? <Spinner size="sm" /> : 'ذخیره اطلاعات سایت'}
        </Button>
      </div>
    </form>
  );
};

/** Super-admin: the site's public address and the contact details shown to users. */
export const GeneralSettingsCard = () => {
  const { data, isLoading, isError, error, dataUpdatedAt } = useQuery({
    queryKey: ['settings', 'general'],
    queryFn: () => settingsApi.getGeneral().then((res) => res.data),
  });
  return (
    <SettingsSection icon={Globe2} title="اطلاعات سایت" description="آدرس عمومی سامانه و راه‌های تماس با پشتیبانی." testId="general-settings">
      <SettingsQueryState isLoading={isLoading} isError={isError} error={error} getErrorMessage={getErrorMessage} fallback="دریافت اطلاعات سایت ناموفق بود." />
      {data && <GeneralForm key={dataUpdatedAt} settings={data} />}
    </SettingsSection>
  );
};

export default GeneralSettingsCard;
