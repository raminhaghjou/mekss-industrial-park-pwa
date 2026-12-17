import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { FactoryStatus, Prisma } from '@prisma/client';
import { AuditService } from '../core/audit.service';
import { PlatformSettingsService } from '../core/platform-settings.service';
import { PrismaService } from '../core/prisma.service';
import { AssemblyAccessService } from './assembly-access.service';
import { UpsertCompanyProfileDto, UpsertMemberDto } from './assembly.dto';
import { AssemblyActor, toWire } from './assembly.types';
import { parseRulesProfile, STATUTORY_DEFAULT_RULES } from './domain';

/**
 * The service company profile and its shareholder registry. Only the company manager (park
 * manager) and the association (super admin) maintain them; members never edit their own
 * shares — objections go to the presiding board during the session.
 */
@Injectable()
export class AssemblyRegistryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AssemblyAccessService,
    private readonly audit: AuditService,
    @Optional() private readonly settings?: PlatformSettingsService,
  ) {}

  /** Rules a new company starts from: the super admin's defaults (Settings → مجامع) or the statutory ones. */
  private async defaultRules() {
    return this.settings ? (await this.settings.assemblies()).defaultRules : STATUTORY_DEFAULT_RULES;
  }

  async companies(actor: AssemblyActor) {
    const parks = await this.access.managedParkIds(actor);
    const where: Prisma.IndustrialParkWhereInput = parks === 'ALL' ? {} : { id: { in: parks } };
    const rows = await this.prisma.industrialPark.findMany({
      where,
      select: {
        id: true,
        name: true,
        code: true,
        assemblyProfile: true,
        _count: { select: { assemblyMembers: { where: { isActive: true } } } },
      },
      orderBy: { name: 'asc' },
    });
    return toWire(rows.map((park) => ({
      parkId: park.id,
      parkName: park.name,
      parkCode: park.code,
      profile: park.assemblyProfile,
      rulesValid: park.assemblyProfile ? parseRulesProfile(park.assemblyProfile.rules).ok : false,
      activeMembers: park._count.assemblyMembers,
    })));
  }

  async company(actor: AssemblyActor, parkId: string) {
    await this.access.assertManagesPark(actor, parkId);
    const profile = await this.prisma.assemblyCompanyProfile.findUnique({ where: { parkId } });
    const parsed = profile ? parseRulesProfile(profile.rules) : null;
    return toWire({
      parkId,
      profile,
      rulesValid: parsed?.ok ?? false,
      rulesErrors: parsed && !parsed.ok ? parsed.errors : [],
      statutoryDefaults: STATUTORY_DEFAULT_RULES,
      defaultRules: await this.defaultRules(),
    });
  }

  /** Any change to the rules clears their confirmation: new files need a confirmed profile. */
  async upsertCompany(actor: AssemblyActor, parkId: string, body: UpsertCompanyProfileDto) {
    await this.access.assertManagesPark(actor, parkId);
    const existing = await this.prisma.assemblyCompanyProfile.findUnique({ where: { parkId } });
    let rules: Prisma.InputJsonValue | undefined;
    if (body.rules !== undefined) {
      const parsed = parseRulesProfile(body.rules);
      if (!parsed.ok) throw new BadRequestException(parsed.errors);
      rules = parsed.rules as unknown as Prisma.InputJsonValue;
    }
    const rulesChanged = rules !== undefined && JSON.stringify(rules) !== JSON.stringify(existing?.rules ?? null);
    const data = {
      companyName: body.companyName,
      registrationNumber: body.registrationNumber ?? null,
      nationalId: body.nationalId ?? null,
      noQuorumReportAuthority: body.noQuorumReportAuthority ?? null,
      secondCallAuthority: body.secondCallAuthority ?? null,
      scheduleAuthority: body.scheduleAuthority ?? null,
      updatedById: actor.userId ?? null,
      ...(rulesChanged ? { rules, rulesConfirmedAt: null, rulesConfirmedById: null } : {}),
    };
    const profile = existing
      ? await this.prisma.assemblyCompanyProfile.update({ where: { parkId }, data })
      : await this.prisma.assemblyCompanyProfile.create({
        data: { ...data, parkId, rules: rules ?? ((await this.defaultRules()) as unknown as Prisma.InputJsonValue), rulesConfirmedAt: null },
      });
    await this.audit.record({
      userId: actor.userId,
      action: existing ? 'ASSEMBLY_COMPANY_UPDATED' : 'ASSEMBLY_COMPANY_CREATED',
      entity: 'AssemblyCompanyProfile',
      entityId: profile.id,
      changes: { before: existing ? { ...existing, rules: existing.rules } : null, after: profile, rulesChanged } as unknown as Prisma.InputJsonValue,
    });
    return toWire(profile);
  }

  async confirmRules(actor: AssemblyActor, parkId: string) {
    await this.access.assertManagesPark(actor, parkId);
    const profile = await this.prisma.assemblyCompanyProfile.findUnique({ where: { parkId } });
    if (!profile) throw new NotFoundException('پروفایل شرکت هنوز ایجاد نشده است');
    const parsed = parseRulesProfile(profile.rules);
    if (!parsed.ok) throw new BadRequestException(parsed.errors);
    if (!profile.noQuorumReportAuthority || !profile.secondCallAuthority || !profile.scheduleAuthority) {
      throw new BadRequestException('مرجع امضای گزارش عدم نصاب، مرجع دعوت دوم و اختیار تعیین زمان و مکان باید در پروفایل شرکت مشخص شوند');
    }
    const updated = await this.prisma.assemblyCompanyProfile.update({
      where: { parkId },
      data: { rulesConfirmedAt: new Date(), rulesConfirmedById: actor.userId ?? null },
    });
    await this.audit.record({ userId: actor.userId, action: 'ASSEMBLY_RULES_CONFIRMED', entity: 'AssemblyCompanyProfile', entityId: profile.id, changes: { rules: profile.rules } as Prisma.InputJsonValue });
    return toWire(updated);
  }

  // ── members ─────────────────────────────────────────────────────────────────

  async members(actor: AssemblyActor, parkId: string) {
    await this.access.assertManagesPark(actor, parkId);
    const members = await this.prisma.assemblyMember.findMany({
      where: { parkId },
      include: { factory: { select: { id: true, name: true, managerId: true } } },
      orderBy: [{ isActive: 'desc' }, { memberCode: 'asc' }],
    });
    const active = members.filter((member) => member.isActive);
    return toWire({
      members,
      totals: {
        members: active.length,
        votingShares: active.reduce((sum, member) => sum + member.votingShares, 0n),
        baseVotes: active.reduce((sum, member) => sum + member.baseVotes, 0n),
      },
    });
  }

  private async assertFactoryInPark(parkId: string, factoryId?: string) {
    if (!factoryId) return null;
    const factory = await this.prisma.factory.findFirst({ where: { id: factoryId, parkId }, select: { id: true, managerId: true } });
    if (!factory) throw new BadRequestException('واحد صنعتی انتخاب‌شده در این شهرک نیست');
    return factory;
  }

  /** Shares cannot change while an assembly of the company is running: snapshots must stay consistent. */
  private async assertNoLiveAssembly(parkId: string) {
    const live = await this.prisma.assembly.count({ where: { parkId, status: { in: ['ADMISSION', 'IN_SESSION', 'RECESS'] } } });
    if (live) throw new ConflictException('در جریان برگزاری مجمع، اصلاح سهام فقط از مسیر اعتراض و تصمیم هیئت‌رئیسه ممکن است');
  }

  async createMember(actor: AssemblyActor, parkId: string, body: UpsertMemberDto) {
    await this.access.assertManagesPark(actor, parkId);
    const factory = await this.assertFactoryInPark(parkId, body.factoryId);
    try {
      const member = await this.prisma.assemblyMember.create({
        data: {
          parkId,
          memberCode: body.memberCode,
          name: body.name,
          nationalId: body.nationalId || null,
          phoneNumber: body.phoneNumber,
          factoryId: factory?.id ?? null,
          userId: factory?.managerId ?? null,
          allocatedArea: new Prisma.Decimal(body.allocatedArea),
          votingShares: BigInt(body.votingShares),
          baseVotes: BigInt(body.baseVotes),
          isActive: body.isActive ?? true,
        },
      });
      await this.audit.record({ userId: actor.userId, action: 'ASSEMBLY_MEMBER_CREATED', entity: 'AssemblyMember', entityId: member.id, changes: toWire(member) as Prisma.InputJsonValue });
      return toWire(member);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('شناسه عضو یا واحد صنعتی قبلاً در فهرست اعضا ثبت شده است');
      }
      throw error;
    }
  }

  async updateMember(actor: AssemblyActor, memberId: string, body: UpsertMemberDto) {
    const existing = await this.prisma.assemblyMember.findUnique({ where: { id: memberId } });
    if (!existing) throw new NotFoundException('عضو یافت نشد');
    await this.access.assertManagesPark(actor, existing.parkId);
    const sharesChanged = existing.votingShares !== BigInt(body.votingShares) || existing.baseVotes !== BigInt(body.baseVotes);
    if (sharesChanged) await this.assertNoLiveAssembly(existing.parkId);
    const factory = await this.assertFactoryInPark(existing.parkId, body.factoryId);
    try {
      const member = await this.prisma.assemblyMember.update({
        where: { id: memberId },
        data: {
          memberCode: body.memberCode,
          name: body.name,
          nationalId: body.nationalId || null,
          phoneNumber: body.phoneNumber,
          factoryId: factory?.id ?? null,
          userId: factory?.managerId ?? existing.userId,
          allocatedArea: new Prisma.Decimal(body.allocatedArea),
          votingShares: BigInt(body.votingShares),
          baseVotes: BigInt(body.baseVotes),
          isActive: body.isActive ?? existing.isActive,
        },
      });
      await this.audit.record({
        userId: actor.userId,
        action: 'ASSEMBLY_MEMBER_UPDATED',
        entity: 'AssemblyMember',
        entityId: member.id,
        changes: { before: toWire(existing), after: toWire(member) } as Prisma.InputJsonValue,
      });
      return toWire(member);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('شناسه عضو یا واحد صنعتی قبلاً در فهرست اعضا ثبت شده است');
      }
      throw error;
    }
  }

  /** Seeds the registry from the park's active units; shares stay zero until the manager enters them. */
  async importFactories(actor: AssemblyActor, parkId: string) {
    await this.access.assertManagesPark(actor, parkId);
    const factories = await this.prisma.factory.findMany({
      where: { parkId, status: FactoryStatus.ACTIVE, assemblyMember: null },
      select: { id: true, name: true, phoneNumber: true, managerId: true, manager: { select: { phoneNumber: true } } },
      orderBy: { name: 'asc' },
    });
    if (!factories.length) return { created: 0 };
    const existingCodes = new Set((await this.prisma.assemblyMember.findMany({ where: { parkId }, select: { memberCode: true } })).map((row) => row.memberCode));
    let next = existingCodes.size + 1;
    const nextCode = () => {
      while (existingCodes.has(String(next))) next += 1;
      existingCodes.add(String(next));
      return String(next);
    };
    const created = await this.prisma.assemblyMember.createMany({
      data: factories.map((factory) => ({
        parkId,
        memberCode: nextCode(),
        name: factory.name,
        phoneNumber: factory.manager.phoneNumber,
        factoryId: factory.id,
        userId: factory.managerId,
      })),
      skipDuplicates: true,
    });
    await this.audit.record({ userId: actor.userId, action: 'ASSEMBLY_MEMBERS_IMPORTED', entity: 'IndustrialPark', entityId: parkId, changes: { created: created.count } });
    return { created: created.count };
  }

  /** Rejects actors who may see a member list only through the manager role. */
  assertNotPortal(actor: AssemblyActor): void {
    if (actor.portalAssemblyId) throw new ForbiddenException('دسترسی موقت مجمع به این بخش راه ندارد');
  }
}
