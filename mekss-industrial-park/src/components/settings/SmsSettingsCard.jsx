import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  AlertContent,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  CardContent,
  Input,
  Label,
  Separator,
  Spinner,
  TextArea,
} from '@heroui/react';
import { MessageSquareText, PencilLine, RotateCcw } from 'lucide-react';
import { smsApi } from '../../services/api/sms.api';
import { PasswordInput } from '../common/PasswordInput';
import { useNotification } from '../../providers/NotificationProvider';
import { getErrorMessage } from '../../utils/apiError';
import { toAsciiDigits } from '../../utils/digits';
import { buildSmsSettingsPayload, buildTemplateTextsPayload, isMobileNumber, templateTextProblem } from '../../utils/smsSettings';

const PROVIDERS = [
  { id: 'melipayamak', label: 'ملی پیامک' },
  { id: 'kavenegar', label: 'کاوه‌نگار' },
  { id: 'mock', label: 'آزمایشی (بدون ارسال)' },
];

const SOURCE_LABEL = { database: 'پنل مدیریت', env: 'فایل .env' };

/** Database-sourced codes only: a code inherited from .env shows as a placeholder, not as a value to save. */
const panelPatterns = (m) =>
  Object.fromEntries(
    (m.patternKeys || []).map((key) => [key, m.patternSources?.[key] === 'database' ? m.patterns?.[key] || '' : '']),
  );

const PatternRow = ({ template, value, envValue, onChange, text, onTextChange, onTest, canTest, testing }) => {
  const { showNotification } = useNotification();
  const [editing, setEditing] = useState(false);
  const defaultText = template.defaultText ?? template.text;
  const customized = text.trim() !== defaultText;
  const problem = templateTextProblem(template, text);
  const copy = () =>
    navigator.clipboard?.writeText(text).then(
      () => showNotification('متن الگو کپی شد', 'success'),
      () => showNotification('کپی متن ناموفق بود', 'error'),
    );
  return (
    <li className="flex flex-col gap-2 rounded-xl border border-default-200 p-3 dark:border-white/10" data-testid={`sms-pattern-${template.key}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
          {template.title}
          {customized && <span className="rounded-full bg-primary-100 px-2 py-0.5 text-[10px] font-bold text-primary-700 dark:bg-primary-900/40 dark:text-primary-300">متن سفارشی</span>}
        </span>
        <code className="text-[11px] text-foreground-500" dir="ltr">{template.key}</code>
      </div>
      {editing ? (
        <div className="flex flex-col gap-2">
          <TextArea
            aria-label={`متن پیامک: ${template.title}`}
            rows={3}
            value={text}
            onChange={(e) => onTextChange(e.target.value)}
            className="rounded-xl text-sm leading-7"
          />
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-foreground-500">افزودن متغیر:</span>
            {template.variables.map((name, index) => (
              <button
                key={name}
                type="button"
                onClick={() => onTextChange(`${text}{${index}}`)}
                className="rounded-lg border border-default-300 px-2 py-0.5 text-xs text-foreground-600 transition hover:border-primary hover:text-primary"
              >
                {`{${index}}`} {name}
              </button>
            ))}
          </div>
          {problem && <p className="text-xs font-semibold text-danger-600">{problem}</p>}
        </div>
      ) : (
        <p className="whitespace-pre-wrap rounded-lg bg-default-100 p-2 text-sm leading-7 text-foreground-700 dark:bg-white/5">{text}</p>
      )}
      <p className="text-xs text-foreground-500">
        متغیرها: {template.variables.map((name, index) => `{${index}} ${name}`).join('، ')}
      </p>
      {customized && value && (
        <p className="text-xs text-warning-700">متن تغییر کرده است: الگوی جدید را با همین متن در ملی پیامک ثبت و کد تازه را اینجا وارد کنید؛ تا آن زمان ارسال با الگوی قبلی انجام می‌شود.</p>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <div className="w-full sm:w-44">
          <Input
            aria-label={`کد الگو: ${template.title}`}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            dir="ltr"
            inputMode="numeric"
            placeholder={envValue ? `از .env: ${envValue}` : 'کد الگو (bodyId)'}
            className="rounded-xl"
          />
        </div>
        <Button type="button" size="sm" variant="tertiary" onPress={() => setEditing((on) => !on)}>
          <PencilLine className="h-3.5 w-3.5" /> {editing ? 'بستن ویرایش' : 'ویرایش متن'}
        </Button>
        {customized && (
          <Button type="button" size="sm" variant="tertiary" onPress={() => onTextChange(defaultText)}>
            <RotateCcw className="h-3.5 w-3.5" /> متن پیش‌فرض
          </Button>
        )}
        <Button type="button" size="sm" variant="tertiary" onPress={copy}>کپی متن</Button>
        <Button type="button" size="sm" variant="secondary" isDisabled={!canTest || testing} onPress={onTest}>ارسال آزمایشی</Button>
      </div>
    </li>
  );
};

const Field = ({ label, hint = null, children }) => (
  <div className="flex flex-col gap-1">
    <Label className="text-xs font-medium text-foreground-600">{label}</Label>
    {children}
    {hint ? <p className="text-xs text-foreground-500">{hint}</p> : null}
  </div>
);

const SmsSettingsForm = ({ settings }) => {
  const { showNotification } = useNotification();
  const queryClient = useQueryClient();
  const templates = settings.templates || [];
  const m = { ...(settings.melipayamak || {}), patternKeys: templates.filter((t) => t.key !== 'OTP').map((t) => t.key) };
  const initialPatterns = panelPatterns(m);
  const initialTexts = Object.fromEntries(templates.map((t) => [t.key, t.text]));
  const [form, setForm] = useState({
    provider: settings.provider || 'melipayamak',
    username: m.username || '',
    password: '',
    sender: m.sender || '',
    otpBodyId: m.otpBodyId || '',
    patterns: initialPatterns,
    texts: initialTexts,
  });
  const [testPhone, setTestPhone] = useState('');
  const [testResult, setTestResult] = useState(null);
  const [credit, setCredit] = useState(null);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const onSaved = (res) => {
    queryClient.setQueryData(['settings', 'sms'], res.data);
    setForm((f) => ({ ...f, password: '' }));
  };
  const save = useMutation({
    mutationFn: () => smsApi.updateSettings({ ...buildSmsSettingsPayload(form), templateTexts: buildTemplateTextsPayload(templates, form.texts) }),
    onSuccess: (res) => {
      onSaved(res);
      showNotification('تنظیمات سامانه پیامک ذخیره شد', 'success');
    },
    onError: (err) => showNotification(getErrorMessage(err, 'ذخیره تنظیمات پیامک ناموفق بود'), 'error'),
  });
  const clearKey = useMutation({
    mutationFn: () => smsApi.updateSettings({ provider: form.provider, clearMelipayamakPassword: true }),
    onSuccess: (res) => {
      onSaved(res);
      showNotification('کلید API ذخیره‌شده حذف شد', 'success');
    },
    onError: (err) => showNotification(getErrorMessage(err, 'حذف کلید ناموفق بود'), 'error'),
  });
  const test = useMutation({
    mutationFn: (/** @type {{ kind: 'text' | 'otp' | 'template', template?: string }} */ { kind, template }) => smsApi.sendTest(toAsciiDigits(testPhone).trim(), kind, template).then((res) => res.data),
    onSuccess: (result) => setTestResult(result),
    onError: (err) => setTestResult({ ok: false, message: getErrorMessage(err, 'ارسال آزمایشی ناموفق بود') }),
  });
  const creditQuery = useMutation({
    mutationFn: () => smsApi.getCredit().then((res) => res.data),
    onSuccess: setCredit,
    onError: (err) => setCredit({ ok: false, message: getErrorMessage(err, 'استعلام اعتبار ناموفق بود') }),
  });

  const isMeli = form.provider === 'melipayamak';
  const busy = save.isPending || clearKey.isPending;
  const dirty = form.provider !== settings.provider
    || form.username !== (m.username || '')
    || form.sender !== (m.sender || '')
    || form.otpBodyId !== (m.otpBodyId || '')
    || Object.keys(initialPatterns).some((key) => (form.patterns[key] || '') !== initialPatterns[key])
    || templates.some((t) => (form.texts[t.key] ?? '').trim() !== (initialTexts[t.key] ?? '').trim())
    || Boolean(form.password.trim());
  const canTest = !dirty && isMobileNumber(testPhone);
  const textProblems = templates.filter((t) => templateTextProblem(t, form.texts[t.key] ?? ''));
  const groups = templates.reduce((acc, template) => {
    (acc[template.group] ||= []).push(template);
    return acc;
  }, {});
  const registered = templates.filter((t) => (t.key === 'OTP' ? m.otpBodyId : m.patterns?.[t.key])).length;

  return (
    <form
      className="mt-4 flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <div role="radiogroup" aria-label="سرویس‌دهنده پیامک" className="flex flex-wrap gap-2">
        {PROVIDERS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={form.provider === p.id}
            onClick={() => setForm((f) => ({ ...f, provider: p.id }))}
            className={`rounded-xl border px-3 py-1.5 text-sm font-semibold transition ${
              form.provider === p.id
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-default-300 text-foreground-600 hover:border-primary'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {form.provider === 'mock' && (
        <p className="text-xs text-warning-700">در حالت آزمایشی هیچ پیامکی ارسال نمی‌شود و کدهای ورود فقط در لاگ سرور ثبت می‌شوند.</p>
      )}
      {form.provider === 'kavenegar' && (
        <p className="text-xs text-foreground-500">
          کاوه‌نگار از متغیرهای KAVEH_NEGAR_API_KEY و SMS_SENDER در فایل .env خوانده می‌شود
          {settings.kavenegar?.configured ? ' (تنظیم شده است).' : ' (هنوز تنظیم نشده است).'}
        </p>
      )}

      {isMeli && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="نام کاربری پنل ملی پیامک">
            <Input value={form.username} onChange={set('username')} dir="ltr" autoComplete="off" className="rounded-xl" />
          </Field>
          <Field
            label="کلید API (یا رمز پنل)"
            hint={m.hasPassword
              ? `کلید ثبت شده است (منبع: ${SOURCE_LABEL[m.passwordSource] || '—'}). برای تغییر، کلید جدید را وارد کنید.`
              : 'کلید API را از کنسول ملی پیامک دریافت کنید. پس از ذخیره، رمزنگاری‌شده نگهداری می‌شود و دیگر نمایش داده نمی‌شود.'}
          >
            <PasswordInput
              value={form.password}
              onChange={set('password')}
              autoComplete="new-password"
              placeholder={m.hasPassword ? '•••••••• (ذخیره شده)' : ''}
              className="rounded-xl"
            />
          </Field>
          <Field label="شماره خط فرستنده" hint="برای پیامک‌های متنی (اطلاع‌رسانی، رمز موقت و ...)">
            <Input value={form.sender} onChange={set('sender')} dir="ltr" inputMode="numeric" className="rounded-xl" />
          </Field>
        </div>
      )}

      {isMeli && templates.length > 0 && (
        <section className="flex flex-col gap-2" aria-labelledby="sms-patterns-title">
          <h3 id="sms-patterns-title" className="text-sm font-bold text-foreground">
            متن و الگوی پیامک‌ها (پترن خدماتی) — {registered.toLocaleString('fa-IR')} از {templates.length.toLocaleString('fa-IR')} ثبت شده
          </h3>
          <p className="text-xs leading-6 text-foreground-500">
            هر متن را دقیقاً همان‌طور که نوشته شده در پنل ملی پیامک (بخش «وب‌سرویس خدماتی») به‌عنوان الگو ثبت کنید و {'{0}'}، {'{1}'} و ... را همان متغیرها بگذارید.
            پس از تایید ملی پیامک، کد الگو (bodyId) را اینجا وارد و ذخیره کنید. پیامکی که کد الگو ندارد به‌صورت متنی از خط فرستنده ارسال می‌شود.
            با «ویرایش متن» می‌توانید متن هر پیامک را تغییر دهید؛ همه متغیرهای آن باید در متن بمانند.
          </p>
          {Object.entries(groups).map(([group, items]) => (
            <details key={group} className="rounded-xl border border-default-200 dark:border-white/10" open={group === 'حساب کاربری'}>
              <summary className="cursor-pointer select-none px-3 py-2 text-sm font-semibold text-foreground">
                {group} ({items.length.toLocaleString('fa-IR')})
              </summary>
              <ul className="flex flex-col gap-2 px-3 pb-3">
                {items.map((template) => (
                  <PatternRow
                    key={template.key}
                    template={template}
                    value={template.key === 'OTP' ? form.otpBodyId : form.patterns[template.key] || ''}
                    envValue={template.key === 'OTP' ? '' : m.patternSources?.[template.key] === 'env' ? m.patterns?.[template.key] : ''}
                    onChange={(value) =>
                      setForm((f) => (template.key === 'OTP' ? { ...f, otpBodyId: value } : { ...f, patterns: { ...f.patterns, [template.key]: value } }))
                    }
                    text={form.texts[template.key] ?? ''}
                    onTextChange={(value) => setForm((f) => ({ ...f, texts: { ...f.texts, [template.key]: value } }))}
                    canTest={canTest}
                    testing={test.isPending}
                    onTest={() => test.mutate(template.key === 'OTP' ? { kind: 'otp' } : { kind: 'template', template: template.key })}
                  />
                ))}
              </ul>
            </details>
          ))}
          {!canTest && <p className="text-xs text-foreground-500">برای ارسال آزمایشی هر الگو، شماره گیرنده را در بخش «آزمایش ارسال» وارد و تنظیمات را ذخیره کنید.</p>}
        </section>
      )}

      {m.passwordUnreadable && isMeli && (
        <Alert status="warning">
          <AlertContent>
            <AlertTitle>کلید ذخیره‌شده قابل خواندن نیست</AlertTitle>
            <AlertDescription>کلید رمزنگاری سرور تغییر کرده است؛ کلید API را دوباره وارد و ذخیره کنید.</AlertDescription>
          </AlertContent>
        </Alert>
      )}

      <div className="flex flex-wrap gap-2">
        {textProblems.length > 0 && (
          <p className="w-full text-xs font-semibold text-danger-600">
            متن {textProblems.map((t) => `«${t.title}»`).join('، ')} نیاز به اصلاح دارد.
          </p>
        )}
        <Button type="submit" variant="primary" className="font-bold" isDisabled={busy || !dirty || textProblems.length > 0}>
          {save.isPending ? <Spinner size="sm" /> : 'ذخیره تنظیمات'}
        </Button>
        {isMeli && m.hasPassword && m.passwordSource === 'database' && (
          <Button type="button" variant="tertiary" isDisabled={busy} onPress={() => clearKey.mutate()}>
            حذف کلید ذخیره‌شده
          </Button>
        )}
      </div>

      <Separator />

      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-bold text-foreground">آزمایش ارسال</h3>
        <p className="text-xs text-foreground-500">ابتدا تنظیمات را ذخیره کنید؛ آزمایش با تنظیمات ذخیره‌شده انجام می‌شود.</p>
        <div className="flex flex-wrap items-end gap-2">
          <div className="w-full sm:w-56">
            <Field label="شماره موبایل گیرنده">
              <Input value={testPhone} onChange={(e) => setTestPhone(e.target.value)} dir="ltr" inputMode="tel" placeholder="09xxxxxxxxx" className="rounded-xl" />
            </Field>
          </div>
          <Button type="button" variant="secondary" isDisabled={test.isPending || !canTest} onPress={() => test.mutate({ kind: 'text' })}>
            پیام آزمایشی
          </Button>
          <Button type="button" variant="secondary" isDisabled={test.isPending || !canTest} onPress={() => test.mutate({ kind: 'otp' })}>
            کد تایید آزمایشی
          </Button>
          {isMeli && settings.provider === 'melipayamak' && (
            <Button type="button" variant="ghost" isDisabled={creditQuery.isPending} onPress={() => creditQuery.mutate()}>
              استعلام اعتبار
            </Button>
          )}
        </div>
        {test.isPending && <Spinner size="sm" />}
        {testResult && (
          <p className={`text-sm font-semibold ${testResult.ok ? 'text-success-700' : 'text-danger-600'}`} data-testid="sms-test-result">
            {testResult.ok ? 'ارسال موفق' : 'ارسال ناموفق'}: {testResult.message}
            {testResult.recId ? ` (شناسه ارسال ${testResult.recId})` : ''}
          </p>
        )}
        {credit && (
          <p className={`text-sm ${credit.ok ? 'text-foreground-700' : 'text-danger-600'}`} data-testid="sms-credit">
            {credit.ok ? `اعتبار پنل: ${Number(credit.credit).toLocaleString('fa-IR')}` : credit.message}
          </p>
        )}
      </div>
    </form>
  );
};

/** Super-admin card: SMS provider (Melipayamak by default) and its credentials. */
export const SmsSettingsCard = () => {
  const { data, isLoading, isError, error, dataUpdatedAt } = useQuery({
    queryKey: ['settings', 'sms'],
    queryFn: () => smsApi.getSettings().then((res) => res.data),
  });

  return (
    <Card className="border border-default-200 shadow-sm rounded-2xl dark:border-white/10 animate-slide-up">
      <CardContent className="p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-100 text-primary-700 dark:bg-primary-900/40 dark:text-primary-300">
            <MessageSquareText className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-foreground">سامانه پیامک</h2>
            <p className="mt-1 text-sm text-foreground-500">
              ارسال کد ورود، رمز موقت و اطلاع‌رسانی‌ها. فیلدهای خالی از فایل .env سرور خوانده می‌شوند.
            </p>
            {data && (
              <p className={`mt-1 text-sm font-semibold ${data.configured ? 'text-success-700' : 'text-warning-700'}`} data-testid="sms-setting-state">
                وضعیت: {data.configured ? 'آماده ارسال' : 'تنظیمات کامل نیست'}
              </p>
            )}
          </div>
        </div>
        {isLoading && <Spinner size="sm" className="mt-4" />}
        {isError && (
          <Alert status="danger" className="mt-4">
            <AlertContent>
              <AlertTitle>خطا</AlertTitle>
              <AlertDescription>{getErrorMessage(error, 'دریافت تنظیمات پیامک ناموفق بود.')}</AlertDescription>
            </AlertContent>
          </Alert>
        )}
        {data && <SmsSettingsForm key={dataUpdatedAt} settings={data} />}
      </CardContent>
    </Card>
  );
};

export default SmsSettingsCard;
