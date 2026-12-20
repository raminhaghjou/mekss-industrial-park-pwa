import { useSearchParams } from 'react-router-dom';
import { CreditCard, Gavel, Globe2, Lock, Megaphone, MessageSquareText, SlidersHorizontal } from 'lucide-react';
import { SmsSettingsCard } from '../../components/settings/SmsSettingsCard';
import { PaymentSettingsCard } from '../../components/settings/PaymentSettingsCard';
import { AssemblySettingsCard } from '../../components/settings/AssemblySettingsCard';
import { GeneralSettingsCard } from '../../components/settings/GeneralSettingsCard';
import { AdSettingsCard } from '../../components/settings/AdSettingsCard';
import { GatePassWalletSettingCard } from '../../components/settings/GatePassWalletSettingCard';

const SETTINGS_TABS = [
  { id: 'sms', title: 'پیامک', icon: MessageSquareText },
  { id: 'payment', title: 'درگاه پرداخت', icon: CreditCard },
  { id: 'assemblies', title: 'مجامع', icon: Gavel },
  { id: 'ads', title: 'تبلیغات', icon: Megaphone },
  { id: 'general', title: 'عمومی', icon: Globe2 },
];

/** What stays in the server's .env on purpose: needed before the database can be read, or secret. */
const SERVER_ONLY = [
  'اتصال پایگاه داده (نام کاربری و رمز PostgreSQL)',
  'کلیدهای امضای نشست (JWT_SECRET و SESSION_SECRET)',
  'کلید رمزنگاری تنظیمات (SETTINGS_ENCRYPTION_KEY)',
  'فضای ذخیره فایل (MinIO) و Redis',
  'تنظیمات موتور پلاک‌خوان (ANPR)',
];

const ServerOnlyNote = () => (
  <div className="flex items-start gap-3 rounded-2xl border border-dashed border-default-300 p-4 text-sm dark:border-white/15">
    <Lock className="mt-0.5 h-4 w-4 shrink-0 text-foreground-500" />
    <div>
      <p className="font-semibold text-foreground">تنظیماتی که فقط روی سرور انجام می‌شوند</p>
      <p className="mt-1 text-xs leading-6 text-foreground-500">
        این موارد برای امنیت و چون پیش از خواندن پایگاه داده لازم‌اند، فقط در فایل <code dir="ltr">mekss-backend/.env</code> تنظیم می‌شوند:
      </p>
      <ul className="mt-1 list-disc ps-5 text-xs leading-6 text-foreground-600">
        {SERVER_ONLY.map((item) => <li key={item}>{item}</li>)}
      </ul>
    </div>
  </div>
);

/**
 * تنظیمات سامانه — the super admin's settings center. Everything here is stored in the database and
 * takes effect at once, without editing `.env` or restarting the server.
 */
export const SystemSettingsPage = ({ defaultTab = 'sms' }) => {
  const [params, setParams] = useSearchParams();
  const requested = params.get('tab');
  const tab = SETTINGS_TABS.some((item) => item.id === requested) ? requested : defaultTab;
  const select = (id) => setParams((current) => {
    const next = new URLSearchParams(current);
    next.set('tab', id);
    return next;
  }, { replace: true });

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-5 animate-fade-in">
      <div className="flex items-center gap-3">
        <div className="rounded-2xl bg-primary-50 p-2.5 text-primary dark:bg-primary-950/40">
          <SlidersHorizontal className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-foreground">تنظیمات سامانه</h1>
          <p className="mt-0.5 text-sm text-foreground-500">فقط مدیر کل سامانه به این بخش دسترسی دارد؛ تغییرات بلافاصله و بدون راه‌اندازی مجدد اعمال می‌شوند.</p>
        </div>
      </div>

      <div role="tablist" aria-label="بخش‌های تنظیمات" className="flex gap-1 overflow-x-auto rounded-2xl bg-default-100/80 p-1 dark:bg-white/5">
        {SETTINGS_TABS.map((item) => {
          const { id, title } = item;
          const active = id === tab;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              id={`settings-tab-${id}`}
              aria-selected={active}
              aria-controls={`settings-panel-${id}`}
              onClick={() => select(id)}
              className={`flex h-10 min-w-fit flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold outline-none transition focus-visible:ring-2 focus-visible:ring-[var(--color-brand)] ${
                active ? 'bg-content1 text-[var(--color-brand)] shadow-[0_2px_8px_-4px_rgba(15,23,42,0.3)]' : 'text-foreground-600 hover:bg-content1/70 hover:text-foreground'
              }`}
            >
              <item.icon className="h-4 w-4" aria-hidden="true" />
              {title}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" id={`settings-panel-${tab}`} aria-labelledby={`settings-tab-${tab}`} className="flex flex-col gap-5">
        {tab === 'sms' && <SmsSettingsCard />}
        {tab === 'payment' && <PaymentSettingsCard />}
        {tab === 'assemblies' && <AssemblySettingsCard />}
        {tab === 'ads' && <AdSettingsCard />}
        {tab === 'general' && (
          <>
            <GeneralSettingsCard />
            <GatePassWalletSettingCard />
            <ServerOnlyNote />
          </>
        )}
      </div>
    </div>
  );
};

export default SystemSettingsPage;
