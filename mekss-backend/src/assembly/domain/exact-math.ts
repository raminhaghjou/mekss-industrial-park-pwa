/**
 * Exact arithmetic for quorum and vote thresholds. Every comparison is done on integers
 * (bigint), never on rounded percentages: the spec requires "compare with the exact number".
 */

/** A threshold such as «more than one half» (1/2, strict) or «at least two thirds» (2/3, inclusive). */
export type Ratio = { num: number; den: number; strict: boolean };

export const toBigInt = (value: bigint | number | string | null | undefined): bigint => {
  if (value === null || value === undefined || value === '') return 0n;
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) throw new RangeError(`Not an exact integer: ${value}`);
    return BigInt(value);
  }
  if (!/^-?\d+$/.test(value.trim())) throw new RangeError(`Not an integer: ${value}`);
  return BigInt(value.trim());
};

/** part / whole compared with num / den, cross-multiplied so nothing is ever rounded. */
export const meetsRatio = (part: bigint, whole: bigint, ratio: Ratio): boolean => {
  if (whole <= 0n) return false;
  const left = part * BigInt(ratio.den);
  const right = whole * BigInt(ratio.num);
  return ratio.strict ? left > right : left >= right;
};

/** Smallest integer part that satisfies the ratio (e.g. 61 of 120 for «more than half»). */
export const minimumToMeet = (whole: bigint, ratio: Ratio): bigint => {
  if (whole <= 0n) return 0n;
  const num = whole * BigInt(ratio.num);
  const den = BigInt(ratio.den);
  const floor = num / den;
  if (ratio.strict) return floor + 1n;
  return num % den === 0n ? floor : floor + 1n;
};

/** Display-only percentage with `digits` decimals (half-up). Never used for a decision. */
export const percent = (part: bigint, whole: bigint, digits = 2): string => {
  if (whole <= 0n) return '0';
  const scale = 10n ** BigInt(digits);
  const scaled = (part * 100n * scale * 2n + whole) / (whole * 2n);
  const integer = scaled / scale;
  const fraction = (scaled % scale).toString().padStart(digits, '0').replace(/0+$/, '');
  return fraction ? `${integer}.${fraction}` : integer.toString();
};

const gcd = (a: bigint, b: bigint): bigint => (b === 0n ? a : gcd(b, a % b));

/** lcm(1..n): a common denominator so splitting n votes over any k ≤ n picks stays integral. */
export const lcmUpTo = (n: number): bigint => {
  let result = 1n;
  for (let i = 2n; i <= BigInt(n); i += 1n) result = (result * i) / gcd(result, i);
  return result;
};

/** scaled / scale as a decimal string with up to `digits` places (display only). */
export const scaledToDecimal = (scaled: bigint, scale: bigint, digits = 4): string => {
  const factor = 10n ** BigInt(digits);
  const rounded = (scaled * factor * 2n + scale) / (scale * 2n);
  const integer = rounded / factor;
  const fraction = (rounded % factor).toString().padStart(digits, '0').replace(/0+$/, '');
  return fraction ? `${integer}.${fraction}` : integer.toString();
};
