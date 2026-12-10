import { createHash } from 'crypto';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  AssemblyAgendaResult,
  AssemblyAgendaStatus,
  AssemblyAttendanceStatus,
  AssemblyBoardRole,
  AssemblyDecisionMode,
  AssemblyKind,
  AssemblyRoundStatus,
  AssemblySessionStatus,
  AssemblyVoteChoice,
  AssemblyVoteRound,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../core/prisma.service';
import { AssemblyAccessService, AssemblyContext, Db } from './assembly-access.service';
import { CastVoteDto } from './assembly.dto';
import { AssemblyActor, toWire } from './assembly.types';
import {
  CONFIRMERS,
  ElectionCandidate,
  EligibleSeat,
  missingConfirmers,
  Ratio,
  tallyElection,
  tallyResolution,
  validateElectionBallot,
} from './domain';

export const RESULT_SUBJECT = 'RESULT';

type BallotSnapshot = {
  mode: 'RESOLUTION' | 'ELECTION';
  title: string;
  /** RESOLUTION */
  threshold?: Ratio;
  /** ELECTION */
  seatsToFill?: number;
  cumulative?: boolean;
  candidates?: ElectionCandidate[];
};

type StoredSeat = { attendanceId: string; memberId: string; votes: string };

const OPEN_FOR_REVIEW: AssemblyAgendaStatus[] = [AssemblyAgendaStatus.PENDING, AssemblyAgendaStatus.UNDER_REVIEW];

/**
 * Weighted ballots. Text, candidates and the eligible seats are frozen when a ballot opens; one
 * final vote per seat per round, idempotent per request id and changeable until the round
 * closes. Members never see interim results; the tally is fixed server-side when the round closes
 * and becomes official only once the chair and both observers confirm it.
 */
@Injectable()
export class AssemblyVotingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AssemblyAccessService,
  ) {}

  private seatsOf(round: Pick<AssemblyVoteRound, 'eligibleSeats'>): EligibleSeat[] {
    return (round.eligibleSeats as unknown as StoredSeat[]).map((seat) => ({ attendanceId: seat.attendanceId, memberId: seat.memberId, votes: BigInt(seat.votes) }));
  }

  private ballotOf(round: Pick<AssemblyVoteRound, 'ballot'>): BallotSnapshot {
    return round.ballot as unknown as BallotSnapshot;
  }

  async openRound(actor: AssemblyActor, assemblyId: string, itemId: string, durationMinutes: number) {
    const ctx = await this.access.load(actor, assemblyId);
    this.access.requireController(ctx);
    const session = this.access.requireLiveSession(ctx, [AssemblySessionStatus.OPEN]);
    if (!ctx.rules) throw new ConflictException('پروفایل قواعد پرونده معتبر نیست؛ رأی‌گیری رسمی ممکن نیست');
    const items = await this.prisma.assemblyAgendaItem.findMany({ where: { assemblyId }, orderBy: { sequence: 'asc' } });
    const item = items.find((row) => row.id === itemId);
    if (!item) throw new NotFoundException('دستور جلسه یافت نشد');
    if (item.decisionMode === AssemblyDecisionMode.NO_VOTE) throw new BadRequestException('این دستور رأی‌گیری ندارد');
    if (item.status !== AssemblyAgendaStatus.REVIEWED) throw new ConflictException('برگه رأی فقط برای دستوری باز می‌شود که بررسی آن با تأیید رئیس و ناظران ختم شده است');
    const unreviewed = items.filter((row) => OPEN_FOR_REVIEW.includes(row.status));
    if (unreviewed.length) throw new ConflictException(`برگه رأی پس از بررسی همه دستورها باز می‌شود؛ باقی‌مانده: ${unreviewed.map((row) => row.title).join('، ')}`);
    const live = await this.prisma.assemblyVoteRound.count({ where: { sessionId: session.id, status: { not: AssemblyRoundStatus.CLOSED } } });
    if (live) throw new ConflictException('رأی‌گیری دیگری در جریان است');

    const chair = ctx.board.find((member) => member.role === AssemblyBoardRole.CHAIR);
    const admitted = await this.prisma.assemblyAttendance.findMany({
      where: { sessionId: session.id, status: AssemblyAttendanceStatus.ADMITTED },
      orderBy: { admittedAt: 'asc' },
    });
    // The chair has no vote, including for seats they would otherwise hold.
    const eligible = admitted.filter((seat) => !chair || seat.actorPhone !== chair.phone);
    if (!eligible.length) throw new ConflictException('هیچ کرسی واجد رأی حاضر نیست');
    const seats: StoredSeat[] = eligible.map((seat) => ({ attendanceId: seat.id, memberId: seat.memberId, votes: seat.baseVotesSnapshot.toString() }));
    const presentVotes = eligible.reduce((sum, seat) => sum + seat.baseVotesSnapshot, 0n);

    const ballot: BallotSnapshot = item.decisionMode === AssemblyDecisionMode.ELECTION
      ? {
          mode: 'ELECTION',
          title: item.title,
          seatsToFill: item.seats ?? 1,
          cumulative: item.cumulative,
          candidates: ((item.candidates as unknown as Array<{ id: string; name: string }>) ?? []).map((candidate) => ({ id: candidate.id, name: candidate.name })),
        }
      : {
          mode: 'RESOLUTION',
          title: item.title,
          threshold: ctx.assembly.kind === AssemblyKind.EXTRAORDINARY ? ctx.rules.approval.extraordinary : ctx.rules.approval.ordinary,
        };
    if (ballot.mode === 'ELECTION' && (ballot.candidates?.length ?? 0) === 0) throw new ConflictException('فهرست نامزدها خالی است');
    const hash = createHash('sha256').update(JSON.stringify({ text: item.proposalText, ballot })).digest('hex');

    const round = await this.prisma.$transaction(async (tx) => {
      const last = await tx.assemblyVoteRound.findFirst({ where: { agendaItemId: item.id }, orderBy: { roundNo: 'desc' }, select: { roundNo: true } });
      const created = await tx.assemblyVoteRound.create({
        data: {
          assemblyId,
          sessionId: session.id,
          agendaItemId: item.id,
          parkId: ctx.assembly.parkId,
          roundNo: (last?.roundNo ?? 0) + 1,
          fixedText: item.proposalText,
          fixedTextHash: hash,
          ballot: ballot as unknown as Prisma.InputJsonValue,
          eligibleSeats: seats as unknown as Prisma.InputJsonValue,
          presentVotes,
          presentPersons: new Set(eligible.map((seat) => seat.actorPhone)).size,
          openedByPhone: actor.phone,
          deadlineAt: new Date(Date.now() + durationMinutes * 60_000),
        },
      });
      await tx.assemblyAgendaItem.update({ where: { id: item.id }, data: { status: AssemblyAgendaStatus.VOTING } });
      await this.access.event(tx, ctx, 'BALLOT_OPENED', {
        after: { roundId: created.id, agendaItemId: item.id, roundNo: created.roundNo, textHash: hash, presentVotes, seats: seats.length, deadlineAt: created.deadlineAt },
        actorRole: 'CONTROLLER',
        public: true,
      });
      return created;
    });
    return toWire(this.publicRound(round, false));
  }

  async castVote(actor: AssemblyActor, assemblyId: string, roundId: string, body: CastVoteDto) {
    const ctx = await this.access.load(actor, assemblyId);
    const seat = ctx.can.seats.find((item) => item.id === body.attendanceId);
    if (!seat) throw new ForbiddenException('این کرسی در اختیار شما نیست');
    const round = await this.prisma.assemblyVoteRound.findFirst({ where: { id: roundId, assemblyId } });
    if (!round) throw new NotFoundException('برگه رأی یافت نشد');
    if (round.status === AssemblyRoundStatus.SUSPENDED) throw new ConflictException('جلسه در حالت تعلیق است؛ ثبت رأی جدید تا ادامه مجاز جلسه متوقف است');
    if (round.status !== AssemblyRoundStatus.OPEN) throw new ConflictException('این رأی‌گیری بسته شده است');
    if (round.deadlineAt.getTime() < Date.now()) throw new ConflictException('مهلت رأی‌گیری به پایان رسیده است');
    if (!this.seatsOf(round).some((item) => item.attendanceId === seat.id)) throw new ForbiddenException('این کرسی هنگام بازشدن برگه رأی واجد رأی نبود');

    const ballot = this.ballotOf(round);
    let choice: AssemblyVoteChoice | null = null;
    let candidateIds: string[] = [];
    if (ballot.mode === 'RESOLUTION') {
      if (!body.choice || body.candidateIds?.length) throw new BadRequestException('برای این دستور فقط «موافق» یا «مخالف» قابل انتخاب است');
      choice = body.choice;
    } else {
      // An election never takes a for/against ballot.
      if (body.choice) throw new BadRequestException('در انتخابات، رأی موافق/مخالف معنا ندارد؛ نامزد(ها) را انتخاب کنید');
      candidateIds = body.candidateIds ?? [];
      const issue = validateElectionBallot(candidateIds, ballot.candidates ?? [], ballot.seatsToFill ?? 1);
      if (issue) throw new BadRequestException(issue);
    }

    const vote = await this.prisma.$transaction(async (tx) => {
      // Server-side lock on the round row: the round cannot close between this check and the write.
      const [locked] = await tx.$queryRaw<Array<{ status: AssemblyRoundStatus }>>`SELECT "status" FROM "AssemblyVoteRound" WHERE "id" = ${round.id} FOR UPDATE`;
      if (locked?.status !== AssemblyRoundStatus.OPEN) throw new ConflictException('این رأی‌گیری دیگر باز نیست');
      const existing = await tx.assemblyVote.findUnique({ where: { roundId_attendanceId: { roundId: round.id, attendanceId: seat.id } } });
      if (existing?.lastRequestId === body.requestId) return existing; // retried request: no second vote
      const data = { choice, candidateIds, reason: body.reason ?? null, castByPhone: actor.phone, lastRequestId: body.requestId };
      const row = existing
        ? await tx.assemblyVote.update({ where: { id: existing.id }, data: { ...data, revision: { increment: 1 } } })
        : await tx.assemblyVote.create({ data: { ...data, roundId: round.id, attendanceId: seat.id, parkId: ctx.assembly.parkId } });
      // The individual choice is never written to the shared timeline.
      await this.access.event(tx, ctx, existing ? 'VOTE_CHANGED' : 'VOTE_CAST', { after: { roundId: round.id, attendanceId: seat.id, revision: row.revision } });
      return row;
    });
    return { ok: true, roundId: round.id, attendanceId: seat.id, revision: vote.revision, recordedAt: vote.updatedAt.toISOString() };
  }

  /** What a seat holder sees after (re)connecting: open ballots, their own seats and own votes only. */
  async myBallots(actor: AssemblyActor, assemblyId: string) {
    const ctx = await this.access.load(actor, assemblyId);
    if (!ctx.session) return { rounds: [], seats: [] };
    const rounds = await this.prisma.assemblyVoteRound.findMany({
      where: { sessionId: ctx.session.id, status: { not: AssemblyRoundStatus.CLOSED } },
      orderBy: { openedAt: 'asc' },
    });
    const seatIds = ctx.can.seats.map((seat) => seat.id);
    const votes = seatIds.length
      ? await this.prisma.assemblyVote.findMany({ where: { roundId: { in: rounds.map((round) => round.id) }, attendanceId: { in: seatIds } } })
      : [];
    const memberNames = seatIds.length
      ? await this.prisma.assemblyMember.findMany({ where: { id: { in: ctx.can.seats.map((seat) => seat.memberId) } }, select: { id: true, name: true, memberCode: true } })
      : [];
    return toWire({
      sessionStatus: ctx.session.status,
      seats: ctx.can.seats.map((seat) => ({
        attendanceId: seat.id,
        type: seat.type,
        member: memberNames.find((member) => member.id === seat.memberId) ?? null,
        votes: seat.baseVotesSnapshot,
      })),
      rounds: rounds.map((round) => {
        const eligible = new Set(this.seatsOf(round).map((seat) => seat.attendanceId));
        return {
          ...this.publicRound(round, false),
          mine: ctx.can.seats
            .filter((seat) => eligible.has(seat.id))
            .map((seat) => {
              const vote = votes.find((item) => item.roundId === round.id && item.attendanceId === seat.id);
              return { attendanceId: seat.id, voted: Boolean(vote), choice: vote?.choice ?? null, candidateIds: vote?.candidateIds ?? [], revision: vote?.revision ?? 0 };
            }),
        };
      }),
    });
  }

  /** Round without individual votes. The tally is only included when asked for and the round is closed. */
  publicRound(round: AssemblyVoteRound, withTally: boolean) {
    return {
      id: round.id,
      agendaItemId: round.agendaItemId,
      roundNo: round.roundNo,
      status: round.status,
      fixedText: round.fixedText,
      fixedTextHash: round.fixedTextHash,
      ballot: round.ballot,
      presentVotes: round.presentVotes,
      presentPersons: round.presentPersons,
      openedAt: round.openedAt,
      deadlineAt: round.deadlineAt,
      suspendedAt: round.suspendedAt,
      closedAt: round.closedAt,
      resultConfirmedAt: round.resultConfirmedAt,
      tally: withTally && round.status === AssemblyRoundStatus.CLOSED ? round.tally : null,
    };
  }

  /** Progress for the controller: how many seats have voted, never how they voted. */
  async progress(actor: AssemblyActor, assemblyId: string, roundId: string) {
    const ctx = await this.access.load(actor, assemblyId);
    if (!ctx.can.controller && !ctx.can.boardRoles.length) throw new ForbiddenException('پیشرفت رأی‌گیری فقط برای هیئت‌رئیسه قابل مشاهده است');
    const round = await this.prisma.assemblyVoteRound.findFirst({ where: { id: roundId, assemblyId } });
    if (!round) throw new NotFoundException('برگه رأی یافت نشد');
    const voted = await this.prisma.assemblyVote.count({ where: { roundId } });
    return { roundId, eligibleSeats: this.seatsOf(round).length, votedSeats: voted, status: round.status, deadlineAt: round.deadlineAt.toISOString() };
  }

  private tally(round: AssemblyVoteRound, votes: Array<{ attendanceId: string; choice: AssemblyVoteChoice | null; candidateIds: string[] }>) {
    const seats = this.seatsOf(round);
    const ballot = this.ballotOf(round);
    if (ballot.mode === 'ELECTION') {
      return tallyElection(seats, votes.map((vote) => ({ attendanceId: vote.attendanceId, candidateIds: vote.candidateIds })), ballot.candidates ?? [], ballot.seatsToFill ?? 1, Boolean(ballot.cumulative));
    }
    return tallyResolution(
      seats,
      votes.filter((vote) => vote.choice).map((vote) => ({ attendanceId: vote.attendanceId, choice: vote.choice as 'FOR' | 'AGAINST' })),
      ballot.threshold!,
    );
  }

  private async closeInTx(tx: Prisma.TransactionClient, ctx: AssemblyContext, round: AssemblyVoteRound, closedBy: string, reason: string) {
    const votes = await tx.assemblyVote.findMany({ where: { roundId: round.id }, select: { attendanceId: true, choice: true, candidateIds: true } });
    const tally = this.tally(round, votes);
    const updated = await tx.assemblyVoteRound.updateMany({
      where: { id: round.id, status: round.status },
      data: { status: AssemblyRoundStatus.CLOSED, closedAt: new Date(), closedByPhone: closedBy, tally: tally as unknown as Prisma.InputJsonValue },
    });
    if (updated.count !== 1) throw new ConflictException('وضعیت رأی‌گیری هم‌زمان تغییر کرده است');
    await this.access.event(tx, ctx, 'BALLOT_CLOSED', { after: { roundId: round.id, agendaItemId: round.agendaItemId, votedSeats: votes.length }, reason, public: true });
    return tally;
  }

  /** Final close: once the deadline passes, or earlier when every eligible seat has voted. */
  async closeRound(actor: AssemblyActor, assemblyId: string, roundId: string) {
    const ctx = await this.access.load(actor, assemblyId);
    this.access.requireController(ctx);
    this.access.requireLiveSession(ctx, [AssemblySessionStatus.OPEN]);
    const round = await this.prisma.assemblyVoteRound.findFirst({ where: { id: roundId, assemblyId } });
    if (!round) throw new NotFoundException('برگه رأی یافت نشد');
    if (round.status !== AssemblyRoundStatus.OPEN) throw new ConflictException('این رأی‌گیری باز نیست');
    const voted = await this.prisma.assemblyVote.count({ where: { roundId } });
    if (round.deadlineAt.getTime() > Date.now() && voted < this.seatsOf(round).length) {
      throw new ConflictException('تا پایان مهلت یا ثبت رأی همه کرسی‌ها، ختم رأی‌گیری ممکن نیست');
    }
    const tally = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "AssemblyVoteRound" WHERE "id" = ${round.id} FOR UPDATE`;
      return this.closeInTx(tx, ctx, round, actor.phone, round.deadlineAt.getTime() <= Date.now() ? 'DEADLINE' : 'ALL_VOTED');
    });
    return toWire(tally);
  }

  /** Board decision after a suspension: finalise ballots with the votes already recorded. */
  async closeSuspendedRounds(tx: Prisma.TransactionClient, ctx: AssemblyContext, chairPhone: string) {
    const rounds = await tx.assemblyVoteRound.findMany({ where: { sessionId: ctx.session!.id, status: AssemblyRoundStatus.SUSPENDED } });
    for (const round of rounds) await this.closeInTx(tx, ctx, round, chairPhone, 'BOARD_DECISION_AFTER_SUSPENSION');
  }

  /** Continue suspended ballots: recorded votes stay; the deadline is extended as decided. */
  async resumeRounds(tx: Prisma.TransactionClient, sessionId: string, extendMinutes: number) {
    const rounds = await tx.assemblyVoteRound.findMany({ where: { sessionId, status: AssemblyRoundStatus.SUSPENDED } });
    for (const round of rounds) {
      const remaining = Math.max(0, round.deadlineAt.getTime() - (round.suspendedAt ?? new Date()).getTime());
      const deadlineAt = new Date(Date.now() + Math.max(remaining, extendMinutes * 60_000));
      await tx.assemblyVoteRound.update({ where: { id: round.id }, data: { status: AssemblyRoundStatus.OPEN, deadlineAt } });
    }
  }

  /** Result is official once chair and both observers confirm the same closed tally. */
  async confirmResult(actor: AssemblyActor, assemblyId: string, roundId: string, comment?: string) {
    const ctx = await this.access.load(actor, assemblyId);
    this.access.requireLiveSession(ctx, [AssemblySessionStatus.OPEN]);
    const member = this.access.requireBoardRole(ctx, CONFIRMERS.presidium, 'تأیید نتیجه با رئیس و ناظران است');
    const round = await this.prisma.assemblyVoteRound.findFirst({ where: { id: roundId, assemblyId }, include: { agendaItem: true } });
    if (!round) throw new NotFoundException('برگه رأی یافت نشد');
    if (round.status !== AssemblyRoundStatus.CLOSED || !round.tally) throw new ConflictException('نتیجه پس از ختم رأی‌گیری قابل تأیید است');
    if (round.resultConfirmedAt) throw new ConflictException('نتیجه این رأی‌گیری قبلاً تأیید شده است');

    await this.prisma.$transaction(async (tx) => {
      try {
        await tx.assemblyConfirmation.create({
          data: {
            assemblyId,
            parkId: ctx.assembly.parkId,
            sessionId: ctx.session?.id ?? null,
            subject: RESULT_SUBJECT,
            subjectId: round.id,
            subjectVersion: round.roundNo,
            boardRole: member.role,
            actorPhone: actor.phone,
            actorName: ctx.actor.name,
            comment: comment ?? null,
          },
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new ConflictException('این نتیجه را قبلاً تأیید کرده‌اید');
        throw error;
      }
      await this.access.event(tx, ctx, 'CONFIRMED', { after: { subject: RESULT_SUBJECT, subjectId: round.id, role: member.role } });
      const confirmations = await tx.assemblyConfirmation.findMany({ where: { subject: RESULT_SUBJECT, subjectId: round.id } });
      if (missingConfirmers(CONFIRMERS.presidium, confirmations, round.roundNo).length) return;

      const tally = round.tally as unknown as { kind: 'RESOLUTION' | 'ELECTION'; approved?: boolean; undecided?: boolean };
      let result: AssemblyAgendaResult;
      if (tally.kind === 'ELECTION') result = tally.undecided ? AssemblyAgendaResult.UNDECIDED : AssemblyAgendaResult.ELECTED;
      else result = tally.approved ? AssemblyAgendaResult.APPROVED : AssemblyAgendaResult.REJECTED;
      await tx.assemblyVoteRound.update({ where: { id: round.id }, data: { resultConfirmedAt: new Date() } });
      await tx.assemblyAgendaItem.update({
        where: { id: round.agendaItemId },
        data: {
          // A tie on the last seat yields no winner: the item goes back for a new round or removal.
          status: result === AssemblyAgendaResult.UNDECIDED ? AssemblyAgendaStatus.REVIEWED : AssemblyAgendaStatus.VOTED,
          result,
          resultSummary: round.tally as Prisma.InputJsonValue,
          resolutionText: result === AssemblyAgendaResult.APPROVED || result === AssemblyAgendaResult.ELECTED ? round.fixedText : null,
        },
      });
      await this.access.event(tx, ctx, 'RESULT_CONFIRMED', { after: { roundId: round.id, agendaItemId: round.agendaItemId, result }, public: true });
    });
    return { ok: true };
  }

  async roundsForItem(db: Db, agendaItemIds: string[]) {
    return db.assemblyVoteRound.findMany({ where: { agendaItemId: { in: agendaItemIds } }, orderBy: [{ agendaItemId: 'asc' }, { roundNo: 'asc' }] });
  }
}
