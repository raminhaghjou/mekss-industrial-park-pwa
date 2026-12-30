/**
 * Every SMS the platform sends, as a fixed text with numbered variables ({0}, {1}, ...), exactly as
 * it is registered as a Melipayamak service pattern ("الگو"). A message whose pattern code (bodyId)
 * is set in the admin panel (or MELIPAYAMAK_PATTERN_<KEY> in .env) goes out through the shared
 * service line, which also reaches numbers on the operators' advertising blacklist; without a code
 * the same text is rendered and sent from the dedicated sender line. The OTP keeps its own
 * historical setting (otpBodyId / MELIPAYAMAK_OTP_BODY_ID).
 *
 * Changing a text here requires registering the new text again in the Melipayamak panel: the
 * provider only delivers a pattern whose wording matches what it approved.
 */
export interface SmsTemplate {
  /** Group shown in the admin panel. */
  group: 'حساب کاربری' | 'واحدهای صنعتی' | 'برگ خروج' | 'مالی' | 'درخواست و پیام' | 'اضطراری' | 'مجامع';
  title: string;
  /** Pattern text with {0}, {1}, ... placeholders. */
  text: string;
  /** What each placeholder holds, in order. */
  variables: string[];
  /** Values used by the admin "test this pattern" button. */
  sample: string[];
}

const T = (group: SmsTemplate['group'], title: string, text: string, variables: string[], sample: string[]): SmsTemplate => ({ group, title, text, variables, sample });

export const SMS_TEMPLATES = {
  // ── accounts ───────────────────────────────────────────────────────────────
  OTP: T('حساب کاربری', 'کد تایید (ورود، بازیابی رمز، ورود به مجمع)',
    'کد تایید سامانه کاروم: {0}',
    ['کد ۶ رقمی'], ['123456']),
  PASSWORD_RESET_TEMP: T('حساب کاربری', 'رمز موقت بازیابی رمز عبور',
    'کاروم - بازیابی رمز: نام کاربری شما {0} و رمز موقت {1} است. پس از ورود، رمز دلخواه خود را از پنل تغییر دهید.',
    ['نام کاربری', 'رمز موقت'], ['user1', 'Ab12Cd34Ef']),
  STAFF_ACCOUNT_CREATED: T('حساب کاربری', 'ایجاد حساب کارمند',
    'کاروم - {0}: حساب کاربری شما ثبت شد. نام کاربری: {1}. رمز عبور را از مدیر خود دریافت کنید یا در صفحه ورود از «فراموشی رمز عبور» رمز موقت بگیرید.',
    ['نام شهرک یا واحد', 'نام کاربری'], ['شهرک نمونه', 'user1']),
  STAFF_PASSWORD_RESET: T('حساب کاربری', 'بازنشانی رمز کارمند توسط مدیر',
    'کاروم - {0}: رمز عبور شما بازنشانی شد. نام کاربری: {1}. رمز جدید را از مدیر خود دریافت کنید یا در صفحه ورود از «فراموشی رمز عبور» رمز موقت بگیرید.',
    ['نام شهرک یا واحد', 'نام کاربری'], ['شهرک نمونه', 'user1']),
  REGISTRATION_PENDING: T('حساب کاربری', 'ثبت‌نام واحد جدید (به مدیر عامل شهرک)',
    'مدیر محترم شهرک صنعتی {0}، واحد صنعتی {1} در سامانه کاروم ثبت‌نام کرده است. لطفاً برای تایید کاربری، بررسی لازم را به عمل آورید.',
    ['نام شهرک', 'نام واحد'], ['شهرک نمونه', 'واحد نمونه']),
  REGISTRATION_APPROVED: T('حساب کاربری', 'تایید ثبت‌نام',
    'کاربر گرامی {0}، حساب کاربری شما در سامانه کاروم توسط مدیر عامل شهرک صنعتی تایید شد و می‌توانید وارد شوید.',
    ['نام کاربر'], ['علی احمدی']),
  REGISTRATION_REJECTED: T('حساب کاربری', 'عدم تایید ثبت‌نام',
    'کاربر گرامی {0}، حساب کاربری شما در سامانه کاروم توسط مدیر عامل شهرک صنعتی تایید نشد.',
    ['نام کاربر'], ['علی احمدی']),

  // ── factories ──────────────────────────────────────────────────────────────
  FACTORY_APPROVED: T('واحدهای صنعتی', 'تایید واحد صنعتی',
    'کاروم: درخواست واحد صنعتی «{0}» تایید شد.',
    ['نام واحد'], ['واحد نمونه']),
  FACTORY_REJECTED: T('واحدهای صنعتی', 'رد واحد صنعتی',
    'کاروم: درخواست واحد صنعتی «{0}» رد شد. برای مشاهده دلیل به سامانه مراجعه کنید.',
    ['نام واحد'], ['واحد نمونه']),
  FACTORY_SUSPENDED: T('واحدهای صنعتی', 'مسدودسازی واحد',
    'کاروم: حساب واحد صنعتی «{0}» مسدود شد. برای مشاهده دلیل به سامانه مراجعه کنید. پرداخت قبوض همچنان امکان‌پذیر است.',
    ['نام واحد'], ['واحد نمونه']),
  FACTORY_UNSUSPENDED: T('واحدهای صنعتی', 'رفع مسدودی واحد',
    'کاروم: مسدودی حساب واحد «{0}» برداشته شد.',
    ['نام واحد'], ['واحد نمونه']),
  FACTORY_MANAGER_TRANSFERRED: T('واحدهای صنعتی', 'انتقال مدیریت واحد',
    'کاروم: اطلاع‌رسانی تغییر مدیر واحد صنعتی. نام واحد: {0}، مدیر قبلی: {1}، مدیر جدید: {2}. دسترسی مدیریت این واحد در سامانه به مدیر جدید منتقل شد.',
    ['نام واحد', 'مدیر قبلی', 'مدیر جدید'], ['واحد نمونه', 'علی احمدی', 'رضا رضایی']),

  // ── gate passes ────────────────────────────────────────────────────────────
  GATE_PASS_SUBMITTED: T('برگ خروج', 'ثبت برگ خروج (به واحد)',
    'کاروم: برگ خروج واحد «{0}» ثبت شد و در انتظار تایید مدیر عامل شهرک است. راننده {1}، پلاک {2}.',
    ['نام واحد', 'نام راننده', 'پلاک'], ['واحد نمونه', 'رضا رضایی', '12ب345-67']),
  GATE_PASS_AWAITING_APPROVAL: T('برگ خروج', 'برگ خروج جدید (به مدیر عامل شهرک)',
    'کاروم: برگ خروج جدید در انتظار تایید شما. واحد «{0}»، راننده {1}، پلاک {2}، تاریخ خروج {3}.',
    ['نام واحد', 'نام راننده', 'پلاک', 'تاریخ خروج'], ['واحد نمونه', 'رضا رضایی', '12ب345-67', '1405/09/24']),
  GATE_PASS_RESUBMITTED: T('برگ خروج', 'برگ خروج اصلاح‌شده (به مدیر عامل شهرک)',
    'کاروم: برگ خروج اصلاح‌شده در انتظار تایید شما. واحد «{0}»، راننده {1}، پلاک {2}.',
    ['نام واحد', 'نام راننده', 'پلاک'], ['واحد نمونه', 'رضا رضایی', '12ب345-67']),
  GATE_PASS_READY_FOR_GUARD: T('برگ خروج', 'برگ تاییدشده (به نگهبانی)',
    'کاروم: برگ خروج تاییدشده آماده بررسی نگهبانی. واحد «{0}»، راننده {1}، پلاک {2}.',
    ['نام واحد', 'نام راننده', 'پلاک'], ['واحد نمونه', 'رضا رضایی', '12ب345-67']),
  GATE_PASS_APPROVED: T('برگ خروج', 'تایید برگ خروج (به واحد)',
    'کاروم: برگ خروج واحد «{0}» (راننده {1}، پلاک {2}) توسط مدیر عامل شهرک تایید شد و برای نگهبانی ارسال گردید.',
    ['نام واحد', 'نام راننده', 'پلاک'], ['واحد نمونه', 'رضا رضایی', '12ب345-67']),
  GATE_PASS_REJECTED: T('برگ خروج', 'رد برگ خروج (به واحد)',
    'کاروم: برگ خروج واحد «{0}» (راننده {1}، پلاک {2}) توسط مدیر عامل شهرک رد شد. برای مشاهده دلیل به سامانه مراجعه کنید.',
    ['نام واحد', 'نام راننده', 'پلاک'], ['واحد نمونه', 'رضا رضایی', '12ب345-67']),
  GATE_PASS_EXIT_VERIFIED: T('برگ خروج', 'تایید خروج در نگهبانی (به واحد)',
    'کاروم: خروج تایید شد. واحد «{0}»، راننده {1}، پلاک {2}، زمان {3}.',
    ['نام واحد', 'نام راننده', 'پلاک', 'زمان'], ['واحد نمونه', 'رضا رضایی', '12ب345-67', '1405/09/24 10:30']),
  GATE_PASS_EXIT_REJECTED: T('برگ خروج', 'رد خروج در نگهبانی (به واحد)',
    'کاروم: خروج در نگهبانی رد شد. واحد «{0}»، راننده {1}، پلاک {2}، زمان {3}. برای مشاهده دلیل به سامانه مراجعه کنید.',
    ['نام واحد', 'نام راننده', 'پلاک', 'زمان'], ['واحد نمونه', 'رضا رضایی', '12ب345-67', '1405/09/24 10:30']),
  GATE_PASS_CANCELLED_GUARD: T('برگ خروج', 'لغو برگ تاییدشده (به نگهبانی)',
    'کاروم: برگ خروج لغو شد؛ اجازه خروج ندهید. واحد «{0}»، راننده {1}، پلاک {2}.',
    ['نام واحد', 'نام راننده', 'پلاک'], ['واحد نمونه', 'رضا رضایی', '12ب345-67']),
  GATE_PASS_CANCELLED: T('برگ خروج', 'لغو برگ خروج (به مدیر واحد)',
    'کاروم: برگ خروج واحد «{0}» (راننده {1}، پلاک {2}) در تاریخ {3} لغو شد. برای مشاهده دلیل به سامانه مراجعه کنید.',
    ['نام واحد', 'نام راننده', 'پلاک', 'زمان'], ['واحد نمونه', 'رضا رضایی', '12ب345-67', '1405/09/24 10:30']),

  // ── finance ────────────────────────────────────────────────────────────────
  INVOICE_ISSUED: T('مالی', 'صدور صورتحساب',
    'کاروم: صورتحساب جدید برای {0} به مبلغ {1} ریال ثبت شد. مهلت پرداخت: {2}. جریمه روزانه تأخیر: {3}.',
    ['واحد یا شهرک', 'مبلغ', 'مهلت پرداخت', 'جریمه روزانه (یا «ندارد»)'], ['«واحد نمونه»', '1,500,000', '1405/10/01', '10,000 ریال']),
  WALLET_TOP_UP: T('مالی', 'شارژ کیف پول',
    'کاروم: کیف پول واحد «{0}» به مبلغ {1} ریال شارژ شد. کد پیگیری: {2}. موجودی: {3} ریال.',
    ['نام واحد', 'مبلغ', 'کد پیگیری', 'موجودی'], ['واحد نمونه', '500,000', '123456789', '2,500,000']),

  // ── requests and messages ──────────────────────────────────────────────────
  REQUEST_DECIDED: T('درخواست و پیام', 'نتیجه درخواست (مرخصی، ماموریت و ...)',
    'کاربر گرامی {0}، درخواست «{1}» ({2}) برای واحد {3} توسط {4} {5} شد.',
    ['نام درخواست‌دهنده', 'عنوان درخواست', 'نوع درخواست', 'نام واحد', 'نام تاییدکننده', '«تایید» یا «رد»'], ['علی احمدی', 'مرخصی روزانه', 'مرخصی', 'واحد نمونه', 'رضا رضایی', 'تایید']),
  REQUEST_CREATED: T('درخواست و پیام', 'درخواست جدید (به تاییدکنندگان)',
    'کاربر گرامی، یک درخواست {0} توسط {1} در سامانه کاروم برای واحد صنعتی {2} ثبت شده است.',
    ['نوع درخواست', 'نام ثبت‌کننده', 'نام واحد'], ['مرخصی', 'علی احمدی', 'واحد نمونه']),
  SMS_GATE_PASS_STATUS: T('برگ خروج', 'پاسخ پیامکی کد ۹۲ (وضعیت برگ‌ها)',
    'کاروم - برگ خروج: {0} در انتظار تایید، {1} آماده خروج. برای درخواست جدید کد 91 را ارسال کنید.',
    ['تعداد در انتظار', 'تعداد آماده خروج'], ['2', '1']),
  SMS_GATE_PASS_BLOCKED: T('برگ خروج', 'پاسخ پیامکی: واحد مسدود',
    'کاروم: واحد صنعتی {0} مسدود است و امکان ثبت درخواست برگ خروج وجود ندارد.',
    ['نام واحد'], ['واحد نمونه']),
  SMS_GATE_PASS_REQUESTED: T('برگ خروج', 'پاسخ پیامکی کد ۹۱ (درخواست ثبت شد)',
    'کاروم: درخواست برگ خروج برای {0} ثبت شد. برای تکمیل جزئیات از اپلیکیشن استفاده کنید.',
    ['نام واحد'], ['واحد نمونه']),
  MESSAGE_FROM_PARK_MANAGER: T('درخواست و پیام', 'پیام مدیر عامل شهرک به مدیر واحد',
    'مدیر محترم واحد صنعتی {0}، پیامی از مدیر عامل شهرک صنعتی {1} در سامانه کاروم برای شما ارسال شده است. لطفاً آن را بررسی بفرمایید.',
    ['نام مدیر واحد', 'نام مدیر عامل شهرک'], ['علی احمدی', 'رضا رضایی']),
  MESSAGE_RECEIVED: T('درخواست و پیام', 'پیام جدید',
    'کاروم: پیام جدید با موضوع «{0}» در سامانه برای شما ارسال شد.',
    ['موضوع پیام'], ['اطلاع‌رسانی']),

  // ── emergencies ────────────────────────────────────────────────────────────
  EMERGENCY_ALERT: T('اضطراری', 'هشدار اضطراری (به مدیران و نگهبانان)',
    'کاروم - هشدار اضطراری [{0}]: {1}',
    ['نام شهرک', 'عنوان حادثه'], ['شهرک نمونه', 'آتش‌سوزی سوله']),
  EMERGENCY_GUARD_DETAIL: T('اضطراری', 'جزئیات حادثه (به تلفن نگهبانی)',
    'کاروم - امداد/حریق [{0}]: {1}. شرح: {2}. تماس مدیر واحد: {3}. موقعیت: {4}',
    ['نام شهرک', 'عنوان حادثه', 'شرح کوتاه', 'تلفن مدیر واحد', 'موقعیت'], ['شهرک نمونه', 'آتش‌سوزی سوله', 'دود از سوله شماره ۲', '09120000000', '35.7,51.4']),

  // ── general assemblies ─────────────────────────────────────────────────────
  ASSEMBLY_PROXY_CONFIRM: T('مجامع', 'تایید نماینده یا وکیل توسط عضو',
    'تایید نمایندگی در {0}: {1} ({2}) به نمایندگی از شما پذیرش شده است. در صورت موافقت، این کد را به اپراتور پذیرش اعلام کنید: {3}',
    ['عنوان مجمع', 'نام نماینده', 'تلفن نماینده', 'کد ۶ رقمی'], ['مجمع عمومی عادی سالانه', 'رضا رضایی', '09120000000', '123456']),
  ASSEMBLY_RESULTS_PUBLISHED: T('مجامع', 'ابلاغ نتایج مجمع به اعضا',
    'کاروم: نتایج و مصوبات «{0}» شرکت {1} ابلاغ شد. برای مشاهده، با همین شماره در بخش «ورود به مجمع» سامانه وارد شوید.',
    ['عنوان مجمع', 'نام شرکت'], ['مجمع عمومی عادی سالانه', 'شرکت خدماتی نمونه']),
} satisfies Record<string, SmsTemplate>;

export type SmsTemplateKey = keyof typeof SMS_TEMPLATES;
export const SMS_TEMPLATE_KEYS = Object.keys(SMS_TEMPLATES) as SmsTemplateKey[];

/** Templates with their own pattern setting (the OTP uses the older otpBodyId field). */
export const PATTERN_TEMPLATE_KEYS = SMS_TEMPLATE_KEYS.filter((key) => key !== 'OTP');

export const isSmsTemplateKey = (value: unknown): value is SmsTemplateKey =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(SMS_TEMPLATES, value);

/** Environment fallback for a template's pattern code, e.g. MELIPAYAMAK_PATTERN_GATE_PASS_APPROVED. */
export const patternEnvKey = (key: SmsTemplateKey) => `MELIPAYAMAK_PATTERN_${key}`;

/**
 * Variable values as the provider expects them: one line each, never empty (an empty pattern
 * variable is rejected), bounded so a long free-text field cannot blow up the message.
 */
export const smsArgs = (key: SmsTemplateKey, args: ReadonlyArray<string | number | null | undefined>): string[] => {
  const expected = SMS_TEMPLATES[key].variables.length;
  if (args.length !== expected) throw new Error(`SMS template ${key} takes ${expected} values, got ${args.length}`);
  return args.map((value) => {
    const text = String(value ?? '').replace(/\s+/g, ' ').trim();
    return (text || '—').slice(0, 200);
  });
};

/**
 * The plain-text form of a template (dedicated line, Kavenegar, logs). `text` is the wording the
 * super admin saved in the panel, when it differs from the built-in one.
 */
export const renderSmsTemplate = (key: SmsTemplateKey, args: ReadonlyArray<string | number | null | undefined>, text?: string | null): string => {
  const values = smsArgs(key, args);
  return (text || SMS_TEMPLATES[key].text).replace(/\{(\d+)\}/g, (_, index: string) => values[Number(index)] ?? '');
};

export const SMS_TEMPLATE_TEXT_MAX = 500;

/**
 * Why a panel-edited wording cannot replace a template, or null when it can: it must use every
 * variable of the template ({0}..{n-1}) and no other, so no value is silently dropped or invented.
 */
export const smsTemplateTextProblem = (key: SmsTemplateKey, text: string): string | null => {
  const clean = text.trim();
  if (!clean) return 'متن پیامک نمی‌تواند خالی باشد';
  if (clean.length > SMS_TEMPLATE_TEXT_MAX) return `متن پیامک حداکثر ${SMS_TEMPLATE_TEXT_MAX} نویسه است`;
  const expected = SMS_TEMPLATES[key].variables.length;
  const used = new Set([...clean.matchAll(/\{(\d+)\}/g)].map((m) => Number(m[1])));
  for (const index of used) if (index >= expected) return `متغیر {${index}} در این پیامک وجود ندارد`;
  for (let index = 0; index < expected; index += 1) if (!used.has(index)) return `متغیر {${index}} (${SMS_TEMPLATES[key].variables[index]}) در متن نیامده است`;
  return null;
};
