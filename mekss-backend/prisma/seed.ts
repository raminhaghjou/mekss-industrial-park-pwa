/**
 * `npm run prisma:seed` for a local database: the same create-only setup the deploy runs
 * (prisma/bootstrap.ts), with the demo data switched on outside production. Running it again
 * changes nothing that already exists.
 */
import { PrismaClient } from '@prisma/client';
import { bootstrap } from './bootstrap';

const prisma = new PrismaClient();
const development = process.env.NODE_ENV !== 'production';
const env = {
  ...process.env,
  MEKSS_ADMIN_PHONE: process.env.MEKSS_ADMIN_PHONE || process.env.SEED_ADMIN_PHONE || (development ? '09120000000' : undefined),
  MEKSS_SEED_DEMO: process.env.MEKSS_SEED_DEMO || (development ? 'true' : 'false'),
};

bootstrap(prisma, env, (message) => console.info(`[seed] ${message}`))
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
