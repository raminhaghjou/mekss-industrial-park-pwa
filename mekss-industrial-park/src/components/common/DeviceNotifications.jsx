import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Button, Spinner } from '@heroui/react';
import { BellRing } from 'lucide-react';
import { useAuth } from '../../providers/AuthProvider';
import { notificationState, requestNotificationPermission, subscribeDevice } from '../../services/push';
import { playNotificationSound, primeNotificationSound } from '../../utils/notificationSound';

/** "Not now" lasts for this visit only: the next time the app is opened it asks again. */
const LATER_KEY = 'karoum.notifications.later';

const readLater = () => {
  try { return sessionStorage.getItem(LATER_KEY) === '1'; } catch { return false; }
};

const REASONS = [
  'تأیید یا رد برگ خروج، همان لحظه',
  'هشدارهای اضطراری شهرک',
  'صورتحساب‌ها، کیف پول و پرداخت‌ها',
  'پیام‌ها، درخواست‌ها و وضعیت حساب شما',
];

const COPY = {
  default: {
    title: 'اعلان‌ها را روشن کنید',
    intro: 'کاروم برای اینکه رویدادهای مهم را حتی وقتی برنامه بسته است روی گوشی و رایانه‌ی شما نشان دهد و زنگ بزند، به اجازه‌ی اعلان نیاز دارد. هر پیامکی که سامانه می‌فرستد، کامل‌تر در اعلان هم می‌آید.',
  },
  denied: {
    title: 'اعلان‌ها مسدود است',
    intro: 'مرورگر اجازه نمی‌دهد دوباره بپرسیم؛ تا وقتی روشنش نکنید خبرهای مهم به گوشی شما نمی‌رسد. برای روشن‌کردن: روی نشان قفل یا تنظیمات کنار آدرس سایت بزنید، «اعلان‌ها (Notifications)» را روی «اجازه» بگذارید و صفحه را تازه کنید. اگر برنامه را نصب کرده‌اید: آیکون آن را نگه دارید، «اطلاعات برنامه»، «اعلان‌ها».',
  },
  'ios-install': {
    title: 'برای دریافت اعلان در آیفون',
    intro: 'آیفون فقط به برنامه‌ای که روی صفحه‌ی اصلی باشد اعلان می‌دهد. در Safari دکمه‌ی اشتراک‌گذاری را بزنید، «Add to Home Screen» را انتخاب کنید، سپس کاروم را از آیکون تازه باز کنید.',
  },
};

export const DeviceNotifications = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [state, setState] = useState(notificationState);
  const [later, setLater] = useState(readLater);
  const [asking, setAsking] = useState(false);

  useEffect(() => primeNotificationSound(), []);

  // The permission can be changed in the browser's own settings while the app is open.
  useEffect(() => {
    const refresh = () => setState(notificationState());
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, []);

  useEffect(() => {
    if (user?.id && state === 'granted') subscribeDevice().catch(() => {});
  }, [user?.id, state]);

  // Messages from the service worker: a push arrived, or a notification was tapped.
  useEffect(() => {
    const worker = navigator.serviceWorker;
    if (!worker?.addEventListener) return undefined;
    const onMessage = ({ data }) => {
      if (data?.type === 'karoum:notification') {
        playNotificationSound();
        queryClient.invalidateQueries({ queryKey: ['notifications'] });
        queryClient.invalidateQueries({ queryKey: ['messages'] });
      }
      if (data?.type === 'karoum:open' && typeof data.url === 'string' && data.url.startsWith('/') && !data.url.startsWith('//')) {
        navigate(data.url);
      }
    };
    worker.addEventListener('message', onMessage);
    return () => worker.removeEventListener('message', onMessage);
  }, [navigate, queryClient]);

  const copy = COPY[state];
  if (!copy || later) return null;

  const postpone = () => {
    try { sessionStorage.setItem(LATER_KEY, '1'); } catch { /* private mode: asks again on reload */ }
    setLater(true);
  };
  const allow = async () => {
    setAsking(true);
    try {
      const result = await requestNotificationPermission();
      setState(result);
      if (result === 'granted') playNotificationSound();
      if (result === 'default') postpone();
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[9000] flex items-end justify-center bg-black/50 p-3 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="device-notifications-title">
      <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-default-200 bg-background p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-foreground shadow-2xl">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--color-brand-soft)] text-[var(--color-brand)]">
            <BellRing className="h-5 w-5" aria-hidden="true" />
          </span>
          <h2 id="device-notifications-title" className="text-lg font-bold">{copy.title}</h2>
        </div>
        <p className="mt-3 text-sm leading-7 text-foreground-600">{copy.intro}</p>
        {state === 'default' && (
          <ul className="mt-3 list-disc space-y-1 ps-5 text-sm leading-7">
            {REASONS.map((reason) => <li key={reason}>{reason}</li>)}
          </ul>
        )}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          {state === 'default' ? (
            <>
              <Button variant="ghost" onPress={postpone}>فعلاً نه</Button>
              <Button variant="primary" className="font-bold" onPress={allow} isDisabled={asking}>
                {asking && <Spinner size="sm" />}
                اجازه می‌دهم
              </Button>
            </>
          ) : (
            <Button variant="primary" className="font-bold" onPress={postpone}>متوجه شدم</Button>
          )}
        </div>
      </div>
    </div>
  );
};
