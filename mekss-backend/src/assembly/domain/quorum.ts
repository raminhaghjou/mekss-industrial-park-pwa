import { AssemblyCall, AssemblyHolding, AssemblyKind } from '@prisma/client';
import { meetsRatio, minimumToMeet } from './exact-math';
import { AssemblyRulesProfile } from './rules-profile';

export type QuorumInput = {
  kind: AssemblyKind;
  call: AssemblyCall;
  holding: AssemblyHolding;
  /** Voting shares of admitted seats; a member counts once whether present or represented. */
  presentShares: bigint;
  /** All voting shares of the company's active members. */
  totalShares: bigint;
  /** After a recess: the present shares of the session that declared it. */
  requiredMinShares?: bigint | null;
  /** Second call only: days between the first-call date and this call's date. */
  gapDays?: number | null;
  /** Second call only: whether the second advertisement cites the first call's result. */
  firstCallResultInAd?: boolean;
};

export type QuorumResult = {
  met: boolean;
  /** Smallest number of present shares that would satisfy the rule. */
  requiredShares: bigint;
  basis: string;
  reasons: string[];
};

/** Second-call formality checks that do not depend on attendance (gap and advertisement). */
export const secondCallFormalityIssues = (
  rules: AssemblyRulesProfile,
  gapDays: number | null | undefined,
  firstCallResultInAd: boolean | undefined,
): string[] => {
  const issues: string[] = [];
  if (!firstCallResultInAd) issues.push('آگهی نوبت دوم باید نتیجه دعوت نوبت اول را قید کند');
  if (gapDays === null || gapDays === undefined || !Number.isFinite(gapDays)) {
    issues.push('فاصله دو نوبت قابل محاسبه نیست');
  } else if (gapDays < rules.secondCallGapDays.min || gapDays > rules.secondCallGapDays.max) {
    issues.push(`فاصله دو نوبت باید بین ${rules.secondCallGapDays.min} تا ${rules.secondCallGapDays.max} روز باشد (فعلی: ${gapDays} روز)`);
  }
  return issues;
};

/** Calendar-day difference between two dates in the Asia/Tehran day (the spec counts days, not hours). */
export const calendarDaysBetween = (from: Date, to: Date): number => {
  const day = (value: Date) => {
    const local = new Date(value.getTime() + 3.5 * 3_600_000);
    return Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  };
  return Math.round((day(to) - day(from)) / 86_400_000);
};

export const evaluateQuorum = (rules: AssemblyRulesProfile, input: QuorumInput): QuorumResult => {
  const reasons: string[] = [];
  const total = input.totalShares;
  const present = input.presentShares;
  if (total <= 0n) {
    return { met: false, requiredShares: 0n, basis: 'سهام دارای حق رأی ثبت نشده است', reasons: ['مجموع سهام دارای حق رأی صفر است'] };
  }

  let met: boolean;
  let requiredShares: bigint;
  let basis: string;
  if (input.call === AssemblyCall.FIRST) {
    const ratio = input.kind === AssemblyKind.ORDINARY ? rules.quorum.ordinaryFirst : rules.quorum.extraordinaryFirst;
    met = meetsRatio(present, total, ratio);
    requiredShares = minimumToMeet(total, ratio);
    basis = `نوبت اول: ${ratio.strict ? 'بیش از' : 'حداقل'} ${ratio.num}/${ratio.den} کل سهام دارای حق رأی`;
  } else if (input.kind === AssemblyKind.ORDINARY) {
    requiredShares = BigInt(Math.max(1, rules.quorum.ordinarySecondMinShares));
    met = present >= requiredShares;
    basis = 'نوبت دوم عادی: با حضور هر تعداد (حضور صفر رسمیت ندارد)';
  } else {
    const ratio = rules.quorum.extraordinarySecond;
    met = meetsRatio(present, total, ratio);
    requiredShares = minimumToMeet(total, ratio);
    basis = `نوبت دوم فوق‌العاده: ${ratio.strict ? 'بیش از' : 'حداقل'} ${ratio.num}/${ratio.den} کل سهام دارای حق رأی`;
  }
  if (!met) reasons.push(`سهام حاضر ${present} از ${total}؛ حداقل لازم ${requiredShares}`);

  if (input.call === AssemblyCall.SECOND) {
    const issues = secondCallFormalityIssues(rules, input.gapDays, input.firstCallResultInAd);
    if (issues.length) { met = false; reasons.push(...issues); }
  }

  if (input.holding === AssemblyHolding.AFTER_RECESS) {
    const floor = input.requiredMinShares ?? null;
    if (floor === null) {
      met = false;
      reasons.push('نصاب جلسه اعلام تنفس در دست نیست');
    } else if (present < floor) {
      met = false;
      reasons.push(`پس از تنفس، نصاب باید حداقل برابر جلسه اعلام تنفس (${floor} سهم) باشد`);
    }
    if (floor !== null && floor > requiredShares) requiredShares = floor;
  }

  return { met, requiredShares, basis, reasons };
};
