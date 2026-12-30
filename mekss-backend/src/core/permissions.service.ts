import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuditService } from './audit.service';
import { PrismaService } from './prisma.service';
import {
  ACTION_LABELS,
  Action,
  assignable,
  GUILD_PRESIDENT,
  isPermissionKey,
  MODULE_KEYS,
  moduleOf,
  MODULES,
  Override,
  PERMISSION_KEYS,
  permissionDefault,
  permissionLabel,
  PermissionKey,
  PermissionSubject,
  resolvePermission,
  ROLE_SUBJECTS,
  roleSubjectOf,
  RoleSubject,
} from './permissions';

/** `allowed: null` removes the override, returning the subject to the inherited value. */
export type PermissionChange = { permission: string; allowed: boolean | null };
export type CustomRoleInput = { name: string; description?: string | null; baseRole: Role; copyFrom?: string };

type Caller = { id: string; role: Role; actualRole?: Role };

const SUBJECT_SELECT = {
  id: true,
  role: true,
  guildPosition: true,
  accessRole: { select: { id: true, name: true, baseRole: true } },
} as const;

@Injectable()
export class PermissionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private overridesFor(subject: PermissionSubject, permission?: string): Promise<Override[]> {
    return this.prisma.permissionOverride.findMany({
      where: {
        ...(permission ? { permission } : {}),
        OR: [
          { subjectType: 'ROLE', subjectId: roleSubjectOf(subject) },
          { subjectType: 'USER', subjectId: subject.id },
          ...(subject.accessRole ? [{ subjectType: 'CUSTOM', subjectId: subject.accessRole.id }] : []),
        ],
      },
    });
  }

  /** The person's real role counts here, never the data scope a route lent them. */
  private async subject(user: Caller): Promise<PermissionSubject> {
    const role = user.actualRole ?? user.role;
    const row = await this.prisma.user.findUnique({ where: { id: user.id }, select: SUBJECT_SELECT });
    return { id: user.id, role, guildPosition: row?.guildPosition, accessRole: row?.accessRole };
  }

  async can(user: Caller, key: PermissionKey): Promise<boolean> {
    if ((user.actualRole ?? user.role) === Role.SUPER_ADMIN) return true;
    const subject = await this.subject(user);
    return resolvePermission(key, subject, await this.overridesFor(subject, key));
  }

  async effective(user: Caller): Promise<PermissionKey[]> {
    if ((user.actualRole ?? user.role) === Role.SUPER_ADMIN) return [...PERMISSION_KEYS];
    const subject = await this.subject(user);
    const overrides = await this.overridesFor(subject);
    return PERMISSION_KEYS.filter((key) => resolvePermission(key, subject, overrides));
  }

  /**
   * The permissions this person works with a wider data scope than their role has: the guild on
   * every park, and park staff on their own park for what was expressly given to them. Holding a
   * permission by default never widens anything, and a unit's employee is never park staff.
   */
  async lent(user: Caller, keys?: PermissionKey[]): Promise<PermissionKey[]> {
    const role = user.actualRole ?? user.role;
    if (role === Role.GUILD) return (keys ?? await this.effective(user)).filter((key) => moduleOf(key).reach !== 'own');
    if (role !== Role.COMPANY_OFFICER && role !== Role.EMPLOYEE) return [];
    const row = await this.prisma.user.findUnique({ where: { id: user.id }, select: { employeeOfParkId: true, employeeOfFactoryId: true } });
    if (!row?.employeeOfParkId || row.employeeOfFactoryId) return [];
    const subject = await this.subject(user);
    const overrides = await this.overridesFor(subject);
    return (keys ?? PERMISSION_KEYS).filter((key) => moduleOf(key).reach === 'park'
      && resolvePermission(key, subject, overrides)
      && overrides.some((item) => item.permission === key && item.allowed));
  }

  async customRoleName(userId: string): Promise<string | null> {
    const row = await this.prisma.user.findUnique({ where: { id: userId }, select: SUBJECT_SELECT });
    return row?.accessRole && row.accessRole.baseRole === row.role ? row.accessRole.name : null;
  }

  // ── The matrix the super admin edits ─────────────────────────────────────

  private catalog() {
    return MODULE_KEYS.map((key) => ({
      key,
      group: MODULES[key].group,
      label: MODULES[key].label,
      actions: Object.entries(MODULES[key].actions).map(([action, definition]) => ({
        key: `${key}.${action}`,
        action,
        label: (definition as { label?: string }).label ?? ACTION_LABELS[action as Action],
      })),
    }));
  }

  async roleMatrix() {
    const [overrides, customRoles] = await Promise.all([
      this.prisma.permissionOverride.findMany({ where: { subjectType: { in: ['ROLE', 'CUSTOM'] } } }),
      this.prisma.accessRole.findMany({
        select: { id: true, name: true, description: true, baseRole: true, _count: { select: { users: true } } },
        orderBy: { createdAt: 'asc' },
      }),
    ]);
    const find = (type: string, id: string, key: string) =>
      overrides.find((item) => item.subjectType === type && item.subjectId === id && item.permission === key);
    const system = ROLE_SUBJECTS.map((subject: RoleSubject) => ({
      id: subject as string,
      kind: 'system' as const,
      baseRole: (subject === GUILD_PRESIDENT ? Role.GUILD : subject) as Role,
      grants: Object.fromEntries(PERMISSION_KEYS.filter((key) => assignable(key, subject)).map((key) => {
        const override = find('ROLE', subject, key);
        return [key, { allowed: override?.allowed ?? permissionDefault(key, subject), isDefault: !override }];
      })),
    }));
    const custom = customRoles.map((role) => ({
      id: role.id,
      kind: 'custom' as const,
      name: role.name,
      description: role.description,
      baseRole: role.baseRole,
      userCount: role._count.users,
      grants: Object.fromEntries(PERMISSION_KEYS.filter((key) => assignable(key, role.baseRole)).map((key) => [
        key, { allowed: find('CUSTOM', role.id, key)?.allowed ?? false, isDefault: false },
      ])),
    }));
    return { modules: this.catalog(), roles: [...system, ...custom] };
  }

  async setRolePermissions(actorId: string, subject: string, changes: PermissionChange[]) {
    if (!(ROLE_SUBJECTS as readonly string[]).includes(subject)) throw new BadRequestException('نقش ناشناخته است.');
    await this.apply(actorId, 'ROLE', subject, subject as RoleSubject, changes);
    return this.roleMatrix();
  }

  // ── Custom roles ─────────────────────────────────────────────────────────

  private assertBaseRole(role: Role) {
    if (role === Role.SUPER_ADMIN) throw new BadRequestException('نقش جدید نمی‌تواند در سطح مدیر کل باشد.');
  }

  private duplicateName(error: unknown): never {
    if ((error as { code?: unknown })?.code === 'P2002') throw new ConflictException('نقشی با این نام وجود دارد.');
    throw error;
  }

  async createRole(actorId: string, input: CustomRoleInput) {
    this.assertBaseRole(input.baseRole);
    const matrix = input.copyFrom ? (await this.roleMatrix()).roles.find((role) => role.id === input.copyFrom) : undefined;
    let id: string;
    try {
      const created = await this.prisma.accessRole.create({
        data: { name: input.name, description: input.description || null, baseRole: input.baseRole, createdById: actorId },
      });
      id = created.id;
    } catch (error) {
      return this.duplicateName(error);
    }
    const copied = Object.entries(matrix?.grants ?? {})
      .filter(([key, grant]) => grant.allowed && assignable(key as PermissionKey, input.baseRole))
      .map(([permission]) => ({ subjectType: 'CUSTOM', subjectId: id, permission, allowed: true, updatedById: actorId }));
    if (copied.length) await this.prisma.permissionOverride.createMany({ data: copied });
    await this.audit.record({ userId: actorId, action: 'ROLE_CREATED', entity: 'AccessRole', entityId: id, changes: { name: input.name, baseRole: input.baseRole } });
    return { id, ...(await this.roleMatrix()) };
  }

  private async customRole(id: string) {
    const role = await this.prisma.accessRole.findUnique({ where: { id } });
    if (!role) throw new NotFoundException('نقش یافت نشد.');
    return role;
  }

  async updateRole(actorId: string, id: string, input: { name?: string; description?: string | null }) {
    await this.customRole(id);
    try {
      await this.prisma.accessRole.update({ where: { id }, data: { name: input.name, description: input.description } });
    } catch (error) {
      return this.duplicateName(error);
    }
    await this.audit.record({ userId: actorId, action: 'ROLE_UPDATED', entity: 'AccessRole', entityId: id, changes: { ...input } });
    return this.roleMatrix();
  }

  /** Its holders go back to the permissions of their system role. */
  async deleteRole(actorId: string, id: string) {
    const role = await this.customRole(id);
    await this.prisma.$transaction(async (tx) => {
      await tx.permissionOverride.deleteMany({ where: { subjectType: 'CUSTOM', subjectId: id } });
      await tx.accessRole.delete({ where: { id } });
      await this.audit.record({ userId: actorId, action: 'ROLE_DELETED', entity: 'AccessRole', entityId: id, changes: { name: role.name } }, tx);
    });
    return this.roleMatrix();
  }

  async setCustomRolePermissions(actorId: string, id: string, changes: PermissionChange[]) {
    const role = await this.customRole(id);
    await this.apply(actorId, 'CUSTOM', id, role.baseRole, changes);
    return this.roleMatrix();
  }

  // ── One person ───────────────────────────────────────────────────────────

  private async person(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { ...SUBJECT_SELECT, name: true, deletedAt: true },
    });
    if (!user || user.deletedAt) throw new NotFoundException('User not found');
    return user;
  }

  /** One user's permissions: what they get from their role, and their own override if any. */
  async userSheet(userId: string) {
    const user = await this.person(userId);
    const overrides = await this.overridesFor(user);
    const inheritedOnly = overrides.filter((item) => item.subjectType !== 'USER');
    const subject = roleSubjectOf(user);
    const customRoles = await this.prisma.accessRole.findMany({ where: { baseRole: user.role }, select: { id: true, name: true }, orderBy: { name: 'asc' } });
    return {
      user: { id: user.id, name: user.name, role: user.role, roleSubject: subject, accessRoleId: user.accessRole?.id ?? null },
      customRoles,
      permissions: PERMISSION_KEYS.filter((key) => user.role !== Role.SUPER_ADMIN && assignable(key, subject)).map((key) => ({
        key,
        group: MODULES[key.split('.')[0] as keyof typeof MODULES].group,
        label: permissionLabel(key),
        inherited: resolvePermission(key, user, inheritedOnly),
        override: overrides.find((item) => item.subjectType === 'USER' && item.permission === key)?.allowed ?? null,
        allowed: resolvePermission(key, user, overrides),
      })),
    };
  }

  async setUserPermissions(actorId: string, userId: string, changes: PermissionChange[]) {
    const user = await this.person(userId);
    if (user.role === Role.SUPER_ADMIN) throw new BadRequestException('دسترسی ادمین کل قابل تغییر نیست.');
    await this.apply(actorId, 'USER', userId, roleSubjectOf(user), changes);
    return this.userSheet(userId);
  }

  async setUserRole(actorId: string, userId: string, accessRoleId: string | null) {
    const user = await this.person(userId);
    if (accessRoleId) {
      const role = await this.customRole(accessRoleId);
      if (role.baseRole !== user.role) throw new BadRequestException('این نقش برای سطح کاربری این فرد تعریف نشده است.');
    }
    await this.prisma.user.update({ where: { id: userId }, data: { accessRoleId } });
    await this.audit.record({ userId: actorId, action: 'USER_ROLE_ASSIGNED', entity: 'User', entityId: userId, changes: { accessRoleId } });
    return this.userSheet(userId);
  }

  private async apply(actorId: string, subjectType: 'ROLE' | 'USER' | 'CUSTOM', subjectId: string, subject: RoleSubject, changes: PermissionChange[]) {
    for (const { permission } of changes) {
      if (!isPermissionKey(permission)) throw new BadRequestException(`مجوز ناشناخته: ${permission}`);
      if (!assignable(permission, subject)) {
        throw new BadRequestException(`مجوز «${permissionLabel(permission)}» برای این نقش قابل تنظیم نیست.`);
      }
    }
    await this.prisma.$transaction(async (tx) => {
      for (const { permission, allowed } of changes) {
        const id = { subjectType, subjectId, permission };
        if (allowed === null) await tx.permissionOverride.deleteMany({ where: id });
        else {
          await tx.permissionOverride.upsert({
            where: { subjectType_subjectId_permission: id },
            create: { ...id, allowed, updatedById: actorId },
            update: { allowed, updatedById: actorId },
          });
        }
      }
      await this.audit.record({
        userId: actorId,
        action: 'PERMISSIONS_UPDATED',
        entity: subjectType === 'USER' ? 'User' : 'Role',
        entityId: subjectId,
        changes: { changes: changes.map((item) => ({ permission: item.permission, allowed: item.allowed })) },
      }, tx);
    });
  }
}
