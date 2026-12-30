import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { GuildPosition, OfficerPosition, OrganizationOfficer, ParkStatus, Prisma, Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import { AuditService } from './audit.service';
import { AuthenticatedUser } from './auth.guard';
import { ManagementService } from './management.service';
import {
  COMPANY_PHONE_PREFIX,
  CORRESPONDENT_POSITIONS,
  DOCUMENT_KIND_LABELS,
  END_REASON_LABELS,
  GUILD_PHONE_PREFIX,
  GUILD_NAME,
  GUILD_ORG_KEY,
  INSPECTOR_POSITIONS,
  MAX_DIRECTORS,
  MAX_INSPECTORS,
  OFFICER_POSITION_LABELS,
  serviceCompanyName,
  SINGLE_SEAT_POSITIONS,
  startOfToday,
  GUILD_TITLES,
} from './organization';
import { CreateGuildUserDto, EndOfficerDto, OfficerDto, OrganizationDocumentDto, OrganizationProfileDto, UpdateGuildUserDto } from './organization.dto';
import { PermissionChange, PermissionsService } from './permissions.service';
import { PrismaService } from './prisma.service';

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

const jalali = (date: Date) => new Intl.DateTimeFormat('fa-IR-u-ca-persian', { timeZone: 'UTC' }).format(date);

/** Position of a guild account that exists because of a board or inspector seat. */
const guildPositionFor = (positions: OfficerPosition[]): GuildPosition => {
  if (positions.includes(OfficerPosition.CHAIRMAN)) return GuildPosition.PRESIDENT;
  if (positions.includes(OfficerPosition.CEO)) return GuildPosition.SECRETARY;
  if (positions.every((position) => INSPECTOR_POSITIONS.includes(position))) return GuildPosition.INSPECTOR;
  return GuildPosition.BOARD_MEMBER;
};

const toOfficer = (officer: OrganizationOfficer, usernames: Map<string, string | null>) => ({
  id: officer.id,
  fullName: officer.fullName,
  nationalId: officer.nationalId,
  mobile: officer.mobile,
  position: officer.position,
  termStart: officer.termStart.toISOString(),
  termEnd: officer.termEnd.toISOString(),
  // Authority continues until a successor is registered, so an overdue seat stays listed.
  expired: officer.termEnd < startOfToday(),
  hasAccount: Boolean(officer.userId),
  username: officer.userId ? usernames.get(officer.userId) ?? null : null,
  endedAt: officer.endedAt?.toISOString() ?? null,
  endReason: officer.endReason,
  endReasonLabel: officer.endReason ? END_REASON_LABELS[officer.endReason] : null,
  endNote: officer.endNote,
  endedByName: officer.endedByName,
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
  ) {}

  // ── Service companies ────────────────────────────────────────────────────

  private async companyParkIds(actor: AuthenticatedUser): Promise<string[] | null> {
    if (actor.role === Role.SUPER_ADMIN) return null;
    if (actor.role === Role.PARK_MANAGER) return this.management.managedParkIds(actor);
    const [user, seats] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: actor.id }, select: { employeeOfParkId: true } }),
      this.prisma.organizationOfficer.findMany({ where: { userId: actor.id, endedAt: null, orgKey: { not: GUILD_ORG_KEY } }, select: { orgKey: true } }),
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
    const [profile, officers, documents, events] = await Promise.all([
      this.prisma.organizationProfile.findUnique({ where: { orgKey } }),
      this.prisma.organizationOfficer.findMany({ where: { orgKey }, orderBy: [{ position: 'asc' }, { termStart: 'desc' }] }),
      this.prisma.organizationDocument.findMany({ where: { orgKey }, orderBy: { createdAt: 'desc' } }),
      this.prisma.organizationEvent.findMany({ where: { orgKey }, orderBy: { createdAt: 'desc' }, take: 300 }),
    ]);
    const fileIds = [profile?.budgetFileId, ...(profile?.electionNoticeFileIds ?? []), ...documents.map((item) => item.fileId)]
      .filter((id): id is string => Boolean(id));
    const userIds = officers.map((officer) => officer.userId).filter((id): id is string => Boolean(id));
    const [files, accounts] = await Promise.all([
      fileIds.length
        ? this.prisma.mediaAsset.findMany({ where: { id: { in: fileIds } }, select: { id: true, originalName: true, byteSize: true } })
        : [],
      userIds.length ? this.prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, username: true } }) : [],
    ]);
    const file = (id: string) => files.find((item) => item.id === id) ?? { id, originalName: 'فایل', byteSize: 0 };
    const usernames = new Map(accounts.map((account) => [account.id, account.username] as const));
    return {
      profile: {
        newspaperName: profile?.newspaperName ?? null,
        fiscalYear: profile?.fiscalYear ?? null,
        budgetAmount: profile?.budgetAmount?.toFixed(0) ?? null,
        budgetFile: profile?.budgetFileId ? file(profile.budgetFileId) : null,
        electionNotices: (profile?.electionNoticeFileIds ?? []).map(file),
      },
      officers: officers.filter((officer) => !officer.endedAt).map((officer) => toOfficer(officer, usernames)),
      formerOfficers: officers
        .filter((officer) => officer.endedAt)
        .sort((left, right) => right.endedAt!.getTime() - left.endedAt!.getTime())
        .map((officer) => toOfficer(officer, usernames)),
      documents: documents.map((item) => ({
        id: item.id,
        kind: item.kind,
        kindLabel: DOCUMENT_KIND_LABELS[item.kind],
        title: item.title,
        fiscalYear: item.fiscalYear,
        uploadedByName: item.uploadedByName,
        createdAt: item.createdAt.toISOString(),
        file: file(item.fileId),
      })),
      history: events.map(({ id, type, title, details, actorName, createdAt }) => ({ id, type, title, details, actorName, createdAt: createdAt.toISOString() })),
      limits: { directors: MAX_DIRECTORS, inspectors: MAX_INSPECTORS },
    };
  }

  private async actorName(actor: AuthenticatedUser, db: Prisma.TransactionClient = this.prisma) {
    const user = await db.user.findUnique({ where: { id: actor.id }, select: { name: true } });
    return user?.name ?? 'کاربر حذف‌شده';
  }

  private async log(
    actor: AuthenticatedUser,
    orgKey: string,
    type: string,
    title: string,
    details: Array<{ label: string; from?: string | null; to?: string | null }> = [],
    db: Prisma.TransactionClient = this.prisma,
  ) {
    await db.organizationEvent.create({
      data: { orgKey, type, title, details: details as unknown as Prisma.InputJsonArray, actorId: actor.id, actorName: await this.actorName(actor, db) },
    });
  }

  /** The inspector files their own report; everything else needs the right to manage the organization. */
  private async addDocument(actor: AuthenticatedUser, orgKey: string, input: OrganizationDocumentDto, manages: boolean) {
    const inspects = await this.prisma.organizationOfficer.count({
      where: { orgKey, userId: actor.id, endedAt: null, position: { in: [...INSPECTOR_POSITIONS] } },
    });
    if (!manages && !(inspects && input.kind === 'INSPECTOR_REPORT')) {
      throw new ForbiddenException('اجازهٔ ثبت این سند را ندارید.');
    }
    const owned = await this.prisma.mediaAsset.count({
      where: { id: input.fileId, domain: 'organization', uploadedById: actor.id, parkId: orgKey === GUILD_ORG_KEY ? null : orgKey },
    });
    if (!owned) throw new BadRequestException('فایل بارگذاری‌شده معتبر نیست.');
    await this.prisma.organizationDocument.create({
      data: {
        orgKey,
        kind: input.kind,
        title: input.title,
        fiscalYear: input.fiscalYear || null,
        fileId: input.fileId,
        uploadedById: actor.id,
        uploadedByName: await this.actorName(actor),
      },
    });
    await this.log(actor, orgKey, 'DOCUMENT_ADDED', `${DOCUMENT_KIND_LABELS[input.kind]} «${input.title}» ثبت شد.`);
  }

  async addCompanyDocument(actor: AuthenticatedUser, parkId: string, input: OrganizationDocumentDto) {
    await this.companyPark(actor, parkId);
    await this.addDocument(actor, parkId, input, await this.permissions.can(actor, 'company.create'));
    return this.company(actor, parkId);
  }

  async addGuildDocument(actor: AuthenticatedUser, input: OrganizationDocumentDto) {
    await this.addDocument(actor, GUILD_ORG_KEY, input, await this.permissions.can(actor, 'guild.create'));
    return this.guild(actor);
  }

  /** Seats the signed-in account holds, for its own profile header. */
  async mySeats(actor: AuthenticatedUser) {
    const seats = await this.prisma.organizationOfficer.findMany({
      where: { userId: actor.id, endedAt: null },
      select: { orgKey: true, position: true, termEnd: true },
    });
    const parks = seats.length
      ? await this.prisma.industrialPark.findMany({ where: { id: { in: seats.map((seat) => seat.orgKey) } }, select: { id: true, name: true } })
      : [];
    return seats.map((seat) => ({
      orgKey: seat.orgKey,
      position: seat.position,
      positionLabel: OFFICER_POSITION_LABELS[seat.position],
      organizationName: seat.orgKey === GUILD_ORG_KEY ? GUILD_NAME : serviceCompanyName(parks.find((park) => park.id === seat.orgKey)?.name ?? ''),
      termEnd: seat.termEnd.toISOString(),
    }));
  }

  /** What to call the signed-in person next to their name. */
  async myTitle(actor: AuthenticatedUser, seats: Awaited<ReturnType<OrganizationService['mySeats']>>): Promise<string> {
    const custom = await this.permissions.customRoleName(actor.id);
    if (custom) return custom;
    if (actor.role === Role.SUPER_ADMIN) return 'مدیر کل سامانه';
    if (actor.role === Role.GUILD) {
      const me = await this.prisma.user.findUnique({ where: { id: actor.id }, select: { guildPosition: true } });
      return me?.guildPosition ? GUILD_TITLES[me.guildPosition] : 'عضو انجمن صنفی';
    }
    // A seat account is named after the seat it holds.
    const seat = seats.find((item) => item.position === 'CEO') ?? seats[0];
    if (actor.role === Role.PARK_MANAGER) {
      const park = await this.prisma.industrialPark.findFirst({ where: { managers: { some: { id: actor.id } } }, select: { name: true } });
      return park ? `مدیرعامل شهرک «${park.name}»` : 'مدیرعامل شهرک';
    }
    if (seat) return `${seat.positionLabel} ${seat.organizationName}`;
    if (actor.role === Role.FACTORY_OWNER) {
      const units = await this.prisma.factory.findMany({
        where: { managerId: actor.id, ...(actor.activeFactoryId ? { id: actor.activeFactoryId } : {}) },
        select: { name: true },
        take: 2,
      });
      return units.length === 1 ? `مدیرعامل واحد «${units[0].name}»` : 'مدیرعامل واحد صنعتی';
    }
    if (actor.role === Role.EMPLOYEE) {
      const me = await this.prisma.user.findUnique({
        where: { id: actor.id },
        select: { employeeOfFactory: { select: { name: true } }, employeeOfPark: { select: { name: true } } },
      });
      if (me?.employeeOfFactory) return `کارمند واحد «${me.employeeOfFactory.name}»`;
      return me?.employeeOfPark ? `کارمند شرکت خدماتی شهرک «${me.employeeOfPark.name}»` : 'کارمند';
    }
    if (actor.role === Role.SECURITY_GUARD) return 'نگهبان شهرک';
    return actor.role === Role.GOVERNMENT_OFFICIAL ? 'ناظر دولتی' : 'مسئول شرکت خدماتی';
  }

  async company(actor: AuthenticatedUser, parkId: string) {
    const park = await this.companyPark(actor, parkId);
    return {
      park: { ...park, companyName: serviceCompanyName(park.name) },
      ...(await this.organization(parkId)),
      canManage: await this.permissions.can(actor, 'company.update'),
      isInspector: (await this.prisma.organizationOfficer.count({ where: { orgKey: parkId, userId: actor.id, endedAt: null, position: { in: [...INSPECTOR_POSITIONS] } } })) > 0,
    };
  }

  async updateCompanyProfile(actor: AuthenticatedUser, parkId: string, input: OrganizationProfileDto) {
    await this.companyPark(actor, parkId);
    await this.saveProfile(actor, parkId, input);
    return this.company(actor, parkId);
  }

  async saveCompanyOfficer(actor: AuthenticatedUser, parkId: string, input: OfficerDto, id?: string) {
    await this.companyPark(actor, parkId);
    await this.saveOfficer(actor, parkId, input, id);
    return this.company(actor, parkId);
  }

  async endCompanyOfficer(actor: AuthenticatedUser, parkId: string, id: string, input: EndOfficerDto) {
    await this.companyPark(actor, parkId);
    await this.endOfficer(actor, parkId, id, input);
    return this.company(actor, parkId);
  }

  // ── Guild association ────────────────────────────────────────────────────

  async guild(actor: AuthenticatedUser) {
    const [data, canManageBoard, canManageUsers] = await Promise.all([
      this.organization(GUILD_ORG_KEY),
      this.permissions.can(actor, 'guild.update'),
      this.permissions.can(actor, 'guildUsers.create'),
    ]);
    const isInspector = (await this.prisma.organizationOfficer.count({
      where: { orgKey: GUILD_ORG_KEY, userId: actor.id, endedAt: null, position: { in: [...INSPECTOR_POSITIONS] } },
    })) > 0;
    return { name: GUILD_NAME, ...data, canManageBoard, canManageUsers, isInspector };
  }

  async updateGuildProfile(actor: AuthenticatedUser, input: OrganizationProfileDto) {
    await this.saveProfile(actor, GUILD_ORG_KEY, input);
    return this.guild(actor);
  }

  async saveGuildOfficer(actor: AuthenticatedUser, input: OfficerDto, id?: string) {
    // Handing out a sign-in is account management, which the president may not have delegated.
    if ((input.username || input.password) && !(await this.permissions.can(actor, 'guildUsers.create'))) {
      throw new ForbiddenException('تعیین نام کاربری و رمز عبور فقط با دسترسی مدیریت کاربران انجمن ممکن است.');
    }
    await this.saveOfficer(actor, GUILD_ORG_KEY, input, id);
    return this.guild(actor);
  }

  async endGuildOfficer(actor: AuthenticatedUser, id: string, input: EndOfficerDto) {
    await this.endOfficer(actor, GUILD_ORG_KEY, id, input);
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
        where: { orgKey: { in: ids }, endedAt: null },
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
      throw new ForbiddenException('فقط مدیرعامل انجمن یا مدیر سامانه می‌تواند حساب مدیرعامل را تغییر دهد.');
    }
  }

  private async assertPresidentSeatFree(exceptId?: string) {
    const holder = await this.prisma.user.count({
      where: { role: Role.GUILD, guildPosition: GuildPosition.PRESIDENT, deletedAt: null, isActive: true, ...(exceptId ? { id: { not: exceptId } } : {}) },
    });
    if (holder) throw new ConflictException('انجمن هم‌اکنون مدیرعامل فعال دارد؛ ابتدا سمت یا وضعیت مدیرعامل فعلی را تغییر دهید.');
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
          phoneNumber: `${GUILD_PHONE_PREFIX}${randomBytes(12).toString('hex')}`,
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
      await this.log(actor, GUILD_ORG_KEY, 'ACCOUNT_CREATED', `حساب کاربری «${input.name}» با نام کاربری ${input.username} ساخته شد.`);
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
      await this.log(actor, GUILD_ORG_KEY, 'ACCOUNT_UPDATED', `حساب کاربری «${updated.name}» ویرایش شد.`, [
        ...(input.password ? [{ label: 'رمز عبور', to: 'تغییر کرد' }] : []),
        ...(input.username && input.username !== current.username ? [{ label: 'نام کاربری', from: current.username, to: input.username }] : []),
        ...(input.isActive !== undefined && input.isActive !== current.isActive ? [{ label: 'وضعیت', to: input.isActive ? 'فعال' : 'غیرفعال' }] : []),
      ]);
      return updated;
    } catch (error) {
      return this.duplicateUsername(error);
    }
  }

  async deleteGuildUser(actor: AuthenticatedUser, id: string) {
    if (actor.id === id) throw new ForbiddenException('حساب خودتان را نمی‌توانید حذف کنید.');
    const current = await this.guildUser(id);
    await this.assertMayManage(actor, current.guildPosition);
    await this.management.removeAccount(id, actor);
    await this.log(actor, GUILD_ORG_KEY, 'ACCOUNT_DELETED', `حساب کاربری «${current.name}» (${current.username}) حذف شد.`);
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

    const changed: Array<{ label: string; from?: string | null; to?: string | null }> = [];
    const compare = (label: string, before: string | null | undefined, after: string | null | undefined) => {
      if (after !== undefined && (before ?? null) !== (after ?? null)) changed.push({ label, from: before ?? '—', to: after ?? '—' });
    };
    compare('روزنامه رسمی', current?.newspaperName, input.newspaperName);
    compare('سال مالی', current?.fiscalYear, input.fiscalYear);
    compare('بودجه (ریال)', current?.budgetAmount?.toFixed(0), input.budgetAmount);
    if (input.budgetFileId !== undefined && input.budgetFileId !== (current?.budgetFileId ?? null)) changed.push({ label: 'فایل بودجه', to: input.budgetFileId ? 'فایل جدید' : 'برداشته شد' });
    const notices = input.electionNoticeFileIds;
    if (notices && notices.join() !== (current?.electionNoticeFileIds ?? []).join()) changed.push({ label: 'آگهی‌های انتخابات', to: `${notices.length} فایل` });
    if (changed.length) await this.log(actor, orgKey, 'PROFILE_UPDATED', 'مشخصات و بودجه ویرایش شد.', changed);
  }

  private async assertSeatAvailable(tx: Prisma.TransactionClient, orgKey: string, input: OfficerDto, id?: string) {
    const others = await tx.organizationOfficer.findMany({
      where: { orgKey, endedAt: null, ...(id ? { id: { not: id } } : {}) },
      select: { position: true, nationalId: true },
    });
    const inspector = INSPECTOR_POSITIONS.includes(input.position);
    const max = inspector ? MAX_INSPECTORS : MAX_DIRECTORS;
    if (others.filter((item) => INSPECTOR_POSITIONS.includes(item.position) === inspector).length >= max) {
      throw new ConflictException(inspector ? `حداکثر ${max} بازرس (حسابرس) قابل ثبت است.` : `حداکثر ${max} مدیر قابل ثبت است.`);
    }
    if (others.some((item) => item.position === input.position && item.nationalId === input.nationalId)) {
      throw new ConflictException('این شخص قبلاً با همین سمت ثبت شده است.');
    }
    if (SINGLE_SEAT_POSITIONS.includes(input.position) && others.some((item) => item.position === input.position)) {
      throw new ConflictException(`سمت «${OFFICER_POSITION_LABELS[input.position]}» هم‌اکنون متصدی دارد؛ ابتدا «پایان سمت» او را ثبت کنید تا در سوابق بماند.`);
    }
  }

  /**
   * The sign-in of a seat. It belongs to this organization only: the holder's factory or personal
   * account is never reused. A person holding two seats keeps one sign-in.
   */
  private async seatAccount(tx: Prisma.TransactionClient, orgKey: string, input: OfficerDto, currentUserId: string | null) {
    const guild = orgKey === GUILD_ORG_KEY;
    let held = currentUserId ?? (await tx.organizationOfficer.findFirst({
      where: { orgKey, nationalId: input.nationalId, endedAt: null, userId: { not: null } },
      select: { userId: true },
    }))?.userId ?? null;
    // A guild member who already has a guild account (for example the president) keeps it:
    // naming it, with the same mobile, ties the seat to that account.
    if (!held && guild && input.username) {
      held = (await tx.user.findFirst({
        where: { username: input.username, role: Role.GUILD, contactPhone: input.mobile, deletedAt: null },
        select: { id: true },
      }))?.id ?? null;
    }

    if (held) {
      if (input.username || input.password) {
        await tx.user.update({
          where: { id: held },
          data: {
            ...(input.username ? { username: input.username } : {}),
            ...(input.password ? { password: await bcrypt.hash(input.password, 12), mustChangePassword: true } : {}),
            sessionVersion: { increment: 1 },
          },
        });
        await tx.refreshToken.updateMany({ where: { userId: held, revokedAt: null }, data: { revokedAt: new Date() } });
      }
      await tx.user.update({ where: { id: held }, data: { name: input.fullName, contactPhone: input.mobile } });
      return { userId: held, created: false };
    }

    if (!input.username && !input.password) {
      if (CORRESPONDENT_POSITIONS.includes(input.position)) {
        throw new BadRequestException(`برای سمت «${OFFICER_POSITION_LABELS[input.position]}» نام کاربری و رمز عبور مجزا تعیین کنید.`);
      }
      return { userId: null, created: false };
    }
    if (!input.username || !input.password) throw new BadRequestException('نام کاربری و رمز عبور را با هم وارد کنید.');

    const account = await tx.user.create({
      data: {
        phoneNumber: `${guild ? GUILD_PHONE_PREFIX : COMPANY_PHONE_PREFIX}${randomBytes(12).toString('hex')}`,
        contactPhone: input.mobile,
        username: input.username,
        password: await bcrypt.hash(input.password, 12),
        name: input.fullName,
        role: guild ? Role.GUILD : Role.COMPANY_OFFICER,
        ...(guild ? { guildPosition: guildPositionFor([input.position]) } : { employeeOfParkId: orgKey }),
        isApproved: true,
        mustChangePassword: true,
      },
      select: { id: true },
    });
    return { userId: account.id, created: true };
  }

  /**
   * Makes a seat account match the seats it still holds. The chief executive runs the park, so that
   * seat carries the park manager's powers; an account without any seat is closed.
   */
  private async syncAccount(tx: Prisma.TransactionClient, orgKey: string, userId: string, keepPresident = false) {
    const account = await tx.user.findUnique({ where: { id: userId }, select: { phoneNumber: true, role: true, guildPosition: true, isActive: true } });
    const guild = orgKey === GUILD_ORG_KEY;
    if (!account?.phoneNumber.startsWith(guild ? GUILD_PHONE_PREFIX : COMPANY_PHONE_PREFIX)) return;
    const positions = (await tx.organizationOfficer.findMany({ where: { orgKey, userId, endedAt: null }, select: { position: true } }))
      .map((seat) => seat.position);

    let data: Prisma.UserUpdateInput;
    if (!positions.length) {
      data = { isActive: false, ...(guild ? {} : { managedParks: { set: [] } }) };
    } else if (guild) {
      // Registering another seat never demotes the president; ending the chairman seat does.
      const guildPosition = keepPresident && account.guildPosition === GuildPosition.PRESIDENT ? GuildPosition.PRESIDENT : guildPositionFor(positions);
      if (guildPosition === GuildPosition.PRESIDENT) {
        const holder = await tx.user.count({ where: { id: { not: userId }, role: Role.GUILD, guildPosition, isActive: true, deletedAt: null } });
        if (holder) throw new ConflictException('انجمن هم‌اکنون رئیس فعال دارد؛ ابتدا حساب رئیس فعلی را غیرفعال کنید.');
      }
      data = { guildPosition, isActive: true };
    } else {
      const executive = positions.includes(OfficerPosition.CEO);
      data = {
        isActive: true,
        role: executive ? Role.PARK_MANAGER : Role.COMPANY_OFFICER,
        ...(executive
          ? { employeeOfPark: { disconnect: true }, managedParks: { set: [{ id: orgKey }] } }
          : { employeeOfPark: { connect: { id: orgKey } }, managedParks: { set: [] } }),
      };
    }
    const revoked = !positions.length || (data.role !== undefined && data.role !== account.role);
    await tx.user.update({ where: { id: userId }, data: { ...data, ...(revoked ? { sessionVersion: { increment: 1 } } : {}) } });
    if (revoked) await tx.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
  }

  private async saveOfficer(actor: AuthenticatedUser, orgKey: string, input: OfficerDto, id: string | undefined) {
    const termStart = new Date(input.termStart);
    const termEnd = new Date(input.termEnd);
    if (termEnd <= termStart) throw new BadRequestException('تاریخ پایان مأموریت باید بعد از تاریخ شروع باشد.');
    const data = { fullName: input.fullName, nationalId: input.nationalId, mobile: input.mobile, position: input.position, termStart, termEnd };

    try {
      await this.prisma.$transaction(async (tx) => {
        const previous = id ? await tx.organizationOfficer.findFirst({ where: { id, orgKey, endedAt: null } }) : null;
        if (id && !previous) throw new NotFoundException('عضو یافت نشد.');
        // Another position or another person is a new term, not a correction of this one.
        if (previous && previous.position !== input.position) {
          throw new ConflictException('برای تغییر سمت، ابتدا «پایان سمت» را ثبت کنید و سپس سمت جدید را اضافه کنید تا سوابق بماند.');
        }
        if (previous && previous.nationalId !== input.nationalId && previous.fullName !== input.fullName) {
          throw new ConflictException('برای جایگزینی فرد، «پایان سمت» نفر قبلی را ثبت کنید و سپس فرد جدید را اضافه کنید تا سوابق بماند.');
        }
        await this.assertSeatAvailable(tx, orgKey, input, id);

        const account = await this.seatAccount(tx, orgKey, input, previous?.userId ?? null);
        const row = previous
          ? await tx.organizationOfficer.update({ where: { id: previous.id }, data: { ...data, userId: account.userId } })
          : await tx.organizationOfficer.create({ data: { ...data, orgKey, userId: account.userId } });
        if (account.userId) await this.syncAccount(tx, orgKey, account.userId, true);
        if (orgKey !== GUILD_ORG_KEY) await this.syncParkCeo(tx, orgKey, input.position === OfficerPosition.CEO);

        const label = OFFICER_POSITION_LABELS[row.position];
        const changes: Array<{ label: string; from?: string | null; to?: string | null }> = [];
        if (previous) {
          const compare = (name: string, before: string, after: string) => { if (before !== after) changes.push({ label: name, from: before, to: after }); };
          compare('نام', previous.fullName, row.fullName);
          compare('کد ملی', previous.nationalId, row.nationalId);
          compare('همراه', previous.mobile, row.mobile);
          compare('شروع مأموریت', jalali(previous.termStart), jalali(row.termStart));
          compare('پایان مأموریت', jalali(previous.termEnd), jalali(row.termEnd));
        } else {
          changes.push({ label: 'دورهٔ مأموریت', to: `${jalali(row.termStart)} تا ${jalali(row.termEnd)}` });
        }
        if (account.created) changes.push({ label: 'نام کاربری', to: input.username });
        else if (input.password) changes.push({ label: 'رمز عبور', to: 'تغییر کرد' });
        await this.log(actor, orgKey, previous ? 'OFFICER_UPDATED' : 'OFFICER_ADDED',
          previous ? `اطلاعات «${row.fullName}» (${label}) ویرایش شد.` : `«${row.fullName}» به‌عنوان ${label} ثبت شد.`, changes, tx);
        await this.audit.record({
          userId: actor.id,
          action: previous ? 'OFFICER_UPDATED' : 'OFFICER_ADDED',
          entity: 'Organization',
          entityId: orgKey,
          changes: { officerId: row.id, fullName: row.fullName, position: row.position },
        }, tx);
      });
    } catch (error) {
      this.duplicateUsername(error);
    }
  }

  private async endOfficer(actor: AuthenticatedUser, orgKey: string, id: string, input: EndOfficerDto) {
    await this.prisma.$transaction(async (tx) => {
      const officer = await tx.organizationOfficer.findFirst({ where: { id, orgKey, endedAt: null } });
      if (!officer) throw new NotFoundException('عضو یافت نشد.');
      await tx.organizationOfficer.update({
        where: { id },
        data: { endedAt: new Date(), endReason: input.reason, endNote: input.note || null, endedByName: await this.actorName(actor, tx) },
      });
      if (officer.userId) await this.syncAccount(tx, orgKey, officer.userId);
      if (orgKey !== GUILD_ORG_KEY) await this.syncParkCeo(tx, orgKey, officer.position === OfficerPosition.CEO);
      await this.log(actor, orgKey, 'OFFICER_ENDED',
        `سمت «${officer.fullName}» (${OFFICER_POSITION_LABELS[officer.position]}) پایان یافت.`,
        [{ label: 'دلیل', to: END_REASON_LABELS[input.reason] }, ...(input.note ? [{ label: 'توضیح', to: input.note }] : [])], tx);
      await this.audit.record({ userId: actor.id, action: 'OFFICER_ENDED', entity: 'Organization', entityId: orgKey, changes: { fullName: officer.fullName, position: officer.position, reason: input.reason } }, tx);
    });
  }

  private async syncParkCeo(tx: Prisma.TransactionClient, parkId: string, touched: boolean) {
    if (!touched) return;
    const ceo = await tx.organizationOfficer.findFirst({
      where: { orgKey: parkId, position: OfficerPosition.CEO, endedAt: null },
      orderBy: { termStart: 'desc' },
    });
    await tx.industrialPark.update({ where: { id: parkId }, data: { ceoName: ceo?.fullName ?? null, ceoPhones: ceo ? [ceo.mobile] : [] } });
  }
}
