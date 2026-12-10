/** Persian labels and display helpers for the general-assemblies pages. */

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
export const faDigits = (value) => String(value ?? '').replace(/\d/g, (digit) => FA_DIGITS[Number(digit)]);

/** Integer strings (bigint on the server) with thousands separators, without passing through Number. */
export const faInteger = (value) => {
  const text = String(value ?? '0');
  const [whole, fraction] = text.split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, '٬');
  return faDigits(fraction ? `${grouped}٫${fraction}` : grouped);
};

const dateTimeFormat = typeof Intl !== 'undefined'
  ? new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' })
  : null;
export const faDateTime = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return dateTimeFormat ? dateTimeFormat.format(date) : date.toISOString();
};

export const ASSEMBLY_STATUS = {
  DRAFT: { label: 'در حال آماده‌سازی', color: 'default' },
  ADMISSION: { label: 'پذیرش حاضرین', color: 'accent' },
  IN_SESSION: { label: 'در حال برگزاری', color: 'success' },
  RECESS: { label: 'تنفس', color: 'warning' },
  NO_QUORUM: { label: 'عدم حد نصاب', color: 'danger' },
  ENDED: { label: 'ختم جلسه', color: 'accent' },
  PUBLISHED: { label: 'مصوبات ابلاغ شد', color: 'success' },
  CANCELLED: { label: 'لغو شده', color: 'default' },
};

export const SESSION_STATUS = {
  ADMISSION: 'پذیرش',
  OPEN: 'جلسه رسمی',
  SUSPENDED: 'تعلیق',
  RECESSED: 'تنفس',
  NO_QUORUM: 'عدم حد نصاب',
  ENDED: 'ختم جلسه',
};

export const KIND_OPTIONS = [
  { id: 'ORDINARY:ANNUAL', kind: 'ORDINARY', ordinaryMode: 'ANNUAL', label: 'مجمع عمومی عادی سالانه' },
  { id: 'ORDINARY:EXTRAORDINARY_SESSION', kind: 'ORDINARY', ordinaryMode: 'EXTRAORDINARY_SESSION', label: 'مجمع عمومی عادی به‌طور فوق‌العاده' },
  { id: 'EXTRAORDINARY:', kind: 'EXTRAORDINARY', ordinaryMode: undefined, label: 'مجمع عمومی فوق‌العاده' },
];

export const BOARD_ROLES = [
  { id: 'CHAIR', label: 'رئیس جلسه' },
  { id: 'OBSERVER_1', label: 'ناظر اول' },
  { id: 'OBSERVER_2', label: 'ناظر دوم' },
  { id: 'SECRETARY', label: 'منشی جلسه' },
];
export const boardRoleLabel = (role) => BOARD_ROLES.find((item) => item.id === role)?.label || role;

export const ATTENDANCE_TYPE = { PRINCIPAL: 'اصیل', REPRESENTATIVE: 'نماینده', ATTORNEY: 'وکیل' };
export const ATTENDANCE_STATUS = {
  AWAITING_MEMBER: { label: 'در انتظار تأیید عضو', color: 'warning' },
  ADMITTED: { label: 'حاضر', color: 'success' },
  EXITED: { label: 'خارج شد', color: 'default' },
  REJECTED: { label: 'رد شد', color: 'danger' },
};

export const AGENDA_STATUS = {
  PENDING: { label: 'در انتظار', color: 'default' },
  UNDER_REVIEW: { label: 'در حال بررسی', color: 'accent' },
  REVIEWED: { label: 'بررسی شد', color: 'accent' },
  VOTING: { label: 'رأی‌گیری', color: 'warning' },
  VOTED: { label: 'تعیین تکلیف شد', color: 'success' },
  REMOVED: { label: 'خارج از دستور', color: 'default' },
  DEFERRED: { label: 'منتقل به پس از تنفس', color: 'warning' },
};

export const AGENDA_RESULT = {
  APPROVED: { label: 'تصویب شد', color: 'success' },
  REJECTED: { label: 'تصویب نشد', color: 'danger' },
  ELECTED: { label: 'منتخبین تعیین شدند', color: 'success' },
  UNDECIDED: { label: 'تساوی؛ نتیجه قطعی نیست', color: 'warning' },
  NOTED: { label: 'استماع شد', color: 'default' },
};

export const CHECKLIST_STATUS = [
  { id: 'DONE', label: 'انجام شد' },
  { id: 'DEFICIENT', label: 'نقص دارد' },
  { id: 'NOT_APPLICABLE', label: 'موضوعیت ندارد' },
  { id: 'PENDING', label: 'در انتظار' },
];
export const checklistStatusLabel = (status) => CHECKLIST_STATUS.find((item) => item.id === status)?.label || status;

/** Agenda topics grouped by the competence of each assembly type (mirrors the server catalogue). */
export const AGENDA_TOPICS = {
  ORDINARY: [
    ['BOARD_REPORT', 'استماع گزارش هیئت‌مدیره'],
    ['FINANCIAL_STATEMENTS', 'تصویب صورت‌های مالی (ترازنامه و حساب سود و زیان)'],
    ['ELECT_DIRECTORS', 'انتخاب مدیران'],
    ['DISMISS_DIRECTORS', 'عزل مدیران'],
    ['ELECT_INSPECTORS', 'انتخاب بازرس / بازرسان'],
    ['DISMISS_INSPECTORS', 'عزل بازرس / بازرسان'],
    ['ELECT_AUDITOR', 'انتخاب حسابرس'],
    ['DISMISS_AUDITOR', 'عزل حسابرس'],
    ['BUDGET_APPROVAL', 'تصویب بودجه'],
    ['BUDGET_ALLOCATION', 'تفریغ بودجه'],
    ['BUDGET_AMENDMENT', 'اصلاح بودجه'],
    ['NEWSPAPER', 'تعیین روزنامه کثیرالانتشار'],
    ['REMUNERATION', 'تعیین حقوق و پاداش مدیران / بازرسان'],
    ['PROFIT_AND_RESERVE', 'تقسیم سود و تعیین اندوخته قانونی'],
    ['PROGRAMS', 'تصویب برنامه‌های بلندمدت و کوتاه‌مدت'],
    ['INFRASTRUCTURE', 'نوسازی، بازسازی و تعمیر زیرساخت‌ها'],
    ['COMMON_PROPERTY_CHANGE', 'تغییر مشاعات شهرک صنعتی'],
    ['REGULATIONS', 'تصویب آئین‌نامه و دستورالعمل'],
    ['ORDINARY_OTHER', 'سایر (عادی)'],
  ],
  EXTRAORDINARY: [
    ['ARTICLES_AMENDMENT', 'تغییر یا اصلاح اساسنامه (بند به بند)'],
    ['CAPITAL_CHANGE', 'تغییر سرمایه (تعداد یا ارزش سهام)'],
    ['DISSOLUTION', 'انحلال شرکت قبل از موعد'],
    ['EXTRAORDINARY_OTHER', 'سایر (فوق‌العاده)'],
  ],
};
export const ELECTION_TOPICS = ['ELECT_DIRECTORS', 'ELECT_INSPECTORS', 'ELECT_AUDITOR'];

export const DOCUMENT_KINDS = [
  ['INVITATION', 'دعوت‌نامه'],
  ['ADVERTISEMENT', 'تصویر آگهی دعوت'],
  ['AUTHORITY', 'مستند اختیار مرجع دعوت'],
  ['AGENDA_ATTACHMENT', 'پیوست دستور جلسه'],
  ['AUDITOR_REPORT', 'گزارش بازرس / حسابرس'],
  ['IDENTITY', 'مدرک هویتی حاضر (محرمانه)'],
  ['PROXY_LETTER', 'نامه نمایندگی / وکالت‌نامه (محرمانه)'],
  ['NO_QUORUM_REPORT', 'گزارش عدم حد نصاب'],
  ['EXTERNAL_APPROVAL', 'مجوز مرجع بیرونی'],
  ['OTHER', 'سایر'],
];
export const documentKindLabel = (kind) => DOCUMENT_KINDS.find(([id]) => id === kind)?.[1] || kind;

export const MINUTES_STATUS = {
  DRAFT: { label: 'پیش‌نویس', color: 'default' },
  BOARD_CONFIRMED: { label: 'تأیید هیئت‌رئیسه', color: 'accent' },
  SIGNED: { label: 'امضاشده', color: 'success' },
  REGISTERED: { label: 'ثبت‌شده در اداره ثبت', color: 'success' },
  REGISTRY_REJECTED: { label: 'رد اداره ثبت', color: 'danger' },
  SUPERSEDED: { label: 'نسخه قبلی', color: 'default' },
};

export const DECISION_TYPES = {
  CONTROLLER: 'تعیین / تغییر کنترل‌کننده سامانه',
  RESUME: 'ادامه جلسه پس از تعلیق',
  AGENDA_REMOVE: 'خروج دستور از دستور جلسه',
  RECESS: 'اعلام تنفس',
  END_SESSION: 'ختم جلسه',
  OBJECTION: 'رسیدگی به اعتراض سهام',
};

export const CONNECTION_STATUS = {
  CONNECTED: { label: 'رئیس جلسه: متصل', color: 'success' },
  CAMERA_OFF: { label: 'رئیس جلسه: تصویر قطع', color: 'warning' },
  DISCONNECTED: { label: 'رئیس جلسه: قطع ارتباط', color: 'danger' },
};

/** Human-readable event names for the timeline. */
export const EVENT_LABELS = {
  FILE_CREATED: 'تشکیل پرونده',
  FILE_UPDATED: 'ویرایش پرونده',
  FILE_LOCKED: 'تثبیت پرونده و تأیید مرجع دعوت',
  FILE_CANCELLED: 'لغو پرونده',
  OPERATORS_SET: 'تعیین اپراتورها',
  AGENDA_ADDED: 'افزودن دستور',
  AGENDA_UPDATED: 'ویرایش دستور',
  AGENDA_REMOVED_DRAFT: 'حذف دستور از پیش‌نویس',
  DOCUMENT_ATTACHED: 'ثبت مستند',
  ADMISSION_STARTED: 'آغاز پذیرش',
  ATTENDANCE_ADMITTED: 'پذیرش حاضر',
  ATTENDANCE_EXITED: 'خروج حاضر',
  ATTENDANCE_CHANGE_REFERRED_TO_CHAIR: 'تغییر حضور پس از پذیرش (ارجاع به رئیس)',
  PROXY_CONFIRMED_BY_MEMBER: 'تأیید نماینده توسط عضو',
  SEAT_DETAILS_CONFIRMED: 'تأیید سهام توسط حاضر',
  SHARES_OBJECTION_RAISED: 'اعتراض به سهام',
  SHARES_CORRECTED_BY_BOARD: 'اصلاح سهام با تصمیم هیئت‌رئیسه',
  SHARES_OBJECTION_DISMISSED: 'رد اعتراض سهام',
  QUORUM_MET: 'احراز حد نصاب',
  QUORUM_NOT_MET: 'عدم احراز حد نصاب',
  NO_QUORUM_REPORTED: 'ثبت گزارش عدم حد نصاب',
  BOARD_MEMBER_SET: 'تعیین عضو هیئت‌رئیسه',
  BOARD_ROLE_ACCEPTED: 'پذیرش سمت',
  DECISION_RECORDED: 'ثبت تصمیم',
  DECISION_REJECTED: 'رد تصمیم توسط رئیس',
  CONTROLLER_APPOINTED: 'تعیین کنترل‌کننده',
  SESSION_SUSPENDED: 'تعلیق جلسه',
  SESSION_RESUMED: 'ادامه جلسه',
  CONNECTION_STATUS: 'ثبت وضعیت ارتباط رئیس',
  CHECKLIST_UPDATED: 'ثبت بند چک‌لیست',
  CONFIRMED: 'تأیید',
  AGENDA_REVIEW_OPENED: 'ورود به دستور',
  AGENDA_REVIEW_CLOSED: 'ختم بررسی دستور',
  AGENDA_NOTED: 'استماع دستور',
  AGENDA_ITEM_REMOVED: 'خروج دستور از دستور جلسه',
  PROPOSAL_TEXT_AMENDED: 'اصلاح متن پیشنهاد',
  DELIBERATION_RECORDED: 'ثبت مذاکرات',
  BALLOT_OPENED: 'بازشدن برگه رأی',
  VOTE_CAST: 'ثبت رأی',
  VOTE_CHANGED: 'تغییر رأی',
  BALLOT_CLOSED: 'ختم رأی‌گیری',
  RESULT_CONFIRMED: 'تأیید نتیجه',
  RECESS_DECLARED: 'اعلام تنفس',
  SESSION_ENDED: 'ختم جلسه',
  FOLLOW_UPS_UPDATED: 'ثبت پیگیری مصوبه',
  MINUTES_DRAFTED: 'تهیه پیش‌نویس صورتجلسه',
  MINUTES_NEW_VERSION: 'نسخه جدید صورتجلسه',
  MINUTES_BOARD_CONFIRMED: 'تأیید صورتجلسه توسط هیئت‌رئیسه',
  MINUTES_SIGNED_UPLOADED: 'بارگذاری صورتجلسه امضاشده',
  MINUTES_CORRECTION_UPLOADED: 'بارگذاری اصلاحیه صورتجلسه',
  MINUTES_REGISTRY_UPDATED: 'وضعیت اداره ثبت',
  RESOLUTIONS_PUBLISHED: 'ابلاغ مصوبات',
};
