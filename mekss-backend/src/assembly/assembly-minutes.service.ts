import { createHash } from 'crypto';
import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  AssemblyAgendaStatus,
  AssemblyAttendanceStatus,
  AssemblyBoardRole,
  AssemblyDocumentKind,
  AssemblyMinutes,
  AssemblyMinutesStatus,
  AssemblyStatus,
  Prisma,
} from '@prisma/client';
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { PrismaService } from '../core/prisma.service';
import { AssemblyAccessService, AssemblyContext } from './assembly-access.service';
import { MinutesRegistryDto } from './assembly.dto';
import { AssemblyActor, toWire } from './assembly.types';
import { AGENDA_TOPICS, assemblyTypeTitle, BOARD_ROLE_LABELS, callTitle, CONFIRMERS, missingConfirmers } from './domain';

export const MINUTES_SUBJECT = 'MINUTES';

/** Minutes content: everything the official record needs, nothing a member may not see. */
export type MinutesContent = {
  header: {
    title: string;
    typeTitle: string;
    callTitle: string;
    company: { name: string; registrationNumber: string | null; nationalId: string | null };
    fiscalYear: string | null;
    scheduledAt: string;
    address: string;
    invitationReference: string;
    newspaperName: string | null;
    adPublishedAt: string | null;
    firstCall: { title: string; scheduledAt: string; noQuorumReport: string | null } | null;
  };
  sessions: Array<{
    sequence: number;
    holding: string;
    status: string;
    startedAt: string;
    endedAt: string | null;
    totalVotingShares: string | null;
    presentShares: string | null;
    quorumMet: boolean | null;
    quorumNote: string | null;
    recessUntil: string | null;
    board: Array<{ role: string; roleTitle: string; name: string }>;
    controller: { name: string; roleTitle: string } | null;
    attendance: Array<{ memberCode: string; memberName: string; type: string; actorName: string; shares: string; baseVotes: string; area: string }>;
  }>;
  agenda: Array<{
    sequence: number;
    title: string;
    topicTitle: string;
    status: string;
    result: string | null;
    outcomeReason: string | null;
    resolutionText: string | null;
    validUntil: string | null;
    summary: Record<string, unknown> | null;
    followUps: unknown;
  }>;
  generatedAt: string;
};

const MINUTES_LIVE: AssemblyMinutesStatus[] = [AssemblyMinutesStatus.DRAFT, AssemblyMinutesStatus.BOARD_CONFIRMED];
const ATTENDANCE_TYPE: Record<string, string> = { PRINCIPAL: 'اصیل', REPRESENTATIVE: 'نماینده', ATTORNEY: 'وکیل' };
const RESULT_TITLE: Record<string, string> = { APPROVED: 'تصویب شد', REJECTED: 'تصویب نشد', ELECTED: 'منتخبین تعیین شدند', UNDECIDED: 'نتیجه قطعی نشد (تساوی)', NOTED: 'استماع شد' };
const STATUS_TITLE: Record<string, string> = { REMOVED: 'از دستور خارج شد', DEFERRED: 'به جلسه پس از تنفس منتقل شد' };

/**
 * Minutes are versioned snapshots. A board-confirmed version is signed outside the system and the
 * signed scan uploaded; the registry receipt is kept separately. A correction is a new version:
 * earlier signed/registered versions are never overwritten.
 */
@Injectable()
export class AssemblyMinutesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AssemblyAccessService,
  ) {}

  private canDraft(ctx: AssemblyContext): boolean {
    const secretary = ctx.board.some((member) => member.role === AssemblyBoardRole.SECRETARY && member.phone === ctx.actor.phone && member.confirmedAt);
    return secretary || (ctx.can.manager && !ctx.can.superAdmin);
  }

  private privileged(ctx: AssemblyContext): boolean {
    return ctx.can.manager || ctx.can.operator || ctx.can.boardRoles.length > 0;
  }

  async list(actor: AssemblyActor, assemblyId: string) {
    const ctx = await this.access.load(actor, assemblyId);
    const published = ctx.assembly.status === AssemblyStatus.PUBLISHED;
    if (!this.privileged(ctx) && !published) return [];
    const rows = await this.prisma.assemblyMinutes.findMany({ where: { assemblyId }, orderBy: { version: 'desc' } });
    const confirmations = await this.prisma.assemblyConfirmation.findMany({ where: { assemblyId, subject: MINUTES_SUBJECT } });
    return toWire(rows.map((row) => ({
      ...row,
      confirmations: confirmations.filter((item) => item.subjectId === row.id && item.subjectVersion === row.version).map((item) => ({ role: item.boardRole, name: item.actorName, at: item.createdAt })),
      missingConfirmers: missingConfirmers(CONFIRMERS.wholeBoard, confirmations.filter((item) => item.subjectId === row.id), row.version),
    })));
  }

  async buildContent(assemblyId: string): Promise<MinutesContent> {
    const assembly = await this.prisma.assembly.findUniqueOrThrow({
      where: { id: assemblyId },
      include: {
        park: { select: { name: true, assemblyProfile: true } },
        firstCall: { select: { title: true, scheduledAt: true, noQuorumReport: true } },
        sessions: {
          orderBy: { sequence: 'asc' },
          include: {
            board: true,
            controllers: { orderBy: { activatedAt: 'desc' } },
            attendances: { where: { status: { in: [AssemblyAttendanceStatus.ADMITTED, AssemblyAttendanceStatus.EXITED] } }, include: { member: { select: { memberCode: true, name: true } } } },
          },
        },
        agendaItems: { orderBy: { sequence: 'asc' } },
      },
    });
    const profile = assembly.park.assemblyProfile;
    const iso = (value: Date | null | undefined) => (value ? value.toISOString() : null);
    return {
      header: {
        title: assembly.title,
        typeTitle: assemblyTypeTitle(assembly.kind, assembly.ordinaryMode),
        callTitle: callTitle(assembly.call),
        company: { name: profile?.companyName || assembly.park.name, registrationNumber: profile?.registrationNumber ?? null, nationalId: profile?.nationalId ?? null },
        fiscalYear: assembly.fiscalYear,
        scheduledAt: assembly.scheduledAt.toISOString(),
        address: assembly.address,
        invitationReference: assembly.invitationReference,
        newspaperName: assembly.newspaperName,
        adPublishedAt: iso(assembly.adPublishedAt),
        firstCall: assembly.firstCall ? { title: assembly.firstCall.title, scheduledAt: assembly.firstCall.scheduledAt.toISOString(), noQuorumReport: assembly.firstCall.noQuorumReport } : null,
      },
      sessions: assembly.sessions.map((session) => {
        const controller = session.controllers[0];
        return {
          sequence: session.sequence,
          holding: session.holding,
          status: session.status,
          startedAt: session.startedAt.toISOString(),
          endedAt: iso(session.endedAt),
          totalVotingShares: session.totalVotingShares?.toString() ?? null,
          presentShares: session.presentShares?.toString() ?? null,
          quorumMet: session.quorumMet,
          quorumNote: session.quorumNote,
          recessUntil: iso(session.recessUntil),
          board: [...session.board]
            .sort((a, b) => CONFIRMERS.wholeBoard.indexOf(a.role) - CONFIRMERS.wholeBoard.indexOf(b.role))
            .map((member) => ({ role: member.role, roleTitle: BOARD_ROLE_LABELS[member.role], name: member.name })),
          controller: controller ? { name: controller.name, roleTitle: BOARD_ROLE_LABELS[controller.boardRole] } : null,
          attendance: session.attendances
            .sort((a, b) => a.member.memberCode.localeCompare(b.member.memberCode, 'fa'))
            .map((seat) => ({
              memberCode: seat.member.memberCode,
              memberName: seat.member.name,
              type: ATTENDANCE_TYPE[seat.type],
              actorName: seat.actorName,
              shares: seat.sharesSnapshot.toString(),
              baseVotes: seat.baseVotesSnapshot.toString(),
              area: seat.areaSnapshot.toString(),
            })),
        };
      }),
      agenda: assembly.agendaItems.map((item) => ({
        sequence: item.sequence,
        title: item.title,
        topicTitle: AGENDA_TOPICS[item.topic].label,
        status: item.status,
        result: item.result,
        outcomeReason: item.outcomeReason,
        resolutionText: item.resolutionText,
        validUntil: iso(item.validUntil),
        summary: (item.resultSummary as Record<string, unknown> | null) ?? null,
        followUps: item.followUps ?? null,
      })),
      generatedAt: new Date().toISOString(),
    };
  }

  /** New draft version from the current record. Unsigned earlier drafts are superseded. */
  async generate(actor: AssemblyActor, assemblyId: string, draftFileId?: string) {
    const ctx = await this.access.load(actor, assemblyId);
    if (!this.canDraft(ctx)) throw new ForbiddenException('تهیه پیش‌نویس صورتجلسه با منشی جلسه یا مدیر شرکت است');
    const allowed: AssemblyStatus[] = [AssemblyStatus.ENDED, AssemblyStatus.PUBLISHED, AssemblyStatus.RECESS, AssemblyStatus.NO_QUORUM];
    if (!allowed.includes(ctx.assembly.status)) throw new ConflictException('صورتجلسه پس از ختم جلسه تهیه می‌شود');
    const unresolved = await this.prisma.assemblyAgendaItem.count({
      where: { assemblyId, status: { in: [AssemblyAgendaStatus.UNDER_REVIEW, AssemblyAgendaStatus.REVIEWED, AssemblyAgendaStatus.VOTING] } },
    });
    if (unresolved && ctx.assembly.status === AssemblyStatus.ENDED) throw new ConflictException('تکلیف همه دستورها روشن نیست');
    const draftDocumentId = draftFileId ? await this.registerFile(ctx, draftFileId, AssemblyDocumentKind.MINUTES_DRAFT, 'پیش‌نویس صورتجلسه') : null;
    const content = await this.buildContent(assemblyId);
    const hash = createHash('sha256').update(JSON.stringify({ ...content, generatedAt: undefined })).digest('hex');

    const row = await this.prisma.$transaction(async (tx) => {
      const last = await tx.assemblyMinutes.findFirst({ where: { assemblyId }, orderBy: { version: 'desc' } });
      await tx.assemblyMinutes.updateMany({ where: { assemblyId, status: { in: MINUTES_LIVE } }, data: { status: AssemblyMinutesStatus.SUPERSEDED } });
      const created = await tx.assemblyMinutes.create({
        data: {
          assemblyId,
          parkId: ctx.assembly.parkId,
          version: (last?.version ?? 0) + 1,
          content: content as unknown as Prisma.InputJsonValue,
          contentHash: hash,
          draftFileId: draftDocumentId,
          createdByPhone: actor.phone,
        },
      });
      await this.access.event(tx, ctx, last ? 'MINUTES_NEW_VERSION' : 'MINUTES_DRAFTED', { after: { minutesId: created.id, version: created.version, hash }, public: true });
      return created;
    });
    return toWire(row);
  }

  private async registerFile(ctx: AssemblyContext, fileId: string, kind: AssemblyDocumentKind, title: string): Promise<string> {
    if (!ctx.actor.userId) throw new ForbiddenException('بارگذاری فایل فقط با حساب کاربری سامانه ممکن است');
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id: fileId } });
    if (!asset || (asset.parkId !== ctx.assembly.parkId && asset.uploadedById !== ctx.actor.userId)) throw new NotFoundException('فایل بارگذاری‌شده یافت نشد');
    const document = await this.prisma.assemblyDocument.create({
      data: { assemblyId: ctx.assembly.id, parkId: ctx.assembly.parkId, kind, title, fileId, restricted: false, uploadedById: ctx.actor.userId },
    });
    return document.id;
  }

  private async minutesRow(assemblyId: string, minutesId: string): Promise<AssemblyMinutes> {
    const row = await this.prisma.assemblyMinutes.findFirst({ where: { id: minutesId, assemblyId } });
    if (!row) throw new NotFoundException('صورتجلسه یافت نشد');
    return row;
  }

  /** Every board member confirms the same version before signature. */
  async confirm(actor: AssemblyActor, assemblyId: string, minutesId: string, comment?: string) {
    const ctx = await this.access.load(actor, assemblyId);
    const member = this.access.requireBoardRole(ctx, CONFIRMERS.wholeBoard, 'تأیید صورتجلسه با اعضای هیئت‌رئیسه است');
    const row = await this.minutesRow(assemblyId, minutesId);
    if (row.status !== AssemblyMinutesStatus.DRAFT) throw new ConflictException('فقط پیش‌نویس جاری قابل تأیید است');
    await this.prisma.$transaction(async (tx) => {
      try {
        await tx.assemblyConfirmation.create({
          data: {
            assemblyId,
            parkId: ctx.assembly.parkId,
            sessionId: ctx.session?.id ?? null,
            subject: MINUTES_SUBJECT,
            subjectId: row.id,
            subjectVersion: row.version,
            boardRole: member.role,
            actorPhone: actor.phone,
            actorName: ctx.actor.name,
            comment: comment ?? null,
          },
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new ConflictException('این نسخه را قبلاً تأیید کرده‌اید');
        throw error;
      }
      await this.access.event(tx, ctx, 'CONFIRMED', { after: { subject: MINUTES_SUBJECT, subjectId: row.id, version: row.version, role: member.role }, reason: comment ?? null });
      const confirmations = await tx.assemblyConfirmation.findMany({ where: { subject: MINUTES_SUBJECT, subjectId: row.id } });
      if (missingConfirmers(CONFIRMERS.wholeBoard, confirmations, row.version).length) return;
      await tx.assemblyMinutes.update({ where: { id: row.id }, data: { status: AssemblyMinutesStatus.BOARD_CONFIRMED, boardConfirmedAt: new Date() } });
      await this.access.event(tx, ctx, 'MINUTES_BOARD_CONFIRMED', { after: { minutesId: row.id, version: row.version }, public: true });
    });
    return { ok: true };
  }

  async uploadSigned(actor: AssemblyActor, assemblyId: string, minutesId: string, fileId: string) {
    const ctx = await this.access.load(actor, assemblyId);
    if (!this.canDraft(ctx)) throw new ForbiddenException('بارگذاری صورتجلسه امضاشده با منشی یا مدیر شرکت است');
    const row = await this.minutesRow(assemblyId, minutesId);
    // After publication the board's access has ended: a correction is a new version whose signed
    // PDF carries the signatures itself. Earlier versions stay untouched.
    const correction = ctx.assembly.status === AssemblyStatus.PUBLISHED && row.version > 1 && row.status === AssemblyMinutesStatus.DRAFT;
    if (row.status !== AssemblyMinutesStatus.BOARD_CONFIRMED && !correction) throw new ConflictException('نسخه امضاشده فقط برای نسخه تأییدشده هیئت‌رئیسه پذیرفته می‌شود');
    const documentId = await this.registerFile(ctx, fileId, AssemblyDocumentKind.MINUTES_SIGNED, `صورتجلسه امضاشده - نسخه ${row.version}`);
    await this.prisma.$transaction(async (tx) => {
      await tx.assemblyMinutes.update({ where: { id: row.id }, data: { status: AssemblyMinutesStatus.SIGNED, signedFileId: documentId, signedAt: new Date() } });
      await this.access.event(tx, ctx, correction ? 'MINUTES_CORRECTION_UPLOADED' : 'MINUTES_SIGNED_UPLOADED', { after: { minutesId: row.id, version: row.version, documentId }, public: true });
    });
    return { ok: true };
  }

  async updateRegistry(actor: AssemblyActor, assemblyId: string, minutesId: string, body: MinutesRegistryDto) {
    const ctx = await this.access.load(actor, assemblyId);
    if (!ctx.can.manager || ctx.can.superAdmin) throw new ForbiddenException('ثبت وضعیت اداره ثبت با مدیر شرکت است');
    const row = await this.minutesRow(assemblyId, minutesId);
    const allowed: AssemblyMinutesStatus[] = [AssemblyMinutesStatus.SIGNED, AssemblyMinutesStatus.REGISTRY_REJECTED];
    if (!allowed.includes(row.status)) throw new ConflictException('وضعیت ثبت فقط برای صورتجلسه امضاشده ثبت می‌شود');
    if (body.status === 'REGISTERED' && (!body.registryReference || !body.receiptFileId)) throw new ConflictException('شماره ثبت و رسید/آگهی ثبت الزامی است');
    const receiptId = body.receiptFileId ? await this.registerFile(ctx, body.receiptFileId, AssemblyDocumentKind.REGISTRY_RECEIPT, `رسید ثبت - نسخه ${row.version}`) : null;
    await this.prisma.$transaction(async (tx) => {
      await tx.assemblyMinutes.update({
        where: { id: row.id },
        data: {
          status: body.status,
          registryReference: body.registryReference ?? row.registryReference,
          registryReceiptFileId: receiptId ?? row.registryReceiptFileId,
          registryNote: body.note ?? null,
          registryUpdatedAt: new Date(),
        },
      });
      await this.access.event(tx, ctx, 'MINUTES_REGISTRY_UPDATED', { before: { status: row.status }, after: { minutesId: row.id, status: body.status, registryReference: body.registryReference ?? null }, reason: body.note ?? null, public: true });
    });
    return { ok: true };
  }

  async content(actor: AssemblyActor, assemblyId: string, minutesId: string): Promise<{ row: AssemblyMinutes; content: MinutesContent }> {
    const ctx = await this.access.load(actor, assemblyId);
    if (!this.privileged(ctx) && ctx.assembly.status !== AssemblyStatus.PUBLISHED) throw new NotFoundException('صورتجلسه یافت نشد');
    const row = await this.minutesRow(assemblyId, minutesId);
    return { row, content: row.content as unknown as MinutesContent };
  }

  // ── Word export (RTL) ───────────────────────────────────────────────────────

  async docx(actor: AssemblyActor, assemblyId: string, minutesId: string): Promise<{ buffer: Buffer; fileName: string }> {
    const { row, content } = await this.content(actor, assemblyId, minutesId);
    const document = new Document({
      creator: 'Karoum',
      title: content.header.title,
      styles: { default: { document: { run: { font: 'Tahoma', size: 22, rightToLeft: true } } } },
      sections: [{ properties: {}, children: minutesBody(content, row) }],
    });
    const buffer = await Packer.toBuffer(document);
    return { buffer, fileName: `minutes-v${row.version}.docx` };
  }
}

// ── docx building blocks ──────────────────────────────────────────────────────

const faDigits = (value: string | number): string => String(value).replace(/\d/g, (digit) => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)]);
const faDate = (iso: string | null): string => {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Asia/Tehran' }).format(new Date(iso));
  } catch {
    return iso;
  }
};

const para = (text: string, options: { bold?: boolean; heading?: (typeof HeadingLevel)[keyof typeof HeadingLevel]; center?: boolean } = {}) =>
  new Paragraph({
    bidirectional: true,
    heading: options.heading,
    alignment: options.center ? AlignmentType.CENTER : AlignmentType.RIGHT,
    spacing: { after: 120 },
    children: [new TextRun({ text, bold: options.bold, rightToLeft: true })],
  });

const cell = (text: string, header = false) =>
  new TableCell({
    children: [new Paragraph({ bidirectional: true, alignment: AlignmentType.CENTER, children: [new TextRun({ text, bold: header, rightToLeft: true })] })],
  });

const table = (headers: string[], rows: string[][]) =>
  new Table({
    visuallyRightToLeft: true,
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 4, color: '999999' },
      bottom: { style: BorderStyle.SINGLE, size: 4, color: '999999' },
      left: { style: BorderStyle.SINGLE, size: 4, color: '999999' },
      right: { style: BorderStyle.SINGLE, size: 4, color: '999999' },
      insideHorizontal: { style: BorderStyle.SINGLE, size: 2, color: 'BBBBBB' },
      insideVertical: { style: BorderStyle.SINGLE, size: 2, color: 'BBBBBB' },
    },
    rows: [new TableRow({ tableHeader: true, children: headers.map((header) => cell(header, true)) }), ...rows.map((row) => new TableRow({ children: row.map((value) => cell(value)) }))],
  });

const resultLines = (item: MinutesContent['agenda'][number]): string[] => {
  const summary = item.summary as
    | { kind: 'RESOLUTION'; forVotes: string; againstVotes: string; abstainVotes: string; presentVotes: string; forPercentOfPresent: string; againstPercentOfPresent: string; abstainPercentOfPresent: string; requiredForVotes: string }
    | { kind: 'ELECTION'; candidates: Array<{ name: string; votes: string; elected: boolean }> }
    | null;
  if (!summary) return [];
  if (summary.kind === 'RESOLUTION') {
    return [
      `آرای حاضر: ${faDigits(summary.presentVotes)} | حد نصاب لازم: ${faDigits(summary.requiredForVotes)}`,
      `موافق: ${faDigits(summary.forVotes)} (${faDigits(summary.forPercentOfPresent)}٪) | مخالف: ${faDigits(summary.againstVotes)} (${faDigits(summary.againstPercentOfPresent)}٪) | ممتنع/بدون رأی: ${faDigits(summary.abstainVotes)} (${faDigits(summary.abstainPercentOfPresent)}٪)`,
    ];
  }
  return summary.candidates.map((candidate) => `${candidate.name}: ${faDigits(candidate.votes)} رأی${candidate.elected ? ' — منتخب' : ''}`);
};

export const minutesBody = (content: MinutesContent, row: Pick<AssemblyMinutes, 'version' | 'contentHash'>): Array<Paragraph | Table> => {
  const h = content.header;
  const out: Array<Paragraph | Table> = [
    para(`صورتجلسه ${h.typeTitle} (${h.callTitle})`, { heading: HeadingLevel.HEADING_1, center: true, bold: true }),
    para(h.company.name, { center: true, bold: true }),
    para(
      [h.company.registrationNumber && `شماره ثبت: ${faDigits(h.company.registrationNumber)}`, h.company.nationalId && `شناسه ملی: ${faDigits(h.company.nationalId)}`]
        .filter(Boolean)
        .join(' | ') || ' ',
      { center: true },
    ),
    para(`عنوان: ${h.title}${h.fiscalYear ? ` — سال مالی ${faDigits(h.fiscalYear)}` : ''}`),
    para(`زمان و مکان: ${faDate(h.scheduledAt)} — ${h.address}`),
    para(`مرجع دعوت: ${h.invitationReference}${h.newspaperName ? ` — آگهی در روزنامه ${h.newspaperName} مورخ ${faDate(h.adPublishedAt)}` : ''}`),
  ];
  if (h.firstCall) {
    out.push(para(`این جلسه نوبت دوم «${h.firstCall.title}» مورخ ${faDate(h.firstCall.scheduledAt)} است که به حد نصاب نرسید.${h.firstCall.noQuorumReport ? ` گزارش: ${h.firstCall.noQuorumReport}` : ''}`));
  }
  for (const session of content.sessions) {
    out.push(para(`جلسه ${faDigits(session.sequence)}${session.holding === 'AFTER_RECESS' ? ' (پس از تنفس)' : ''}`, { heading: HeadingLevel.HEADING_2, bold: true }));
    if (session.totalVotingShares) {
      out.push(para(`کل سهام دارای حق رأی: ${faDigits(session.totalVotingShares)} | سهام حاضر: ${faDigits(session.presentShares ?? '0')} | حد نصاب: ${session.quorumMet ? 'حاصل شد' : 'حاصل نشد'}`));
    }
    if (session.quorumNote) out.push(para(`مبنای حد نصاب: ${session.quorumNote}`));
    if (session.board.length) out.push(para(`هیئت‌رئیسه: ${session.board.map((member) => `${member.roleTitle}: ${member.name}`).join(' — ')}`));
    if (session.controller) out.push(para(`کنترل‌کننده سامانه: ${session.controller.name} (${session.controller.roleTitle})`));
    if (session.recessUntil) out.push(para(`تنفس تا ${faDate(session.recessUntil)} اعلام شد.`));
    if (session.attendance.length) {
      out.push(para('فهرست حاضرین', { bold: true }));
      out.push(table(
        ['کد عضو', 'عضو', 'نوع حضور', 'نام حاضر', 'سهام دارای حق رأی', 'آرای پایه'],
        session.attendance.map((seat) => [faDigits(seat.memberCode), seat.memberName, seat.type, seat.actorName, faDigits(seat.shares), faDigits(seat.baseVotes)]),
      ));
    }
  }
  out.push(para('دستور جلسه و تصمیمات', { heading: HeadingLevel.HEADING_2, bold: true }));
  for (const item of content.agenda) {
    out.push(para(`${faDigits(item.sequence)}. ${item.title} (${item.topicTitle})`, { bold: true }));
    const outcome = item.result ? RESULT_TITLE[item.result] : STATUS_TITLE[item.status];
    if (outcome) out.push(para(`نتیجه: ${outcome}${item.outcomeReason ? ` — دلیل: ${item.outcomeReason}` : ''}`));
    for (const line of resultLines(item)) out.push(para(line));
    if (item.resolutionText) out.push(para(`متن مصوبه: ${item.resolutionText}`));
    if (item.validUntil) out.push(para(`اعتبار تا: ${faDate(item.validUntil)}`));
  }
  out.push(para(' '));
  out.push(para('امضای هیئت‌رئیسه', { bold: true }));
  out.push(table(['رئیس جلسه', 'ناظر اول', 'ناظر دوم', 'منشی'], [[' ', ' ', ' ', ' ']]));
  out.push(para(`نسخه ${faDigits(row.version)} — شناسه محتوا: ${row.contentHash.slice(0, 16)}`, { center: true }));
  return out;
};
