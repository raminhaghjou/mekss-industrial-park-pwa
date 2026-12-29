import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuditService } from './audit.service';
import { PrismaService } from './prisma.service';
import {
  isPermissionKey,
  Override,
  PERMISSION_KEYS,
  permissionDefault,
  permissionDefinition,
  PermissionKey,
  PermissionSubject,
  resolvePermission,
} from './permissions';

/** `allowed: null` removes the override, returning the subject to the inherited value. */
export type PermissionChange = { permission: string; allowed: boolean | null };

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
          { subjectType: 'ROLE', subjectId: subject.role },
          { subjectType: 'USER', subjectId: subject.id },
        ],
      },
    });
  }

  private async subject(user: { id: string; role: Role }): Promise<PermissionSubject> {
    if (user.role !== Role.GUILD) return user;
    const row = await this.prisma.user.findUnique({ where: { id: user.id }, select: { guildPosition: true } });
    return { id: user.id, role: user.role, guildPosition: row?.guildPosition };
  }

  async can(user: { id: string; role: Role }, key: PermissionKey): Promise<boolean> {
    if (user.role === Role.SUPER_ADMIN) return true;
    const subject = await this.subject(user);
    return resolvePermission(key, subject, await this.overridesFor(subject, key));
  }

  async effective(user: { id: string; role: Role }): Promise<PermissionKey[]> {
    if (user.role === Role.SUPER_ADMIN) return [...PERMISSION_KEYS];
    const subject = await this.subject(user);
    const overrides = await this.overridesFor(subject);
    return PERMISSION_KEYS.filter((key) => resolvePermission(key, subject, overrides));
  }

  async roleMatrix() {
    const overrides = await this.prisma.permissionOverride.findMany({ where: { subjectType: 'ROLE' } });
    const roles = Object.values(Role).filter((role) => role !== Role.SUPER_ADMIN);
    return {
      roles,
      permissions: PERMISSION_KEYS.map((key) => {
        const definition = permissionDefinition(key);
        return {
          key,
          group: definition.group,
          label: definition.label,
          roles: Object.fromEntries(definition.roles.map((role) => {
            const override = overrides.find((item) => item.subjectId === role && item.permission === key);
            return [role, { allowed: override?.allowed ?? permissionDefault(key, role), isDefault: !override }];
          })),
        };
      }),
    };
  }

  /** One user's permissions: what they get from the role, and their own override if any. */
  async userSheet(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, role: true, guildPosition: true, deletedAt: true },
    });
    if (!user || user.deletedAt) throw new NotFoundException('User not found');
    const overrides = await this.overridesFor(user);
    const roleOnly = overrides.filter((item) => item.subjectType === 'ROLE');
    return {
      user: { id: user.id, name: user.name, role: user.role, guildPosition: user.guildPosition },
      permissions: PERMISSION_KEYS.filter((key) => permissionDefinition(key).roles.includes(user.role)).map((key) => ({
        key,
        group: permissionDefinition(key).group,
        label: permissionDefinition(key).label,
        inherited: resolvePermission(key, user, roleOnly),
        override: overrides.find((item) => item.subjectType === 'USER' && item.permission === key)?.allowed ?? null,
        allowed: resolvePermission(key, user, overrides),
      })),
    };
  }

  async setRolePermissions(actorId: string, role: Role, changes: PermissionChange[]) {
    if (role === Role.SUPER_ADMIN) throw new BadRequestException('دسترسی ادمین کل قابل تغییر نیست.');
    await this.apply(actorId, 'ROLE', role, role, changes);
    return this.roleMatrix();
  }

  async setUserPermissions(actorId: string, userId: string, changes: PermissionChange[]) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { role: true, deletedAt: true } });
    if (!user || user.deletedAt) throw new NotFoundException('User not found');
    if (user.role === Role.SUPER_ADMIN) throw new BadRequestException('دسترسی ادمین کل قابل تغییر نیست.');
    await this.apply(actorId, 'USER', userId, user.role, changes);
    return this.userSheet(userId);
  }

  private async apply(actorId: string, subjectType: 'ROLE' | 'USER', subjectId: string, role: Role, changes: PermissionChange[]) {
    for (const { permission } of changes) {
      if (!isPermissionKey(permission)) throw new BadRequestException(`مجوز ناشناخته: ${permission}`);
      if (!permissionDefinition(permission).roles.includes(role)) {
        throw new BadRequestException(`مجوز «${permissionDefinition(permission).label}» برای این نقش قابل تنظیم نیست.`);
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
        entity: subjectType === 'ROLE' ? 'Role' : 'User',
        entityId: subjectId,
        changes: { changes: changes.map((item) => ({ permission: item.permission, allowed: item.allowed })) },
      }, tx);
    });
  }
}
