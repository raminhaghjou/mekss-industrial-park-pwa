import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  AssemblyAgendaStatus,
  AssemblyCall,
  AssemblyChecklistScope,
  AssemblyDecisionMode,
  AssemblyDocumentKind,
  AssemblyHolding,
  AssemblyKind,
  AssemblySessionStatus,
  AssemblyStatus,
  Prisma,
  Role,
} from '@prisma/client';
import { randomBytes } from 'crypto';
import { PrismaService } from '../core/prisma.service';
import { StorageService } from '../core/storage.service';
import { AssemblyAccessService, AssemblyContext, Db } from './assembly-access.service';
import { AgendaItemDto, AttachDocumentDto, CreateAssemblyDto, UpdateAssemblyDto } from './assembly.dto';
import { AssemblyActor, toWire } from './assembly.types';
import {
  assemblyTypeTitle,
  calendarDaysBetween,
  callTitle,
  ceremonyChecklist,
  parseRulesProfile,
  secondCallFormalityIssues,
  topicAllowed,
  topicDefinition,
} from './domain';

const RESTRICTED_KINDS: AssemblyDocumentKind[] = [AssemblyDocumentKind.IDENTITY, AssemblyDocumentKind.PROXY_LETTER];
const candidateId = () => `c_${randomBytes(6).toString('hex')}`;

/**
 * Preparation of an assembly file: type, call, invitation, advertisement, agenda, documents and
 * staff. Once the file is locked its type, mode and call are frozen and admission may start.
 */
@Injectable()
export class AssemblyFileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AssemblyAccessService,
    private readonly storage: StorageService,
  ) {}

  async list(actor: AssemblyActor) {
    if (actor.portalAssemblyId) {
      return toWire(await this.prisma.assembly.findMany({ where: { id: actor.portalAssemblyId }, include: { park: { select: { name: true } } } }));
    }
    const managed = await this.access.managedParkIds(actor);
    const or: Prisma.AssemblyWhereInput[] = [
      { operators: { some: { userId: actor.userId } } },
      { sessions: { some: { board: { some: { phone: actor.phone } } } } },
      { sessions: { some: { status: { in: ['ADMISSION', 'OPEN', 'SUSPENDED'] }, attendances: { some: { actorPhone: actor.phone, status: { in: ['ADMITTED', 'AWAITING_MEMBER'] } } } } } },
    ];
    if (managed === 'ALL') or.push({});
    else if (managed.length) or.push({ parkId: { in: managed } });
    if (actor.userId) {
      // Members see their company's assemblies from the moment admission opens.
      or.push({
        status: { notIn: [AssemblyStatus.DRAFT, AssemblyStatus.CANCELLED] },
        park: { assemblyMembers: { some: { isActive: true, OR: [{ userId: actor.userId }, { factory: { managerId: actor.userId } }] } } },
      });
    }
    const rows = await this.prisma.assembly.findMany({
      where: { OR: or },
      include: { park: { select: { name: true } }, secondCall: { select: { id: true, status: true } } },
      orderBy: { scheduledAt: 'desc' },
      take: 200,
    });
    return toWire(rows.map((row) => ({ ...row, rulesSnapshot: undefined, typeTitle: assemblyTypeTitle(row.kind, row.ordinaryMode), callTitle: callTitle(row.call) })));
  }

  private assertTypeShape(kind: AssemblyKind, mode: unknown) {
    if (kind === AssemblyKind.ORDINARY && !mode) throw new BadRequestException('برای مجمع عادی، حالت (سالانه یا به‌طور فوق‌العاده) را مشخص کنید');
    if (kind === AssemblyKind.EXTRAORDINARY && mode) throw new BadRequestException('مجمع فوق‌العاده «حالت» ندارد؛ فقط نوبت اول یا دوم تعیین می‌شود');
  }

  async create(actor: AssemblyActor, body: CreateAssemblyDto) {
    await this.access.assertManagesPark(actor, body.parkId);
    if (actor.role === Role.SUPER_ADMIN) {
      throw new ForbiddenException('ایجاد و اداره پرونده مجمع با مدیر شرکت خدماتی است؛ انجمن فقط شرکت‌ها و نقش‌ها را مدیریت می‌کند');
    }
    this.assertTypeShape(body.kind, body.ordinaryMode);
    const profile = await this.prisma.assemblyCompanyProfile.findUnique({ where: { parkId: body.parkId } });
    if (!profile) throw new BadRequestException('ابتدا پروفایل شرکت خدماتی و قواعد آن را ثبت کنید');
    const parsed = parseRulesProfile(profile.rules);
    if (!parsed.ok) throw new BadRequestException(parsed.errors);
    if (!profile.rulesConfirmedAt) throw new BadRequestException('پروفایل قواعد شرکت هنوز تأیید نشده است');

    const scheduledAt = new Date(body.scheduledAt);
    let firstCallId: string | null = null;
    if (body.call === AssemblyCall.SECOND) {
      if (!body.firstCallId) throw new BadRequestException('پرونده نوبت دوم باید به مجمع نوبت اول پیوند بخورد');
      const first = await this.prisma.assembly.findUnique({ where: { id: body.firstCallId }, include: { secondCall: { select: { id: true } } } });
      if (!first || first.parkId !== body.parkId) throw new NotFoundException('مجمع نوبت اول یافت نشد');
      if (first.call !== AssemblyCall.FIRST) throw new BadRequestException('دعوت نوبت سوم مجاز نیست');
      if (first.status !== AssemblyStatus.NO_QUORUM) throw new BadRequestException('نوبت دوم فقط پس از ثبت عدم نصاب نوبت اول فعال می‌شود');
      if (!first.noQuorumReportedAt) throw new BadRequestException('گزارش عدم نصاب نوبت اول هنوز توسط مرجع مجاز ثبت نشده است');
      if (first.secondCall) throw new ConflictException('برای این مجمع قبلاً پرونده نوبت دوم ایجاد شده است');
      if (first.kind !== body.kind || first.ordinaryMode !== (body.ordinaryMode ?? null)) {
        throw new BadRequestException('نوبت دوم نوع و حالت مجمع نوبت اول را حفظ می‌کند و آن را تغییر نمی‌دهد');
      }
      const issues = secondCallFormalityIssues(parsed.rules, calendarDaysBetween(first.scheduledAt, scheduledAt), true);
      if (issues.length) throw new BadRequestException(issues);
      firstCallId = first.id;
    } else if (body.firstCallId) {
      throw new BadRequestException('فقط نوبت دوم به مجمع دیگری پیوند می‌خورد');
    }

    const assembly = await this.prisma.$transaction(async (tx) => {
      const created = await tx.assembly.create({
        data: {
          parkId: body.parkId,
          title: body.title || `${assemblyTypeTitle(body.kind, body.ordinaryMode)}${body.fiscalYear ? ` سال ${body.fiscalYear}` : ''}`,
          kind: body.kind,
          ordinaryMode: body.kind === AssemblyKind.ORDINARY ? body.ordinaryMode : null,
          call: body.call,
          firstCallId,
          fiscalYear: body.fiscalYear,
          invitationReference: body.invitationReference,
          newspaperName: body.newspaperName,
          adPublishedAt: body.adPublishedAt ? new Date(body.adPublishedAt) : null,
          adText: body.adText,
          scheduledAt,
          address: body.address,
          meetingUrl: body.meetingUrl,
          firstCallResultInAd: body.firstCallResultInAd ?? false,
          rulesSnapshot: parsed.rules as unknown as Prisma.InputJsonValue,
          createdById: actor.userId!,
        },
      });
      const ctx = await this.access.load(actor, created.id, tx);
      await this.access.event(tx, ctx, 'FILE_CREATED', { after: { kind: created.kind, ordinaryMode: created.ordinaryMode, call: created.call, firstCallId } });
      return created;
    });
    return toWire(assembly);
  }

  private assertEditable(ctx: AssemblyContext) {
    this.access.requireManager(ctx);
    if (ctx.can.superAdmin) throw new ForbiddenException('انجمن اختیار ویرایش پرونده مجمع را ندارد');
    if (ctx.assembly.status !== AssemblyStatus.DRAFT || ctx.assembly.lockedAt) {
      throw new ConflictException('پرونده تثبیت شده است و با ویرایش ساده تغییر نمی‌کند');
    }
  }

  async update(actor: AssemblyActor, assemblyId: string, body: UpdateAssemblyDto) {
    const ctx = await this.access.load(actor, assemblyId);
    if (body.kind !== undefined || body.ordinaryMode !== undefined || body.call !== undefined) {
      throw new ConflictException('نوع، حالت و نوبت مجمع با ویرایش ساده تغییر نمی‌کند؛ برای تعیین تکلیف، در صورت لزوم پرونده جدید ایجاد کنید');
    }
    this.assertEditable(ctx);
    const data: Prisma.AssemblyUpdateInput = {
      title: body.title,
      fiscalYear: body.fiscalYear,
      invitationReference: body.invitationReference,
      newspaperName: body.newspaperName,
      adPublishedAt: body.adPublishedAt ? new Date(body.adPublishedAt) : undefined,
      adText: body.adText,
      scheduledAt: body.scheduledAt ? new Date(body.scheduledAt) : undefined,
      address: body.address,
      meetingUrl: body.meetingUrl,
      firstCallResultInAd: body.firstCallResultInAd,
    };
    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.assembly.update({ where: { id: assemblyId }, data });
      await this.access.event(tx, ctx, 'FILE_UPDATED', { before: ctx.assembly, after: row });
      return row;
    });
    return toWire(updated);
  }

  async cancel(actor: AssemblyActor, assemblyId: string, reason: string) {
    const ctx = await this.access.load(actor, assemblyId);
    this.access.requireManager(ctx);
    if (ctx.can.superAdmin) throw new ForbiddenException('انجمن اختیار ابطال پرونده مجمع را ندارد');
    const cancellable: AssemblyStatus[] = [AssemblyStatus.DRAFT, AssemblyStatus.ADMISSION];
    if (!cancellable.includes(ctx.assembly.status)) throw new ConflictException('پس از رسمیت جلسه، پرونده قابل ابطال نیست');
    await this.prisma.$transaction(async (tx) => {
      await tx.assembly.update({ where: { id: assemblyId }, data: { status: AssemblyStatus.CANCELLED, cancelledReason: reason } });
      if (ctx.session) await tx.assemblySession.update({ where: { id: ctx.session.id }, data: { status: AssemblySessionStatus.ENDED, endedAt: new Date() } });
      await tx.assemblyPortalSession.updateMany({ where: { assemblyId, revokedAt: null }, data: { revokedAt: new Date() } });
      await this.access.event(tx, ctx, 'FILE_CANCELLED', { reason, public: true });
    });
    return { ok: true };
  }

  async setOperators(actor: AssemblyActor, assemblyId: string, userIds: string[]) {
    const ctx = await this.access.load(actor, assemblyId);
    this.access.requireManager(ctx);
    const closed: AssemblyStatus[] = [AssemblyStatus.ENDED, AssemblyStatus.PUBLISHED, AssemblyStatus.CANCELLED];
    if (closed.includes(ctx.assembly.status)) throw new ConflictException('پرونده بسته شده است');
    const unique = [...new Set(userIds)];
    const eligible = await this.prisma.user.findMany({
      where: {
        id: { in: unique },
        isActive: true,
        OR: [{ employeeOfParkId: ctx.assembly.parkId }, { role: Role.PARK_MANAGER, managedParks: { some: { id: ctx.assembly.parkId } } }],
      },
      select: { id: true },
    });
    if (eligible.length !== unique.length) throw new BadRequestException('اپراتور باید از کارکنان یا مدیران همین شهرک باشد');
    await this.prisma.$transaction(async (tx) => {
      const before = await tx.assemblyOperator.findMany({ where: { assemblyId }, select: { userId: true } });
      await tx.assemblyOperator.deleteMany({ where: { assemblyId } });
      if (unique.length) {
        await tx.assemblyOperator.createMany({ data: unique.map((userId) => ({ assemblyId, userId, assignedById: actor.userId! })) });
      }
      await this.access.event(tx, ctx, 'OPERATORS_SET', { before: before.map((row) => row.userId), after: unique });
    });
    return { ok: true, operators: unique };
  }

  async operatorCandidates(actor: AssemblyActor, assemblyId: string) {
    const ctx = await this.access.load(actor, assemblyId);
    this.access.requireManager(ctx);
    const users = await this.prisma.user.findMany({
      where: {
        isActive: true,
        OR: [{ employeeOfParkId: ctx.assembly.parkId }, { role: Role.PARK_MANAGER, managedParks: { some: { id: ctx.assembly.parkId } } }],
      },
      select: { id: true, name: true, phoneNumber: true, role: true },
      orderBy: { name: 'asc' },
    });
    const assigned = await this.prisma.assemblyOperator.findMany({ where: { assemblyId }, select: { userId: true } });
    const ids = new Set(assigned.map((row) => row.userId));
    return users.map((user) => ({ ...user, assigned: ids.has(user.id) }));
  }

  // ── agenda (preparation) ────────────────────────────────────────────────────

  private agendaData(ctx: AssemblyContext, body: AgendaItemDto) {
    if (!topicAllowed(ctx.assembly.kind, body.topic)) {
      throw new BadRequestException(`«${topicDefinition(body.topic).label}» در صلاحیت ${assemblyTypeTitle(ctx.assembly.kind, ctx.assembly.ordinaryMode)} نیست`);
    }
    const definition = topicDefinition(body.topic);
    if (definition.requiresDescription && !body.description?.trim()) throw new BadRequestException('برای «سایر» بیان دقیق موضوع دستور الزامی است');
    let seats: number | null = null;
    let cumulative = false;
    let candidates: Prisma.InputJsonValue | undefined;
    if (definition.decisionMode === AssemblyDecisionMode.ELECTION) {
      seats = body.seats ?? null;
      if (!seats) throw new BadRequestException('تعداد کرسی‌های قابل انتخاب را اپراتور باید تعیین کند');
      const list = (body.candidates ?? []).map((candidate) => ({ id: candidateId(), name: candidate.name, memberId: candidate.memberId ?? null }));
      if (!list.length) throw new BadRequestException('فهرست نامزدها خالی است');
      candidates = list;
      const rules = ctx.rules;
      cumulative = body.cumulative ?? (definition.election === 'DIRECTORS' ? rules?.election.directorsCumulative ?? true : rules?.election.inspectorsCumulative ?? false);
    }
    return {
      topic: body.topic,
      title: body.title?.trim() || definition.label,
      description: body.description ?? null,
      proposalText: body.proposalText,
      decisionMode: definition.decisionMode,
      seats,
      cumulative,
      candidates,
      inAdvertisement: body.inAdvertisement ?? true,
      validUntil: body.validUntil ? new Date(body.validUntil) : null,
    };
  }

  async addAgendaItem(actor: AssemblyActor, assemblyId: string, body: AgendaItemDto) {
    const ctx = await this.access.load(actor, assemblyId);
    this.assertEditable(ctx);
    const data = this.agendaData(ctx, body);
    const item = await this.prisma.$transaction(async (tx) => {
      const last = await tx.assemblyAgendaItem.findFirst({ where: { assemblyId }, orderBy: { sequence: 'desc' }, select: { sequence: true } });
      const created = await tx.assemblyAgendaItem.create({ data: { ...data, assemblyId, parkId: ctx.assembly.parkId, sequence: (last?.sequence ?? 0) + 1 } });
      await this.seedAgendaChecklist(tx, ctx, created.id, created.topic);
      await this.access.event(tx, ctx, 'AGENDA_ADDED', { after: { id: created.id, topic: created.topic, title: created.title } });
      return created;
    });
    return toWire(item);
  }

  async updateAgendaItem(actor: AssemblyActor, assemblyId: string, itemId: string, body: AgendaItemDto) {
    const ctx = await this.access.load(actor, assemblyId);
    this.assertEditable(ctx);
    const existing = await this.prisma.assemblyAgendaItem.findFirst({ where: { id: itemId, assemblyId } });
    if (!existing) throw new NotFoundException('دستور جلسه یافت نشد');
    const data = this.agendaData(ctx, body);
    const item = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.assemblyAgendaItem.update({ where: { id: itemId }, data: { ...data, version: { increment: 1 } } });
      if (existing.topic !== updated.topic) {
        await tx.assemblyChecklistItem.deleteMany({ where: { agendaItemId: itemId } });
        await this.seedAgendaChecklist(tx, ctx, itemId, updated.topic);
      }
      await this.access.event(tx, ctx, 'AGENDA_UPDATED', { before: existing, after: updated });
      return updated;
    });
    return toWire(item);
  }

  async removeAgendaItem(actor: AssemblyActor, assemblyId: string, itemId: string) {
    const ctx = await this.access.load(actor, assemblyId);
    this.assertEditable(ctx);
    const existing = await this.prisma.assemblyAgendaItem.findFirst({ where: { id: itemId, assemblyId } });
    if (!existing) throw new NotFoundException('دستور جلسه یافت نشد');
    await this.prisma.$transaction(async (tx) => {
      await tx.assemblyAgendaItem.delete({ where: { id: itemId } });
      const rest = await tx.assemblyAgendaItem.findMany({ where: { assemblyId }, orderBy: { sequence: 'asc' }, select: { id: true } });
      // Two passes keep the (assemblyId, sequence) unique index satisfied while renumbering.
      for (const [index, row] of rest.entries()) await tx.assemblyAgendaItem.update({ where: { id: row.id }, data: { sequence: 10_000 + index } });
      for (const [index, row] of rest.entries()) await tx.assemblyAgendaItem.update({ where: { id: row.id }, data: { sequence: index + 1 } });
      await this.access.event(tx, ctx, 'AGENDA_REMOVED_DRAFT', { before: { id: existing.id, title: existing.title } });
    });
    return { ok: true };
  }

  async seedAgendaChecklist(db: Db, ctx: AssemblyContext, agendaItemId: string, topic: AgendaItemDto['topic']) {
    const template = topicDefinition(topic).checklist;
    await db.assemblyChecklistItem.createMany({
      data: template.map((item, index) => ({
        assemblyId: ctx.assembly.id,
        parkId: ctx.assembly.parkId,
        scope: AssemblyChecklistScope.AGENDA,
        agendaItemId,
        key: item.key,
        title: item.title,
        mandatory: item.mandatory,
        sequence: index + 1,
      })),
    });
  }

  // ── documents ───────────────────────────────────────────────────────────────

  async attachDocument(actor: AssemblyActor, assemblyId: string, body: AttachDocumentDto) {
    const ctx = await this.access.load(actor, assemblyId);
    if (!actor.userId) throw new ForbiddenException('بارگذاری مستند فقط با حساب کاربری سامانه ممکن است');
    const operatorKinds: AssemblyDocumentKind[] = [AssemblyDocumentKind.IDENTITY, AssemblyDocumentKind.PROXY_LETTER];
    if (operatorKinds.includes(body.kind)) this.access.requireOperator(ctx);
    else if (!ctx.can.manager && !ctx.can.operator && !ctx.can.boardRoles.includes('SECRETARY')) {
      throw new ForbiddenException('ثبت مستندات با مدیر شرکت، اپراتور یا منشی جلسه است');
    }
    if (ctx.can.superAdmin && !ctx.can.operator) throw new ForbiddenException('انجمن مستندات پرونده را ثبت نمی‌کند');
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id: body.fileId } });
    if (!asset || (asset.parkId !== ctx.assembly.parkId && asset.uploadedById !== actor.userId)) throw new NotFoundException('فایل بارگذاری‌شده یافت نشد');
    if (body.agendaItemId) {
      const item = await this.prisma.assemblyAgendaItem.count({ where: { id: body.agendaItemId, assemblyId } });
      if (!item) throw new NotFoundException('دستور جلسه یافت نشد');
    }
    const document = await this.prisma.$transaction(async (tx) => {
      const created = await tx.assemblyDocument.create({
        data: {
          assemblyId,
          parkId: ctx.assembly.parkId,
          agendaItemId: body.agendaItemId ?? null,
          kind: body.kind,
          title: body.title,
          fileId: asset.id,
          restricted: RESTRICTED_KINDS.includes(body.kind),
          uploadedById: actor.userId!,
        },
      });
      await this.access.event(tx, ctx, 'DOCUMENT_ATTACHED', { after: { id: created.id, kind: created.kind, title: created.title, agendaItemId: created.agendaItemId } });
      return created;
    });
    return toWire(document);
  }

  async documentContent(actor: AssemblyActor, assemblyId: string, documentId: string) {
    const ctx = await this.access.load(actor, assemblyId);
    const document = await this.prisma.assemblyDocument.findFirst({ where: { id: documentId, assemblyId } });
    if (!document) throw new NotFoundException('مستند یافت نشد');
    const privileged = ctx.can.manager || ctx.can.operator || ctx.can.boardRoles.length > 0;
    if (document.restricted && !privileged) throw new NotFoundException('مستند یافت نشد');
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id: document.fileId } });
    if (!asset) throw new NotFoundException('فایل یافت نشد');
    const buffer = await this.storage.getObjectBuffer(asset.bucket, asset.objectKey);
    return { buffer, contentType: asset.contentType, originalName: asset.originalName };
  }

  /**
   * Admission roster for operators: every active member with the seat they hold in the current
   * session. Identity numbers stay out; the phone is shown masked (the SMS goes to the full one).
   */
  async roster(actor: AssemblyActor, assemblyId: string) {
    const ctx = await this.access.load(actor, assemblyId);
    this.access.requireManagerOrOperator(ctx);
    const [members, seats] = await Promise.all([
      this.prisma.assemblyMember.findMany({
        where: { parkId: ctx.assembly.parkId, isActive: true },
        select: { id: true, memberCode: true, name: true, phoneNumber: true, votingShares: true, baseVotes: true, allocatedArea: true },
        orderBy: { memberCode: 'asc' },
      }),
      ctx.session ? this.prisma.assemblyAttendance.findMany({ where: { sessionId: ctx.session.id }, select: { id: true, memberId: true, status: true, type: true, actorName: true } }) : Promise.resolve([]),
    ]);
    return toWire(members.map((member) => ({
      ...member,
      phoneNumber: `${member.phoneNumber.slice(0, 4)}***${member.phoneNumber.slice(-4)}`,
      seat: seats.find((seat) => seat.memberId === member.id) ?? null,
    })));
  }

  // ── lock and admission ──────────────────────────────────────────────────────

  /** Readiness problems that keep the file from being locked (empty list = ready). */
  async readiness(ctx: AssemblyContext): Promise<string[]> {
    const issues: string[] = [];
    const a = ctx.assembly;
    if (!ctx.rules) issues.push('پروفایل قواعد ضمیمه پرونده نامعتبر است');
    if (!a.invitationReference?.trim()) issues.push('مرجع دعوت ثبت نشده است');
    if (!a.newspaperName?.trim() || !a.adPublishedAt) issues.push('روزنامه کثیرالانتشار و تاریخ نشر آگهی ثبت نشده است');
    if (!a.adText?.trim()) issues.push('متن آگهی (شامل دستور جلسه) ثبت نشده است');
    const [docs, items] = await Promise.all([
      this.prisma.assemblyDocument.findMany({ where: { assemblyId: a.id }, select: { kind: true } }),
      this.prisma.assemblyAgendaItem.findMany({ where: { assemblyId: a.id }, select: { title: true, topic: true, inAdvertisement: true } }),
    ]);
    if (!docs.some((doc) => doc.kind === AssemblyDocumentKind.ADVERTISEMENT)) issues.push('تصویر آگهی دعوت بارگذاری نشده است');
    if (!docs.some((doc) => doc.kind === AssemblyDocumentKind.AUTHORITY)) issues.push('مستند اختیار مرجع دعوت بارگذاری نشده است');
    if (!items.length) issues.push('آگهی فاقد دستور جلسه است');
    for (const item of items) {
      if (!item.inAdvertisement) issues.push(`دستور «${item.title}» در آگهی درج نشده است`);
      if (!topicAllowed(a.kind, item.topic)) issues.push(`دستور «${item.title}» در صلاحیت این نوع مجمع نیست`);
    }
    if (a.call === AssemblyCall.SECOND && ctx.rules) {
      const first = a.firstCallId ? await this.prisma.assembly.findUnique({ where: { id: a.firstCallId }, select: { scheduledAt: true } }) : null;
      if (!first) issues.push('مجمع نوبت اول پیوند نخورده است');
      else issues.push(...secondCallFormalityIssues(ctx.rules, calendarDaysBetween(first.scheduledAt, a.scheduledAt), a.firstCallResultInAd));
    }
    return issues;
  }

  /** «مسئول مجاز» confirms title, advertisement and invitation authority; the file freezes. */
  async lock(actor: AssemblyActor, assemblyId: string) {
    const ctx = await this.access.load(actor, assemblyId);
    this.assertEditable(ctx);
    const issues = await this.readiness(ctx);
    if (issues.length) throw new BadRequestException(issues);
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.assembly.update({
        where: { id: assemblyId },
        data: { lockedAt: now, invitationAuthorityConfirmedAt: now, invitationAuthorityConfirmedById: actor.userId },
      });
      await this.access.event(tx, ctx, 'FILE_LOCKED', { after: { title: assemblyTypeTitle(ctx.assembly.kind, ctx.assembly.ordinaryMode), call: ctx.assembly.call } });
    });
    return { ok: true };
  }

  /** Opens admission for the first session, or for the continuation after a recess. */
  async startAdmission(actor: AssemblyActor, assemblyId: string) {
    const ctx = await this.access.load(actor, assemblyId);
    this.access.requireManagerOrOperator(ctx);
    if (ctx.can.superAdmin && !ctx.can.operator) throw new ForbiddenException('انجمن پذیرش انجام نمی‌دهد');
    const a = ctx.assembly;
    const afterRecess = a.status === AssemblyStatus.RECESS;
    if (!afterRecess && (a.status !== AssemblyStatus.DRAFT || !a.lockedAt)) {
      throw new ConflictException('پذیرش پس از تثبیت پرونده و تأیید مرجع دعوت آغاز می‌شود');
    }
    const session = await this.prisma.$transaction(async (tx) => {
      const sequence = (ctx.session?.sequence ?? 0) + 1;
      const created = await tx.assemblySession.create({
        data: {
          assemblyId,
          parkId: a.parkId,
          sequence,
          holding: afterRecess ? AssemblyHolding.AFTER_RECESS : AssemblyHolding.REGULAR,
          status: AssemblySessionStatus.ADMISSION,
          requiredMinShares: afterRecess ? ctx.session?.presentShares ?? null : null,
        },
      });
      await tx.assemblyChecklistItem.createMany({
        data: ceremonyChecklist({ secondCall: a.call === AssemblyCall.SECOND, afterRecess }).map((item, index) => ({
          assemblyId,
          parkId: a.parkId,
          scope: AssemblyChecklistScope.CEREMONY,
          sessionId: created.id,
          key: item.key,
          title: item.title,
          mandatory: item.mandatory,
          sequence: index + 1,
        })),
      });
      if (afterRecess) {
        // Deferred items are reviewed again from scratch in the continuation session.
        const deferred = await tx.assemblyAgendaItem.findMany({ where: { assemblyId, status: AssemblyAgendaStatus.DEFERRED }, select: { id: true } });
        for (const item of deferred) {
          await tx.assemblyAgendaItem.update({ where: { id: item.id }, data: { status: AssemblyAgendaStatus.PENDING, version: { increment: 1 }, reviewSessionId: null } });
          await tx.assemblyChecklistItem.updateMany({
            where: { agendaItemId: item.id },
            data: { status: 'PENDING', note: null, recordedAt: null, recordedByName: null, recordedByPhone: null, version: { increment: 1 } },
          });
        }
      }
      await tx.assembly.update({ where: { id: assemblyId }, data: { status: AssemblyStatus.ADMISSION } });
      await this.access.event(tx, ctx, 'ADMISSION_STARTED', { sessionId: created.id, after: { sequence, holding: created.holding }, public: true });
      return created;
    });
    return toWire(session);
  }

  /** Records the no-quorum report of the authorised reference; the file then awaits a second call. */
  async recordNoQuorumReport(actor: AssemblyActor, assemblyId: string, report: string) {
    const ctx = await this.access.load(actor, assemblyId);
    this.access.requireManager(ctx);
    if (ctx.can.superAdmin) throw new ForbiddenException('گزارش عدم نصاب را مرجع تعیین‌شده در پروفایل شرکت ثبت می‌کند');
    if (ctx.assembly.status !== AssemblyStatus.NO_QUORUM) throw new ConflictException('این مجمع در وضعیت عدم نصاب نیست');
    if (ctx.assembly.noQuorumReportedAt) throw new ConflictException('گزارش عدم نصاب قبلاً ثبت شده است');
    const profile = await this.prisma.assemblyCompanyProfile.findUnique({ where: { parkId: ctx.assembly.parkId } });
    await this.prisma.$transaction(async (tx) => {
      await tx.assembly.update({ where: { id: assemblyId }, data: { noQuorumReport: report, noQuorumReportedAt: new Date(), noQuorumReportedById: actor.userId } });
      await this.access.event(tx, ctx, 'NO_QUORUM_REPORTED', { reason: report, after: { authority: profile?.noQuorumReportAuthority ?? null }, public: true });
    });
    return { ok: true, authority: profile?.noQuorumReportAuthority ?? null, secondCallAuthority: profile?.secondCallAuthority ?? null };
  }
}
