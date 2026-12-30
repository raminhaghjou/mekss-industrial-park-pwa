import { PrismaClient } from '@prisma/client';
import { createHash, randomBytes } from 'crypto';

/** Token keys that are written in this repository, so anyone could sign a token with them. */
const PUBLISHED = new Set([
  'local-development-jwt-signing-key-not-for-production',
  'development-only-change-me',
  'mekss-secret',
]);
/** SHA-256 of the sample value in .env.example. */
const PUBLISHED_HASHES = new Set(['1054472c2b2f6724435be5de41c45123329369609c504c82c62fdf8f35272e35']);
const SETTING_KEY = 'jwt_signing_secret';

export const isPublishedKey = (value: string | undefined): boolean =>
  !value || PUBLISHED.has(value) || PUBLISHED_HASHES.has(createHash('sha256').update(value).digest('hex'));

let replacement: string | null = null;

/** The key that signs sessions: the configured one, or a private one when that one is public. */
export const signingKey = (configured: string | undefined): string => replacement ?? configured ?? 'development-only-change-me';

/**
 * A server deployed without its own key gets a random one, created once and kept in the database, so
 * forged tokens are refused. Nobody is signed out: refresh tokens do not depend on this key.
 */
export const resolveSigningKey = async (configured: string | undefined): Promise<string> => {
  if (!isPublishedKey(configured)) return configured as string;
  const client = new PrismaClient();
  try {
    await client.appSetting.createMany({ data: [{ key: SETTING_KEY, value: { secret: randomBytes(48).toString('base64') } }], skipDuplicates: true });
    const row = await client.appSetting.findUnique({ where: { key: SETTING_KEY } });
    replacement = (row?.value as { secret?: string } | undefined)?.secret ?? null;
  } finally {
    await client.$disconnect();
  }
  return signingKey(configured);
};
