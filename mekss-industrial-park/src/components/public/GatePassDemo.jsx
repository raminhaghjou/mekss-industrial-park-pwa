import { useEffect, useState } from 'react';
import { Check, Clock3 } from 'lucide-react';

const STEPS = [
  { title: 'واحد صنعتی برگ خروج را ثبت می‌کند', meta: 'راننده، خودرو، پلاک و بار' },
  { title: 'مدیر عامل شهرک تأیید می‌کند', meta: 'اعلان و پیامک به واحد' },
  { title: 'نگهبانی خروج را ثبت می‌کند', meta: 'اسکن کد یا خواندن پلاک با دوربین' },
];

const reducedMotion = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

/** A sample exit pass walking through its three real stages, once. */
export const GatePassDemo = () => {
  const [done, setDone] = useState(() => (reducedMotion() ? STEPS.length : 0));

  useEffect(() => {
    if (done >= STEPS.length) return undefined;
    const timer = setTimeout(() => setDone((value) => value + 1), done === 0 ? 900 : 1300);
    return () => clearTimeout(timer);
  }, [done]);

  const exited = done >= STEPS.length;

  return (
    <figure className="w-full max-w-md rounded-3xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-[var(--shadow-elevated)] sm:p-6">
      <figcaption className="flex items-center justify-between gap-3">
        <span className="text-base font-bold text-[var(--color-ink)]">برگ خروج بار</span>
        <span className={`rounded-full px-3 py-1 text-xs font-bold transition-colors duration-500 ${exited ? 'bg-[var(--color-brand)] text-[var(--color-on-brand)]' : 'bg-[#fdf0d2] text-[#7a5300]'}`}>
          {exited ? 'خارج شد' : 'در جریان'}
        </span>
      </figcaption>

      <div className="mt-4 flex items-center justify-between gap-3">
        <div dir="ltr" className="flex h-12 items-stretch overflow-hidden rounded-lg border-2 border-[#1c1f26] bg-white text-[#1c1f26]" aria-label="پلاک نمونه">
          <span className="flex w-7 flex-col items-center justify-between bg-[#173a8f] py-1">
            <span className="h-2 w-4 bg-[linear-gradient(#239f40_33%,#fff_33%_66%,#da0000_66%)]" />
            <span className="text-[8px] font-bold leading-none text-white">IR</span>
          </span>
          <span className="flex items-center gap-2 px-3 text-lg font-extrabold">
            <bdi>۲۴</bdi><bdi>ع</bdi><bdi>۵۱۷</bdi>
          </span>
          <span className="flex flex-col items-center justify-center border-l-2 border-[#1c1f26] px-2 leading-none">
            <span className="text-[8px] font-bold">ایران</span>
            <span className="text-sm font-extrabold">۳۳</span>
          </span>
        </div>
        <p className="text-left text-xs leading-6 text-[var(--color-muted)]">نمونه‌ی نمایشی<br />خاور، محصول نهایی</p>
      </div>

      <ol className="mt-5 space-y-1">
        {STEPS.map((step, index) => {
          const complete = index < done;
          return (
            <li key={step.title} className="relative flex gap-3 pb-4 last:pb-0">
              {index < STEPS.length - 1 && (
                <span className={`absolute right-[0.9rem] top-8 h-[calc(100%-2rem)] w-0.5 transition-colors duration-500 ${complete ? 'bg-[var(--color-brand)]' : 'bg-[var(--color-border)]'}`} aria-hidden="true" />
              )}
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 transition-colors duration-500 ${complete ? 'border-[var(--color-brand)] bg-[var(--color-brand)] text-[var(--color-on-brand)]' : 'border-[var(--color-border)] text-[var(--color-muted)]'}`} aria-hidden="true">
                {complete ? <Check className="h-4 w-4" /> : <Clock3 className="h-4 w-4" />}
              </span>
              <span>
                <span className="block text-sm font-bold leading-7 text-[var(--color-ink)]">{step.title}</span>
                <span className="block text-xs leading-6 text-[var(--color-muted)]">{step.meta}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </figure>
  );
};

export default GatePassDemo;
