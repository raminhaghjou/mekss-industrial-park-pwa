import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  AssemblyAgendaResult,
  AssemblyAgendaStatus,
  AssemblyAttendance,
  AssemblyAttendanceStatus,
  AssemblyAttendanceType,
  AssemblyBoardRole,
  AssemblyChecklistScope,
  AssemblyChecklistStatus,
  AssemblyConnectionStatus,
  AssemblyDecision,
  AssemblyDecisionMode,
  AssemblyDecisionStatus,
  AssemblyDecisionType,
  AssemblyDocumentKind,
  AssemblyObjectionStatus,
  AssemblyOtpPurpose,
  AssemblyRoundStatus,
  AssemblySessionStatus,
  AssemblyStatus,
  Prisma,
} from '@prisma/client';
import { smsNotification } from '../core/sms/sms-inapp';
import { PrismaService } from '../core/prisma.service';
import { SmsGateway } from '../core/sms.gateway';
import { AssemblyAccessService, AssemblyContext, Db } from './assembly-access.service';
import { AssemblyPortalService } from './assembly-portal.service';
import { AssemblyVotingService } from './assembly-voting.service';
import { AdmitDto, AgendaDeliberationDto, BoardMemberDto, ChecklistUpdateDto, DecisionDto, FollowUpDto } from './assembly.dto';
import { AssemblyActor, toWire } from './assembly.types';
import {
  BOARD_ROLE_LABELS,
  blockingChecklistItems,
  calendarDaysBetween,
  checklistUpdateIssue,
  CONFIRMERS,
  evaluateQuorum,
  missingConfirmers,
} from './domain';

const LIVE: AssemblySessionStatus[] = [AssemblySessionStatus.ADMISSION, AssemblySessionStatus.OPEN, AssemblySessionStatus.SUSPENDED];
const HOLDING_SEAT: AssemblyAttendanceStatus[] = [AssemblyAttendanceStatus.ADMITTED, AssemblyAttendanceStatus.AWAITING_MEMBER];
/** Agenda states in which an item no longer blocks the next item's review. */
const REVIEW_DONE: AssemblyAgendaStatus[] = [
  AssemblyAgendaStatus.REVIEWED,
  AssemblyAgendaStatus.VOTING,
  AssemblyAgendaStatus.VOTED,
  AssemblyAgendaStatus.REMOVED,
  AssemblyAgendaStatus.DEFERRED,
];
const UNRESOLVED: AssemblyAgendaStatus[] = [AssemblyAgendaStatus.PENDING, AssemblyAgendaStatus.UNDER_REVIEW, AssemblyAgendaStatus.REVIEWED];

export const SUBJECT = {
  ceremony: 'CEREMONY',
  agendaEnter: 'AGENDA_ENTER',
  agendaClose: 'AGENDA_CLOSE',
  result: 'RESULT',
  minutes: 'MINUTES',
} as const;

/**
 * Everything that happens inside a session: admission and quorum, the presiding board and the
 * system controller, decisions that need the chair's confirmation, suspension, the ceremony and
 * agenda checklists, and the ordered review of agenda items.
 */
@Injectable()
export class AssemblySessionService {
  private readonly logger = new Logger(AssemblySessionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AssemblyAccessService,
    private readonly portal: AssemblyPortalService,
    private readonly voting: AssemblyVotingService,
    private readonly sms: SmsGateway,
  ) {}

  // ── admission ───────────────────────────────────────────────────────────────

  private liveSession(ctx: AssemblyContext, statuses: AssemblySessionStatus[] = LIVE) {
    return this.access.requireLiveSession(ctx, statuses);
  }

  private async seat(ctx: AssemblyContext, attendanceId: string, db: Db = this.prisma) {
    const seat = await db.assemblyAttendance.findFirst({ where: { id: attendanceId, assemblyId: ctx.assembly.id }, include: { member: true } });
    if (!seat) throw new NotFoundException('حضور یافت نشد');
    return seat;
  }

  /** SMS asking the member to consent to a representative; the code is appended by issueCode. */
  private proxyMessage(ctx: AssemblyContext, seat: { actorName: string; actorPhone: string }) {
    return { key: 'ASSEMBLY_PROXY_CONFIRM' as const, args: [ctx.assembly.title, seat.actorName, seat.actorPhone] };
  }

  async admit(actor: AssemblyActor, assemblyId: string, body: AdmitDto) {
    const ctx = await this.access.load(actor, assemblyId);
    this.access.requireOperator(ctx);
    const session = this.liveSession(ctx);
    if (!body.identityVerified || !body.authorityVerified) {
      throw new BadRequestException('پذیرش فقط پس از بررسی هویت، مدرک و دامنه اختیار ممکن است');
    }
    const member = await this.prisma.assemblyMember.findFirst({ where: { id: body.memberId, parkId: ctx.assembly.parkId, isActive: true } });
    if (!member) throw new NotFoundException('عضو در فهرست اعضای فعال این شرکت نیست');

    const principal = body.type === AssemblyAttendanceType.PRINCIPAL;
    const actorPhone = principal ? member.phoneNumber : body.actorPhone;
    const actorName = principal ? body.actorName || member.name : body.actorName;
    if (!principal) {
      if (!actorName || !actorPhone) throw new BadRequestException('نام و شماره همراه نماینده/وکیل الزامی است');
      if (!body.proxyDocNumber || !body.proxyDocDate) throw new BadRequestException('شماره و تاریخ نامه نمایندگی/وکالت‌نامه الزامی است');
      if (body.type === AssemblyAttendanceType.ATTORNEY && !body.notaryOfficeNumber) throw new BadRequestException('شماره دفتر اسناد رسمی وکالت‌نامه الزامی است');
      if (actorPhone === member.phoneNumber) throw new BadRequestException('شماره نماینده نمی‌تواند همان شماره ثبت‌شده عضو باشد');
    }

    const seat = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.assemblyAttendance.findUnique({ where: { sessionId_memberId: { sessionId: session.id, memberId: member.id } } });
      if (existing && HOLDING_SEAT.includes(existing.status)) {
        throw new ConflictException(existing.type === AssemblyAttendanceType.PRINCIPAL
          ? 'عضو اصیل حاضر است؛ حضور هم‌زمان نماینده مجاز نیست'
          : 'برای این عضو نماینده/وکیل پذیرش شده است؛ ورود هم‌زمان اصیل و نماینده مجاز نیست');
      }
      if (!principal && ctx.rules?.proxies.maxPerPerson) {
        const held = await tx.assemblyAttendance.count({
          where: { sessionId: session.id, actorPhone, type: { not: AssemblyAttendanceType.PRINCIPAL }, status: { in: HOLDING_SEAT } },
        });
        if (held >= ctx.rules.proxies.maxPerPerson) {
          throw new ConflictException(`سقف نمایندگی هر شخص ${ctx.rules.proxies.maxPerPerson} عضو است؛ نمایندگی بعدی پذیرفته نمی‌شود`);
        }
      }
      const data = {
        assemblyId,
        sessionId: session.id,
        parkId: ctx.assembly.parkId,
        memberId: member.id,
        type: body.type,
        status: principal ? AssemblyAttendanceStatus.ADMITTED : AssemblyAttendanceStatus.AWAITING_MEMBER,
        actorName: actorName!,
        actorPhone: actorPhone!,
        actorNationalId: body.actorNationalId ?? null,
        proxyDocNumber: principal ? null : body.proxyDocNumber ?? null,
        proxyDocDate: principal || !body.proxyDocDate ? null : new Date(body.proxyDocDate),
        notaryOfficeNumber: body.type === AssemblyAttendanceType.ATTORNEY ? body.notaryOfficeNumber ?? null : null,
        identityDocumentId: body.identityDocumentId ?? null,
        proxyDocumentId: body.proxyDocumentId ?? null,
        sharesSnapshot: member.votingShares,
        baseVotesSnapshot: member.baseVotes,
        areaSnapshot: member.allocatedArea,
        memberConfirmedAt: principal ? new Date() : null,
        detailsConfirmedAt: null,
        objectionText: null,
        objectionStatus: AssemblyObjectionStatus.NONE,
        objectionNote: null,
        admittedById: actor.userId ?? actor.phone,
        admittedAt: new Date(),
        exitedAt: null,
        rejectedReason: null,
      };
      const row = existing
        ? await tx.assemblyAttendance.update({ where: { id: existing.id }, data })
        : await tx.assemblyAttendance.create({ data });
      await this.access.event(tx, ctx, session.status === AssemblySessionStatus.ADMISSION ? 'ATTENDANCE_ADMITTED' : 'ATTENDANCE_CHANGE_REFERRED_TO_CHAIR', {
        after: { attendanceId: row.id, memberId: member.id, memberCode: member.memberCode, type: row.type, status: row.status },
        public: session.status !== AssemblySessionStatus.ADMISSION,
      });
      return row;
    });
    if (!principal) {
      await this.portal.issueCode(member.phoneNumber, AssemblyOtpPurpose.PROXY_CONFIRM, seat.id, this.proxyMessage(ctx, seat));
    }
    return toWire(seat);
  }

  async resendProxyCode(actor: AssemblyActor, assemblyId: string, attendanceId: string) {
    const ctx = await this.access.load(actor, assemblyId);
    this.access.requireOperator(ctx);
    this.liveSession(ctx);
    const seat = await this.seat(ctx, attendanceId);
    if (seat.status !== AssemblyAttendanceStatus.AWAITING_MEMBER) throw new ConflictException('این نمایندگی در انتظار تأیید عضو نیست');
    return this.portal.issueCode(seat.member.phoneNumber, AssemblyOtpPurpose.PROXY_CONFIRM, seat.id, this.proxyMessage(ctx, seat));
  }

  private async admitProxy(ctx: AssemblyContext, seatId: string, via: 'SMS_CODE' | 'MEMBER_PANEL') {
    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.assemblyAttendance.updateMany({
        where: { id: seatId, status: AssemblyAttendanceStatus.AWAITING_MEMBER },
        data: { status: AssemblyAttendanceStatus.ADMITTED, memberConfirmedAt: new Date() },
      });
      if (updated.count !== 1) throw new ConflictException('این نمایندگی در انتظار تأیید عضو نیست');
      await this.access.event(tx, ctx, 'PROXY_CONFIRMED_BY_MEMBER', { after: { attendanceId: seatId, via } });
    });
    return { ok: true };
  }

  /** The operator enters the code the member received by SMS (the member's consent). */
  async confirmProxyByCode(actor: AssemblyActor, assemblyId: string, attendanceId: string, code: string) {
    const ctx = await this.access.load(actor, assemblyId);
    this.access.requireOperator(ctx);
    this.liveSession(ctx);
    const seat = await this.seat(ctx, attendanceId);
    if (seat.status !== AssemblyAttendanceStatus.AWAITING_MEMBER) throw new ConflictException('این نمایندگی در انتظار تأیید عضو نیست');
    await this.portal.consumeCode(seat.member.phoneNumber, AssemblyOtpPurpose.PROXY_CONFIRM, seat.id, code);
    return this.admitProxy(ctx, seat.id, 'SMS_CODE');
  }

  /** Or the member approves from their own panel. */
  async approveProxyAsMember(actor: AssemblyActor, assemblyId: string, attendanceId: string) {
    const ctx = await this.access.load(actor, assemblyId);
    this.liveSession(ctx);
    const seat = await this.seat(ctx, attendanceId);
    if (!ctx.can.memberIds.includes(seat.memberId)) throw new ForbiddenException('فقط خود عضو می‌تواند نمایندگی را تأیید کند');
    return this.admitProxy(ctx, seat.id, 'MEMBER_PANEL');
  }

  async exitSeat(actor: AssemblyActor, assemblyId: string, attendanceId: string, reason: string) {
    const ctx = await this.access.load(actor, assemblyId);
    this.access.requireOperator(ctx);
    const session = this.liveSession(ctx);
    const seat = await this.seat(ctx, attendanceId);
    if (seat.sessionId !== session.id || !HOLDING_SEAT.includes(seat.status)) throw new ConflictException('این حضور فعال نیست');
    await this.prisma.$transaction(async (tx) => {
      const status = seat.status === AssemblyAttendanceStatus.AWAITING_MEMBER ? AssemblyAttendanceStatus.REJECTED : AssemblyAttendanceStatus.EXITED;
      await tx.assemblyAttendance.update({ where: { id: seat.id }, data: { status, exitedAt: new Date(), rejectedReason: status === AssemblyAttendanceStatus.REJECTED ? reason : null } });
      await this.access.event(tx, ctx, session.status === AssemblySessionStatus.ADMISSION ? 'ATTENDANCE_EXITED' : 'ATTENDANCE_CHANGE_REFERRED_TO_CHAIR', {
        before: { status: seat.status },
        after: { attendanceId: seat.id, status },
        reason,
        public: session.status !== AssemblySessionStatus.ADMISSION,
      });
    });
    return { ok: true };
  }

  /** The member/representative confirms the recorded shares, votes and position on their own phone. */
  async confirmDetails(actor: AssemblyActor, assemblyId: string, attendanceId: string) {
    const ctx = await this.access.load(actor, assemblyId);
    this.liveSession(ctx);
    const seat = ctx.can.seats.find((item) => item.id === attendanceId);
    if (!seat) throw new ForbiddenException('این حضور متعلق به شما نیست');
    await this.prisma.$transaction(async (tx) => {
      await tx.assemblyAttendance.update({ where: { id: seat.id }, data: { detailsConfirmedAt: new Date() } });
      await this.access.event(tx, ctx, 'SEAT_DETAILS_CONFIRMED', { after: { attendanceId: seat.id } });
    });
    return { ok: true };
  }

  async raiseObjection(actor: AssemblyActor, assemblyId: string, attendanceId: string, text: string) {
    const ctx = await this.access.load(actor, assemblyId);
    this.liveSession(ctx);
    const seat = ctx.can.seats.find((item) => item.id === attendanceId);
    if (!seat) throw new ForbiddenException('این حضور متعلق به شما نیست');
    if (seat.objectionStatus === AssemblyObjectionStatus.OPEN) throw new ConflictException('اعتراض قبلی هنوز در حال بررسی است');
    await this.prisma.$transaction(async (tx) => {
      await tx.assemblyAttendance.update({ where: { id: seat.id }, data: { objectionText: text, objectionStatus: AssemblyObjectionStatus.OPEN, objectionNote: null } });
      await this.access.event(tx, ctx, 'SHARES_OBJECTION_RAISED', { after: { attendanceId: seat.id }, reason: text });
    });
    return { ok: true };
  }

  /** Ends admission: the system computes the quorum on exact numbers; no rounding. */
  async closeAdmission(actor: AssemblyActor, assemblyId: string) {
    const ctx = await this.access.load(actor, assemblyId);
    this.access.requireManagerOrOperator(ctx);
    if (ctx.can.superAdmin && !ctx.can.operator) throw new ForbiddenException('انجمن پذیرش را نمی‌بندد');
    const session = this.liveSession(ctx, [AssemblySessionStatus.ADMISSION]);
    if (!ctx.rules) throw new ConflictException('پروفایل قواعد پرونده معتبر نیست؛ نتیجه رسمی اعلام نمی‌شود');
    const pending = await this.prisma.assemblyAttendance.count({ where: { sessionId: session.id, status: AssemblyAttendanceStatus.AWAITING_MEMBER } });
    if (pending) throw new ConflictException('ابتدا وضعیت نمایندگی‌های در انتظار تأیید عضو را مشخص کنید');

    return this.prisma.$transaction(async (tx) => {
      const [members, seats] = await Promise.all([
        tx.assemblyMember.findMany({ where: { parkId: ctx.assembly.parkId, isActive: true }, select: { votingShares: true } }),
        tx.assemblyAttendance.findMany({ where: { sessionId: session.id, status: AssemblyAttendanceStatus.ADMITTED }, select: { sharesSnapshot: true } }),
      ]);
      const totalShares = members.reduce((sum, member) => sum + member.votingShares, 0n);
      const presentShares = seats.reduce((sum, seat) => sum + seat.sharesSnapshot, 0n);
      let gapDays: number | null = null;
      if (ctx.assembly.firstCallId) {
        const first = await tx.assembly.findUnique({ where: { id: ctx.assembly.firstCallId }, select: { scheduledAt: true } });
        gapDays = first ? calendarDaysBetween(first.scheduledAt, ctx.assembly.scheduledAt) : null;
      }
      const quorum = evaluateQuorum(ctx.rules!, {
        kind: ctx.assembly.kind,
        call: ctx.assembly.call,
        holding: session.holding,
        presentShares,
        totalShares,
        requiredMinShares: session.requiredMinShares,
        gapDays,
        firstCallResultInAd: ctx.assembly.firstCallResultInAd,
      });
      const note = [quorum.basis, ...quorum.reasons].join(' | ');
      await tx.assemblySession.update({
        where: { id: session.id },
        data: {
          admissionClosedAt: new Date(),
          totalVotingShares: totalShares,
          presentShares,
          quorumMet: quorum.met,
          quorumNote: note,
          status: quorum.met ? AssemblySessionStatus.OPEN : AssemblySessionStatus.NO_QUORUM,
          endedAt: quorum.met ? null : new Date(),
        },
      });
      await tx.assembly.update({ where: { id: assemblyId }, data: { status: quorum.met ? AssemblyStatus.IN_SESSION : AssemblyStatus.NO_QUORUM } });
      if (!quorum.met) {
        await tx.assemblyPortalSession.updateMany({ where: { assemblyId, revokedAt: null }, data: { revokedAt: new Date() } });
      }
      await this.access.event(tx, ctx, quorum.met ? 'QUORUM_MET' : 'QUORUM_NOT_MET', {
        after: { totalShares, presentShares, requiredShares: quorum.requiredShares, basis: quorum.basis, reasons: quorum.reasons },
        public: true,
      });
      return toWire({ met: quorum.met, totalShares, presentShares, requiredShares: quorum.requiredShares, basis: quorum.basis, reasons: quorum.reasons });
    });
  }

  // ── presiding board ─────────────────────────────────────────────────────────

  async setBoardMember(actor: AssemblyActor, assemblyId: string, role: AssemblyBoardRole, body: BoardMemberDto) {
    const ctx = await this.access.load(actor, assemblyId);
    this.access.requireManagerOrOperator(ctx);
    if (ctx.can.superAdmin && !ctx.can.operator) throw new ForbiddenException('انجمن هیئت‌رئیسه را تعیین نمی‌کند');
    const session = this.liveSession(ctx, [AssemblySessionStatus.ADMISSION, AssemblySessionStatus.OPEN]);
    const ceremonyConfirmed = await this.prisma.assemblyConfirmation.count({ where: { subject: SUBJECT.ceremony, subjectId: session.id } });
    if (ceremonyConfirmed) throw new ConflictException('پس از تأیید تشریفات، ترکیب هیئت‌رئیسه تغییر نمی‌کند؛ کنترل‌کننده با تصمیم مجمع قابل تغییر است');

    let name = body.name;
    let phone = body.phone;
    let attendanceId: string | null = null;
    if (body.attendanceId) {
      const seat = await this.seat(ctx, body.attendanceId);
      if (seat.sessionId !== session.id || seat.status !== AssemblyAttendanceStatus.ADMITTED) throw new BadRequestException('فرد انتخاب‌شده در فهرست حاضرین پذیرش‌شده نیست');
      name = seat.actorName;
      phone = seat.actorPhone;
      attendanceId = seat.id;
    }
    const observer = role === AssemblyBoardRole.OBSERVER_1 || role === AssemblyBoardRole.OBSERVER_2;
    if (observer && !attendanceId) throw new BadRequestException('ناظران حتماً باید از بین اعضای حاضر در جلسه انتخاب شوند');
    if (!name || !phone) throw new BadRequestException('نام و شماره همراه عضو هیئت‌رئیسه الزامی است');
    const clash = ctx.board.find((member) => member.role !== role && member.phone === phone);
    if (clash) throw new ConflictException(`این شخص قبلاً به‌عنوان ${BOARD_ROLE_LABELS[clash.role]} تعیین شده است`);
    if (body.photoFileId) {
      const photo = await this.prisma.mediaAsset.count({ where: { id: body.photoFileId } });
      if (!photo) throw new NotFoundException('تصویر یافت نشد');
    }

    const member = await this.prisma.$transaction(async (tx) => {
      const before = ctx.board.find((item) => item.role === role) ?? null;
      const data = {
        name,
        phone,
        nationalId: body.nationalId ?? null,
        attendanceId,
        photoFileId: body.photoFileId ?? null,
        appointedById: actor.userId ?? actor.phone,
        appointedAt: new Date(),
        confirmedAt: null,
      };
      const row = await tx.assemblyBoardMember.upsert({
        where: { sessionId_role: { sessionId: session.id, role } },
        create: { ...data, sessionId: session.id, parkId: ctx.assembly.parkId, role },
        update: data,
      });
      await this.access.event(tx, ctx, 'BOARD_MEMBER_SET', { before: before && { name: before.name, phone: before.phone }, after: { role, name, phone }, public: true });
      return row;
    });
    const chairHoldsSeats = role === AssemblyBoardRole.CHAIR
      ? await this.prisma.assemblyAttendance.count({ where: { sessionId: session.id, actorPhone: phone, status: AssemblyAttendanceStatus.ADMITTED } })
      : 0;
    return toWire({ ...member, warning: chairHoldsSeats ? 'رئیس مجمع حق رأی ندارد؛ کرسی‌هایی که در دست اوست در رأی‌گیری شرکت داده نمی‌شوند' : null });
  }

  /** Each board member accepts their own role with their own account (no one confirms for another). */
  async confirmBoardRole(actor: AssemblyActor, assemblyId: string, role: AssemblyBoardRole) {
    const ctx = await this.access.load(actor, assemblyId);
    const session = this.liveSession(ctx, [AssemblySessionStatus.ADMISSION, AssemblySessionStatus.OPEN]);
    const member = ctx.board.find((item) => item.role === role);
    if (!member || member.phone !== actor.phone) throw new ForbiddenException('هر عضو هیئت‌رئیسه فقط سمت خود را تأیید می‌کند');
    if (member.attendanceId) {
      const seat = await this.prisma.assemblyAttendance.findUnique({ where: { id: member.attendanceId } });
      if (seat?.status !== AssemblyAttendanceStatus.ADMITTED) throw new ConflictException('حضور این عضو هیئت‌رئیسه دیگر معتبر نیست');
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.assemblyBoardMember.update({ where: { id: member.id }, data: { confirmedAt: new Date() } });
      await this.access.event(tx, ctx, 'BOARD_ROLE_ACCEPTED', { sessionId: session.id, after: { role } });
    });
    return { ok: true };
  }

  /** Board issues that still block executive steps (empty list = board is formed). */
  async boardIssues(ctx: AssemblyContext, db: Db = this.prisma): Promise<string[]> {
    const issues: string[] = [];
    for (const role of CONFIRMERS.wholeBoard) {
      const member = ctx.board.find((item) => item.role === role);
      if (!member) issues.push(`${BOARD_ROLE_LABELS[role]} تعیین نشده است`);
      else if (!member.confirmedAt) issues.push(`${BOARD_ROLE_LABELS[role]} سمت خود را تأیید نکرده است`);
    }
    const observerSeats = ctx.board.filter((item) => item.role === AssemblyBoardRole.OBSERVER_1 || item.role === AssemblyBoardRole.OBSERVER_2);
    for (const observer of observerSeats) {
      const seat = observer.attendanceId ? await db.assemblyAttendance.findUnique({ where: { id: observer.attendanceId } }) : null;
      if (seat?.status !== AssemblyAttendanceStatus.ADMITTED) issues.push(`${BOARD_ROLE_LABELS[observer.role]} از بین حاضرین نیست`);
    }
    return issues;
  }

  private async requireBoardFormed(ctx: AssemblyContext) {
    const issues = await this.boardIssues(ctx);
    if (issues.length) throw new ConflictException(issues);
  }

  // ── decisions confirmed by the chair ────────────────────────────────────────

  private recorderRole(ctx: AssemblyContext): string {
    if (ctx.can.controller) return 'CONTROLLER';
    const secretary = ctx.board.find((item) => item.role === AssemblyBoardRole.SECRETARY && item.phone === ctx.actor.phone && item.confirmedAt);
    if (secretary) return 'SECRETARY';
    throw new ForbiddenException('ثبت تصمیم با منشی جلسه یا کنترل‌کننده فعال است');
  }

  async recordDecision(actor: AssemblyActor, assemblyId: string, body: DecisionDto) {
    const ctx = await this.access.load(actor, assemblyId);
    const session = this.liveSession(ctx, [AssemblySessionStatus.OPEN, AssemblySessionStatus.SUSPENDED]);
    await this.requireBoardFormed(ctx);
    const role = this.recorderRole(ctx);
    const type = body.type as AssemblyDecisionType;
    if (type === AssemblyDecisionType.RESUME && session.status !== AssemblySessionStatus.SUSPENDED) throw new ConflictException('جلسه در حالت تعلیق نیست');
    if (type !== AssemblyDecisionType.RESUME && session.status === AssemblySessionStatus.SUSPENDED) throw new ConflictException('در حالت تعلیق فقط تصمیم ادامه یا ختم رأی‌گیری قابل ثبت است');
    const payload = await this.validateDecision(ctx, type, body);
    const pending = await this.prisma.assemblyDecision.count({ where: { sessionId: session.id, type, status: AssemblyDecisionStatus.PENDING } });
    if (pending) throw new ConflictException('تصمیم هم‌نوع دیگری در انتظار تأیید رئیس است');
    const decision = await this.prisma.$transaction(async (tx) => {
      const row = await tx.assemblyDecision.create({
        data: {
          assemblyId,
          sessionId: session.id,
          parkId: ctx.assembly.parkId,
          type,
          payload: payload as Prisma.InputJsonValue,
          reason: body.reason,
          recordedByPhone: actor.phone,
          recordedByName: ctx.actor.name,
          recordedByRole: role,
        },
      });
      await this.access.event(tx, ctx, 'DECISION_RECORDED', { after: { decisionId: row.id, type, payload }, reason: body.reason, actorRole: role });
      return row;
    });
    return toWire(decision);
  }

  private async validateDecision(ctx: AssemblyContext, type: AssemblyDecisionType, body: Partial<DecisionDto>, db: Db = this.prisma): Promise<Record<string, unknown>> {
    const session = ctx.session!;
    switch (type) {
      case AssemblyDecisionType.CONTROLLER: {
        if (!body.boardRole) throw new BadRequestException('سمت کنترل‌کننده را انتخاب کنید');
        const target = ctx.board.find((item) => item.role === body.boardRole);
        if (!target?.confirmedAt) throw new BadRequestException('کنترل‌کننده باید از اعضای تأییدشده هیئت‌رئیسه باشد');
        if (body.emergencyStopRole && body.emergencyStopRole === body.boardRole) throw new BadRequestException('عضو توقف اضطراری باید غیر از کنترل‌کننده باشد');
        return { boardRole: body.boardRole, emergencyStopRole: body.emergencyStopRole ?? null };
      }
      case AssemblyDecisionType.RESUME: {
        if (body.connectionRetested !== true) throw new BadRequestException('ادامه فقط پس از آزمون دوباره ارتباط ممکن است');
        const action = body.resumeAction ?? 'CONTINUE';
        const liveRounds = await db.assemblyVoteRound.count({ where: { sessionId: session.id, status: AssemblyRoundStatus.SUSPENDED } });
        if (action === 'CONTINUE' && liveRounds && !body.extendMinutes) throw new BadRequestException('برای ادامه رأی‌گیری، مهلت جدید را تعیین کنید');
        return { connectionRetested: true, resumeAction: action, extendMinutes: body.extendMinutes ?? null };
      }
      case AssemblyDecisionType.AGENDA_REMOVE: {
        const item = body.agendaItemId ? await db.assemblyAgendaItem.findFirst({ where: { id: body.agendaItemId, assemblyId: ctx.assembly.id } }) : null;
        if (!item) throw new NotFoundException('دستور جلسه یافت نشد');
        if (!UNRESOLVED.includes(item.status)) throw new ConflictException('این دستور قابل خارج‌شدن از دستور جلسه نیست');
        return { agendaItemId: item.id, title: item.title };
      }
      case AssemblyDecisionType.RECESS: {
        if (!body.resumeAt) throw new BadRequestException('زمان ادامه جلسه پس از تنفس باید در همان مجمع تعیین شود');
        const resumeAt = new Date(body.resumeAt);
        const maxDays = ctx.rules?.recess.maxDays ?? 14;
        if (resumeAt.getTime() <= Date.now()) throw new BadRequestException('زمان ادامه باید در آینده باشد');
        if (resumeAt.getTime() > Date.now() + maxDays * 86_400_000) throw new BadRequestException(`تنفس حداکثر ${maxDays} روز است`);
        const live = await db.assemblyVoteRound.count({ where: { sessionId: session.id, status: { not: AssemblyRoundStatus.CLOSED } } });
        if (live) throw new ConflictException('پیش از اعلام تنفس، رأی‌گیری باز را ببندید');
        const open = await db.assemblyAgendaItem.findMany({ where: { assemblyId: ctx.assembly.id, status: { in: [...UNRESOLVED, AssemblyAgendaStatus.VOTING] } }, select: { id: true, title: true, status: true } });
        const voting = open.filter((item) => item.status === AssemblyAgendaStatus.VOTING);
        if (voting.length) throw new ConflictException(`نتیجه رأی‌گیری «${voting[0].title}» هنوز تأیید نشده است`);
        const defer = new Set(body.deferItemIds ?? []);
        const missing = open.filter((item) => !defer.has(item.id));
        if (missing.length) {
          throw new BadRequestException(`تکلیف هر دستور باید روشن باشد (رأی‌گیری، خروج با دلیل یا انتقال به پس از تنفس): ${missing.map((item) => item.title).join('، ')}`);
        }
        const unknown = [...defer].filter((id) => !open.some((item) => item.id === id));
        if (unknown.length) throw new BadRequestException('برخی دستورهای انتخاب‌شده قابل انتقال نیستند');
        if (!open.length) throw new BadRequestException('دستوری برای انتقال به پس از تنفس باقی نمانده است؛ جلسه را ختم کنید');
        return { resumeAt: resumeAt.toISOString(), deferItemIds: [...defer] };
      }
      case AssemblyDecisionType.END_SESSION: {
        const live = await db.assemblyVoteRound.count({ where: { sessionId: session.id, status: { not: AssemblyRoundStatus.CLOSED } } });
        if (live) throw new ConflictException('رأی‌گیری باز وجود دارد');
        const open = await db.assemblyAgendaItem.findMany({ where: { assemblyId: ctx.assembly.id, status: { in: [...UNRESOLVED, AssemblyAgendaStatus.VOTING] } }, select: { title: true } });
        if (open.length) throw new ConflictException(`تکلیف این دستورها روشن نیست: ${open.map((item) => item.title).join('، ')}`);
        return {};
      }
      case AssemblyDecisionType.OBJECTION: {
        const seat = body.attendanceId ? await db.assemblyAttendance.findFirst({ where: { id: body.attendanceId, sessionId: session.id } }) : null;
        if (!seat || seat.objectionStatus !== AssemblyObjectionStatus.OPEN) throw new NotFoundException('اعتراض باز برای این حضور یافت نشد');
        const ballots = await db.assemblyVoteRound.count({ where: { sessionId: session.id } });
        if (ballots) throw new ConflictException('پس از آغاز رأی‌گیری، سهام حاضرین تغییر نمی‌کند');
        if (body.accept && body.votingShares === undefined && body.baseVotes === undefined) throw new BadRequestException('مقادیر اصلاحی را وارد کنید');
        return { attendanceId: seat.id, accept: Boolean(body.accept), votingShares: body.votingShares ?? null, baseVotes: body.baseVotes ?? null };
      }
      default:
        throw new BadRequestException('نوع تصمیم نامعتبر است');
    }
  }

  async confirmDecision(actor: AssemblyActor, assemblyId: string, decisionId: string) {
    const ctx = await this.access.load(actor, assemblyId);
    const chair = this.access.requireBoardRole(ctx, [AssemblyBoardRole.CHAIR], 'تصمیم‌ها با تأیید رئیس جلسه اجرا می‌شوند');
    const decision = await this.prisma.assemblyDecision.findFirst({ where: { id: decisionId, assemblyId, sessionId: ctx.session?.id } });
    if (!decision) throw new NotFoundException('تصمیم یافت نشد');
    if (decision.status !== AssemblyDecisionStatus.PENDING) throw new ConflictException('این تصمیم قبلاً تعیین تکلیف شده است');
    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.assemblyDecision.updateMany({
        where: { id: decision.id, status: AssemblyDecisionStatus.PENDING },
        data: { status: AssemblyDecisionStatus.APPLIED, confirmedByPhone: chair.phone, confirmedAt: new Date() },
      });
      if (claimed.count !== 1) throw new ConflictException('این تصمیم قبلاً تعیین تکلیف شده است');
      // Re-validated inside the transaction: state may have changed since it was recorded.
      const payload = await this.validateDecision(ctx, decision.type, { ...(decision.payload as Record<string, unknown>), reason: decision.reason } as Partial<DecisionDto>, tx);
      await this.applyDecision(tx, ctx, decision, payload, chair.phone);
    });
    return { ok: true };
  }

  async rejectDecision(actor: AssemblyActor, assemblyId: string, decisionId: string, reason: string) {
    const ctx = await this.access.load(actor, assemblyId);
    this.access.requireBoardRole(ctx, [AssemblyBoardRole.CHAIR], 'رد تصمیم با رئیس جلسه است');
    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.assemblyDecision.updateMany({
        where: { id: decisionId, assemblyId, status: AssemblyDecisionStatus.PENDING },
        data: { status: AssemblyDecisionStatus.REJECTED, rejectedReason: reason, confirmedByPhone: actor.phone, confirmedAt: new Date() },
      });
      if (updated.count !== 1) throw new NotFoundException('تصمیم در انتظار یافت نشد');
      await this.access.event(tx, ctx, 'DECISION_REJECTED', { after: { decisionId }, reason });
    });
    return { ok: true };
  }

  private async applyDecision(tx: Prisma.TransactionClient, ctx: AssemblyContext, decision: AssemblyDecision, payload: Record<string, unknown>, chairPhone: string) {
    const session = ctx.session!;
    const now = new Date();
    switch (decision.type) {
      case AssemblyDecisionType.CONTROLLER: {
        const role = payload.boardRole as AssemblyBoardRole;
        const target = ctx.board.find((item) => item.role === role)!;
        const previous = await tx.assemblyControllerAssignment.findFirst({ where: { sessionId: session.id, endedAt: null } });
        if (previous) await tx.assemblyControllerAssignment.update({ where: { id: previous.id }, data: { endedAt: now, endReason: 'REPLACED' } });
        await tx.assemblyControllerAssignment.create({
          data: {
            sessionId: session.id,
            parkId: ctx.assembly.parkId,
            boardRole: role,
            name: target.name,
            phone: target.phone,
            emergencyStopRole: (payload.emergencyStopRole as AssemblyBoardRole | null) ?? null,
            reason: decision.reason,
            recordedByPhone: decision.recordedByPhone,
            confirmedByPhone: chairPhone,
          },
        });
        await this.access.event(tx, ctx, 'CONTROLLER_APPOINTED', {
          before: previous && { name: previous.name, role: previous.boardRole, phone: previous.phone },
          after: { name: target.name, role, phone: target.phone, emergencyStopRole: payload.emergencyStopRole ?? null },
          reason: decision.reason,
          confirmerPhone: chairPhone,
          public: true,
        });
        return;
      }
      case AssemblyDecisionType.RESUME: {
        const action = payload.resumeAction as 'CONTINUE' | 'CLOSE_BALLOTS';
        await tx.assemblySession.update({
          where: { id: session.id },
          data: { status: AssemblySessionStatus.OPEN, suspendedAt: null, suspensionReason: null, connectionStatus: AssemblyConnectionStatus.CONNECTED, connectionUpdatedAt: now },
        });
        if (action === 'CLOSE_BALLOTS') await this.voting.closeSuspendedRounds(tx, ctx, chairPhone);
        else await this.voting.resumeRounds(tx, session.id, Number(payload.extendMinutes ?? 0));
        await this.access.event(tx, ctx, 'SESSION_RESUMED', { after: payload, reason: decision.reason, confirmerPhone: chairPhone, public: true });
        return;
      }
      case AssemblyDecisionType.AGENDA_REMOVE: {
        await tx.assemblyAgendaItem.update({ where: { id: payload.agendaItemId as string }, data: { status: AssemblyAgendaStatus.REMOVED, outcomeReason: decision.reason } });
        await this.access.event(tx, ctx, 'AGENDA_ITEM_REMOVED', { after: payload, reason: decision.reason, confirmerPhone: chairPhone, public: true });
        return;
      }
      case AssemblyDecisionType.RECESS: {
        const ids = payload.deferItemIds as string[];
        await tx.assemblyAgendaItem.updateMany({ where: { id: { in: ids } }, data: { status: AssemblyAgendaStatus.DEFERRED, outcomeReason: decision.reason } });
        await tx.assemblySession.update({ where: { id: session.id }, data: { status: AssemblySessionStatus.RECESSED, recessUntil: new Date(payload.resumeAt as string), endedAt: now } });
        await tx.assembly.update({ where: { id: ctx.assembly.id }, data: { status: AssemblyStatus.RECESS } });
        await this.endSessionAccess(tx, ctx, 'SESSION_RECESSED', false);
        await this.access.event(tx, ctx, 'RECESS_DECLARED', { after: payload, reason: decision.reason, confirmerPhone: chairPhone, public: true });
        return;
      }
      case AssemblyDecisionType.END_SESSION: {
        await tx.assemblySession.update({ where: { id: session.id }, data: { status: AssemblySessionStatus.ENDED, endedAt: now } });
        await tx.assembly.update({ where: { id: ctx.assembly.id }, data: { status: AssemblyStatus.ENDED, endedAt: now } });
        await this.endSessionAccess(tx, ctx, 'SESSION_ENDED', true);
        await this.access.event(tx, ctx, 'SESSION_ENDED', { reason: decision.reason, confirmerPhone: chairPhone, public: true });
        return;
      }
      case AssemblyDecisionType.OBJECTION: {
        const seat = await tx.assemblyAttendance.findUniqueOrThrow({ where: { id: payload.attendanceId as string } });
        const accept = payload.accept === true;
        const shares = payload.votingShares !== null && payload.votingShares !== undefined ? BigInt(payload.votingShares as string) : seat.sharesSnapshot;
        const votes = payload.baseVotes !== null && payload.baseVotes !== undefined ? BigInt(payload.baseVotes as string) : seat.baseVotesSnapshot;
        await tx.assemblyAttendance.update({
          where: { id: seat.id },
          data: {
            objectionStatus: accept ? AssemblyObjectionStatus.ACCEPTED : AssemblyObjectionStatus.DISMISSED,
            objectionNote: decision.reason,
            ...(accept ? { sharesSnapshot: shares, baseVotesSnapshot: votes, detailsConfirmedAt: null } : {}),
          },
        });
        if (accept) {
          const member = await tx.assemblyMember.findUniqueOrThrow({ where: { id: seat.memberId } });
          await tx.assemblyMember.update({ where: { id: member.id }, data: { votingShares: shares, baseVotes: votes } });
          if (session.admissionClosedAt) {
            const [members, seats] = await Promise.all([
              tx.assemblyMember.findMany({ where: { parkId: ctx.assembly.parkId, isActive: true }, select: { votingShares: true } }),
              tx.assemblyAttendance.findMany({ where: { sessionId: session.id, status: AssemblyAttendanceStatus.ADMITTED }, select: { sharesSnapshot: true } }),
            ]);
            await tx.assemblySession.update({
              where: { id: session.id },
              data: {
                totalVotingShares: members.reduce((sum, row) => sum + row.votingShares, 0n),
                presentShares: seats.reduce((sum, row) => sum + row.sharesSnapshot, 0n),
              },
            });
          }
          await this.access.event(tx, ctx, 'SHARES_CORRECTED_BY_BOARD', {
            before: { votingShares: seat.sharesSnapshot, baseVotes: seat.baseVotesSnapshot, registry: { votingShares: member.votingShares, baseVotes: member.baseVotes } },
            after: { votingShares: shares, baseVotes: votes },
            reason: decision.reason,
            confirmerPhone: chairPhone,
          });
        } else {
          await this.access.event(tx, ctx, 'SHARES_OBJECTION_DISMISSED', { after: { attendanceId: seat.id }, reason: decision.reason, confirmerPhone: chairPhone });
        }
        return;
      }
    }
  }

  /**
   * The controller's power lapses with the session; proxies lose their temporary access. Board
   * members keep sign-in after the final session so they can confirm minutes and publish.
   */
  private async endSessionAccess(tx: Prisma.TransactionClient, ctx: AssemblyContext, reason: string, keepBoard: boolean) {
    const now = new Date();
    await tx.assemblyControllerAssignment.updateMany({ where: { sessionId: ctx.session!.id, endedAt: null }, data: { endedAt: now, endReason: reason } });
    const boardPhones = keepBoard ? ctx.board.map((member) => member.phone) : [];
    await tx.assemblyPortalSession.updateMany({
      where: { assemblyId: ctx.assembly.id, revokedAt: null, ...(boardPhones.length ? { phone: { notIn: boardPhones } } : {}) },
      data: { revokedAt: now },
    });
  }

  // ── controller powers: connection state and suspension ──────────────────────

  async setConnection(actor: AssemblyActor, assemblyId: string, status: AssemblyConnectionStatus, note?: string) {
    const ctx = await this.access.load(actor, assemblyId);
    this.access.requireController(ctx);
    const session = this.liveSession(ctx, [AssemblySessionStatus.OPEN, AssemblySessionStatus.SUSPENDED]);
    await this.prisma.$transaction(async (tx) => {
      await tx.assemblySession.update({ where: { id: session.id }, data: { connectionStatus: status, connectionUpdatedAt: new Date() } });
      await this.access.event(tx, ctx, 'CONNECTION_STATUS', { before: { status: session.connectionStatus }, after: { status }, reason: note, public: true });
      // An effective break with the chair suspends the session at once (appendix 08).
      if (status === AssemblyConnectionStatus.DISCONNECTED && session.status === AssemblySessionStatus.OPEN) {
        await this.suspendInTx(tx, ctx, note || 'قطع ارتباط مؤثر با رئیس جلسه');
      }
    });
    return { ok: true };
  }

  async suspend(actor: AssemblyActor, assemblyId: string, reason: string) {
    const ctx = await this.access.load(actor, assemblyId);
    if (!ctx.can.controller && !ctx.can.emergencyStopper) throw new ForbiddenException('تعلیق با کنترل‌کننده یا عضو تعیین‌شده برای توقف اضطراری است');
    this.liveSession(ctx, [AssemblySessionStatus.OPEN]);
    await this.prisma.$transaction((tx) => this.suspendInTx(tx, ctx, reason));
    return { ok: true };
  }

  private async suspendInTx(tx: Prisma.TransactionClient, ctx: AssemblyContext, reason: string) {
    const now = new Date();
    const updated = await tx.assemblySession.updateMany({
      where: { id: ctx.session!.id, status: AssemblySessionStatus.OPEN },
      data: { status: AssemblySessionStatus.SUSPENDED, suspendedAt: now, suspensionReason: reason },
    });
    if (updated.count !== 1) throw new ConflictException('جلسه در حال حاضر باز نیست');
    // Recorded votes stay; new votes, progress and finalisation stop until an authorised resume.
    await tx.assemblyVoteRound.updateMany({ where: { sessionId: ctx.session!.id, status: AssemblyRoundStatus.OPEN }, data: { status: AssemblyRoundStatus.SUSPENDED, suspendedAt: now } });
    await this.access.event(tx, ctx, 'SESSION_SUSPENDED', { reason, actorRole: ctx.can.controller ? 'CONTROLLER' : 'EMERGENCY_STOP', public: true });
  }

  // ── checklists ──────────────────────────────────────────────────────────────

  private ceremonyVersion(items: Array<{ version: number }>): number {
    return items.reduce((sum, item) => sum + item.version, 0);
  }

  async updateChecklistItem(actor: AssemblyActor, assemblyId: string, itemId: string, body: ChecklistUpdateDto) {
    const ctx = await this.access.load(actor, assemblyId);
    const session = this.liveSession(ctx, [AssemblySessionStatus.OPEN]);
    await this.requireBoardFormed(ctx);
    const recorder = ctx.board.find((member) => member.phone === actor.phone && member.confirmedAt && member.role === AssemblyBoardRole.SECRETARY);
    if (!recorder && !ctx.can.controller) throw new ForbiddenException('ثبت بندهای چک‌لیست با منشی جلسه یا کنترل‌کننده است');
    const item = await this.prisma.assemblyChecklistItem.findFirst({ where: { id: itemId, assemblyId } });
    if (!item) throw new NotFoundException('بند چک‌لیست یافت نشد');
    const issue = checklistUpdateIssue(item, body.status, body.note);
    if (issue) throw new BadRequestException(issue);

    if (item.scope === AssemblyChecklistScope.CEREMONY) {
      if (item.sessionId !== session.id) throw new ConflictException('این چک‌لیست متعلق به جلسه جاری نیست');
    } else {
      const agenda = await this.prisma.assemblyAgendaItem.findUniqueOrThrow({ where: { id: item.agendaItemId! } });
      const editable: AssemblyAgendaStatus[] = [AssemblyAgendaStatus.PENDING, AssemblyAgendaStatus.UNDER_REVIEW];
      if (!editable.includes(agenda.status)) throw new ConflictException('چک‌لیست این دستور پس از ختم بررسی قابل تغییر نیست');
      if (body.status === AssemblyChecklistStatus.DONE) await this.assertEvidence(ctx, item.key, agenda, body.documentId);
    }
    if (body.documentId) {
      const document = await this.prisma.assemblyDocument.count({ where: { id: body.documentId, assemblyId } });
      if (!document) throw new NotFoundException('مستند انتخاب‌شده در این پرونده نیست');
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.assemblyChecklistItem.update({
        where: { id: item.id },
        data: {
          status: body.status,
          note: body.note ?? null,
          documentId: body.documentId ?? item.documentId,
          recordedByPhone: actor.phone,
          recordedByName: ctx.actor.name,
          recordedAt: new Date(),
          version: { increment: 1 },
        },
      });
      // Any change after confirmation makes earlier confirmations stale (they name the old version).
      if (item.agendaItemId) await tx.assemblyAgendaItem.update({ where: { id: item.agendaItemId }, data: { version: { increment: 1 } } });
      await this.access.event(tx, ctx, 'CHECKLIST_UPDATED', { before: { status: item.status, note: item.note }, after: { key: item.key, status: body.status, note: body.note ?? null }, actorRole: recorder ? 'SECRETARY' : 'CONTROLLER' });
    });
    return { ok: true };
  }

  /** A financial-statements ballot never opens on an uploaded file alone: the reading is recorded too. */
  private async assertEvidence(ctx: AssemblyContext, key: string, agenda: { id: string; reportReadAt: Date | null }, documentId?: string) {
    if (key === 'AUDITOR_REPORT_FILE') {
      const file = await this.prisma.assemblyDocument.count({
        where: { assemblyId: ctx.assembly.id, kind: AssemblyDocumentKind.AUDITOR_REPORT, ...(documentId ? { id: documentId } : { agendaItemId: agenda.id }) },
      });
      if (!file) throw new BadRequestException('فایل گزارش بازرس برای این دستور بارگذاری نشده است');
    }
    if (key === 'AUDITOR_REPORT_READ' && !agenda.reportReadAt) {
      throw new BadRequestException('قرائت گزارش بازرس توسط منشی ثبت نشده است');
    }
  }

  async confirmCeremony(actor: AssemblyActor, assemblyId: string, comment?: string) {
    const ctx = await this.access.load(actor, assemblyId);
    const session = this.liveSession(ctx, [AssemblySessionStatus.OPEN]);
    await this.requireBoardFormed(ctx);
    const member = this.access.requireBoardRole(ctx, CONFIRMERS.wholeBoard);
    const items = await this.prisma.assemblyChecklistItem.findMany({ where: { sessionId: session.id, scope: AssemblyChecklistScope.CEREMONY } });
    const blocking = blockingChecklistItems(items);
    if (blocking.length) throw new ConflictException(`بندهای الزامی تشریفات کامل نیست: ${blocking.map((item) => item.title).join('، ')}`);
    await this.confirm(ctx, SUBJECT.ceremony, session.id, this.ceremonyVersion(items), member.role, comment);
    return { ok: true };
  }

  async ceremonyState(ctx: AssemblyContext, db: Db = this.prisma) {
    if (!ctx.session) return { complete: false, missing: [] as AssemblyBoardRole[], blocking: [] as string[], version: 0 };
    const items = await db.assemblyChecklistItem.findMany({ where: { sessionId: ctx.session.id, scope: AssemblyChecklistScope.CEREMONY } });
    const version = this.ceremonyVersion(items);
    const confirmations = await db.assemblyConfirmation.findMany({ where: { subject: SUBJECT.ceremony, subjectId: ctx.session.id } });
    const missing = missingConfirmers(CONFIRMERS.wholeBoard, confirmations, version);
    const blocking = blockingChecklistItems(items).map((item) => item.title);
    return { complete: items.length > 0 && !missing.length && !blocking.length, missing, blocking, version };
  }

  private async confirm(ctx: AssemblyContext, subject: string, subjectId: string, version: number, role: AssemblyBoardRole, comment?: string, db: Db = this.prisma) {
    try {
      await db.assemblyConfirmation.create({
        data: {
          assemblyId: ctx.assembly.id,
          parkId: ctx.assembly.parkId,
          sessionId: ctx.session?.id ?? null,
          subject,
          subjectId,
          subjectVersion: version,
          boardRole: role,
          actorPhone: ctx.actor.phone,
          actorName: ctx.actor.name,
          comment: comment ?? null,
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new ConflictException('این نسخه را قبلاً تأیید کرده‌اید');
      throw error;
    }
    await this.access.event(db, ctx, 'CONFIRMED', { after: { subject, subjectId, version, role }, reason: comment ?? null });
  }

  // ── agenda review ───────────────────────────────────────────────────────────

  private async requireExecutiveReady(ctx: AssemblyContext) {
    await this.requireBoardFormed(ctx);
    if (!ctx.controller) throw new ConflictException('پیش از نخستین اقدام اجرایی، کنترل‌کننده سامانه با تصمیم مجمع تعیین شود');
    const ceremony = await this.ceremonyState(ctx);
    if (!ceremony.complete) throw new ConflictException('چک‌لیست تشریفات کامل و تأیید نشده است');
  }

  /** Chair and observers confirm entering, then closing, each agenda item on the same version. */
  async confirmAgendaStage(actor: AssemblyActor, assemblyId: string, itemId: string, stage: 'ENTER' | 'CLOSE', comment?: string) {
    const ctx = await this.access.load(actor, assemblyId);
    const session = this.liveSession(ctx, [AssemblySessionStatus.OPEN]);
    await this.requireExecutiveReady(ctx);
    const member = this.access.requireBoardRole(ctx, CONFIRMERS.presidium, 'ورود و ختم هر دستور با تأیید رئیس و ناظران است');
    const item = await this.prisma.assemblyAgendaItem.findFirst({ where: { id: itemId, assemblyId }, include: { checklist: true } });
    if (!item) throw new NotFoundException('دستور جلسه یافت نشد');

    if (stage === 'ENTER') {
      if (item.status !== AssemblyAgendaStatus.PENDING) throw new ConflictException('این دستور در انتظار ورود نیست');
      const earlier = await this.prisma.assemblyAgendaItem.findMany({ where: { assemblyId, sequence: { lt: item.sequence } }, select: { title: true, status: true } });
      const blocking = earlier.find((row) => !REVIEW_DONE.includes(row.status));
      if (blocking) throw new ConflictException(`دستورها به ترتیب رسیدگی می‌شوند؛ ابتدا «${blocking.title}» تعیین تکلیف شود`);
    } else {
      if (item.status !== AssemblyAgendaStatus.UNDER_REVIEW) throw new ConflictException('این دستور در حال بررسی نیست');
      const blocking = blockingChecklistItems(item.checklist);
      if (blocking.length) throw new ConflictException(`بند الزامی ناقص مرحله را مسدود می‌کند: ${blocking.map((row) => row.title).join('، ')}`);
    }

    const subject = stage === 'ENTER' ? SUBJECT.agendaEnter : SUBJECT.agendaClose;
    await this.prisma.$transaction(async (tx) => {
      await this.confirm(ctx, subject, item.id, item.version, member.role, comment, tx);
      const confirmations = await tx.assemblyConfirmation.findMany({ where: { subject, subjectId: item.id } });
      if (missingConfirmers(CONFIRMERS.presidium, confirmations, item.version).length) return;
      if (stage === 'ENTER') {
        await tx.assemblyAgendaItem.update({ where: { id: item.id }, data: { status: AssemblyAgendaStatus.UNDER_REVIEW, reviewSessionId: session.id } });
        await this.access.event(tx, ctx, 'AGENDA_REVIEW_OPENED', { after: { agendaItemId: item.id, title: item.title, version: item.version }, public: true });
      } else if (item.decisionMode === AssemblyDecisionMode.NO_VOTE) {
        await tx.assemblyAgendaItem.update({ where: { id: item.id }, data: { status: AssemblyAgendaStatus.VOTED, result: AssemblyAgendaResult.NOTED } });
        await this.access.event(tx, ctx, 'AGENDA_NOTED', { after: { agendaItemId: item.id, title: item.title }, public: true });
      } else {
        await tx.assemblyAgendaItem.update({ where: { id: item.id }, data: { status: AssemblyAgendaStatus.REVIEWED } });
        await this.access.event(tx, ctx, 'AGENDA_REVIEW_CLOSED', { after: { agendaItemId: item.id, title: item.title, version: item.version }, public: true });
      }
    });
    return { ok: true };
  }

  /** Secretary's record. Editing text or reasons bumps the version and voids earlier confirmations. */
  async recordDeliberation(actor: AssemblyActor, assemblyId: string, itemId: string, body: AgendaDeliberationDto) {
    const ctx = await this.access.load(actor, assemblyId);
    this.liveSession(ctx, [AssemblySessionStatus.OPEN]);
    this.access.requireBoardRole(ctx, [AssemblyBoardRole.SECRETARY], 'ثبت متن و مذاکرات با منشی جلسه است');
    const item = await this.prisma.assemblyAgendaItem.findFirst({ where: { id: itemId, assemblyId } });
    if (!item) throw new NotFoundException('دستور جلسه یافت نشد');
    const editable: AssemblyAgendaStatus[] = [AssemblyAgendaStatus.UNDER_REVIEW, AssemblyAgendaStatus.REVIEWED];
    if (!editable.includes(item.status)) throw new ConflictException('پس از شروع رأی‌گیری، بازنویسی متن ممنوع است');
    const rounds = await this.prisma.assemblyVoteRound.count({ where: { agendaItemId: item.id } });
    if (rounds) throw new ConflictException('پس از شروع رأی‌گیری، بازنویسی متن ممنوع است');
    const textChanged = body.proposalText !== undefined && body.proposalText !== item.proposalText;
    if (textChanged && !body.reason) throw new BadRequestException('اصلاح متن پیشنهاد پیش از رأی‌گیری با ذکر دلیل ممکن است');

    const history = Array.isArray(item.history) ? (item.history as Prisma.JsonArray) : [];
    const entry = {
      at: new Date().toISOString(),
      by: actor.phone,
      byName: ctx.actor.name,
      version: item.version + 1,
      reason: body.reason ?? null,
      ...(textChanged ? { before: item.proposalText, after: body.proposalText } : {}),
    };
    await this.prisma.$transaction(async (tx) => {
      await tx.assemblyAgendaItem.update({
        where: { id: item.id },
        data: {
          proposalText: body.proposalText ?? undefined,
          boardReport: body.boardReport ?? undefined,
          expertReport: body.expertReport ?? undefined,
          opinions: body.opinions ?? undefined,
          deliberationSummary: body.deliberationSummary ?? undefined,
          reportReadAt: body.markReportRead ? new Date() : undefined,
          version: { increment: 1 },
          history: [...history, entry] as Prisma.InputJsonValue,
          // A reviewed item that is edited goes back for a new closing confirmation.
          status: AssemblyAgendaStatus.UNDER_REVIEW,
        },
      });
      await this.access.event(tx, ctx, textChanged ? 'PROPOSAL_TEXT_AMENDED' : 'DELIBERATION_RECORDED', {
        before: textChanged ? { proposalText: item.proposalText } : undefined,
        after: { agendaItemId: item.id, version: item.version + 1, ...(textChanged ? { proposalText: body.proposalText } : {}), reportRead: Boolean(body.markReportRead) },
        reason: body.reason ?? null,
        actorRole: 'SECRETARY',
      });
    });
    return { ok: true, version: item.version + 1 };
  }

  /** External permits some resolutions need, entered once obtained. */
  async setFollowUps(actor: AssemblyActor, assemblyId: string, itemId: string, followUps: FollowUpDto[]) {
    const ctx = await this.access.load(actor, assemblyId);
    const secretary = ctx.board.some((member) => member.phone === actor.phone && member.role === AssemblyBoardRole.SECRETARY && member.confirmedAt);
    if (!secretary && !(ctx.can.manager && !ctx.can.superAdmin)) throw new ForbiddenException('ثبت پیگیری‌ها با منشی یا مدیر شرکت است');
    const item = await this.prisma.assemblyAgendaItem.findFirst({ where: { id: itemId, assemblyId } });
    if (!item) throw new NotFoundException('دستور جلسه یافت نشد');
    if (item.result !== AssemblyAgendaResult.APPROVED) throw new ConflictException('پیگیری فقط برای مصوبات ثبت می‌شود');
    for (const followUp of followUps) {
      if (followUp.fileId && !(await this.prisma.assemblyDocument.count({ where: { id: followUp.fileId, assemblyId } }))) {
        throw new NotFoundException('مستند پیگیری در این پرونده نیست');
      }
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.assemblyAgendaItem.update({ where: { id: item.id }, data: { followUps: followUps as unknown as Prisma.InputJsonValue } });
      await this.access.event(tx, ctx, 'FOLLOW_UPS_UPDATED', { before: item.followUps, after: followUps });
    });
    return { ok: true };
  }

  /** The chair notifies the resolutions; members of the company then see the published result. */
  async publish(actor: AssemblyActor, assemblyId: string) {
    const ctx = await this.access.load(actor, assemblyId);
    const chair = ctx.board.find((member) => member.role === AssemblyBoardRole.CHAIR);
    if (!chair || chair.phone !== actor.phone) throw new ForbiddenException('ابلاغ مصوبات با رئیس مجمع است');
    if (ctx.assembly.status !== AssemblyStatus.ENDED) throw new ConflictException('مصوبات پس از ختم جلسه ابلاغ می‌شود');
    const minutes = await this.prisma.assemblyMinutes.findFirst({ where: { assemblyId, status: { in: ['BOARD_CONFIRMED', 'SIGNED', 'REGISTERED'] } } });
    if (!minutes) throw new ConflictException('پیش‌نویس صورتجلسه هنوز به تأیید هیئت‌رئیسه نرسیده است');
    const members = await this.prisma.assemblyMember.findMany({
      where: { parkId: ctx.assembly.parkId, isActive: true },
      select: { userId: true, phoneNumber: true, factory: { select: { managerId: true } } },
    });
    const userIds = [...new Set(members.flatMap((member) => [member.userId, member.factory?.managerId]).filter((id): id is string => Boolean(id)))];
    await this.prisma.$transaction(async (tx) => {
      await tx.assembly.update({ where: { id: assemblyId }, data: { status: AssemblyStatus.PUBLISHED, publishedAt: new Date(), publishedByPhone: actor.phone } });
      await tx.assemblyPortalSession.updateMany({ where: { assemblyId, revokedAt: null }, data: { revokedAt: new Date() } });
      if (userIds.length) {
        await tx.notification.createMany({
          data: userIds.map((userId) => ({ userId, title: 'ابلاغ مصوبات مجمع', body: `مصوبات «${ctx.assembly.title}» منتشر شد.`, type: 'INFO' as const })),
        });
      }
      await this.access.event(tx, ctx, 'RESOLUTIONS_PUBLISHED', { public: true });
    });
    await this.notifyPublished(ctx, members.map((member) => member.phoneNumber), userIds);
    return { ok: true };
  }

  /**
   * Every member hears of the publication by SMS at the phone in the registry, account or not; the
   * results are then read by logging in to the assembly portal with that phone. Best effort: the
   * publication stands whatever the SMS provider answers.
   */
  private async notifyPublished(ctx: AssemblyContext, phones: string[], notified: string[]) {
    const unique = [...new Set(phones.filter(Boolean))];
    if (!unique.length) return;
    const profile = await this.prisma.assemblyCompanyProfile.findUnique({ where: { parkId: ctx.assembly.parkId }, select: { companyName: true } });
    const park = profile ? null : await this.prisma.industrialPark.findUnique({ where: { id: ctx.assembly.parkId }, select: { name: true } });
    const company = profile?.companyName || park?.name || '—';
    // Accounts that own one of these numbers but are not linked to the membership see it in the app too.
    try {
      const others = await this.prisma.user.findMany({ where: { isActive: true, phoneNumber: { in: unique }, id: { notIn: notified } }, select: { id: true } });
      const copy = smsNotification('ASSEMBLY_RESULTS_PUBLISHED', [ctx.assembly.title, company]);
      if (copy && others.length) await this.prisma.notification.createMany({ data: others.map((user) => ({ userId: user.id, ...copy })) });
    } catch {
      /* non-blocking */
    }
    const results = await Promise.allSettled(unique.map((phone) => this.sms.sendTemplate(phone, 'ASSEMBLY_RESULTS_PUBLISHED', [ctx.assembly.title, company])));
    const failed = results.filter((result) => result.status === 'rejected').length;
    if (failed) this.logger.warn(`ASSEMBLY_RESULTS_PUBLISHED: ${failed}/${unique.length} SMS not sent for assembly ${ctx.assembly.id}`);
  }

  async seatsHeldBy(ctx: AssemblyContext): Promise<AssemblyAttendance[]> {
    return ctx.can.seats;
  }
}
