import { AssemblyAgendaTopic as Topic, AssemblyDecisionMode, AssemblyKind, AssemblyOrdinaryMode } from '@prisma/client';

export type ChecklistTemplate = { key: string; title: string; mandatory: boolean };

export type TopicDefinition = {
  label: string;
  competence: AssemblyKind;
  decisionMode: AssemblyDecisionMode;
  /** Elections: whether votes are cumulative by default (directors) or simple (inspectors). */
  election?: 'DIRECTORS' | 'INSPECTORS' | 'AUDITOR';
  /** «سایر»: the exact subject must be written out. */
  requiresDescription?: boolean;
  checklist: ChecklistTemplate[];
};

const COMMON: ChecklistTemplate[] = [
  { key: 'IN_ADVERTISEMENT', title: 'درج دستور در آگهی دعوت', mandatory: true },
  { key: 'COMPETENCE', title: 'در صلاحیت همین نوع مجمع', mandatory: true },
  { key: 'EXACT_TEXT', title: 'متن دقیق پیشنهاد ثبت و قرائت شد', mandatory: true },
  { key: 'DOCUMENTS', title: 'مستندات حسب مورد', mandatory: false },
  { key: 'DELIBERATIONS', title: 'خلاصه مذاکرات و نظرات ثبت‌شده', mandatory: false },
];
const NO_VOTE_COMMON: ChecklistTemplate[] = [
  { key: 'IN_ADVERTISEMENT', title: 'درج دستور در آگهی دعوت', mandatory: true },
  { key: 'REPORT_PRESENTED', title: 'ارائه و قرائت گزارش', mandatory: true },
  { key: 'DELIBERATIONS', title: 'خلاصه مذاکرات و نظرات ثبت‌شده', mandatory: false },
];
const ELECTION: ChecklistTemplate[] = [
  { key: 'CANDIDATES', title: 'فهرست نامزدها و احراز شرایط', mandatory: true },
  { key: 'SEATS', title: 'تعداد کرسی‌های قابل انتخاب', mandatory: true },
];
const ORGANIZATION_PATH: ChecklistTemplate = {
  key: 'ORGANIZATION_PATH',
  title: 'مسیر پیشنهاد مجمع و تأیید شرکت و هیئت‌مدیره سازمان (مراجع و ترتیب اقدام)',
  mandatory: true,
};

const ordinary = (label: string, extra: ChecklistTemplate[] = [], more: Partial<TopicDefinition> = {}): TopicDefinition => ({
  label,
  competence: AssemblyKind.ORDINARY,
  decisionMode: AssemblyDecisionMode.RESOLUTION,
  checklist: [...COMMON, ...extra],
  ...more,
});
const extraordinary = (label: string, extra: ChecklistTemplate[], more: Partial<TopicDefinition> = {}): TopicDefinition => ({
  label,
  competence: AssemblyKind.EXTRAORDINARY,
  decisionMode: AssemblyDecisionMode.RESOLUTION,
  checklist: [...COMMON, ...extra],
  ...more,
});
const election = (label: string, kind: TopicDefinition['election']): TopicDefinition => ({
  label,
  competence: AssemblyKind.ORDINARY,
  decisionMode: AssemblyDecisionMode.ELECTION,
  election: kind,
  checklist: [...COMMON, ...ELECTION],
});

/** Topics and their competence, per sections 6–7 of the specification. */
export const AGENDA_TOPICS: Record<Topic, TopicDefinition> = {
  ELECT_DIRECTORS: election('انتخاب مدیران', 'DIRECTORS'),
  DISMISS_DIRECTORS: ordinary('عزل مدیران'),
  ELECT_INSPECTORS: election('انتخاب بازرس / بازرسان', 'INSPECTORS'),
  DISMISS_INSPECTORS: ordinary('عزل بازرس / بازرسان'),
  ELECT_AUDITOR: election('انتخاب حسابرس', 'AUDITOR'),
  DISMISS_AUDITOR: ordinary('عزل حسابرس'),
  FINANCIAL_STATEMENTS: ordinary('تصویب صورت‌های مالی (ترازنامه و حساب سود و زیان)', [
    { key: 'AUDITOR_REPORT_FILE', title: 'فایل گزارش بازرس / حسابرس مستقل', mandatory: true },
    { key: 'AUDITOR_REPORT_READ', title: 'قرائت گزارش بازرس (زمان و مستند قرائت)', mandatory: true },
  ]),
  BUDGET_APPROVAL: ordinary('تصویب بودجه', [{ key: 'BUDGET_DOCUMENT', title: 'سند بودجه پیشنهادی', mandatory: true }]),
  BUDGET_ALLOCATION: ordinary('تفریغ بودجه', [{ key: 'BUDGET_DOCUMENT', title: 'گزارش تفریغ بودجه', mandatory: true }]),
  BUDGET_AMENDMENT: ordinary('اصلاح بودجه', [{ key: 'BUDGET_DOCUMENT', title: 'متن اصلاحیه بودجه', mandatory: true }]),
  BOARD_REPORT: { label: 'استماع گزارش هیئت‌مدیره', competence: AssemblyKind.ORDINARY, decisionMode: AssemblyDecisionMode.NO_VOTE, checklist: NO_VOTE_COMMON },
  NEWSPAPER: ordinary('تعیین روزنامه کثیرالانتشار'),
  REMUNERATION: ordinary('تعیین حقوق و پاداش مدیران / بازرسان'),
  PROFIT_AND_RESERVE: ordinary('تقسیم سود و تعیین اندوخته قانونی'),
  PROGRAMS: ordinary('تصویب برنامه‌های بلندمدت و کوتاه‌مدت'),
  INFRASTRUCTURE: ordinary('نوسازی، بازسازی و تعمیر زیرساخت‌ها'),
  COMMON_PROPERTY_CHANGE: ordinary('تغییر مشاعات شهرک صنعتی'),
  REGULATIONS: ordinary('تصویب آئین‌نامه و دستورالعمل'),
  ORDINARY_OTHER: ordinary('سایر (عادی)', [], { requiresDescription: true }),
  ARTICLES_AMENDMENT: extraordinary('تغییر یا اصلاح اساسنامه (بند به بند)', [
    { key: 'TEXT_BEFORE_AFTER', title: 'متن دقیق ماده قبل و بعد از اصلاح', mandatory: true },
    ORGANIZATION_PATH,
  ]),
  CAPITAL_CHANGE: extraordinary('تغییر سرمایه (تعداد یا ارزش سهام)', [
    { key: 'CAPITAL_BEFORE_AFTER', title: 'سرمایه قبل و بعد و نحوه تغییر', mandatory: true },
  ]),
  DISSOLUTION: extraordinary('انحلال شرکت قبل از موعد', [
    { key: 'DISSOLUTION_DOCUMENTS', title: 'مستندات انحلال', mandatory: true },
    ORGANIZATION_PATH,
  ]),
  EXTRAORDINARY_OTHER: extraordinary('سایر (فوق‌العاده)', [], { requiresDescription: true }),
};

export const topicDefinition = (topic: Topic): TopicDefinition => AGENDA_TOPICS[topic];

/**
 * An «ordinary held extraordinarily» session keeps ordinary competence; no title change can
 * move a budget item into an extraordinary session or a capital increase into an ordinary one.
 */
export const topicAllowed = (kind: AssemblyKind, topic: Topic): boolean => AGENDA_TOPICS[topic].competence === kind;

/** Canonical title used identically in the file, the advertisement draft and the minutes. */
export const assemblyTypeTitle = (kind: AssemblyKind, mode: AssemblyOrdinaryMode | null | undefined): string => {
  if (kind === AssemblyKind.EXTRAORDINARY) return 'مجمع عمومی فوق‌العاده';
  return mode === AssemblyOrdinaryMode.EXTRAORDINARY_SESSION ? 'مجمع عمومی عادی به‌طور فوق‌العاده' : 'مجمع عمومی عادی سالانه';
};

export const callTitle = (call: 'FIRST' | 'SECOND'): string => (call === 'FIRST' ? 'نوبت اول' : 'نوبت دوم');

/** Ceremony checklist («چک‌لیست تشریفات») of every session, before any agenda item. */
export const ceremonyChecklist = (options: { secondCall: boolean; afterRecess: boolean }): ChecklistTemplate[] => [
  { key: 'INVITATION', title: 'دعوت (مرجع دعوت، آگهی روزنامه کثیرالانتشار، تاریخ نشر)', mandatory: true },
  { key: 'ATTENDANCE', title: 'حضور و سمت‌ها (فهرست حاضرین و نمایندگی‌ها)', mandatory: true },
  { key: 'QUORUM_BASIS', title: 'مبنای نصاب و شمارش سهام حاضر', mandatory: true },
  { key: 'AGENDA_MATCHES_AD', title: 'تطابق دستورها با آگهی', mandatory: true },
  ...(options.secondCall ? [{ key: 'FIRST_CALL_RESULT', title: 'قید نتیجه دعوت نوبت اول در آگهی نوبت دوم', mandatory: true }] : []),
  ...(options.afterRecess ? [{ key: 'RECESS_QUORUM', title: 'نصاب پس از تنفس، حداقل برابر جلسه اعلام تنفس', mandatory: true }] : []),
];
