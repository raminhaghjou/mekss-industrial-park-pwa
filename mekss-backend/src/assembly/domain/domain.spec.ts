import { AssemblyAgendaTopic, AssemblyBoardRole, AssemblyCall, AssemblyChecklistStatus, AssemblyDecisionMode, AssemblyHolding, AssemblyKind, AssemblyOrdinaryMode } from '@prisma/client';
import {
  assemblyTypeTitle,
  blockingChecklistItems,
  calendarDaysBetween,
  checklistUpdateIssue,
  CONFIRMERS,
  evaluateQuorum,
  meetsRatio,
  minimumToMeet,
  missingConfirmers,
  parseRulesProfile,
  percent,
  STATUTORY_DEFAULT_RULES as rules,
  tallyElection,
  tallyResolution,
  topicAllowed,
  topicDefinition,
  validateElectionBallot,
} from '.';

const seat = (id: string, votes: number) => ({ attendanceId: id, memberId: `m-${id}`, votes: BigInt(votes) });
const quorum = (over: Partial<Parameters<typeof evaluateQuorum>[1]>) => evaluateQuorum(rules, {
  kind: AssemblyKind.ORDINARY,
  call: AssemblyCall.FIRST,
  holding: AssemblyHolding.REGULAR,
  presentShares: 0n,
  totalShares: 100n,
  ...over,
});

describe('exact arithmetic', () => {
  it('compares ratios without rounding', () => {
    expect(meetsRatio(50n, 100n, { num: 1, den: 2, strict: true })).toBe(false);
    expect(meetsRatio(51n, 100n, { num: 1, den: 2, strict: true })).toBe(true);
    expect(meetsRatio(60n, 90n, { num: 2, den: 3, strict: false })).toBe(true);
    expect(meetsRatio(59n, 90n, { num: 2, den: 3, strict: false })).toBe(false);
    expect(minimumToMeet(120n, { num: 1, den: 3, strict: true })).toBe(41n);
    expect(minimumToMeet(91n, { num: 2, den: 3, strict: false })).toBe(61n);
    expect(percent(45n, 60n)).toBe('75');
    expect(percent(1n, 3n)).toBe('33.33');
  });
});

describe('quorum (matrix 1, section 7)', () => {
  it('first call needs more than half of all voting shares: 50 of 100 fails, 51 passes', () => {
    expect(quorum({ presentShares: 50n }).met).toBe(false);
    expect(quorum({ presentShares: 51n }).met).toBe(true);
    expect(quorum({ presentShares: 50n }).requiredShares).toBe(51n);
  });

  it('ordinary second call is formal with any attendance but never with zero', () => {
    const second = { call: AssemblyCall.SECOND, gapDays: 15, firstCallResultInAd: true };
    expect(quorum({ ...second, presentShares: 0n }).met).toBe(false);
    expect(quorum({ ...second, presentShares: 1n }).met).toBe(true);
  });

  it('extraordinary with 120 shares: first call 60 rejected / 61 accepted; second call 40 rejected / 41 accepted', () => {
    const base = { kind: AssemblyKind.EXTRAORDINARY, totalShares: 120n };
    expect(quorum({ ...base, presentShares: 60n }).met).toBe(false);
    expect(quorum({ ...base, presentShares: 61n }).met).toBe(true);
    const second = { ...base, call: AssemblyCall.SECOND, gapDays: 20, firstCallResultInAd: true };
    expect(quorum({ ...second, presentShares: 40n }).met).toBe(false);
    expect(quorum({ ...second, presentShares: 41n }).met).toBe(true);
  });

  it('41 shares without the first-call result in the second advertisement is not enough', () => {
    const result = quorum({ kind: AssemblyKind.EXTRAORDINARY, totalShares: 120n, call: AssemblyCall.SECOND, gapDays: 20, firstCallResultInAd: false, presentShares: 41n });
    expect(result.met).toBe(false);
    expect(result.reasons.join(' ')).toContain('نتیجه دعوت نوبت اول');
  });

  it('second call outside the 10–40 day window is not formal', () => {
    const second = { call: AssemblyCall.SECOND, firstCallResultInAd: true, presentShares: 90n };
    expect(quorum({ ...second, gapDays: 9 }).met).toBe(false);
    expect(quorum({ ...second, gapDays: 10 }).met).toBe(true);
    expect(quorum({ ...second, gapDays: 40 }).met).toBe(true);
    expect(quorum({ ...second, gapDays: 41 }).met).toBe(false);
  });

  it('after a recess the quorum must be at least that of the recess-declaring session', () => {
    const recess = { holding: AssemblyHolding.AFTER_RECESS, requiredMinShares: 70n };
    expect(quorum({ ...recess, presentShares: 69n }).met).toBe(false);
    expect(quorum({ ...recess, presentShares: 70n }).met).toBe(true);
    expect(quorum({ ...recess, presentShares: 70n, requiredMinShares: null }).met).toBe(false);
  });

  it('counts calendar days in Tehran time', () => {
    expect(calendarDaysBetween(new Date('2026-03-01T21:00:00Z'), new Date('2026-03-11T06:00:00Z'))).toBe(9);
    expect(calendarDaysBetween(new Date('2026-03-01T06:00:00Z'), new Date('2026-03-11T06:00:00Z'))).toBe(10);
  });
});

describe('resolution tally (matrix 2)', () => {
  const ordinary = rules.approval.ordinary;

  it('100 present, 45 for, 15 against, 40 silent: 75% of votes taken but NOT approved on present votes', () => {
    const seats = [seat('a', 45), seat('b', 15), seat('c', 40)];
    const tally = tallyResolution(seats, [{ attendanceId: 'a', choice: 'FOR' }, { attendanceId: 'b', choice: 'AGAINST' }], ordinary);
    expect(tally.forPercentOfVoted).toBe('75');
    expect(tally.forPercentOfPresent).toBe('45');
    expect(tally.abstainVotes).toBe('40');
    expect(tally.approved).toBe(false);
    expect(tally.requiredForVotes).toBe('51');
  });

  it('half plus one: 51 of 100 approves, 50 does not', () => {
    expect(tallyResolution([seat('a', 51), seat('b', 49)], [{ attendanceId: 'a', choice: 'FOR' }], ordinary).approved).toBe(true);
    expect(tallyResolution([seat('a', 50), seat('b', 50)], [{ attendanceId: 'a', choice: 'FOR' }], ordinary).approved).toBe(false);
  });

  it('extraordinary: of 90 present, 60 for reaches two thirds; 59 with nobody against does not', () => {
    const threshold = rules.approval.extraordinary;
    expect(tallyResolution([seat('a', 60), seat('b', 30)], [{ attendanceId: 'a', choice: 'FOR' }], threshold).approved).toBe(true);
    const short = tallyResolution([seat('a', 59), seat('b', 31)], [{ attendanceId: 'a', choice: 'FOR' }], threshold);
    expect(short.approved).toBe(false);
    expect(short.againstVotes).toBe('0');
  });

  it('ignores ballots from seats that were not eligible when the ballot opened', () => {
    const tally = tallyResolution([seat('a', 10)], [{ attendanceId: 'ghost', choice: 'FOR' }], ordinary);
    expect(tally.forVotes).toBe('0');
    expect(tally.votedSeats).toBe(0);
  });
});

describe('election tally (matrix 2, row 4)', () => {
  const candidates = [{ id: 'x', name: 'X' }, { id: 'y', name: 'Y' }, { id: 'z', name: 'Z' }, { id: 'w', name: 'W' }];

  it('cumulative: base votes × seats split equally over the ticked candidates; all on one is allowed', () => {
    const seats = [seat('a', 10), seat('b', 10)];
    const tally = tallyElection(seats, [
      { attendanceId: 'a', candidateIds: ['x'] },
      { attendanceId: 'b', candidateIds: ['y', 'z'] },
    ], candidates, 3, true);
    const votes = Object.fromEntries(tally.candidates.map((candidate) => [candidate.id, candidate.votes]));
    expect(votes).toEqual({ x: '30', y: '15', z: '15', w: '0' });
    expect(tally.candidates.filter((candidate) => candidate.elected).map((candidate) => candidate.id).sort()).toEqual(['x', 'y', 'z']);
  });

  it('keeps fractional shares exact (3 votes split over 2 picks = 1.5 each)', () => {
    const tally = tallyElection([seat('a', 1)], [{ attendanceId: 'a', candidateIds: ['x', 'y'] }], candidates, 3, true);
    expect(tally.candidates.find((candidate) => candidate.id === 'x')?.votes).toBe('1.5');
  });

  it('simple (inspectors): each ticked candidate gets the base votes', () => {
    const tally = tallyElection([seat('a', 7)], [{ attendanceId: 'a', candidateIds: ['x', 'y'] }], candidates, 2, false);
    expect(tally.candidates.find((candidate) => candidate.id === 'y')?.votes).toBe('7');
  });

  it('a tie across the last seat elects nobody for that seat', () => {
    const tally = tallyElection([seat('a', 10), seat('b', 10)], [
      { attendanceId: 'a', candidateIds: ['x'] },
      { attendanceId: 'b', candidateIds: ['y'] },
    ], candidates, 1, true);
    expect(tally.undecided).toBe(true);
    expect(tally.candidates.some((candidate) => candidate.elected)).toBe(false);
  });

  it('rejects more picks than seats, duplicates and unknown candidates', () => {
    expect(validateElectionBallot(['x', 'y', 'z'], candidates, 2)).toBeTruthy();
    expect(validateElectionBallot(['x', 'x'], candidates, 2)).toBeTruthy();
    expect(validateElectionBallot(['nope'], candidates, 2)).toBeTruthy();
    expect(validateElectionBallot([], candidates, 2)).toBeTruthy();
    expect(validateElectionBallot(['x', 'y'], candidates, 2)).toBeNull();
  });
});

describe('agenda competence (sections 6–7)', () => {
  it('capital increase is never an ordinary item and budget approval never an extraordinary one', () => {
    expect(topicAllowed(AssemblyKind.ORDINARY, AssemblyAgendaTopic.CAPITAL_CHANGE)).toBe(false);
    expect(topicAllowed(AssemblyKind.EXTRAORDINARY, AssemblyAgendaTopic.CAPITAL_CHANGE)).toBe(true);
    expect(topicAllowed(AssemblyKind.EXTRAORDINARY, AssemblyAgendaTopic.BUDGET_APPROVAL)).toBe(false);
  });

  it('elections never turn into a for/against ballot', () => {
    expect(topicDefinition(AssemblyAgendaTopic.ELECT_DIRECTORS).decisionMode).toBe(AssemblyDecisionMode.ELECTION);
    expect(topicDefinition(AssemblyAgendaTopic.ELECT_INSPECTORS).decisionMode).toBe(AssemblyDecisionMode.ELECTION);
  });

  it('financial statements require the auditor report file and its reading', () => {
    const keys = topicDefinition(AssemblyAgendaTopic.FINANCIAL_STATEMENTS).checklist.filter((item) => item.mandatory).map((item) => item.key);
    expect(keys).toEqual(expect.arrayContaining(['AUDITOR_REPORT_FILE', 'AUDITOR_REPORT_READ']));
  });

  it('uses one canonical title for «ordinary held extraordinarily»', () => {
    expect(assemblyTypeTitle(AssemblyKind.ORDINARY, AssemblyOrdinaryMode.EXTRAORDINARY_SESSION)).toBe('مجمع عمومی عادی به‌طور فوق‌العاده');
    expect(assemblyTypeTitle(AssemblyKind.EXTRAORDINARY, null)).toBe('مجمع عمومی فوق‌العاده');
  });
});

describe('checklists and confirmations', () => {
  it('a mandatory item cannot be bypassed with «not related»', () => {
    expect(checklistUpdateIssue({ mandatory: true }, AssemblyChecklistStatus.NOT_APPLICABLE, 'x')).toBeTruthy();
    expect(checklistUpdateIssue({ mandatory: false }, AssemblyChecklistStatus.NOT_APPLICABLE, '')).toBeTruthy();
    expect(checklistUpdateIssue({ mandatory: false }, AssemblyChecklistStatus.NOT_APPLICABLE, 'دلیل')).toBeNull();
    expect(blockingChecklistItems([
      { key: 'a', title: 'a', mandatory: true, status: AssemblyChecklistStatus.DEFICIENT },
      { key: 'b', title: 'b', mandatory: false, status: AssemblyChecklistStatus.PENDING },
    ]).map((item) => item.key)).toEqual(['a']);
  });

  it('confirmations of an older version no longer count after an edit', () => {
    const confirmations = [
      { boardRole: AssemblyBoardRole.CHAIR, subjectVersion: 1 },
      { boardRole: AssemblyBoardRole.OBSERVER_1, subjectVersion: 1 },
      { boardRole: AssemblyBoardRole.OBSERVER_2, subjectVersion: 1 },
    ];
    expect(missingConfirmers(CONFIRMERS.presidium, confirmations, 1)).toEqual([]);
    expect(missingConfirmers(CONFIRMERS.presidium, confirmations, 2)).toHaveLength(3);
  });
});

describe('rules profile', () => {
  it('accepts the statutory defaults and rejects a profile with an unstated threshold', () => {
    expect(parseRulesProfile(rules).ok).toBe(true);
    const broken = JSON.parse(JSON.stringify(rules));
    delete broken.approval.extraordinary;
    const result = parseRulesProfile(broken);
    expect(result.ok).toBe(false);
    const missingDenominator = { ...JSON.parse(JSON.stringify(rules)), approval: { ...rules.approval, denominator: 'VOTES_CAST' } };
    expect(parseRulesProfile(missingDenominator).ok).toBe(false);
  });
});
