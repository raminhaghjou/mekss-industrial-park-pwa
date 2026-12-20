import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Input, Spinner } from '@heroui/react';
import { ImagePlus, Megaphone } from 'lucide-react';
import { settingsApi } from '../../services/api/settings.api';
import { SettingToggle } from '../common/SettingToggle';
import { ASSEMBLY_AD_SLOTS } from '../../constants/adPlacements';
import { useNotification } from '../../providers/NotificationProvider';
import { getErrorMessage } from '../../utils/apiError';
import { toAsciiDigits } from '../../utils/digits';
import { SettingsField, SettingsQueryState, SettingsSection, StatusPill, ToggleRow } from './SettingsSection';

const AdForm = ({ settings }) => {
  const { showNotification } = useNotification();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const initial = { enabled: Boolean(settings.enabled), rotationSeconds: String(settings.rotationSeconds), slots: { ...settings.slots } };
  const [form, setForm] = useState(initial);
  const seconds = Number(toAsciiDigits(form.rotationSeconds).trim());
  const invalid = !Number.isInteger(seconds) || seconds < 3 || seconds > 60;
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);

  const save = useMutation({
    mutationFn: () => settingsApi.updateAds({ enabled: form.enabled, rotationSeconds: seconds, slots: form.slots }),
    onSuccess: (res) => {
      queryClient.setQueryData(['settings', 'ads'], res.data);
      queryClient.invalidateQueries({ queryKey: ['ad-slot'] });
      showNotification('تنظیمات تبلیغات ذخیره شد', 'success');
    },
    onError: (err) => showNotification(getErrorMessage(err, 'ذخیره تنظیمات تبلیغات ناموفق بود'), 'error'),
  });

  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <ToggleRow
        title="نمایش تبلیغات در بخش رأی‌گیری"
        description="با خاموش کردن، هیچ تبلیغی در صفحات مجامع و رأی‌گیری نمایش داده نمی‌شود؛ بنرهای داشبورد تغییری نمی‌کنند."
        control={<SettingToggle checked={form.enabled} label="نمایش تبلیغات در بخش رأی‌گیری" onChange={(on) => setForm((f) => ({ ...f, enabled: on }))} />}
      />
      <div className="flex flex-col gap-2">
        <p className="text-xs font-semibold text-foreground-600">جایگاه‌های تبلیغاتی</p>
        {ASSEMBLY_AD_SLOTS.map((slot) => (
          <ToggleRow
            key={slot.key}
            title={slot.label}
            description={slot.hint}
            control={(
              <SettingToggle
                checked={Boolean(form.slots[slot.key])}
                label={slot.label}
                disabled={!form.enabled}
                onChange={(on) => setForm((f) => ({ ...f, slots: { ...f.slots, [slot.key]: on } }))}
              />
            )}
          />
        ))}
      </div>
      <SettingsField label="سرعت چرخش بنرها (ثانیه)" hint="بین ۳ تا ۶۰ ثانیه؛ وقتی چند بنر در یک جایگاه باشد.">
        <Input
          aria-label="سرعت چرخش بنرها (ثانیه)"
          value={form.rotationSeconds}
          onChange={(e) => setForm((f) => ({ ...f, rotationSeconds: e.target.value }))}
          dir="ltr"
          inputMode="numeric"
          className="max-w-[8rem] rounded-xl"
        />
      </SettingsField>
      {invalid && <p className="text-xs font-semibold text-danger-600">سرعت چرخش باید عددی بین ۳ تا ۶۰ باشد.</p>}
      <div className="rounded-xl bg-default-50 p-3 text-xs leading-6 text-foreground-600 dark:bg-white/5">
        محتوای هر جایگاه از صفحه «بنرها و تبلیغات» تعیین می‌شود: هنگام ساخت یا ویرایش بنر، در بخش «محل نمایش» جایگاه‌های رأی‌گیری را انتخاب کنید.
        تاریخ شروع و پایان، محدوده شهرک و لینک هر بنر همان‌جا تنظیم می‌شود.
      </div>
      <div className="flex flex-wrap justify-between gap-2">
        <Button type="button" variant="tertiary" onPress={() => navigate('/superadmin/banners')}>
          <ImagePlus className="h-4 w-4" /> مدیریت بنرها و تبلیغات
        </Button>
        <Button type="submit" variant="primary" className="font-bold" isDisabled={!dirty || invalid || save.isPending}>
          {save.isPending ? <Spinner size="sm" /> : 'ذخیره تنظیمات تبلیغات'}
        </Button>
      </div>
    </form>
  );
};

/** Super-admin: advertising slots of the voting (assemblies) section. */
export const AdSettingsCard = () => {
  const { data, isLoading, isError, error, dataUpdatedAt } = useQuery({
    queryKey: ['settings', 'ads'],
    queryFn: () => settingsApi.getAds().then((res) => res.data),
  });
  return (
    <SettingsSection
      icon={Megaphone}
      title="تبلیغات بخش رأی‌گیری"
      description="جایگاه‌های نمایش بنرهای تبلیغاتی در صفحات مجامع، رأی‌گیری و نمایش سالن."
      status={data && <StatusPill tone={data.enabled ? 'success' : 'default'}>{data.enabled ? 'فعال' : 'غیرفعال'}</StatusPill>}
      testId="ad-settings"
    >
      <SettingsQueryState isLoading={isLoading} isError={isError} error={error} getErrorMessage={getErrorMessage} fallback="دریافت تنظیمات تبلیغات ناموفق بود." />
      {data && <AdForm key={dataUpdatedAt} settings={data} />}
    </SettingsSection>
  );
};

export default AdSettingsCard;
