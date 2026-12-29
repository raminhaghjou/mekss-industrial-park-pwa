import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { GuildPosition, OfficerPosition, OrganizationOfficer, ParkStatus, Prisma, Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import { AuditService } from './audit.service';
import { AuthenticatedUser } from './auth.guard';
import { ManagementService } from './management.service';
import {
  CORRESPONDENT_POSITIONS,
  GUILD_NAME,
  GUILD_ORG_KEY,
  INSPECTOR_POSITIONS,
  MAX_DIRECTORS,
  MAX_INSPECTORS,
  OFFICER_POSITION_LABELS,
  serviceCompanyName,
  SINGLE_SEAT_POSITIONS,
  startOfToday,
} from './organization';
import { CreateGuildUserDto, OfficerDto, OrganizationProfileDto, UpdateGuildUserDto } from './organization.dto';
import { PermissionChange, PermissionsService } from './permissions.service';
import { PrismaService } from './prisma.service';
import { SmsGateway } from './sms.gateway';

const GUILD_USER_SELECT = {
  id: true,
  name: true,
  username: true,
  contactPhone: true,
  guildPosition: true,
  isActive: true,
  createdAt: true,
  lastLoginAt: true,
} satisfies Prisma.UserSelect;

const toOfficer = (officer: OrganizationOfficer) => ({
  id: officer.id,
  fullName: officer.fullName,
  nationalId: officer.nationalId,
  mobile: officer.mobile,
  position: officer.position,
  termStart: officer.termStart.toISOString(),
  termEnd: officer.termEnd.toISOString(),
  expired: officer.termEnd < startOfToday(),
  hasAccount: Boolean(officer.userId),
});

/** Service companies (one per park), the guild association and the guild's own accounts. */
@Injectable()
export class OrganizationService {
  private readonly logger = new Logger(OrganizationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly permissions: PermissionsService,
    private readonly management: ManagementService,
    private readonly sms: SmsGateway,
  ) {}

  // ── Service companies ────────────────────────────────────────────────────

  private async companyParkIds(actor: AuthenticatedUser): Promise<string[] | null> {
    if (actor.role === Role.SUPER_ADMIN) return null;
    if (actor.role === Role.PARK_MANAGER) return this.management.managedParkIds(actor);
    const [user, seats] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: actor.id }, select: { employeeOfParkId: true } }),
      this.prisma.organizationOfficer.findMany({ where: { userId: actor.id, orgKey: { not: GUILD_ORG_KEY } }, select: { orgKey: true } }),
    ]);
    return [...new Set([user?.employeeOfParkId, ...seats.map((seat) => seat.orgKey)].filter((id): id is string => Boolean(id)))];
  }

  async companyParks(actor: AuthenticatedUser) {
    const ids = await this.companyParkIds(actor);
    return this.prisma.industrialPark.findMany({
      where: ids ? { id: { in: ids } } : {},
      select: { id: true, name: true, province: true, city: true },
      orderBy: { name: 'asc' },
    });
  }

  private async companyPark(actor: AuthenticatedUser, parkId: string) {
    const ids = await this.companyParkIds(actor);
    if (ids && !ids.includes(parkId)) throw new ForbiddenException('دسترسی به این شرکت خدماتی ندارید.');
    const park = await this.prisma.industrialPark.findUnique({
      where: { id: parkId },
      select: { id: true, name: true, province: true, city: true, address: true, phoneNumber: true, ceoName: true, ceoPhones: true },
    });
    if (!park) throw new NotFoundException('Park not found');
    return park;
  }

  private async organization(orgKey: string) {
    const [profile, officers] = await Promise.all([
      this.prisma.organizationProfile.findUnique({ where: { orgKey } }),
      this.prisma.organizationOfficer.findMany({ where: { orgKey }, orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] }),
    ]);
    const fileIds = [profile?.budgetFileId, ...(profile?.electionNoticeFileIds ?? [])].filter((id): id is string => Boolean(id));
    const files = fileIds.length
      ? await this.prisma.mediaAsset.findMany({ where: { id: { in: fileIds } }, select: { id: true, originalName: true, byteSize: true } })
      : [];
    const file = (id: string) => files.find((item) => item.id === id) ?? { id, originalName: 'فایل', byteSize: 0 };
    return {
      profile: {
        newspaperName: profile?.newspaperName ?? null,
        fiscalYear: profile?.fiscalYear ?? null,
        budgetAmount: profile?.budgetAmount?.toFixed(0) ?? null,
        budgetFile: profile?.budgetFileId ? file(profile.budgetFileId) : null,
        electionNotices: (profile?.electionNoticeFileIds ?? []).map(file),
      },
      officers: officers.map(toOfficer),
      limits: { directors: MAX_DIRECTORS, inspectors: MAX_INSPECTORS },
    };
  }

  async company(actor: AuthenticatedUser, parkId: string) {
    const park = await this.companyPark(actor, parkId);
    return {
      park: { ...park, companyName: serviceCompanyName(park.name) },
      ...(await this.organization(parkId)),
      canManage: await this.permissions.can(actor, 'company.manage'),
    };
  }

  async updateCompanyProfile(actor: AuthenticatedUser, parkId: string, input: OrganizationProfileDto) {
    await this.companyPark(actor, parkId);
    await this.saveProfile(actor, parkId, input);
    return this.company(actor, parkId);
  }

  async saveCompanyOfficer(actor: AuthenticatedUser, parkId: string, input: OfficerDto, id?: string) {
    const park = await this.companyPark(actor, parkId);
    await this.saveOfficer(actor, parkId, input, id, park.name);
    return this.company(actor, parkId);
  }

  async deleteCompanyOfficer(actor: AuthenticatedUser, parkId: string, id: string) {
    await this.companyPark(actor, parkId);
    await this.deleteOfficer(actor, parkId, id);
    return this.company(actor, parkId);
  }

  // ── Guild association ────────────────────────────────────────────────────

  async guild(actor: AuthenticatedUser) {
    const [data, canManageBoard, canManageUsers] = await Promise.all([
      this.organization(GUILD_ORG_KEY),
      this.permissions.can(actor, 'guild.board.manage'),
      this.permissions.can(actor, 'guild.users.manage'),
    ]);
    return { name: GUILD_NAME, ...data, canManageBoard, canManageUsers };
  }

  async updateGuildProfile(actor: AuthenticatedUser, input: OrganizationProfileDto) {
    await this.saveProfile(actor, GUILD_ORG_KEY, input);
    return this.guild(actor);
  }

  async saveGuildOfficer(actor: AuthenticatedUser, input: OfficerDto, id?: string) {
    await this.saveOfficer(actor, GUILD_ORG_KEY, input, id, null);
    return this.guild(actor);
  }

  async deleteGuildOfficer(actor: AuthenticatedUser, id: string) {
    await this.deleteOfficer(actor, GUILD_ORG_KEY, id);
    return this.guild(actor);
  }

  /** The public picture of every park: contacts and officers, never operations or identity numbers. */
  async guildParks() {
    const parks = await this.prisma.industrialPark.findMany({
      where: { status: ParkStatus.ACTIVE },
      select: {
        id: true, code: true, name: true, province: true, city: true, address: true,
        phoneNumber: true, phoneNumbers: true, email: true, ceoName: true, ceoPhones: true,
        totalArea: true, establishedDate: true, description: true,
      },
      orderBy: [{ province: 'asc' }, { name: 'asc' }],
    });
    const ids = parks.map((park) => park.id);
    const [factories, officers] = await Promise.all([
      this.prisma.factory.groupBy({ by: ['parkId'], where: { parkId: { in: ids }, isApproved: true }, _count: { _all: true } }),
      this.prisma.organizationOfficer.findMany({
        where: { orgKey: { in: ids }, termEnd: { gte: startOfToday() } },
        select: { orgKey: true, fullName: true, position: true },
        orderBy: { position: 'asc' },
      }),
    ]);
    return parks.map((park) => ({
      ...park,
      factoryCount: factories.find((row) => row.parkId === park.id)?._count._all ?? 0,
      officers: officers.filter((row) => row.orgKey === park.id).map(({ fullName, position }) => ({ fullName, position })),
    }));
  }

  // ── Guild accounts ───────────────────────────────────────────────────────

  guildUsers() {
    return this.prisma.user.findMany({
      where: { role: Role.GUILD, deletedAt: null },
      select: GUILD_USER_SELECT,
      orderBy: [{ guildPosition: 'asc' }, { createdAt: 'asc' }],
    });
  }

  private async isPresidentOrAdmin(actor: AuthenticatedUser): Promise<boolean> {
    if (actor.role === Role.SUPER_ADMIN) return true;
    const me = await this.prisma.user.findUnique({ where: { id: actor.id }, select: { guildPosition: true } });
    return me?.guildPosition === GuildPosition.PRESIDENT;
  }

  private async guildUser(id: string) {
    const user = await this.prisma.user.findFirst({ where: { id, role: Role.GUILD, deletedAt: null }, select: GUILD_USER_SELECT });
    if (!user) throw new NotFoundException('کاربر انجمن یافت نشد.');
    return user;
  }

  /** Only the president (or the super admin) touches the president's seat. */
  private async assertMayManage(actor: AuthenticatedUser, ...positions: Array<GuildPosition | null | undefined>) {
    if (positions.includes(GuildPosition.PRESIDENT) && !(await this.isPresidentOrAdmin(actor))) {
      throw new ForbiddenException('فقط رئیس انجمن یا مدیر سامانه می‌تواند حساب رئیس را تغییر دهد.');
    }
  }

  private async assertPresidentSeatFree(exceptId?: string) {
    const holder = await this.prisma.user.count({
      where: { role: Role.GUILD, guildPosition: GuildPosition.PRESIDENT, deletedAt: null, isActive: true, ...(exceptId ? { id: { not: exceptId } } : {}) },
    });
    if (holder) throw new ConflictException('انجمن هم‌اکنون رئیس فعال دارد؛ ابتدا سمت یا وضعیت رئیس فعلی را تغییر دهید.');
  }

  private duplicateUsername(error: unknown): never {
    if ((error as { code?: unknown })?.code === 'P2002') throw new ConflictException('این نام کاربری قبلاً ثبت شده است.');
    throw error;
  }

  async createGuildUser(actor: AuthenticatedUser, input: CreateGuildUserDto) {
    await this.assertMayManage(actor, input.guildPosition);
    if (input.guildPosition === GuildPosition.PRESIDENT) await this.assertPresidentSeatFree();
    const password = await bcrypt.hash(input.password, 12);
    try {
      const created = await this.prisma.user.create({
        data: {
          // The same person may own a company account under this mobile, so it is kept apart.
          phoneNumber: `guild-${randomBytes(12).toString('hex')}`,
          contactPhone: input.mobile,
          username: input.username,
          password,
          name: input.name,
          role: Role.GUILD,
          guildPosition: input.guildPosition,
          isApproved: true,
        },
        select: GUILD_USER_SELECT,
      });
      await this.audit.record({ userId: actor.id, action: 'GUILD_USER_CREATED', entity: 'User', entityId: created.id, changes: { username: input.username, guildPosition: input.guildPosition } });
      return created;
    } catch (error) {
      return this.duplicateUsername(error);
    }
  }

  async updateGuildUser(actor: AuthenticatedUser, id: string, input: UpdateGuildUserDto) {
    const current = await this.guildUser(id);
    await this.assertMayManage(actor, current.guildPosition, input.guildPosition);
    if (actor.id === id && (input.isActive === false || (input.guildPosition && input.guildPosition !== current.guildPosition))) {
      throw new ForbiddenException('سمت یا وضعیت حساب خودتان را نمی‌توانید تغییر دهید.');
    }
    const finalPosition = input.guildPosition ?? current.guildPosition;
    const finalActive = input.isActive ?? current.isActive;
    if (finalPosition === GuildPosition.PRESIDENT && finalActive) await this.assertPresidentSeatFree(id);

    const revoke = Boolean(input.password) || input.isActive === false || Boolean(input.username && input.username !== current.username);
    const data: Prisma.UserUpdateInput = {
      ...(input.name ? { name: input.name } : {}),
      ...(input.username ? { username: input.username } : {}),
      ...(input.mobile ? { contactPhone: input.mobile } : {}),
      ...(input.guildPosition ? { guildPosition: input.guildPosition } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      ...(input.password ? { password: await bcrypt.hash(input.password, 12) } : {}),
      ...(revoke ? { sessionVersion: { increment: 1 } } : {}),
    };
    try {
      const updated = await this.prisma.user.update({ where: { id }, data, select: GUILD_USER_SELECT });
      if (revoke) await this.prisma.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
      await this.audit.record({
        userId: actor.id,
        action: 'GUILD_USER_UPDATED',
        entity: 'User',
        entityId: id,
        changes: { ...input, password: input.password ? '[redacted]' : undefined } as unknown as Prisma.InputJsonObject,
      });
      return updated;
    } catch (error) {
      return this.duplicateUsername(error);
    }
  }

  async deleteGuildUser(actor: AuthenticatedUser, id: string) {
    if (actor.id === id) throw new ForbiddenException('حساب خودتان را نمی‌توانید حذف کنید.');
    const current = await this.guildUser(id);
    await this.assertMayManage(actor, current.guildPosition);
    await this.management.removeAccount(id);
    await this.audit.record({ userId: actor.id, action: 'GUILD_USER_DELETED', entity: 'User', entityId: id, changes: { username: current.username } });
    return { id, deleted: true };
  }

  async guildUserPermissions(actor: AuthenticatedUser, id: string) {
    await this.guildUser(id);
    return this.permissions.userSheet(id);
  }

  async setGuildUserPermissions(actor: AuthenticatedUser, id: string, changes: PermissionChange[]) {
    const current = await this.guildUser(id);
    await this.assertMayManage(actor, current.guildPosition);
    if (actor.id === id) throw new ForbiddenException('سطح دسترسی خودتان را نمی‌توانید تغییر دهید.');
    // A delegate can only hand out what they hold themselves.
    for (const change of changes) {
      if (change.allowed && !(await this.permissions.can(actor, change.permission as never))) {
        throw new ForbiddenException('نمی‌توانید دسترسی‌ای بدهید که خودتان ندارید.');
      }
    }
    return this.permissions.setUserPermissions(actor.id, id, changes);
  }

  // ── Shared profile / officer rules ───────────────────────────────────────

  private async saveProfile(actor: AuthenticatedUser, orgKey: string, input: OrganizationProfileDto) {
    const current = await this.prisma.organizationProfile.findUnique({ where: { orgKey } });
    const kept = new Set([current?.budgetFileId, ...(current?.electionNoticeFileIds ?? [])]);
    const added = [input.budgetFileId, ...(input.electionNoticeFileIds ?? [])].filter((id): id is string => Boolean(id) && !kept.has(id));
    if (added.length) {
      const owned = await this.prisma.mediaAsset.count({ where: { id: { in: added }, domain: 'organization', uploadedById: actor.id, parkId: orgKey === GUILD_ORG_KEY ? null : orgKey } });
      if (owned !== new Set(added).size) throw new BadRequestException('فایل بارگذاری‌شده معتبر نیست.');
    }
    if (input.budgetFileId && !kept.has(input.budgetFileId)) {
      const pdf = await this.prisma.mediaAsset.count({ where: { id: input.budgetFileId, contentType: 'application/pdf' } });
      if (!pdf) throw new BadRequestException('فایل بودجه باید PDF باشد.');
    }
    const data = {
      ...(input.newspaperName !== undefined ? { newspaperName: input.newspaperName } : {}),
      ...(input.fiscalYear !== undefined ? { fiscalYear: input.fiscalYear } : {}),
      ...(input.budgetAmount !== undefined ? { budgetAmount: input.budgetAmount === null ? null : new Prisma.Decimal(input.budgetAmount) } : {}),
      ...(input.budgetFileId !== undefined ? { budgetFileId: input.budgetFileId } : {}),
      ...(input.electionNoticeFileIds !== undefined ? { electionNoticeFileIds: input.electionNoticeFileIds } : {}),
      updatedById: actor.id,
    };
    await this.prisma.organizationProfile.upsert({ where: { orgKey }, create: { orgKey, ...data }, update: data });
    await this.audit.record({ userId: actor.id, action: 'ORGANIZATION_PROFILE_UPDATED', entity: 'Organization', entityId: orgKey, changes: { ...input } as Prisma.InputJsonObject });
  }

  private async assertSeatAvailable(tx: Prisma.TransactionClient, orgKey: string, input: OfficerDto, termEnd: Date, id?: string) {
    const others = await tx.organizationOfficer.findMany({
      where: { orgKey, ...(id ? { id: { not: id } } : {}) },
      select: { position: true, nationalId: true, termEnd: true },
    });
    const inspector = INSPECTOR_POSITIONS.includes(input.position);
    const max = inspector ? MAX_INSPECTORS : MAX_DIRECTORS;
    if (others.filter((item) => INSPECTOR_POSITIONS.includes(item.position) === inspector).length >= max) {
      throw new ConflictException(inspector ? `حداکثر ${max} بازرس (حسابرس) قابل ثبت است.` : `حداکثر ${max} مدیر قابل ثبت است.`);
    }
    if (others.some((item) => item.position === input.position && item.nationalId === input.nationalId)) {
      throw new ConflictException('این شخص قبلاً با همین سمت ثبت شده است.');
    }
    const today = startOfToday();
    if (SINGLE_SEAT_POSITIONS.includes(input.position) && termEnd >= today
      && others.some((item) => item.position === input.position && item.termEnd >= today)) {
      throw new ConflictException(`سمت «${OFFICER_POSITION_LABELS[input.position]}» هم‌اکنون متصدی دارد؛ ابتدا اطلاعات او را ویرایش یا حذف کنید.`);
    }
  }

  private async saveOfficer(actor: AuthenticatedUser, orgKey: string, input: OfficerDto, id: string | undefined, parkName: string | null) {
    const termStart = new Date(input.termStart);
    const termEnd = new Date(input.termEnd);
    if (termEnd <= termStart) throw new BadRequestException('تاریخ پایان مأموریت باید بعد از تاریخ شروع باشد.');
    const data = { fullName: input.fullName, nationalId: input.nationalId, mobile: input.mobile, position: input.position, termStart, termEnd };
    let createdAccount: string | null = null;

    const saved = await this.prisma.$transaction(async (tx) => {
      const previous = id ? await tx.organizationOfficer.findFirst({ where: { id, orgKey } }) : null;
      if (id && !previous) throw new NotFoundException('عضو یافت نشد.');
      await this.assertSeatAvailable(tx, orgKey, input, termEnd, id);

      let userId: string | null = null;
      // Only a service company needs accounts for its officers; guild accounts are made by its president.
      if (parkName !== null && CORRESPONDENT_POSITIONS.includes(input.position)) {
        const existing = await tx.user.findUnique({ where: { phoneNumber: input.mobile }, select: { id: true, role: true, isActive: true } });
        if (existing) {
          userId = existing.id;
          if (!existing.isActive && existing.role === Role.COMPANY_OFFICER) {
            await tx.user.update({ where: { id: existing.id }, data: { isActive: true } });
          }
        } else {
          const account = await tx.user.create({
            data: {
              phoneNumber: input.mobile,
              name: input.fullName,
              // The owner of the mobile sets a password through «forgot password» or signs in by SMS code.
              password: await bcrypt.hash(randomBytes(32).toString('hex'), 12),
              role: Role.COMPANY_OFFICER,
              isApproved: true,
              mustChangePassword: true,
              employeeOfParkId: orgKey,
            },
            select: { id: true },
          });
          userId = account.id;
          createdAccount = input.mobile;
        }
      }

      const row = previous
        ? await tx.organizationOfficer.update({ where: { id: previous.id }, data: { ...data, userId } })
        : await tx.organizationOfficer.create({ data: { ...data, orgKey, userId } });
      if (previous?.userId && previous.userId !== userId) await this.retireAccount(tx, previous.userId);
      if (parkName !== null) await this.syncParkCeo(tx, orgKey, previous?.position === OfficerPosition.CEO || input.position === OfficerPosition.CEO);
      await this.audit.record({
        userId: actor.id,
        action: previous ? 'OFFICER_UPDATED' : 'OFFICER_ADDED',
        entity: 'Organization',
        entityId: orgKey,
        changes: { officerId: row.id, fullName: row.fullName, position: row.position },
      }, tx);
      return row;
    });

    if (createdAccount && parkName !== null) {
      try {
        await this.sms.sendTemplate(createdAccount, 'STAFF_ACCOUNT_CREATED', [serviceCompanyName(parkName), createdAccount]);
      } catch (error) {
        this.logger.warn(`SMS delivery failed: ${error instanceof Error ? error.message : 'unknown error'}`);
      }
    }
    return saved;
  }

  private async deleteOfficer(actor: AuthenticatedUser, orgKey: string, id: string) {
    await this.prisma.$transaction(async (tx) => {
      const officer = await tx.organizationOfficer.findFirst({ where: { id, orgKey } });
      if (!officer) throw new NotFoundException('عضو یافت نشد.');
      await tx.organizationOfficer.delete({ where: { id } });
      if (officer.userId) await this.retireAccount(tx, officer.userId);
      if (orgKey !== GUILD_ORG_KEY) await this.syncParkCeo(tx, orgKey, officer.position === OfficerPosition.CEO);
      await this.audit.record({ userId: actor.id, action: 'OFFICER_REMOVED', entity: 'Organization', entityId: orgKey, changes: { fullName: officer.fullName, position: officer.position } }, tx);
    });
  }

  /** An account opened only for a seat stops working once it holds no seat. */
  private async retireAccount(tx: Prisma.TransactionClient, userId: string) {
    const seats = await tx.organizationOfficer.count({ where: { userId } });
    if (seats) return;
    await tx.user.updateMany({ where: { id: userId, role: Role.COMPANY_OFFICER }, data: { isActive: false, sessionVersion: { increment: 1 } } });
  }

  private async syncParkCeo(tx: Prisma.TransactionClient, parkId: string, touched: boolean) {
    if (!touched) return;
    const ceo = await tx.organizationOfficer.findFirst({
      where: { orgKey: parkId, position: OfficerPosition.CEO, termEnd: { gte: startOfToday() } },
      orderBy: { termStart: 'desc' },
    });
    await tx.industrialPark.update({ where: { id: parkId }, data: { ceoName: ceo?.fullName ?? null, ceoPhones: ceo ? [ceo.mobile] : [] } });
  }
}
