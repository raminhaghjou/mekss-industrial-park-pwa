import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Bell, Building2, Camera, FileText, Megaphone, MessageSquare, MessageSquareText, QrCode, Receipt,
  ScrollText, ShieldCheck, Siren, Smartphone, Store, Truck, Users, Wallet,
} from 'lucide-react';
import { publicApi } from '../../services/api/public.api';
import { PublicShell } from '../../components/public/PublicShell';
import { GatePassDemo } from '../../components/public/GatePassDemo';

const ROLES = [
  {
    id: 'park',
    label: 'مدیریت شهرک',
    summary: 'تصویر کامل شهرک در یک پنل: چه کسی منتظر تأیید است، چه باری خارج می‌شود و کدام قبض پرداخت نشده.',
    features: [
      [Building2, 'مدیریت واحدها', 'بررسی و تأیید ثبت‌نام‌ها، پرونده و وضعیت هر واحد.'],
      [Truck, 'تأیید برگ خروج', 'تأیید یا رد با دلیل، پیش از رسیدن خودرو به دروازه.'],
      [Receipt, 'صورتحساب و شارژ', 'صدور گروهی قبض، جریمه‌ی دیرکرد و پیگیری پرداخت‌ها.'],
      [Siren, 'هشدار اضطراری', 'خبر فوری به مدیران و نگهبانان با یک ثبت.'],
      [Users, 'همکاران و دسترسی‌ها', 'تعیین اینکه هر همکار چه بخشی را ببیند و چه کاری انجام دهد.'],
      [ScrollText, 'گزارش‌ها', 'گزارش‌های مالی و تردد شهرک در یک‌جا.'],
    ],
  },
  {
    id: 'factory',
    label: 'مدیر واحد صنعتی',
    summary: 'کارهای روزانه‌ی واحد بدون رفت‌وآمد به دفتر شهرک.',
    features: [
      [Truck, 'برگ خروج آنلاین', 'ثبت برای هر خودرو و دیدن وضعیت تا لحظه‌ی خروج.'],
      [Wallet, 'قبض و کیف پول', 'دیدن صورتحساب‌ها و پرداخت آنلاین.'],
      [FileText, 'درخواست کارکنان', 'تأیید مرخصی، مأموریت و درخواست‌های دیگر.'],
      [Users, 'کارکنان واحد', 'تعریف حساب برای کارکنان و تعیین اختیار هر نفر.'],
      [Megaphone, 'آگهی و معرفی', 'ثبت آگهی و نمایش واحد در دایرکتوری و فروشگاه.'],
      [MessageSquare, 'پیام به مدیریت', 'گفت‌وگوی رسمی و قابل پیگیری با مدیر عامل شهرک.'],
    ],
  },
  {
    id: 'staff',
    label: 'کارکنان',
    summary: 'درخواست‌ها و خبرهای کاری روی گوشی خود کارمند.',
    features: [
      [FileText, 'ثبت درخواست', 'مرخصی، مأموریت و تنخواه، همراه با نتیجه‌ی بررسی.'],
      [Truck, 'برگ خروج واحد', 'ثبت و پیگیری، در حد اختیاری که مدیر داده است.'],
      [Bell, 'اعلان‌ها', 'نتیجه‌ی هر کار همان لحظه روی گوشی.'],
    ],
  },
  {
    id: 'guard',
    label: 'نگهبانی',
    summary: 'در دروازه فقط برگ‌های تأییدشده دیده می‌شود.',
    features: [
      [QrCode, 'اسکن برگ خروج', 'خواندن کد برگه و ثبت خروج یا رد آن با دلیل.'],
      [Camera, 'خواندن پلاک', 'شناسایی پلاک خودرو با دوربین گوشی.'],
      [Siren, 'دریافت هشدار', 'آژیر و جزئیات حادثه برای اقدام فوری.'],
    ],
  },
];

const EXTRAS = [
  [Smartphone, 'نصب روی گوشی', 'بدون فروشگاه برنامه؛ از مرورگر به صفحه‌ی اصلی اضافه کنید.'],
  [Bell, 'اعلان با صدا', 'هر رویداد مهم، حتی وقتی برنامه بسته است.'],
  [MessageSquareText, 'درخواست پیامکی', 'برای وقتی که اینترنت در دسترس نیست.'],
  [ShieldCheck, 'دسترسی تفکیک‌شده', 'هر نفر فقط داده‌های خودش و بخش‌های مجازش را می‌بیند.'],
];

const STARTS = [
  ['ثبت‌نام کنید', 'مشخصات خود، واحد و شهرک را وارد کنید.'],
  ['منتظر تأیید بمانید', 'مدیریت شهرک درخواست را بررسی می‌کند و نتیجه پیامک می‌شود.'],
  ['وارد شوید', 'برنامه را روی گوشی نصب کنید و اعلان‌ها را روشن بگذارید.'],
];

const FAQ = [
  ['کاروم برای چه کسانی است؟', 'برای مدیریت و شرکت خدماتی شهرک‌های صنعتی، مدیران و کارکنان واحدهای صنعتی و نگهبانان شهرک.'],
  ['باید برنامه‌ای نصب کنم؟', 'نه. کاروم در مرورگر کار می‌کند. اگر بخواهید می‌توانید آن را از منوی مرورگر به صفحه‌ی اصلی گوشی اضافه کنید.'],
  ['کارمندان واحد چطور حساب می‌گیرند؟', 'مدیر واحد از بخش کارکنان حساب آن‌ها را می‌سازد یا خودشان ثبت‌نام می‌کنند و تأیید می‌شوند.'],
  ['رمز عبور را فراموش کرده‌ام.', 'در صفحه‌ی ورود «فراموشی رمز» را بزنید تا رمز موقت پیامک شود.'],
  ['بازدیدکننده بدون حساب چه چیزی می‌بیند؟', 'دایرکتوری واحدهای صنعتی، فروشگاه‌ها و دیوار آگهی.'],
];

const PUBLIC_PAGES = [
  ['/directory', Building2, 'دایرکتوری واحدها', 'پیدا کردن تولیدکنندگان با زمینه‌ی فعالیت و شهر.'],
  ['/ads', Megaphone, 'دیوار آگهی', 'تجهیزات، املاک صنعتی، خدمات و فرصت شغلی.'],
  ['/shops', Store, 'فروشگاه‌ها', 'خرید مستقیم از فروشگاه اینترنتی واحدها.'],
];

const heading = 'text-2xl font-extrabold leading-[1.6] text-[var(--color-ink)] sm:text-3xl';
const lead = 'mt-3 max-w-2xl text-base leading-8 text-[var(--color-muted)]';
const section = 'mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20';
const primary = 'inline-flex h-12 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-brand)] px-6 text-base font-bold text-[var(--color-on-brand)] transition hover:bg-[var(--color-brand-hover)]';
const secondary = 'inline-flex h-12 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-6 text-base font-bold text-[var(--color-ink)] transition hover:border-[var(--color-brand)]';

export const LandingPage = () => {
  const [role, setRole] = useState(ROLES[0].id);
  const signedIn = Boolean(localStorage.getItem('accessToken'));
  // Opening the installed app lands here; someone signed in wants their panel. Only on launch
  // (the first history entry), so "خانه" still works and a dead session cannot loop.
  const launchedApp = useLocation().key === 'default'
    && Boolean(window.matchMedia?.('(display-mode: standalone)').matches || /** @type {any} */ (navigator).standalone);
  const { data: announcements = [] } = useQuery({
    queryKey: ['public', 'announcements'],
    queryFn: () => publicApi.getAnnouncements().then((res) => res.data),
  });
  const { data: featuredAds = [] } = useQuery({
    queryKey: ['public', 'featured-ads'],
    queryFn: () => publicApi.getFeaturedAdvertisements().then((res) => res.data),
  });
  const { data: marketRates = [] } = useQuery({
    queryKey: ['public', 'market-rates'],
    queryFn: () => publicApi.getMarketRates().then((res) => res.data),
  });

  if (launchedApp && signedIn) return <Navigate to="/dashboard" replace />;

  const enter = signedIn
    ? <Link to="/dashboard" className={primary}>ورود به پنل</Link>
    : <Link to="/register" className={primary}>ثبت‌نام واحد صنعتی</Link>;
  const other = signedIn
    ? <Link to="/directory" className={secondary}>دایرکتوری واحدها</Link>
    : <Link to="/login" className={secondary}>ورود به سامانه</Link>;
  const news = [
    announcements.length > 0 && { title: 'اطلاعیه‌ها', rows: announcements.slice(0, 4).map((item) => [item.id, item.title]) },
    featuredAds.length > 0 && { title: 'آگهی‌های ویژه', rows: featuredAds.slice(0, 4).map((item) => [item.id, item.title, `/ads?ad=${item.id}`]) },
    marketRates.length > 0 && { title: 'نرخ بازار', rows: marketRates.slice(0, 5).map((rate) => [rate.key, rate.key, null, Number(rate.value).toLocaleString('fa-IR')]) },
  ].filter(Boolean);

  return (
    <PublicShell>
      <div className="bg-[var(--color-surface)]">
        <section className={`${section} grid items-center gap-10 lg:grid-cols-[1.1fr_1fr]`}>
          <div>
            <h1 className="text-[2rem] font-extrabold leading-[1.55] text-[var(--color-ink)] sm:text-[3rem]">
              همه‌ی کارهای شهرک صنعتی، از دروازه تا صورتحساب
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-9 text-[var(--color-muted)]">
              کاروم سامانه‌ی مدیریت شهرک صنعتی است: مدیریت شهرک، واحدهای تولیدی، کارکنان و نگهبانی در یک‌جا کار می‌کنند و هر کار تا آخر قابل پیگیری است.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">{enter}{other}</div>
          </div>
          <div className="flex justify-center lg:justify-end"><GatePassDemo /></div>
        </section>
      </div>

      {/* The striped barrier at the park gate. */}
      <div aria-hidden="true" className="h-2 bg-[repeating-linear-gradient(-45deg,#f2b01e_0_18px,#1c1f26_18px_36px)]" />

      <section className={section} aria-labelledby="roles-title">
        <h2 id="roles-title" className={heading}>هر نقش، ابزار خودش را دارد</h2>
        <p className={lead}>نقش خود را انتخاب کنید تا ببینید کاروم چه کاری برایتان انجام می‌دهد.</p>
        <div role="tablist" aria-label="نقش کاربر" className="-mx-4 mt-6 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0">
          {ROLES.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`tab-${item.id}`}
              aria-selected={role === item.id}
              aria-controls={`panel-${item.id}`}
              onClick={() => setRole(item.id)}
              className={`h-11 shrink-0 rounded-full border px-5 text-sm font-bold transition ${role === item.id ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-[var(--color-surface)]' : 'border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-ink)]'}`}
            >
              {item.label}
            </button>
          ))}
        </div>
        {ROLES.map((item) => (
          <div key={item.id} role="tabpanel" id={`panel-${item.id}`} aria-labelledby={`tab-${item.id}`} hidden={role !== item.id} className="mt-6">
            <p className="max-w-2xl text-base font-medium leading-8 text-[var(--color-ink)]">{item.summary}</p>
            <ul className="mt-6 grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
              {item.features.map(([icon, title, body]) => { const Icon = icon; return (
                <li key={title} className="flex gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-brand-soft)] text-[var(--color-brand-soft-fg)]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="text-base font-bold leading-7 text-[var(--color-ink)]">{title}</h3>
                    <p className="text-sm leading-7 text-[var(--color-muted)]">{body}</p>
                  </div>
                </li>
              ); })}
            </ul>
          </div>
        ))}
      </section>

      <section className="bg-[#14211b] text-white">
        <div className={`${section} grid gap-10 lg:grid-cols-2`}>
          <div>
            <h2 className="text-2xl font-extrabold leading-[1.6] sm:text-3xl">وقتی دقیقه‌ها مهم است</h2>
            <p className="mt-3 max-w-lg text-base leading-8 text-white/75">
              با ثبت یک حادثه، مدیران و نگهبانان همان لحظه اعلان و پیامک می‌گیرند و تلفن نگهبانی شرح و موقعیت را دریافت می‌کند.
            </p>
          </div>
          <ul className="grid gap-6 sm:grid-cols-2">
            {EXTRAS.map(([icon, title, body]) => { const Icon = icon; return (
              <li key={title}>
                <Icon className="h-6 w-6 text-[#f2b01e]" aria-hidden="true" />
                <h3 className="mt-3 text-base font-bold">{title}</h3>
                <p className="mt-1 text-sm leading-7 text-white/70">{body}</p>
              </li>
            ); })}
          </ul>
        </div>
      </section>

      <section className={section} aria-labelledby="start-title">
        <h2 id="start-title" className={heading}>شروع کار در سه گام</h2>
        <ol className="mt-8 grid gap-6 md:grid-cols-3">
          {STARTS.map(([title, body], index) => (
            <li key={title} className="border-t-4 border-[var(--color-brand)] pt-4">
              <span className="text-3xl font-extrabold text-[var(--color-brand-soft-fg)]">{(index + 1).toLocaleString('fa-IR')}</span>
              <h3 className="mt-2 text-lg font-bold text-[var(--color-ink)]">{title}</h3>
              <p className="mt-1 text-sm leading-7 text-[var(--color-muted)]">{body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="bg-[var(--color-surface)]" aria-labelledby="public-title">
        <div className={section}>
          <h2 id="public-title" className={heading}>بدون حساب هم ببینید</h2>
          <div className="mt-6 divide-y divide-[var(--color-border)] border-y border-[var(--color-border)]">
            {PUBLIC_PAGES.map(([to, icon, title, body]) => { const Icon = icon; return (
              <Link key={to} to={to} className="flex items-center gap-4 py-5 transition hover:bg-[var(--color-surface-soft)]">
                <Icon className="h-7 w-7 shrink-0 text-[var(--color-brand)]" aria-hidden="true" />
                <span>
                  <span className="block text-lg font-bold text-[var(--color-ink)]">{title}</span>
                  <span className="block text-sm leading-7 text-[var(--color-muted)]">{body}</span>
                </span>
              </Link>
            ); })}
          </div>
          {news.length > 0 && (
            <div className="mt-10 grid gap-8 md:grid-cols-3">
              {news.map((column) => (
                <div key={column.title}>
                  <h3 className="text-base font-bold text-[var(--color-ink)]">{column.title}</h3>
                  <ul className="mt-3 space-y-2 text-sm leading-7 text-[var(--color-muted)]">
                    {column.rows.map(([key, text, to, value]) => (
                      <li key={key} className="flex justify-between gap-3">
                        {to ? <Link to={to} className="line-clamp-2 hover:text-[var(--color-brand)]">{text}</Link> : <span className="line-clamp-2">{text}</span>}
                        {value && <span className="shrink-0 font-bold text-[var(--color-ink)]">{value}</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className={section} aria-labelledby="faq-title">
        <h2 id="faq-title" className={heading}>پرسش‌های پرتکرار</h2>
        <div className="mt-6 max-w-3xl space-y-3">
          {FAQ.map(([question, answer]) => (
            <details key={question} className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] px-5">
              <summary className="cursor-pointer py-4 text-base font-bold text-[var(--color-ink)]">{question}</summary>
              <p className="pb-4 text-sm leading-8 text-[var(--color-muted)]">{answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="px-4 pb-16 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-col items-start gap-5 rounded-3xl bg-[var(--color-brand-soft)] p-6 sm:p-10 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-xl font-extrabold leading-9 text-[var(--color-ink)] sm:text-2xl">واحد خود را به کاروم بیاورید</h2>
            <p className="mt-1 text-sm leading-7 text-[var(--color-muted)]">ثبت‌نام چند دقیقه طول می‌کشد و بعد از تأیید مدیریت شهرک فعال می‌شود.</p>
          </div>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">{enter}{other}</div>
        </div>
      </section>
    </PublicShell>
  );
};

export default LandingPage;
