import { OfficerPosition } from '@prisma/client';

/** orgKey of the guild association; a service company's orgKey is its park id. */
export const GUILD_ORG_KEY = 'GUILD';
export const GUILD_NAME = 'انجمن صنفی اداره‌کنندگان شهرک‌های صنعتی';
export const GUILD_PRESIDENT_ADDRESSEE = `رئیس ${GUILD_NAME}`;
export const serviceCompanyName = (parkName: string) => `شرکت خدماتی شهرک «${parkName}»`;

export const OFFICER_POSITION_LABELS: Record<OfficerPosition, string> = {
  CEO: 'مدیرعامل',
  CHAIRMAN: 'رئیس هیات مدیره',
  VICE_CHAIRMAN: 'نایب رئیس هیات مدیره',
  BOARD_MEMBER: 'عضو اصلی هیات مدیره',
  ALTERNATE_FIRST: 'عضو علی‌البدل اول',
  ALTERNATE_SECOND: 'عضو علی‌البدل دوم',
  INSPECTOR_MAIN: 'بازرس (حسابرس) اصلی',
  INSPECTOR_ALTERNATE: 'بازرس (حسابرس) علی‌البدل',
};

export const INSPECTOR_POSITIONS: readonly OfficerPosition[] = [OfficerPosition.INSPECTOR_MAIN, OfficerPosition.INSPECTOR_ALTERNATE];
/** Seats that receive letters and therefore get an account. */
export const CORRESPONDENT_POSITIONS: readonly OfficerPosition[] = [OfficerPosition.CEO, OfficerPosition.CHAIRMAN, ...INSPECTOR_POSITIONS];
/** Seats only one person can hold at a time. */
export const SINGLE_SEAT_POSITIONS: readonly OfficerPosition[] = [
  OfficerPosition.CEO,
  OfficerPosition.CHAIRMAN,
  OfficerPosition.VICE_CHAIRMAN,
  OfficerPosition.ALTERNATE_FIRST,
  OfficerPosition.ALTERNATE_SECOND,
];

export const MAX_DIRECTORS = 12;
export const MAX_INSPECTORS = 4;
export const MAX_ELECTION_NOTICES = 4;

export const isMobile = (value: string | null | undefined): value is string => /^09\d{9}$/.test(value || '');

/** Midnight UTC today: a term ending today is still running. */
export const startOfToday = (now = new Date()) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
