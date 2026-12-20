import { Injectable } from '@nestjs/common';
import { AssemblyAgendaStatus, AssemblyDecisionStatus, AssemblyRoundStatus, AssemblyStatus } from '@prisma/client';
import { PrismaService } from '../core/prisma.service';
import { AssemblyAccessService, AssemblyContext } from './assembly-access.service';
import { AssemblyFileService } from './assembly-file.service';
import { AssemblySessionService, SUBJECT } from './assembly-session.service';
import { AssemblyVotingService, RESULT_SUBJECT } from './assembly-voting.service';
import { AssemblyActor, toWire } from './assembly.types';
import { AGENDA_TOPICS, assemblyTypeTitle, BOARD_ROLE_LABELS, callTitle, CONFIRMERS, missingConfirmers } from './domain';

/**
 * Read models. What each person sees is cut down to their role: members never get interim
 * results, individual votes or identity documents; absent members see only published results.
 */
@Injectable()
export class AssemblyViewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AssemblyAccessService,
    private readonly files: AssemblyFileService,
    private readonly sessions: AssemblySessionService,
    private readonly voting: AssemblyVotingService,
  ) {}

  private header(ctx: AssemblyContext) {
    const a = ctx.assembly;
    return {
      id: a.id,
      parkId: a.parkId,
      title: a.title,
      kind: a.kind,
      ordinaryMode: a.ordinaryMode,
      call: a.call,
      typeTitle: assemblyTypeTitle(a.kind, a.ordinaryMode),
      callTitle: callTitle(a.call),
      status: a.status,
      fiscalYear: a.fiscalYear,
      scheduledAt: a.scheduledAt,
      address: a.address,
      meetingUrl: a.meetingUrl,
      invitationReference: a.invitationReference,
      newspaperName: a.newspaperName,
      adPublishedAt: a.adPublishedAt,
      adText: a.adText,
      firstCallId: a.firstCallId,
      firstCallResultInAd: a.firstCallResultInAd,
      lockedAt: a.lockedAt,
      noQuorumReport: a.noQuorumReport,
      noQuorumReportedAt: a.noQuorumReportedAt,
      endedAt: a.endedAt,
      publishedAt: a.publishedAt,
      cancelledReason: a.cancelledReason,
      rulesSnapshot: a.rulesSnapshot,
    };
  }

  private me(ctx: AssemblyContext) {
    return {
      phone: ctx.actor.phone,
      name: ctx.actor.name,
      portal: Boolean(ctx.actor.portalAssemblyId),
      superAdmin: ctx.can.superAdmin,
      manager: ctx.can.manager,
      operator: ctx.can.operator,
      boardRoles: ctx.can.boardRoles,
      controller: ctx.can.controller,
      emergencyStopper: ctx.can.emergencyStopper,
      memberIds: ctx.can.memberIds,
      seats: ctx.can.seats.map((seat) => ({
        id: seat.id,
        memberId: seat.memberId,
        type: seat.type,
        shares: seat.sharesSnapshot,
        baseVotes: seat.baseVotesSnapshot,
        area: seat.areaSnapshot,
        detailsConfirmedAt: seat.detailsConfirmedAt,
        objectionStatus: seat.objectionStatus,
        objectionNote: seat.objectionNote,
      })),
    };
  }

  async detail(actor: AssemblyActor, assemblyId: string) {
    const ctx = await this.access.load(actor, assemblyId);
    const privileged = ctx.can.manager || ctx.can.operator || ctx.can.boardRoles.length > 0;
    const present = ctx.can.seats.length > 0;
    const published = ctx.assembly.status === AssemblyStatus.PUBLISHED;
    const base = { assembly: this.header(ctx), me: this.me(ctx) };

    // Absent members: nothing until the chair publishes, then results and resolutions only.
    if (!privileged && !present) {
      if (!published) {
        // A member may approve, from their own panel, a representative waiting on their consent.
        const pendingProxies = ctx.session && ctx.can.memberIds.length
          ? await this.prisma.assemblyAttendance.findMany({
              where: { sessionId: ctx.session.id, memberId: { in: ctx.can.memberIds }, status: 'AWAITING_MEMBER' },
              select: { id: true, memberId: true, type: true, actorName: true, actorPhone: true, proxyDocNumber: true, proxyDocDate: true },
            })
          : [];
        return toWire({ ...base, view: 'WAITING', pendingProxies });
      }
      const agenda = await this.prisma.assemblyAgendaItem.findMany({ where: { assemblyId }, orderBy: { sequence: 'asc' } });
      return toWire({ ...base, view: 'RESULTS', agenda: agenda.map((item) => this.agendaPublic(item, true)) });
    }

    const [sessions, agenda, documents, decisions, confirmations, rounds, events, attendance] = await Promise.all([
      this.prisma.assemblySession.findMany({ where: { assemblyId }, orderBy: { sequence: 'asc' } }),
      this.prisma.assemblyAgendaItem.findMany({ where: { assemblyId }, orderBy: { sequence: 'asc' }, include: { checklist: { orderBy: { sequence: 'asc' } } } }),
      this.prisma.assemblyDocument.findMany({ where: { assemblyId, ...(privileged ? {} : { restricted: false }) }, orderBy: { createdAt: 'asc' } }),
      privileged && ctx.session ? this.prisma.assemblyDecision.findMany({ where: { sessionId: ctx.session.id }, orderBy: { recordedAt: 'desc' } }) : Promise.resolve([]),
      this.prisma.assemblyConfirmation.findMany({ where: { assemblyId }, orderBy: { createdAt: 'asc' } }),
      this.prisma.assemblyVoteRound.findMany({ where: { assemblyId }, orderBy: [{ openedAt: 'asc' }] }),
      this.prisma.assemblyEvent.findMany({ where: { assemblyId, ...(privileged ? {} : { public: true }) }, orderBy: { createdAt: 'desc' }, take: 300 }),
      ctx.session
        ? this.prisma.assemblyAttendance.findMany({ where: { sessionId: ctx.session.id }, include: { member: { select: { memberCode: true, name: true } } }, orderBy: { admittedAt: 'asc' } })
        : Promise.resolve([]),
    ]);
    const [ceremony, boardIssues, ceremonyItems, readiness] = await Promise.all([
      this.sessions.ceremonyState(ctx),
      ctx.session ? this.sessions.boardIssues(ctx) : Promise.resolve([] as string[]),
      ctx.session ? this.prisma.assemblyChecklistItem.findMany({ where: { sessionId: ctx.session.id, scope: 'CEREMONY' }, orderBy: { sequence: 'asc' } }) : Promise.resolve([]),
      ctx.can.manager && ctx.assembly.status === AssemblyStatus.DRAFT ? this.files.readiness(ctx) : Promise.resolve([] as string[]),
    ]);
    const confirmationsFor = (subject: string, subjectId: string, version: number) =>
      confirmations.filter((item) => item.subject === subject && item.subjectId === subjectId && item.subjectVersion === version).map((item) => ({ role: item.boardRole, name: item.actorName, at: item.createdAt, comment: item.comment }));
    const boardView = (privileged || present) && ctx.can.boardRoles.length > 0;

    return toWire({
      ...base,
      view: 'LIVE',
      readiness,
      sessions: sessions.map((session) => ({
        ...session,
        // Quorum figures are shown once admission closes; nobody sees a running count of others.
        presentShares: session.admissionClosedAt ? session.presentShares : null,
      })),
      session: ctx.session,
      board: ctx.board.map((member) => ({ id: member.id, role: member.role, roleTitle: BOARD_ROLE_LABELS[member.role], name: member.name, phone: privileged ? member.phone : undefined, attendanceId: member.attendanceId, photoFileId: member.photoFileId, confirmedAt: member.confirmedAt })),
      boardIssues,
      controller: ctx.controller && { name: ctx.controller.name, role: ctx.controller.boardRole, roleTitle: BOARD_ROLE_LABELS[ctx.controller.boardRole], emergencyStopRole: ctx.controller.emergencyStopRole, activatedAt: ctx.controller.activatedAt },
      ceremony: { ...ceremony, items: ceremonyItems, confirmations: ctx.session ? confirmationsFor(SUBJECT.ceremony, ctx.session.id, ceremony.version) : [] },
      agenda: agenda.map((item) => {
        const itemRounds = rounds.filter((round) => round.agendaItemId === item.id);
        return {
          ...this.agendaPublic(item, true),
          description: item.description,
          proposalText: item.proposalText,
          boardReport: item.boardReport,
          expertReport: item.expertReport,
          opinions: item.opinions,
          deliberationSummary: item.deliberationSummary,
          reportReadAt: item.reportReadAt,
          seats: item.seats,
          cumulative: item.cumulative,
          candidates: item.candidates,
          inAdvertisement: item.inAdvertisement,
          version: item.version,
          history: privileged ? item.history : undefined,
          checklist: item.checklist,
          enter: { confirmations: confirmationsFor(SUBJECT.agendaEnter, item.id, item.version), missing: missingConfirmers(CONFIRMERS.presidium, confirmations.filter((c) => c.subject === SUBJECT.agendaEnter && c.subjectId === item.id), item.version) },
          close: { confirmations: confirmationsFor(SUBJECT.agendaClose, item.id, item.version), missing: missingConfirmers(CONFIRMERS.presidium, confirmations.filter((c) => c.subject === SUBJECT.agendaClose && c.subjectId === item.id), item.version) },
          rounds: itemRounds.map((round) => ({
            // Closed tallies reach the board for confirmation; members wait for the confirmed result.
            ...this.voting.publicRound(round, boardView || (privileged && round.status === AssemblyRoundStatus.CLOSED && !!round.resultConfirmedAt)),
            confirmations: confirmationsFor(RESULT_SUBJECT, round.id, round.roundNo),
          })),
        };
      }),
      documents: documents.map((document) => ({ id: document.id, kind: document.kind, title: document.title, agendaItemId: document.agendaItemId, restricted: document.restricted, createdAt: document.createdAt })),
      decisions,
      pendingDecisions: decisions.filter((decision) => decision.status === AssemblyDecisionStatus.PENDING).length,
      attendance: privileged
        ? attendance.map((seat) => ({
            ...seat,
            // Identity/proxy scans stay with the operators.
            identityDocumentId: ctx.can.operator || ctx.can.manager ? seat.identityDocumentId : undefined,
            proxyDocumentId: ctx.can.operator || ctx.can.manager ? seat.proxyDocumentId : undefined,
            actorNationalId: ctx.can.operator || ctx.can.manager ? seat.actorNationalId : undefined,
          }))
        : undefined,
      attendanceSummary: {
        admittedSeats: attendance.filter((seat) => seat.status === 'ADMITTED').length,
        awaitingMember: attendance.filter((seat) => seat.status === 'AWAITING_MEMBER').length,
        persons: new Set(attendance.filter((seat) => seat.status === 'ADMITTED').map((seat) => seat.actorPhone)).size,
      },
      events,
    });
  }

  private agendaPublic(item: { id: string; sequence: number; topic: keyof typeof AGENDA_TOPICS; title: string; decisionMode: string; status: AssemblyAgendaStatus; result: string | null; resultSummary: unknown; resolutionText: string | null; outcomeReason: string | null; validUntil: Date | null; followUps: unknown }, withResult: boolean) {
    return {
      id: item.id,
      sequence: item.sequence,
      topic: item.topic,
      topicTitle: AGENDA_TOPICS[item.topic].label,
      title: item.title,
      decisionMode: item.decisionMode,
      status: item.status,
      outcomeReason: item.outcomeReason,
      validUntil: item.validUntil,
      followUps: item.followUps,
      result: withResult ? item.result : null,
      resultSummary: withResult ? item.resultSummary : null,
      resolutionText: withResult ? item.resolutionText : null,
    };
  }

  /** Hall display: what is on the projector. Chair status label, current item, ballot state. */
  async hall(actor: AssemblyActor, assemblyId: string) {
    const ctx = await this.access.load(actor, assemblyId);
    const session = ctx.session;
    const [current, live] = await Promise.all([
      this.prisma.assemblyAgendaItem.findFirst({ where: { assemblyId, status: { in: [AssemblyAgendaStatus.UNDER_REVIEW, AssemblyAgendaStatus.VOTING] } }, orderBy: { sequence: 'asc' } }),
      session ? this.prisma.assemblyVoteRound.findFirst({ where: { sessionId: session.id, status: { not: AssemblyRoundStatus.CLOSED } } }) : Promise.resolve(null),
    ]);
    const chair = ctx.board.find((member) => member.role === 'CHAIR');
    return toWire({
      parkId: ctx.assembly.parkId,
      title: ctx.assembly.title,
      typeTitle: assemblyTypeTitle(ctx.assembly.kind, ctx.assembly.ordinaryMode),
      callTitle: callTitle(ctx.assembly.call),
      status: ctx.assembly.status,
      sessionStatus: session?.status ?? null,
      sessionSequence: session?.sequence ?? null,
      chair: chair ? { name: chair.name, connection: session?.connectionStatus ?? 'CONNECTED' } : null,
      controller: ctx.controller ? { name: ctx.controller.name, roleTitle: BOARD_ROLE_LABELS[ctx.controller.boardRole] } : null,
      suspensionReason: session?.status === 'SUSPENDED' ? session.suspensionReason : null,
      quorum: session?.admissionClosedAt ? { met: session.quorumMet, presentShares: session.presentShares, totalShares: session.totalVotingShares } : null,
      currentItem: current ? { sequence: current.sequence, title: current.title, status: current.status } : null,
      ballot: live ? { roundNo: live.roundNo, status: live.status, deadlineAt: live.deadlineAt } : null,
      recessUntil: session?.recessUntil ?? null,
    });
  }

  /** Assemblies the signed-in person takes part in, for the landing list. */
  async mine(actor: AssemblyActor) {
    return this.files.list(actor);
  }
}
