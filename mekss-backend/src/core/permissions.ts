import { GuildPosition, Role } from '@prisma/client';

/**
 * Role based access control: a catalog of modules × actions, edited by the super admin.
 *
 * Who holds a permission is decided, in order, by: an override for that one person, the custom role
 * the person was given, the override for their system role, the default below. The super admin holds
 * everything and cannot be restricted.
 */

const { SUPER_ADMIN: SA, PARK_MANAGER: PM, FACTORY_OWNER: FO, SECURITY_GUARD: SG, GOVERNMENT_OFFICIAL: GOV, EMPLOYEE: EMP, GUILD, COMPANY_OFFICER: CO } = Role;

/** The guild's chief executive has a column of their own, apart from the other guild members. */
export const GUILD_PRESIDENT = 'GUILD_PRESIDENT';
export type RoleSubject = Role | typeof GUILD_PRESIDENT;

/** The order of the hierarchy: guild → parks → units → their staff. */
export const ROLE_SUBJECTS: readonly RoleSubject[] = [GUILD_PRESIDENT, GUILD, PM, CO, FO, EMP, SG, GOV];

export const ACTION_LABELS = {
  view: 'نمایش',
  create: 'ثبت',
  update: 'ویرایش',
  delete: 'حذف',
  approve: 'تأیید / رد',
  verify: 'کنترل خروج',
  suspend: 'مسدودسازی',
  changeOwner: 'تغییر مدیر',
  pay: 'پرداخت',
} as const;
export type Action = keyof typeof ACTION_LABELS;

/**
 * Who else, besides the roles that have it by default, a module's permissions can be given to:
 * `global` — the guild, which then works on every park;
 * `park`   — the guild, and staff of a park, who then work on their own park;
 * `own`    — nobody else: the data only makes sense to the roles listed.
 */
type Reach = 'global' | 'park' | 'own';
type ModuleDefinition = {
  group: string;
  label: string;
  reach: Reach;
  actions: Partial<Record<Action, { label?: string; defaults: readonly Role[] }>>;
};

const EVERYONE = [PM, FO, SG, GOV, EMP, GUILD, CO] as const;

export const MODULES = {
  parks: {
    group: 'ساختار', label: 'شهرک‌های صنعتی', reach: 'global',
    actions: { view: { defaults: [] }, create: { defaults: [] }, update: { defaults: [] }, delete: { defaults: [] } },
  },
  company: {
    group: 'ساختار', label: 'شرکت خدماتی شهرک (مدیرعامل، هیئت مدیره، بازرس، بودجه)', reach: 'park',
    actions: {
      view: { defaults: [PM, CO] }, create: { label: 'ثبت سمت و سند', defaults: [PM] },
      update: { defaults: [PM] }, delete: { label: 'پایان سمت', defaults: [PM] },
    },
  },
  guild: {
    group: 'ساختار', label: 'انجمن صنفی (مشخصات و ارکان)', reach: 'global',
    actions: { view: { defaults: [GUILD] }, create: { label: 'ثبت سمت و سند', defaults: [] }, update: { defaults: [] }, delete: { label: 'پایان سمت', defaults: [] } },
  },
  guildUsers: {
    group: 'ساختار', label: 'حساب‌های کاربری انجمن', reach: 'global',
    actions: { view: { defaults: [] }, create: { defaults: [] }, update: { defaults: [] }, delete: { defaults: [] } },
  },
  factories: {
    group: 'واحدهای صنعتی', label: 'واحدهای صنعتی', reach: 'park',
    actions: {
      view: { defaults: [PM, FO, SG, GOV, EMP] }, create: { defaults: [PM] }, update: { defaults: [PM, FO] }, delete: { defaults: [PM] },
      approve: { defaults: [PM] }, suspend: { defaults: [PM] }, changeOwner: { defaults: [PM] },
    },
  },
  users: {
    group: 'کاربران', label: 'کاربران سامانه', reach: 'global',
    actions: { view: { defaults: [] }, create: { defaults: [] }, update: { defaults: [] }, delete: { defaults: [] } },
  },
  registrations: {
    group: 'کاربران', label: 'درخواست‌های ثبت‌نام', reach: 'park',
    actions: { view: { defaults: [PM, FO] }, approve: { defaults: [PM, FO] } },
  },
  parkStaff: {
    group: 'کاربران', label: 'کارمندان شرکت خدماتی و نگهبانان', reach: 'park',
    actions: { view: { defaults: [PM] }, create: { defaults: [PM] }, update: { defaults: [PM] }, delete: { defaults: [PM] } },
  },
  factoryStaff: {
    group: 'کاربران', label: 'کارمندان واحد صنعتی', reach: 'own',
    actions: { view: { defaults: [FO] }, create: { defaults: [FO] }, update: { defaults: [FO] }, delete: { defaults: [FO] } },
  },
  gatepass: {
    group: 'برگ خروج', label: 'برگ خروج', reach: 'park',
    actions: {
      view: { defaults: [PM, FO, SG, GOV] }, create: { defaults: [FO] }, update: { defaults: [FO] }, delete: { label: 'لغو', defaults: [PM, FO] },
      approve: { defaults: [PM] }, verify: { defaults: [SG, PM] },
    },
  },
  invoices: {
    group: 'مالی', label: 'قبض‌ها', reach: 'park',
    actions: {
      view: { defaults: [PM, FO, GOV] }, create: { label: 'صدور', defaults: [PM] }, update: { label: 'ویرایش و تسویه', defaults: [PM] },
      delete: { label: 'ابطال', defaults: [PM] }, pay: { defaults: [PM, FO] },
    },
  },
  wallet: {
    group: 'مالی', label: 'کیف پول برگ خروج', reach: 'park',
    actions: { view: { defaults: [PM, FO] }, update: { label: 'شارژ', defaults: [PM, FO] } },
  },
  requests: {
    group: 'درخواست‌ها و مکاتبات', label: 'درخواست‌ها', reach: 'park',
    actions: { view: { defaults: [PM, FO, EMP, SG, GOV] }, create: { defaults: [PM, FO, EMP] }, approve: { defaults: [PM, FO, EMP] } },
  },
  messages: {
    group: 'درخواست‌ها و مکاتبات', label: 'نامه و پیام (صندوق خود شخص)', reach: 'own',
    actions: { view: { defaults: EVERYONE }, create: { label: 'ارسال', defaults: EVERYONE } },
  },
  announcements: {
    group: 'اطلاع‌رسانی', label: 'اطلاعیه‌ها', reach: 'park',
    actions: { view: { defaults: EVERYONE }, create: { defaults: [PM] }, update: { defaults: [PM] }, delete: { defaults: [PM] } },
  },
  ads: {
    group: 'اطلاع‌رسانی', label: 'آگهی‌ها', reach: 'park',
    actions: { view: { defaults: [PM, FO] }, create: { defaults: [PM, FO] }, update: { defaults: [PM, FO] }, delete: { defaults: [PM, FO] }, approve: { defaults: [PM] } },
  },
  adCategories: {
    group: 'اطلاع‌رسانی', label: 'دسته‌بندی آگهی', reach: 'global',
    actions: { view: { defaults: [] }, create: { defaults: [] }, update: { defaults: [] }, delete: { defaults: [] } },
  },
  banners: {
    group: 'اطلاع‌رسانی', label: 'بنرهای تبلیغاتی', reach: 'global',
    actions: { view: { defaults: [] }, create: { defaults: [] }, update: { defaults: [] }, delete: { defaults: [] } },
  },
  emergency: {
    group: 'اضطراری و پشتیبانی', label: 'هشدار اضطراری', reach: 'park',
    actions: { view: { defaults: [PM, FO, SG, GOV, EMP, CO] }, create: { defaults: [PM, FO, SG, EMP] }, update: { label: 'رسیدگی', defaults: [PM, FO, SG, EMP] } },
  },
  feedback: {
    group: 'اضطراری و پشتیبانی', label: 'بازخورد و پشتیبانی', reach: 'park',
    actions: { view: { defaults: [PM] }, create: { defaults: EVERYONE } },
  },
  assemblies: {
    group: 'گزارش و مدیریت', label: 'مجامع (برگزاری و تنظیم)', reach: 'park',
    actions: { view: { defaults: [PM, FO, EMP] }, create: { defaults: [PM] }, update: { defaults: [PM] }, delete: { label: 'لغو', defaults: [PM] } },
  },
  reports: {
    group: 'گزارش و مدیریت', label: 'گزارش‌ها', reach: 'park',
    actions: { view: { defaults: [PM, GOV] } },
  },
  market: {
    group: 'گزارش و مدیریت', label: 'نرخ بازار', reach: 'global',
    actions: { view: { defaults: EVERYONE }, update: { defaults: [] } },
  },
  archive: {
    group: 'گزارش و مدیریت', label: 'بایگانی موارد حذف‌شده', reach: 'global',
    actions: { view: { defaults: [] } },
  },
} satisfies Record<string, ModuleDefinition>;

export type ModuleKey = keyof typeof MODULES;
export type PermissionKey = {
  [M in ModuleKey]: `${M}.${Extract<keyof (typeof MODULES)[M]['actions'], string>}`;
}[ModuleKey];

export const MODULE_KEYS = Object.keys(MODULES) as ModuleKey[];
export const PERMISSION_KEYS = MODULE_KEYS.flatMap((module) =>
  Object.keys(MODULES[module].actions).map((action) => `${module}.${action}` as PermissionKey),
);
export const isPermissionKey = (value: string): value is PermissionKey => (PERMISSION_KEYS as string[]).includes(value);

export const moduleOf = (key: PermissionKey): ModuleDefinition => MODULES[key.split('.')[0] as ModuleKey];
const actionOf = (key: PermissionKey) => moduleOf(key).actions[key.split('.')[1] as Action]!;
export const permissionLabel = (key: PermissionKey): string => {
  const action = key.split('.')[1] as Action;
  return `${actionOf(key).label ?? ACTION_LABELS[action]} ${moduleOf(key).label}`;
};

const PARK_STAFF: readonly Role[] = [PM, CO, EMP];
const baseRole = (subject: RoleSubject): Role => (subject === GUILD_PRESIDENT ? GUILD : subject);

/** Whether the super admin can give this permission to the role at all. */
export function assignable(key: PermissionKey, subject: RoleSubject): boolean {
  const role = baseRole(subject);
  if (actionOf(key).defaults.includes(role)) return true;
  const { reach } = moduleOf(key);
  if (reach === 'own') return false;
  return role === GUILD || (reach === 'park' && PARK_STAFF.includes(role));
}

/**
 * The guild sits right under the super admin: it sees everything. Its chief executive also registers
 * the parks with their chief executives, and runs the association itself.
 */
const PRESIDENT_WRITES: readonly PermissionKey[] = [
  'parks.create', 'parks.update',
  'company.create', 'company.update', 'company.delete',
  'guild.create', 'guild.update', 'guild.delete',
  'guildUsers.view', 'guildUsers.create', 'guildUsers.update', 'guildUsers.delete',
];

export function permissionDefault(key: PermissionKey, subject: RoleSubject): boolean {
  if (actionOf(key).defaults.includes(baseRole(subject))) return true;
  if (baseRole(subject) !== GUILD || !assignable(key, subject)) return false;
  if (subject === GUILD_PRESIDENT && PRESIDENT_WRITES.includes(key)) return true;
  return key.endsWith('.view') && key !== 'guildUsers.view';
}

export type PermissionSubject = {
  id: string;
  role: Role;
  guildPosition?: GuildPosition | null;
  accessRole?: { id: string; baseRole: Role } | null;
};
export type Override = { subjectType: string; subjectId: string; permission: string; allowed: boolean };

export const roleSubjectOf = (subject: Pick<PermissionSubject, 'role' | 'guildPosition'>): RoleSubject =>
  subject.role === GUILD && subject.guildPosition === GuildPosition.PRESIDENT ? GUILD_PRESIDENT : subject.role;

export function resolvePermission(key: PermissionKey, subject: PermissionSubject, overrides: readonly Override[]): boolean {
  if (subject.role === SA) return true;
  const roleSubject = roleSubjectOf(subject);
  if (!assignable(key, roleSubject)) return false;
  const find = (type: string, id: string) =>
    overrides.find((item) => item.permission === key && item.subjectType === type && item.subjectId === id);
  const own = find('USER', subject.id);
  if (own) return own.allowed;
  // A custom role is a complete list: what is not ticked in it is not allowed.
  if (subject.accessRole && subject.accessRole.baseRole === subject.role) {
    return find('CUSTOM', subject.accessRole.id)?.allowed ?? false;
  }
  return find('ROLE', roleSubject)?.allowed ?? permissionDefault(key, roleSubject);
}
