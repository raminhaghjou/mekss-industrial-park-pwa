import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Input, Spinner } from '@heroui/react';
import { CreditCard, FlaskConical, Landmark } from 'lucide-react';
import { settingsApi } from '../../services/api/settings.api';
import { SettingToggle } from '../common/SettingToggle';
import { useNotification } from '../../providers/NotificationProvider';
import { getErrorMessage } from '../../utils/apiError';
import { toAsciiDigits } from '../../utils/digits';
import { SettingsField, SettingsQueryState, SettingsSection, StatusPill, ToggleRow } from './SettingsSection';

const MERCHANT_PATTERN = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const GATEWAY_LABEL = { zarinpal: 'زرین‌پال', mock: 'پرداخت آزمایشی' };

const PaymentForm = ({ settings }) => {
  const { showNotification } = useNotification();
  const queryClient = useQueryClient();
  const initial = {
    zarinpalEnabled: Boolean(settings.zarinpal?.enabled),
    zarinpalMerchantId: settings.sources?.merchantId === 'database' ? settings.zarinpal?.merchantId || '' : '',
    zarinpalSandbox: Boolean(settings.zarinpal?.sandbox),
    mockEnabled: Boolean(settings.mock?.enabled),
  };
  const [form, setForm] = useState(initial);
  const envMerchant = settings.sources?.merchantId === 'env' ? settings.zarinpal?.merchantId : '';
  const merchant = toAsciiDigits(form.zarinpalMerchantId).trim();
  const merchantInvalid = Boolean(merchant) && !MERCHANT_PATTERN.test(merchant);
  const hasMerchant = Boolean(merchant || envMerchant);
  const dirty = Object.keys(initial).some((key) => form[key] !== initial[key]);

  const save = useMutation({
    mutationFn: () => settingsApi.updatePayment({ ...form, zarinpalMerchantId: merchant || null }),
    onSuccess: (res) => {
      queryClient.setQueryData(['settings', 'payment'], res.data);
      showNotification('تنظیمات درگاه پرداخت ذخیره شد', 'success');
    },
    onError: (err) => showNotification(getErrorMessage(err, 'ذخیره تنظیمات پرداخت ناموفق بود'), 'error'),
  });

  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <div className="flex flex-col gap-3 rounded-2xl border border-default-200 p-4 dark:border-white/10">
        <ToggleRow
          title={<span className="flex items-center gap-2"><Landmark className="h-4 w-4 text-primary" /> درگاه زرین‌پال</span>}
          description="پرداخت آنلاین قبوض و شارژ کیف پول برگ خروج با کارت‌های شتاب"
          control={(
            <SettingToggle
              checked={form.zarinpalEnabled}
              label="فعال‌سازی زرین‌پال"
              disabled={!hasMerchant && !form.zarinpalEnabled}
              onChange={(on) => setForm((f) => ({ ...f, zarinpalEnabled: on }))}
            />
          )}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <SettingsField
            label="مرچنت کد زرین‌پال"
            hint={envMerchant ? `اگر خالی بماند، مقدار فایل .env استفاده می‌شود (${envMerchant.slice(0, 8)}…).` : 'از پنل زرین‌پال ← درگاه پرداخت ← اطلاعات درگاه دریافت کنید.'}
          >
            <Input
              aria-label="مرچنت کد زرین‌پال"
              value={form.zarinpalMerchantId}
              onChange={(e) => setForm((f) => ({ ...f, zarinpalMerchantId: e.target.value }))}
              dir="ltr"
              autoComplete="off"
              placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
              className="rounded-xl font-mono text-sm"
            />
          </SettingsField>
          <ToggleRow
            title="حالت آزمایشی (Sandbox)"
            description="تراکنش روی محیط تست زرین‌پال انجام می‌شود و پولی جابه‌جا نمی‌شود."
            control={<SettingToggle checked={form.zarinpalSandbox} label="حالت آزمایشی زرین‌پال" onChange={(on) => setForm((f) => ({ ...f, zarinpalSandbox: on }))} />}
          />
        </div>
        {merchantInvalid && <p className="text-xs font-semibold text-danger-600">مرچنت کد باید ۳۶ نویسه به شکل xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx باشد.</p>}
        {!hasMerchant && <p className="text-xs text-warning-700">برای فعال‌سازی زرین‌پال ابتدا مرچنت کد را وارد کنید.</p>}
      </div>

      <ToggleRow
        title={<span className="flex items-center gap-2"><FlaskConical className="h-4 w-4 text-warning-600" /> پرداخت آزمایشی (بدون پول واقعی)</span>}
        description={settings.mock?.allowed
          ? 'برای تست سامانه: پرداخت بدون انتقال پول تایید می‌شود. روی سرور واقعی خاموش بماند. اگر زرین‌پال فعال باشد، اولویت با زرین‌پال است.'
          : 'در محیط production فقط با PAYMENT_ALLOW_MOCK=true در فایل .env مجاز است.'}
        control={(
          <SettingToggle
            checked={form.mockEnabled}
            label="پرداخت آزمایشی"
            onChange={(on) => setForm((f) => ({ ...f, mockEnabled: on }))}
          />
        )}
      />

      <div className="rounded-xl bg-default-50 p-3 text-xs leading-6 text-foreground-600 dark:bg-white/5">
        <p className="font-semibold text-foreground">آدرس‌های بازگشت از درگاه (Callback)</p>
        <p dir="ltr" className="text-left font-mono">{settings.callbacks?.invoice}</p>
        <p dir="ltr" className="text-left font-mono">{settings.callbacks?.wallet}</p>
        <p>این آدرس‌ها از «آدرس سایت» در تب عمومی ساخته می‌شوند؛ دامنه‌ی آن را در پنل زرین‌پال ثبت کنید.</p>
      </div>

      <div className="flex justify-end">
        <Button type="submit" variant="primary" className="font-bold" isDisabled={!dirty || merchantInvalid || save.isPending}>
          {save.isPending ? <Spinner size="sm" /> : 'ذخیره تنظیمات پرداخت'}
        </Button>
      </div>
    </form>
  );
};

/** Super-admin: which payment gateways are on, the ZarinPal merchant code and sandbox mode. */
export const PaymentSettingsCard = () => {
  const { data, isLoading, isError, error, dataUpdatedAt } = useQuery({
    queryKey: ['settings', 'payment'],
    queryFn: () => settingsApi.getPayment().then((res) => res.data),
  });
  const active = data?.activeGateway;
  return (
    <SettingsSection
      icon={CreditCard}
      title="درگاه پرداخت"
      description="پرداخت آنلاین قبوض و شارژ کیف پول. با خاموش بودن همه درگاه‌ها، پرداخت آنلاین غیرفعال می‌شود؛ ثبت دستی پرداخت و شارژ توسط مدیر همچنان ممکن است."
      status={data && (
        <StatusPill tone={active === 'zarinpal' ? 'success' : active === 'mock' ? 'warning' : 'danger'}>
          {active ? `فعال: ${GATEWAY_LABEL[active]}` : 'پرداخت آنلاین غیرفعال'}
        </StatusPill>
      )}
      testId="payment-settings"
    >
      <SettingsQueryState isLoading={isLoading} isError={isError} error={error} getErrorMessage={getErrorMessage} fallback="دریافت تنظیمات پرداخت ناموفق بود." />
      {data && <PaymentForm key={dataUpdatedAt} settings={data} />}
    </SettingsSection>
  );
};

export default PaymentSettingsCard;
