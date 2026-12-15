import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  Assembly,
  AssemblyAttendance,
  AssemblyAttendanceStatus,
  AssemblyAttendanceType,
  AssemblyBoardMember,
  AssemblyBoardRole,
  AssemblyControllerAssignment,
  AssemblySession,
  AssemblySessionStatus,
  AssemblyStatus,
  Prisma,
  Role,
} from '@prisma/client';
import { PrismaService } from '../core/prisma.service';
import { AssemblyActor } from './assembly.types';
import { AssemblyRulesProfile, parseRulesProfile } from './domain';

export type Db = Prisma.TransactionClient | PrismaService;

const LIVE_SESSION: AssemblySessionStatus[] = [AssemblySessionStatus.ADMISSION, AssemblySessionStatus.OPEN, AssemblySessionStatus.SUSPENDED];

export type AssemblyCapabilities = {
  superAdmin: boolean;
  /** Service-company manager: the park manager of the assembly's park (or the association). */
  manager: boolean;
  operator: boolean;
  boardRoles: AssemblyBoardRole[];
  controller: boolean;
  emergencyStopper: boolean;
  /** Admitted seats this person holds in the current session (own or by proxy). */
  seats: AssemblyAttendance[];
  /** Registry members linked to this user account (principal shareholders). */
  memberIds: string[];
};

export type AssemblyContext = {
  actor: AssemblyActor;
  assembly: Assembly;
  session: AssemblySession | null;
  board: AssemblyBoardMember[];
  controller: AssemblyControllerAssignment | null;
  rules: AssemblyRulesProfile | null;
  can: AssemblyCapabilities;
};

/**
 * Single place where "who may do what in which assembly" is decided. Lookups are always scoped
 * to the assembly's park (the company key): an actor without any standing in an assembly gets
 * 404, so another company's file is neither shown nor confirmed to exist.
 */
@Injectable()
export class AssemblyAccessService {
  constructor(private readonly prisma: PrismaService) {}

  async managedParkIds(actor: AssemblyActor, db: Db = this.prisma): Promise<string[] | 'ALL'> {
    if (actor.portalAssemblyId || !actor.userId) return [];
    if (actor.role === Role.SUPER_ADMIN) return 'ALL';
    if (actor.role !== Role.PARK_MANAGER) return [];
    const parks = await db.industrialPark.findMany({ where: { managers: { some: { id: actor.userId } } }, select: { id: true } });
    return parks.map((park) => park.id);
  }

  async assertManagesPark(actor: AssemblyActor, parkId: string, db: Db = this.prisma): Promise<void> {
    const parks = await this.managedParkIds(actor, db);
    if (parks !== 'ALL' && !parks.includes(parkId)) throw new NotFoundException('شرکت یافت نشد');
  }

  async linkedMemberIds(actor: AssemblyActor, parkId: string, db: Db = this.prisma): Promise<string[]> {
    // A portal actor proved only their phone: they act for the members registered under it.
    if (actor.portalAssemblyId) {
      if (!actor.phone) return [];
      const byPhone = await db.assemblyMember.findMany({ where: { parkId, isActive: true, phoneNumber: actor.phone }, select: { id: true } });
      return byPhone.map((member) => member.id);
    }
    if (!actor.userId) return [];
    const members = await db.assemblyMember.findMany({
      where: { parkId, isActive: true, OR: [{ userId: actor.userId }, { factory: { managerId: actor.userId } }] },
      select: { id: true },
    });
    return members.map((member) => member.id);
  }

  async load(actor: AssemblyActor, assemblyId: string, db: Db = this.prisma): Promise<AssemblyContext> {
    if (actor.portalAssemblyId && actor.portalAssemblyId !== assemblyId) throw new NotFoundException('مجمع یافت نشد');
    const assembly = await db.assembly.findUnique({ where: { id: assemblyId } });
    if (!assembly) throw new NotFoundException('مجمع یافت نشد');

    const session = await db.assemblySession.findFirst({ where: { assemblyId }, orderBy: { sequence: 'desc' } });
    const [board, controller, operator, managed, memberIds, seats, everBoard] = await Promise.all([
      session ? db.assemblyBoardMember.findMany({ where: { sessionId: session.id }, orderBy: { role: 'asc' } }) : Promise.resolve([]),
      session ? db.assemblyControllerAssignment.findFirst({ where: { sessionId: session.id, endedAt: null } }) : Promise.resolve(null),
      actor.userId && !actor.portalAssemblyId ? db.assemblyOperator.count({ where: { assemblyId, userId: actor.userId } }) : Promise.resolve(0),
      this.managedParkIds(actor, db),
      this.linkedMemberIds(actor, assembly.parkId, db),
      session && LIVE_SESSION.includes(session.status)
        ? db.assemblyAttendance.findMany({ where: { sessionId: session.id, actorPhone: actor.phone, status: AssemblyAttendanceStatus.ADMITTED } })
        : Promise.resolve([] as AssemblyAttendance[]),
      db.assemblyBoardMember.count({ where: { phone: actor.phone, session: { assemblyId } } }),
    ]);

    // After publication the board's work is done: a phone-only login then reads the results like any member.
    const boardClosed = Boolean(actor.portalAssemblyId) && assembly.status === AssemblyStatus.PUBLISHED;
    const boardRoles = boardClosed ? [] : board.filter((member) => member.phone === actor.phone).map((member) => member.role);
    const superAdmin = actor.role === Role.SUPER_ADMIN && !actor.portalAssemblyId;
    const can: AssemblyCapabilities = {
      superAdmin,
      manager: managed === 'ALL' || managed.includes(assembly.parkId),
      operator: operator > 0,
      boardRoles,
      controller: Boolean(controller && session && LIVE_SESSION.includes(session.status) && controller.phone === actor.phone),
      emergencyStopper: Boolean(controller?.emergencyStopRole && boardRoles.includes(controller.emergencyStopRole)),
      seats,
      memberIds,
    };

    // A proxy's standing ends with its session; principals keep access through their membership.
    const hasProxySeat = seats.some((seat) => seat.type !== AssemblyAttendanceType.PRINCIPAL);
    const pendingSeat = session && LIVE_SESSION.includes(session.status)
      ? await db.assemblyAttendance.count({ where: { sessionId: session.id, actorPhone: actor.phone, status: AssemblyAttendanceStatus.AWAITING_MEMBER } })
      : 0;
    const visible = can.manager || can.operator || everBoard > 0 || seats.length > 0 || hasProxySeat || pendingSeat > 0 || memberIds.length > 0;
    if (!visible) throw new NotFoundException('مجمع یافت نشد');

    const parsed = assembly.rulesSnapshot ? parseRulesProfile(assembly.rulesSnapshot) : null;
    const named = actor.portalAssemblyId ? { ...actor, name: await this.portalDisplayName(actor, assemblyId, board, seats, db) } : actor;
    return { actor: named, assembly, session, board, controller, rules: parsed && parsed.ok ? parsed.rules : null, can };
  }

  /**
   * People signed in by SMS have no account name: confirmations, checklist entries and the event
   * log carry the name registered for them in this assembly (board seat, then attendance).
   */
  private async portalDisplayName(actor: AssemblyActor, assemblyId: string, board: Array<{ phone: string; name: string }>, seats: AssemblyAttendance[], db: Db): Promise<string> {
    const fromBoard = board.find((member) => member.phone === actor.phone)?.name ?? seats[0]?.actorName;
    if (fromBoard) return fromBoard;
    const [boardRow, seat] = await Promise.all([
      db.assemblyBoardMember.findFirst({ where: { phone: actor.phone, session: { assemblyId } }, orderBy: { appointedAt: 'desc' }, select: { name: true } }),
      db.assemblyAttendance.findFirst({ where: { actorPhone: actor.phone, session: { assemblyId } }, orderBy: { admittedAt: 'desc' }, select: { actorName: true } }),
    ]);
    return boardRow?.name ?? seat?.actorName ?? actor.name;
  }

  // ── assertions ────────────────────────────────────────────────────────────

  requireManager(ctx: AssemblyContext): void {
    if (!ctx.can.manager) throw new ForbiddenException('این اقدام فقط برای مدیر شرکت خدماتی مجاز است');
  }

  requireManagerOrOperator(ctx: AssemblyContext): void {
    if (!ctx.can.manager && !ctx.can.operator) throw new ForbiddenException('این اقدام فقط برای اپراتور پذیرش یا مدیر شرکت مجاز است');
  }

  requireOperator(ctx: AssemblyContext): void {
    if (!ctx.can.operator && !(ctx.can.manager && !ctx.can.superAdmin)) {
      throw new ForbiddenException('پذیرش فقط توسط اپراتور تعیین‌شده انجام می‌شود');
    }
  }

  requireBoardRole(ctx: AssemblyContext, roles: readonly AssemblyBoardRole[], message?: string): AssemblyBoardMember {
    const member = ctx.board.find((item) => item.phone === ctx.actor.phone && roles.includes(item.role));
    if (!member) throw new ForbiddenException(message || 'این اقدام فقط برای عضو مربوط هیئت‌رئیسه مجاز است');
    if (!member.confirmedAt) throw new ForbiddenException('ابتدا سمت خود در هیئت‌رئیسه را تأیید کنید');
    return member;
  }

  /** The controller executes the session's agreed steps; nobody else holds that power. */
  requireController(ctx: AssemblyContext): AssemblyControllerAssignment {
    if (!ctx.controller) throw new ForbiddenException('کنترل‌کننده سامانه هنوز با تصمیم مجمع تعیین نشده است');
    if (!ctx.can.controller) throw new ForbiddenException('این اقدام فقط برای کنترل‌کننده فعال سامانه مجاز است');
    return ctx.controller;
  }

  requireLiveSession(ctx: AssemblyContext, statuses: AssemblySessionStatus[] = [AssemblySessionStatus.OPEN]): AssemblySession {
    if (!ctx.session || !statuses.includes(ctx.session.status)) {
      throw new ForbiddenException('این اقدام در وضعیت فعلی جلسه مجاز نیست');
    }
    return ctx.session;
  }

  async event(db: Db, ctx: AssemblyContext, type: string, data: {
    before?: unknown;
    after?: unknown;
    reason?: string | null;
    confirmerPhone?: string | null;
    actorRole?: string;
    public?: boolean;
    sessionId?: string | null;
  } = {}): Promise<void> {
    const toJson = (value: unknown) => (value === undefined ? undefined : (JSON.parse(JSON.stringify(value, (_key, item) => (typeof item === 'bigint' ? item.toString() : item))) as Prisma.InputJsonValue));
    await db.assemblyEvent.create({
      data: {
        assemblyId: ctx.assembly.id,
        parkId: ctx.assembly.parkId,
        sessionId: data.sessionId === undefined ? ctx.session?.id ?? null : data.sessionId,
        type,
        actorPhone: ctx.actor.phone,
        actorName: ctx.actor.name,
        actorUserId: ctx.actor.userId ?? null,
        actorRole: data.actorRole ?? this.describeRole(ctx),
        before: toJson(data.before),
        after: toJson(data.after),
        reason: data.reason ?? null,
        confirmerPhone: data.confirmerPhone ?? null,
        public: data.public ?? false,
      },
    });
  }

  describeRole(ctx: AssemblyContext): string {
    if (ctx.can.controller) return 'CONTROLLER';
    if (ctx.can.boardRoles.length) return ctx.can.boardRoles.join(',');
    if (ctx.can.operator) return 'OPERATOR';
    if (ctx.can.manager) return ctx.can.superAdmin ? 'ASSOCIATION' : 'MANAGER';
    if (ctx.can.seats.length) return 'SEAT_HOLDER';
    return 'MEMBER';
  }
}
