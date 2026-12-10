import { lcmUpTo, meetsRatio, minimumToMeet, percent, Ratio, scaledToDecimal } from './exact-math';

export type EligibleSeat = { attendanceId: string; memberId: string; votes: bigint };

export type ResolutionBallot = { attendanceId: string; choice: 'FOR' | 'AGAINST' };

export type ResolutionTally = {
  kind: 'RESOLUTION';
  presentVotes: string;
  presentSeats: number;
  votedVotes: string;
  votedSeats: number;
  forVotes: string;
  forSeats: number;
  againstVotes: string;
  againstSeats: number;
  /** Seats that did not vote: counted as abstention, never as «against». */
  abstainVotes: string;
  abstainSeats: number;
  forPercentOfPresent: string;
  againstPercentOfPresent: string;
  abstainPercentOfPresent: string;
  /** Shown for transparency only; the decision is always on present votes. */
  forPercentOfVoted: string;
  threshold: Ratio;
  requiredForVotes: string;
  approved: boolean;
};

const sum = (values: bigint[]) => values.reduce((acc, value) => acc + value, 0n);

/**
 * Ordinary or extraordinary resolution. The base is the votes of every eligible seat present
 * when the ballot opened; not voting is abstention and stays in the denominator.
 */
export const tallyResolution = (seats: EligibleSeat[], ballots: ResolutionBallot[], threshold: Ratio): ResolutionTally => {
  const byId = new Map(seats.map((seat) => [seat.attendanceId, seat]));
  const counted = new Map<string, ResolutionBallot>();
  for (const ballot of ballots) if (byId.has(ballot.attendanceId)) counted.set(ballot.attendanceId, ballot);

  const presentVotes = sum(seats.map((seat) => seat.votes));
  const forSeats = [...counted.values()].filter((ballot) => ballot.choice === 'FOR').map((ballot) => byId.get(ballot.attendanceId)!);
  const againstSeats = [...counted.values()].filter((ballot) => ballot.choice === 'AGAINST').map((ballot) => byId.get(ballot.attendanceId)!);
  const forVotes = sum(forSeats.map((seat) => seat.votes));
  const againstVotes = sum(againstSeats.map((seat) => seat.votes));
  const votedVotes = forVotes + againstVotes;
  const abstainVotes = presentVotes - votedVotes;

  return {
    kind: 'RESOLUTION',
    presentVotes: presentVotes.toString(),
    presentSeats: seats.length,
    votedVotes: votedVotes.toString(),
    votedSeats: counted.size,
    forVotes: forVotes.toString(),
    forSeats: forSeats.length,
    againstVotes: againstVotes.toString(),
    againstSeats: againstSeats.length,
    abstainVotes: abstainVotes.toString(),
    abstainSeats: seats.length - counted.size,
    forPercentOfPresent: percent(forVotes, presentVotes),
    againstPercentOfPresent: percent(againstVotes, presentVotes),
    abstainPercentOfPresent: percent(abstainVotes, presentVotes),
    forPercentOfVoted: percent(forVotes, votedVotes),
    threshold,
    requiredForVotes: minimumToMeet(presentVotes, threshold).toString(),
    approved: meetsRatio(forVotes, presentVotes, threshold),
  };
};

export type ElectionCandidate = { id: string; name: string };
export type ElectionBallot = { attendanceId: string; candidateIds: string[] };

export type ElectionTally = {
  kind: 'ELECTION';
  seatsToFill: number;
  cumulative: boolean;
  presentVotes: string;
  presentSeats: number;
  votedSeats: number;
  abstainSeats: number;
  candidates: Array<{ id: string; name: string; votes: string; rank: number; elected: boolean }>;
  /** True when candidates tie across the last seat: no winner is declared for that seat. */
  undecided: boolean;
};

export const validateElectionBallot = (candidateIds: string[], candidates: ElectionCandidate[], seatsToFill: number): string | null => {
  if (!candidateIds.length) return 'حداقل یک نامزد را انتخاب کنید';
  if (new Set(candidateIds).size !== candidateIds.length) return 'هر نامزد فقط یک بار قابل انتخاب است';
  if (candidateIds.length > seatsToFill) return `حداکثر ${seatsToFill} نامزد قابل انتخاب است`;
  const known = new Set(candidates.map((candidate) => candidate.id));
  if (candidateIds.some((id) => !known.has(id))) return 'نامزد انتخاب‌شده در برگه رأی وجود ندارد';
  return null;
};

/**
 * Directors (cumulative): a seat's weight is base votes × seats to fill, split equally over the
 * candidates it ticks (all of it on one candidate is allowed). Inspectors (simple): each ticked
 * candidate receives the seat's base votes. Shares are kept exact with a common denominator.
 */
export const tallyElection = (
  seats: EligibleSeat[],
  ballots: ElectionBallot[],
  candidates: ElectionCandidate[],
  seatsToFill: number,
  cumulative: boolean,
): ElectionTally => {
  const scale = lcmUpTo(Math.max(1, seatsToFill));
  const byId = new Map(seats.map((seat) => [seat.attendanceId, seat]));
  const totals = new Map(candidates.map((candidate) => [candidate.id, 0n]));
  let votedSeats = 0;
  for (const ballot of ballots) {
    const seat = byId.get(ballot.attendanceId);
    if (!seat || validateElectionBallot(ballot.candidateIds, candidates, seatsToFill)) continue;
    votedSeats += 1;
    const picks = BigInt(ballot.candidateIds.length);
    const share = cumulative ? (seat.votes * BigInt(seatsToFill) * scale) / picks : seat.votes * scale;
    for (const id of ballot.candidateIds) totals.set(id, (totals.get(id) ?? 0n) + share);
  }

  const ranked = candidates
    .map((candidate) => ({ ...candidate, scaled: totals.get(candidate.id) ?? 0n }))
    .sort((a, b) => (a.scaled === b.scaled ? 0 : a.scaled > b.scaled ? -1 : 1));
  let undecided = false;
  const winners = new Set<string>();
  if (seatsToFill > 0 && ranked.length) {
    const lastSeat = ranked[Math.min(seatsToFill, ranked.length) - 1];
    const firstOut = ranked[seatsToFill];
    for (const candidate of ranked.slice(0, seatsToFill)) {
      if (candidate.scaled > 0n) winners.add(candidate.id);
    }
    if (firstOut && lastSeat.scaled > 0n && firstOut.scaled === lastSeat.scaled) {
      undecided = true;
      for (const candidate of ranked) if (candidate.scaled === lastSeat.scaled) winners.delete(candidate.id);
    }
  }

  let rank = 0;
  let previous: bigint | null = null;
  return {
    kind: 'ELECTION',
    seatsToFill,
    cumulative,
    presentVotes: sum(seats.map((seat) => seat.votes)).toString(),
    presentSeats: seats.length,
    votedSeats,
    abstainSeats: seats.length - votedSeats,
    candidates: ranked.map((candidate, index) => {
      if (previous === null || candidate.scaled !== previous) rank = index + 1;
      previous = candidate.scaled;
      return {
        id: candidate.id,
        name: candidate.name,
        votes: scaledToDecimal(candidate.scaled, scale),
        rank,
        elected: winners.has(candidate.id),
      };
    }),
    undecided,
  };
};
