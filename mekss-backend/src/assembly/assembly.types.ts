import { Prisma, Role } from '@prisma/client';

/**
 * Whoever acts inside an assembly. People are identified per assembly by a verified phone
 * number: system users through their normal sign-in, everyone else (representatives,
 * attorneys, board members without an account) through an assembly-scoped SMS sign-in.
 */
export type AssemblyActor = {
  phone: string;
  name: string;
  userId?: string;
  role?: Role;
  /** Set for assembly-portal sign-ins: the only assembly this token may touch. */
  portalAssemblyId?: string;
  portalSessionId?: string;
};

export type AssemblyRequest = { assemblyActor: AssemblyActor; ip?: string; headers: Record<string, unknown> };

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export const toAsciiDigits = (value: string): string =>
  value
    .replace(/[۰-۹]/g, (digit) => String(PERSIAN_DIGITS.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String(ARABIC_DIGITS.indexOf(digit)));

/** 09xxxxxxxxx form; the same normalisation the rest of the API applies to mobile numbers. */
export const normalizePhone = (value: string): string => {
  const digits = toAsciiDigits(String(value ?? '').trim()).replace(/\D/g, '');
  if (digits.startsWith('0098')) return `0${digits.slice(4)}`;
  if (digits.startsWith('98') && digits.length === 12) return `0${digits.slice(2)}`;
  if (digits.length === 10 && digits.startsWith('9')) return `0${digits}`;
  return digits;
};

export const IRANIAN_MOBILE = /^09\d{9}$/;

/** JSON-safe copy: bigint and Prisma.Decimal become strings, dates ISO strings. */
export const toWire = <T>(value: T): unknown => {
  if (value === null || value === undefined) return value;
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (Prisma.Decimal.isDecimal(value)) return (value as unknown as Prisma.Decimal).toString();
  if (Array.isArray(value)) return value.map((item) => toWire(item));
  if (typeof value === 'object') {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, item]) => [key, toWire(item)]));
  }
  return value;
};
