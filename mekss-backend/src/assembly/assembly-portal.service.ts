import { BadRequestException, Injectable, NotFoundException, Optional, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AssemblyOtpPurpose, AssemblyStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomInt } from 'crypto';
import { AuditService } from '../core/audit.service';
import { PlatformSettingsService } from '../core/platform-settings.service';
import { signingKey } from '../core/signing-key';
import { PrismaService } from '../core/prisma.service';
import { SmsGateway } from '../core/sms.gateway';
import { SmsTemplateKey } from '../core/sms/sms-templates';
import { AssemblyActor, normalizePhone } from './assembly.types';

const PORTAL_TOKEN_TYPE = 'assembly-portal';
/** Assemblies in which a phone can still act (sign-in stays possible for the board until publication). */
const ACTIVE_STATUSES: AssemblyStatus[] = [AssemblyStatus.ADMISSION, AssemblyStatus.IN_SESSION, AssemblyStatus.RECESS, AssemblyStatus.ENDED];
/** A registered member (with or without an account) reaches their company's assemblies by phone, results included. */
const MEMBER_STATUSES: AssemblyStatus[] = [...ACTIVE_STATUSES, AssemblyStatus.PUBLISHED];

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
    @Optional() private readonly settings?: PlatformSettingsService,
  ) {}

  /** Code lifetime, wrong-code limit and portal session length, as set in the panel (Settings → مجامع). */
  private async limits() {
    const a = this.settings ? await this.settings.assemblies() : null;
    return { otpTtlMs: (a?.otpTtlMinutes ?? 5) * 60_000, otpMaxAttempts: a?.otpMaxAttempts ?? 5, portalTtlMs: (a?.portalTtlHours ?? this.envTtlHours()) * 3_600_000 };
  }

  private secret(): string {
    const base = signingKey(this.config.get<string>('JWT_ACCESS_SECRET') || this.config.get<string>('JWT_SECRET'));
    return `${base}:assembly-portal`;
  }

  private envTtlHours(): number {
    const hours = Number(this.config.get<string>('ASSEMBLY_PORTAL_TTL_HOURS', '12'));
    return Number.isFinite(hours) && hours > 0 ? hours : 12;
  }

  /**
   * Assemblies (of any park) this phone may enter: a seat or a board role in a running assembly, or
   * the phone recorded for an active member of the company (so a member without an account can
   * follow the assembly and, once the chair publishes, read the results).
   */
  async assembliesForPhone(phone: string) {
    const [seats, board, members] = await Promise.all([
      this.prisma.assemblyAttendance.findMany({
        where: { actorPhone: phone, status: { in: ['ADMITTED', 'AWAITING_MEMBER'] }, session: { status: { in: ['ADMISSION', 'OPEN', 'SUSPENDED'] } } },
        select: { assemblyId: true },
      }),
      this.prisma.assemblyBoardMember.findMany({
        where: { phone, session: { assembly: { status: { in: ACTIVE_STATUSES } } } },
        select: { session: { select: { assemblyId: true } } },
      }),
      this.prisma.assemblyMember.findMany({ where: { phoneNumber: phone, isActive: true }, select: { parkId: true } }),
    ]);
    const ids = [...new Set([...seats.map((seat) => seat.assemblyId), ...board.map((row) => row.session.assemblyId)])];
    const parkIds = [...new Set(members.map((member) => member.parkId))];
    if (!ids.length && !parkIds.length) return [];
    return this.prisma.assembly.findMany({
      where: {
        OR: [
          ...(ids.length ? [{ id: { in: ids }, status: { in: ACTIVE_STATUSES } }] : []),
          ...(parkIds.length ? [{ parkId: { in: parkIds }, status: { in: MEMBER_STATUSES } }] : []),
        ],
      },
      select: { id: true, title: true, kind: true, ordinaryMode: true, call: true, status: true, scheduledAt: true, park: { select: { name: true } } },
      orderBy: { scheduledAt: 'desc' },
    });
  }

  /**
   * Issues a one-time code. A login code goes out as the OTP template; any other purpose passes the
   * template and the values that precede the code (the code is always the last variable).
   */
  async issueCode(
    phoneInput: string,
    purpose: AssemblyOtpPurpose,
    subjectId: string | null,
    message?: { key: SmsTemplateKey; args: string[] },
  ): Promise<{ expiresIn: number }> {
    const phone = normalizePhone(phoneInput);
    const { otpTtlMs } = await this.limits();
    const code = randomInt(100000, 1000000).toString();
    const codeHash = await bcrypt.hash(code, 10);
    await this.prisma.$transaction([
      this.prisma.assemblyOtpChallenge.updateMany({ where: { phoneNumber: phone, purpose, subjectId, consumedAt: null }, data: { consumedAt: new Date() } }),
      this.prisma.assemblyOtpChallenge.create({ data: { phoneNumber: phone, purpose, subjectId, codeHash, expiresAt: new Date(Date.now() + otpTtlMs) } }),
    ]);
    if (purpose === AssemblyOtpPurpose.PORTAL_LOGIN || !message) await this.sms.sendOtp(phone, code);
    else await this.sms.sendTemplate(phone, message.key, [...message.args, code]);
    return { expiresIn: otpTtlMs / 1000 };
  }

  /** Consumes a code once; wrong attempts are counted and the code dies after the limit. */
  async consumeCode(phoneInput: string, purpose: AssemblyOtpPurpose, subjectId: string | null, code: string): Promise<void> {
    const phone = normalizePhone(phoneInput);
    const challenge = await this.prisma.assemblyOtpChallenge.findFirst({
      where: { phoneNumber: phone, purpose, subjectId, consumedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });
    if (!challenge || challenge.attempts >= (await this.limits()).otpMaxAttempts) throw new BadRequestException('کد تأیید نامعتبر یا منقضی است');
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
    if (!assemblies.length) return { expiresIn: (await this.limits()).otpTtlMs / 1000 };
    return this.issueCode(phone, AssemblyOtpPurpose.PORTAL_LOGIN, null);
  }

  async verifyLogin(phoneInput: string, code: string, assemblyId: string | undefined, metadata: { ipAddress?: string; userAgent?: string }) {
    const phone = normalizePhone(phoneInput);
    await this.consumeCode(phone, AssemblyOtpPurpose.PORTAL_LOGIN, null, code);
    const assemblies = await this.assembliesForPhone(phone);
    if (!assemblies.length) throw new NotFoundException('این شماره در مجمع فعالی نقش یا نمایندگی ندارد');
    const target = assemblyId ? assemblies.find((item) => item.id === assemblyId) : assemblies[0];
    if (!target) throw new NotFoundException('این شماره در مجمع انتخاب‌شده نقش یا نمایندگی ندارد');
    const { portalTtlMs } = await this.limits();
    const session = await this.prisma.assemblyPortalSession.create({
      data: { assemblyId: target.id, phone, expiresAt: new Date(Date.now() + portalTtlMs) },
    });
    const token = await this.jwt.signAsync(
      { typ: PORTAL_TOKEN_TYPE, sub: session.id, asm: target.id, phone } satisfies PortalPayload,
      { secret: this.secret(), expiresIn: Math.floor(portalTtlMs / 1000) },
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
