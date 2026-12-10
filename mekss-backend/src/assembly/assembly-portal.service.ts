import { BadRequestException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AssemblyOtpPurpose, AssemblyStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomInt } from 'crypto';
import { AuditService } from '../core/audit.service';
import { PrismaService } from '../core/prisma.service';
import { SmsGateway } from '../core/sms.gateway';
import { AssemblyActor, normalizePhone } from './assembly.types';

const PORTAL_TOKEN_TYPE = 'assembly-portal';
const OTP_TTL_MS = 5 * 60_000;
const OTP_MAX_ATTEMPTS = 5;
/** Assemblies in which a phone can still act (sign-in stays possible for the board until publication). */
const ACTIVE_STATUSES: AssemblyStatus[] = [AssemblyStatus.ADMISSION, AssemblyStatus.IN_SESSION, AssemblyStatus.RECESS, AssemblyStatus.ENDED];

type PortalPayload = { typ: string; sub: string; asm: string; phone: string };

/**
 * Assembly-scoped sign-in for people who have no system account. Tokens are signed with a key
 * derived from (but distinct from) the API secret, so neither token kind is accepted in place
 * of the other, and every token is backed by a revocable AssemblyPortalSession row.
 */
@Injectable()
export class AssemblyPortalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly sms: SmsGateway,
    private readonly audit: AuditService,
  ) {}

  private secret(): string {
    const base = this.config.get<string>('JWT_ACCESS_SECRET') || this.config.get<string>('JWT_SECRET') || 'development-only-change-me';
    return `${base}:assembly-portal`;
  }

  private ttlMs(): number {
    const hours = Number(this.config.get<string>('ASSEMBLY_PORTAL_TTL_HOURS', '12'));
    return (Number.isFinite(hours) && hours > 0 ? hours : 12) * 3_600_000;
  }

  /** Assemblies (of any park) in which this phone currently has a seat or a board role. */
  async assembliesForPhone(phone: string) {
    const [seats, board] = await Promise.all([
      this.prisma.assemblyAttendance.findMany({
        where: { actorPhone: phone, status: { in: ['ADMITTED', 'AWAITING_MEMBER'] }, session: { status: { in: ['ADMISSION', 'OPEN', 'SUSPENDED'] } } },
        select: { assemblyId: true },
      }),
      this.prisma.assemblyBoardMember.findMany({
        where: { phone, session: { assembly: { status: { in: ACTIVE_STATUSES } } } },
        select: { session: { select: { assemblyId: true } } },
      }),
    ]);
    const ids = [...new Set([...seats.map((seat) => seat.assemblyId), ...board.map((row) => row.session.assemblyId)])];
    if (!ids.length) return [];
    return this.prisma.assembly.findMany({
      where: { id: { in: ids }, status: { in: ACTIVE_STATUSES } },
      select: { id: true, title: true, kind: true, ordinaryMode: true, call: true, status: true, scheduledAt: true, park: { select: { name: true } } },
      orderBy: { scheduledAt: 'desc' },
    });
  }

  async issueCode(phoneInput: string, purpose: AssemblyOtpPurpose, subjectId: string | null, text: (code: string) => string): Promise<{ expiresIn: number }> {
    const phone = normalizePhone(phoneInput);
    const code = randomInt(100000, 1000000).toString();
    const codeHash = await bcrypt.hash(code, 10);
    await this.prisma.$transaction([
      this.prisma.assemblyOtpChallenge.updateMany({ where: { phoneNumber: phone, purpose, subjectId, consumedAt: null }, data: { consumedAt: new Date() } }),
      this.prisma.assemblyOtpChallenge.create({ data: { phoneNumber: phone, purpose, subjectId, codeHash, expiresAt: new Date(Date.now() + OTP_TTL_MS) } }),
    ]);
    if (purpose === AssemblyOtpPurpose.PORTAL_LOGIN) await this.sms.sendOtp(phone, code);
    else await this.sms.sendText(phone, text(code));
    return { expiresIn: OTP_TTL_MS / 1000 };
  }

  /** Consumes a code once; wrong attempts are counted and the code dies after the limit. */
  async consumeCode(phoneInput: string, purpose: AssemblyOtpPurpose, subjectId: string | null, code: string): Promise<void> {
    const phone = normalizePhone(phoneInput);
    const challenge = await this.prisma.assemblyOtpChallenge.findFirst({
      where: { phoneNumber: phone, purpose, subjectId, consumedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });
    if (!challenge || challenge.attempts >= OTP_MAX_ATTEMPTS) throw new BadRequestException('کد تأیید نامعتبر یا منقضی است');
    if (!(await bcrypt.compare(String(code ?? '').trim(), challenge.codeHash))) {
      await this.prisma.assemblyOtpChallenge.updateMany({ where: { id: challenge.id, attempts: challenge.attempts }, data: { attempts: { increment: 1 } } });
      throw new BadRequestException('کد تأیید نامعتبر یا منقضی است');
    }
    const consumed = await this.prisma.assemblyOtpChallenge.updateMany({ where: { id: challenge.id, consumedAt: null }, data: { consumedAt: new Date() } });
    if (consumed.count !== 1) throw new BadRequestException('کد تأیید نامعتبر یا منقضی است');
  }

  async requestLogin(phoneInput: string): Promise<{ expiresIn: number }> {
    const phone = normalizePhone(phoneInput);
    // Same answer whether or not the phone takes part anywhere, so numbers cannot be probed.
    const assemblies = await this.assembliesForPhone(phone);
    if (!assemblies.length) return { expiresIn: OTP_TTL_MS / 1000 };
    return this.issueCode(phone, AssemblyOtpPurpose.PORTAL_LOGIN, null, (code) => code);
  }

  async verifyLogin(phoneInput: string, code: string, assemblyId: string | undefined, metadata: { ipAddress?: string; userAgent?: string }) {
    const phone = normalizePhone(phoneInput);
    await this.consumeCode(phone, AssemblyOtpPurpose.PORTAL_LOGIN, null, code);
    const assemblies = await this.assembliesForPhone(phone);
    if (!assemblies.length) throw new NotFoundException('این شماره در مجمع فعالی نقش یا نمایندگی ندارد');
    const target = assemblyId ? assemblies.find((item) => item.id === assemblyId) : assemblies[0];
    if (!target) throw new NotFoundException('این شماره در مجمع انتخاب‌شده نقش یا نمایندگی ندارد');
    const session = await this.prisma.assemblyPortalSession.create({
      data: { assemblyId: target.id, phone, expiresAt: new Date(Date.now() + this.ttlMs()) },
    });
    const token = await this.jwt.signAsync(
      { typ: PORTAL_TOKEN_TYPE, sub: session.id, asm: target.id, phone } satisfies PortalPayload,
      { secret: this.secret(), expiresIn: Math.floor(this.ttlMs() / 1000) },
    );
    await this.audit.record({ actorIdentifier: `assembly-portal:${phone}`, action: 'ASSEMBLY_PORTAL_LOGIN', entity: 'Assembly', entityId: target.id, ...metadata });
    return { token, assembly: target, assemblies, expiresAt: session.expiresAt };
  }

  /** Returns null when the bearer is not a portal token (the caller then tries a user token). */
  async verifyToken(token: string): Promise<AssemblyActor | null> {
    let payload: PortalPayload;
    try {
      payload = await this.jwt.verifyAsync<PortalPayload>(token, { secret: this.secret() });
    } catch {
      return null;
    }
    if (payload?.typ !== PORTAL_TOKEN_TYPE || typeof payload.sub !== 'string') return null;
    const session = await this.prisma.assemblyPortalSession.findUnique({ where: { id: payload.sub } });
    if (!session || session.revokedAt || session.expiresAt <= new Date() || session.assemblyId !== payload.asm || session.phone !== payload.phone) {
      throw new UnauthorizedException('دسترسی موقت مجمع پایان یافته است');
    }
    return { phone: session.phone, name: session.phone, portalAssemblyId: session.assemblyId, portalSessionId: session.id };
  }

  async logout(actor: AssemblyActor): Promise<void> {
    if (!actor.portalSessionId) return;
    await this.prisma.assemblyPortalSession.updateMany({ where: { id: actor.portalSessionId, revokedAt: null }, data: { revokedAt: new Date() } });
  }
}
