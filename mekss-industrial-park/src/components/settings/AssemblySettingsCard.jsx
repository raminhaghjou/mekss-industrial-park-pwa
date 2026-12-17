import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Input, Spinner } from '@heroui/react';
import { Gavel, RotateCcw } from 'lucide-react';
import { settingsApi } from '../../services/api/settings.api';
import { SettingToggle } from '../common/SettingToggle';
import { RulesEditor } from '../../pages/assemblies/components/RulesEditor';
import { useNotification } from '../../providers/NotificationProvider';
import { getErrorMessage } from '../../utils/apiError';
import { toAsciiDigits } from '../../utils/digits';
import { SettingsField, SettingsQueryState, SettingsSection, StatusPill, ToggleRow } from './SettingsSection';

const LIMITS = [
  { key: 'portalTtlHours', label: 'اعتبار ورود پیامکی به مجمع (ساعت)', min: 1, max: 72, hint: 'برای نماینده، وکیل و اعضای هیئت‌رئیسه بدون حساب کاربری؛ با پایان جلسه هم بسته می‌شود.' },
  { key: 'otpTtlMinutes', label: 'اعتبار کد تایید پیامکی (دقیقه)', min: 1, max: 30, hint: 'کد ورود به مجمع و تایید نمایندگی.' },
  { key: 'otpMaxAttempts', label: 'تعداد مجاز ورود کد اشتباه', min: 1, max: 10, hint: 'پس از آن کد باطل می‌شود و باید کد تازه گرفت.' },
];

const sameRules = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const AssemblyForm = ({ settings }) => {
  const { showNotification } = useNotification();
  const queryClient = useQueryClient();
  const initial = {
    enabled: Boolean(settings.enabled),
    portalTtlHours: String(settings.portalTtlHours),
    otpTtlMinutes: String(settings.otpTtlMinutes),
    otpMaxAttempts: String(settings.otpMaxAttempts),
  };
  const [form, setForm] = useState(initial);
  const [rules, setRules] = useState(settings.defaultRules);
  const numbers = Object.fromEntries(LIMITS.map(({ key }) => [key, Number(toAsciiDigits(form[key]).trim())]));
  const invalid = LIMITS.filter(({ key, min, max }) => !Number.isInteger(numbers[key]) || numbers[key] < min || numbers[key] > max);
  const rulesChanged = !sameRules(rules, settings.defaultRules);
  const dirty = Object.keys(initial).some((key) => form[key] !== initial[key]) || rulesChanged;

  const save = useMutation({
    mutationFn: () => settingsApi.updateAssemblies({
      enabled: form.enabled,
      ...numbers,
      ...(rulesChanged ? { defaultRules: sameRules(rules, settings.statutoryDefaults) ? null : rules } : {}),
    }),
    onSuccess: (res) => {
      queryClient.setQueryData(['settings', 'assemblies'], res.data);
      queryClient.invalidateQueries({ queryKey: ['features'] });
      showNotification(res.data?.enabled ? 'سامانه مجامع فعال است و تنظیمات ذخیره شد' : 'سامانه مجامع غیرفعال شد و تنظیمات ذخیره شد', 'success');
    },
    onError: (err) => {
      const data = /** @type {any} */ (err)?.response?.data;
      const details = Array.isArray(data?.message) ? data.message.join('، ') : null;
      showNotification(details || getErrorMessage(err, 'ذخیره تنظیمات مجامع ناموفق بود'), 'error');
    },
  });

  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <ToggleRow
        title="فعال بودن سامانه مجامع"
        description="با خاموش کردن، منو و صفحات مجامع برای همه پنهان می‌شود و هیچ داده‌ای پاک نمی‌شود؛ روشن کردن دوباره نیازی به راه‌اندازی مجدد سرور ندارد."
        control={<SettingToggle checked={form.enabled} label="فعال بودن سامانه مجامع" onChange={(on) => setForm((f) => ({ ...f, enabled: on }))} />}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        {LIMITS.map(({ key, label, hint, min, max }) => (
          <SettingsField key={key} label={label} hint={`${hint} (${min.toLocaleString('fa-IR')} تا ${max.toLocaleString('fa-IR')})`}>
            <Input
              aria-label={label}
              value={form[key]}
              onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
              dir="ltr"
              inputMode="numeric"
              className="rounded-xl"
            />
          </SettingsField>
        ))}
      </div>
      {invalid.length > 0 && (
        <p className="text-xs font-semibold text-danger-600">مقدار {invalid.map((item) => `«${item.label}»`).join('، ')} خارج از بازه مجاز است.</p>
      )}

      <section className="flex flex-col gap-3 rounded-2xl border border-default-200 p-4 dark:border-white/10" aria-labelledby="assembly-default-rules">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="assembly-default-rules" className="text-sm font-bold text-foreground">قواعد پیش‌فرض رأی‌گیری و حد نصاب</h3>
          <Button type="button" size="sm" variant="tertiary" onPress={() => setRules(settings.statutoryDefaults)}>
            <RotateCcw className="h-3.5 w-3.5" /> مقادیر قانون تجارت
          </Button>
        </div>
        <p className="text-xs leading-6 text-foreground-500">
          پروفایل هر شرکت خدماتی جدید با این قواعد ساخته می‌شود. هر شرکت در «مجامع ← شرکت‌ها و سهامداران» قواعد خود را ویرایش و تأیید می‌کند؛
          تغییر این بخش روی شرکت‌های موجود و مجامع در جریان اثری ندارد.
        </p>
        <RulesEditor rules={rules} onChange={setRules} />
      </section>

      <div className="flex justify-end">
        <Button type="submit" variant="primary" className="font-bold" isDisabled={!dirty || invalid.length > 0 || save.isPending}>
          {save.isPending ? <Spinner size="sm" /> : 'ذخیره تنظیمات مجامع'}
        </Button>
      </div>
    </form>
  );
};

/** Super-admin: switch the general-assemblies module, its SMS sign-in limits and default rules. */
export const AssemblySettingsCard = () => {
  const { data, isLoading, isError, error, dataUpdatedAt } = useQuery({
    queryKey: ['settings', 'assemblies'],
    queryFn: () => settingsApi.getAssemblies().then((res) => res.data),
  });
  return (
    <SettingsSection
      icon={Gavel}
      title="سامانه مجامع عمومی"
      description="برگزاری مجامع شرکت‌های خدماتی، رأی‌گیری الکترونیکی، حد نصاب و صورتجلسه."
      status={data && <StatusPill tone={data.enabled ? 'success' : 'default'}>{data.enabled ? 'فعال' : 'غیرفعال'}</StatusPill>}
      testId="assembly-settings"
    >
      <SettingsQueryState isLoading={isLoading} isError={isError} error={error} getErrorMessage={getErrorMessage} fallback="دریافت تنظیمات مجامع ناموفق بود." />
      {data && <AssemblyForm key={dataUpdatedAt} settings={data} />}
    </SettingsSection>
  );
};

export default AssemblySettingsCard;
