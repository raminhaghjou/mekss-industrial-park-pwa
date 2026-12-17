import { Spinner } from '@heroui/react';

/** Full-screen loader (first load, auth check): the Karoum mark with a spinner. */
export const LoadingScreen = ({ message = 'در حال بارگذاری...' }) => (
  <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background" role="status" aria-live="polite">
    <img
      src="/icons/icon.svg"
      alt="کاروم"
      width="64"
      height="64"
      className="h-16 w-16 rounded-2xl shadow-[0_10px_24px_-12px_var(--color-brand)] motion-safe:animate-pulse"
    />
    <Spinner size="lg" />
    <p className="text-sm text-foreground-500">{message}</p>
  </div>
);

/**
 * In-page loader shown while a page's code arrives: the header and navigation stay on screen and
 * only the content area waits, so moving between pages never blanks the whole app.
 */
export const PageLoader = () => (
  <div className="flex flex-col gap-4" role="status" aria-live="polite" aria-label="در حال بارگذاری">
    <div className="fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden">
      <div className="h-full w-1/3 animate-[page-progress_1s_ease-in-out_infinite] bg-[var(--color-brand)]" />
    </div>
    <div className="h-8 w-48 animate-pulse rounded-xl bg-default-200/70 dark:bg-white/10" />
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {[0, 1, 2].map((key) => (
        <div key={key} className="h-32 animate-pulse rounded-2xl bg-default-100 dark:bg-white/5" />
      ))}
    </div>
  </div>
);

export default LoadingScreen;
