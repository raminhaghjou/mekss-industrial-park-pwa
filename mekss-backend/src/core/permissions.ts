import { SetMetadata } from '@nestjs/common';
import { GuildPosition, Role } from '@prisma/client';

/**
 * The permission catalog the super admin edits in the panel.
 *
 * `roles` are the roles a permission can be given to at all: only those whose data scoping the
 * matching endpoints implement. `defaults` are the roles that hold it until the super admin says
 * otherwise. The super admin always holds everything, so nobody can lock the platform.
 */
type Definition = {
  group: string;
  label: string;
  roles: readonly Role[];
  defaults?: readonly Role[];
};

const { PARK_MANAGER: PM, FACTORY_OWNER: FO, SECURITY_GUARD: SG, GOVERNMENT_OFFICIAL: GOV, EMPLOYEE: EMP, GUILD, COMPANY_OFFICER: CO } = Role;

export const PERMISSIONS = {
  'messages.send': { group: 'مکاتبات', label: 'ارسال نامه و پیام', roles: [PM, FO, SG, GOV, EMP, GUILD, CO] },

  'factories.create': { group: 'واحدهای صنعتی', label: 'ثبت واحد صنعتی', roles: [PM] },
  'factories.edit': { group: 'واحدهای صنعتی', label: 'ویرایش واحد صنعتی', roles: [PM, FO] },
  'factories.approve': { group: 'واحدهای صنعتی', label: 'تأیید یا رد واحد و تغییرات آن', roles: [PM] },
  'factories.suspend': { group: 'واحدهای صنعتی', label: 'مسدودسازی و رفع مسدودی واحد', roles: [PM] },
  'factories.changeOwner': { group: 'واحدهای صنعتی', label: 'تغییر مدیر واحد', roles: [PM] },
  'factories.delete': { group: 'واحدهای صنعتی', label: 'حذف واحد صنعتی', roles: [PM] },
  'registrations.decide': { group: 'کارکنان و عضویت', label: 'تأیید ثبت‌نام کاربران', roles: [PM, FO] },
  'staff.factory': { group: 'کارکنان و عضویت', label: 'مدیریت کارمندان واحد صنعتی', roles: [FO] },
  'staff.park': { group: 'کارکنان و عضویت', label: 'مدیریت کارمندان شرکت خدماتی', roles: [PM] },

  'gatepass.create': { group: 'برگ خروج', label: 'ثبت و ویرایش برگ خروج', roles: [FO] },
  'gatepass.approve': { group: 'برگ خروج', label: 'تأیید یا رد برگ خروج', roles: [PM] },
  'gatepass.cancel': { group: 'برگ خروج', label: 'لغو برگ خروج', roles: [PM, FO] },
  'gatepass.verify': { group: 'برگ خروج', label: 'تأیید خروج در نگهبانی', roles: [SG] },

  'invoices.view': { group: 'مالی', label: 'مشاهدهٔ قبض‌ها', roles: [PM, FO, GOV] },
  'invoices.manage': { group: 'مالی', label: 'صدور و مدیریت قبض', roles: [PM] },
  'invoices.pay': { group: 'مالی', label: 'پرداخت قبض', roles: [PM, FO] },

  'requests.create': { group: 'درخواست‌ها', label: 'ثبت درخواست', roles: [PM, FO, EMP] },
  'requests.decide': { group: 'درخواست‌ها', label: 'تأیید یا رد درخواست', roles: [PM, FO, EMP] },

  'announcements.manage': { group: 'اطلاع‌رسانی', label: 'مدیریت اطلاعیه‌ها', roles: [PM] },
  'ads.create': { group: 'اطلاع‌رسانی', label: 'ثبت و ویرایش آگهی', roles: [PM, FO] },
  'ads.moderate': { group: 'اطلاع‌رسانی', label: 'بررسی و تأیید آگهی‌ها', roles: [PM] },

  'reports.view': { group: 'گزارش‌ها', label: 'مشاهدهٔ گزارش‌ها', roles: [PM, GOV] },
  'emergency.report': { group: 'اضطراری', label: 'ثبت هشدار اضطراری', roles: [PM, FO, SG, EMP] },

  'company.view': { group: 'شرکت خدماتی', label: 'مشاهدهٔ مشخصات شرکت خدماتی', roles: [PM, CO, EMP] , defaults: [PM, CO] },
  'company.manage': { group: 'شرکت خدماتی', label: 'ویرایش مشخصات، هیات مدیره و بودجه', roles: [PM, CO], defaults: [PM] },

  'guild.parks.view': { group: 'انجمن صنفی', label: 'مشاهدهٔ اطلاعات عمومی شهرک‌ها', roles: [GUILD] },
  'guild.board.manage': { group: 'انجمن صنفی', label: 'ویرایش هیات مدیره و مشخصات انجمن', roles: [GUILD], defaults: [] },
  'guild.users.manage': { group: 'انجمن صنفی', label: 'مدیریت کاربران انجمن', roles: [GUILD], defaults: [] },
} satisfies Record<string, Definition>;

export type PermissionKey = keyof typeof PERMISSIONS;
export const PERMISSION_KEYS = Object.keys(PERMISSIONS) as PermissionKey[];
export const isPermissionKey = (value: string): value is PermissionKey =>
  Object.prototype.hasOwnProperty.call(PERMISSIONS, value);

export const permissionDefinition = (key: PermissionKey): Definition => PERMISSIONS[key];

export const permissionDefault = (key: PermissionKey, role: Role): boolean => {
  const definition = permissionDefinition(key);
  return (definition.defaults ?? definition.roles).includes(role);
};

export type PermissionSubject = { id: string; role: Role; guildPosition?: GuildPosition | null };
export type Override = { subjectType: string; subjectId: string; permission: string; allowed: boolean };

/** User override first, then role override, then the default. */
export function resolvePermission(key: PermissionKey, subject: PermissionSubject, overrides: readonly Override[]): boolean {
  if (subject.role === Role.SUPER_ADMIN) return true;
  if (!permissionDefinition(key).roles.includes(subject.role)) return false;
  // The guild president runs the association's accounts and cannot be shut out of them.
  if (subject.role === Role.GUILD && subject.guildPosition === GuildPosition.PRESIDENT) return true;
  const find = (type: string, id: string) =>
    overrides.find((item) => item.permission === key && item.subjectType === type && item.subjectId === id);
  return (find('USER', subject.id) ?? find('ROLE', subject.role))?.allowed ?? permissionDefault(key, subject.role);
}

export const PERMISSION_KEY_METADATA = 'requiredPermission';
export const RequirePermission = (permission: PermissionKey) => SetMetadata(PERMISSION_KEY_METADATA, permission);
