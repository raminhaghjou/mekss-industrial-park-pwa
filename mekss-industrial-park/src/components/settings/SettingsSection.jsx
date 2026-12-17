import { createElement } from 'react';
import { Alert, AlertContent, AlertDescription, AlertTitle, Card, CardContent, Label, Spinner } from '@heroui/react';

/** Card shell shared by the settings center: icon, title, description, then the form. */
export const SettingsSection = ({ icon, title, description, status = null, children, testId }) => (
  <Card className="rounded-2xl border border-default-200 shadow-sm animate-slide-up dark:border-white/10" data-testid={testId}>
    <CardContent className="p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-100 text-primary-700 dark:bg-primary-900/40 dark:text-primary-300">
          {createElement(icon, { className: 'h-5 w-5' })}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-foreground">{title}</h2>
            {status}
          </div>
          {description && <p className="mt-1 text-sm leading-6 text-foreground-500">{description}</p>}
        </div>
      </div>
      <div className="mt-4 flex flex-col gap-4">{children}</div>
    </CardContent>
  </Card>
);

export const SettingsField = ({ label, hint = null, children }) => (
  <div className="flex flex-col gap-1">
    <Label className="text-xs font-medium text-foreground-600">{label}</Label>
    {children}
    {hint ? <p className="text-xs leading-5 text-foreground-500">{hint}</p> : null}
  </div>
);

/** One switchable option: title and explanation on one side, the toggle on the other. */
export const ToggleRow = ({ title, description, control }) => (
  <div className="flex items-center justify-between gap-4 rounded-xl border border-default-200 p-3 dark:border-white/10">
    <div className="min-w-0">
      <p className="text-sm font-semibold text-foreground">{title}</p>
      {description && <p className="mt-0.5 text-xs leading-5 text-foreground-500">{description}</p>}
    </div>
    {control}
  </div>
);

export const StatusPill = ({ tone = 'default', children }) => {
  const tones = {
    success: 'bg-success-100 text-success-800 dark:bg-success-900/40 dark:text-success-300',
    warning: 'bg-warning-100 text-warning-800 dark:bg-warning-900/40 dark:text-warning-300',
    danger: 'bg-danger-100 text-danger-700 dark:bg-danger-900/40 dark:text-danger-300',
    default: 'bg-default-100 text-foreground-600 dark:bg-white/10',
  };
  return <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${tones[tone] || tones.default}`}>{children}</span>;
};

export const SettingsQueryState = ({ isLoading, isError, error, getErrorMessage, fallback }) => (
  <>
    {isLoading && <Spinner size="sm" />}
    {isError && (
      <Alert status="danger">
        <AlertContent>
          <AlertTitle>خطا</AlertTitle>
          <AlertDescription>{getErrorMessage(error, fallback)}</AlertDescription>
        </AlertContent>
      </Alert>
    )}
  </>
);
