/**
 * First-run setup of the database, safe to run on every deploy (the `migrate` service runs it right
 * after `prisma migrate deploy`). It only ever adds what is missing and never changes or deletes
 * existing rows, so updates cannot overwrite passwords, users or business data.
 *
 *   - Super admin: created once, when no active SUPER_ADMIN exists, from MEKSS_ADMIN_PHONE (and
 *     MEKSS_ADMIN_NAME / MEKSS_ADMIN_PASSWORD). Without a password a strong one is generated, printed
 *     once to this run's log, and must be changed at first sign-in.
 *   - Demo data (sample park, factory, users, invoice ...): only with MEKSS_SEED_DEMO=true, and only
 *     once per database; an AppSetting marker records that it ran.
 *
 * Operator command (create the super admin, or reset its password when it already exists):
 *   docker compose run --rm -e MEKSS_ADMIN_PHONE=0912... migrate npx ts-node --transpile-only prisma/bootstrap.ts admin
 */
import { randomInt } from 'crypto';
import * as bcrypt from 'bcrypt';
import { CargoType, FactoryStatus, InvoiceStatus, Prisma, PrismaClient, RequestPriority, RequestStatus, RequestType, Role, VehicleType } from '@prisma/client';

type Env = Record<string, string | undefined>;
type Log = (message: string) => void;

const MARKER_KEY = 'bootstrap';
const BCRYPT_ROUNDS = 12;
const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

interface Marker {
  superAdminCreatedAt?: string;
  demoSeededAt?: string;
}

const value = (env: Env, ...names: string[]) => names.map((name) => env[name]?.trim()).find(Boolean) || '';

/** 09xxxxxxxxx from Persian/Arabic digits, spaces, +98 or 98 prefixes; null when it is not a mobile number. */
export function normalizeMobile(input: string): string | null {
  const digits = input
    .replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)))
    .replace(/[\s()-]/g, '')
    .replace(/^\+?98/, '0');
  const phone = digits.startsWith('9') ? `0${digits}` : digits;
  return /^09\d{9}$/.test(phone) ? phone : null;
}

/** 16 characters, letters and digits (meets the panel's 10+ letters-and-digits rule), no look-alikes. */
export function generatePassword(): string {
  const letters = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '23456789';
  const all = letters + digits;
  const chars = [letters[randomInt(letters.length)], digits[randomInt(digits.length)]];
  while (chars.length < 16) chars.push(all[randomInt(all.length)]);
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

const isStrong = (password: string) => /^(?=.*[A-Za-z])(?=.*\d).{10,128}$/.test(password);

async function readMarker(prisma: PrismaClient): Promise<Marker> {
  const row = await prisma.appSetting.findUnique({ where: { key: MARKER_KEY } });
  return (row?.value as Marker) ?? {};
}

async function writeMarker(prisma: PrismaClient, patch: Marker): Promise<void> {
  const next = { ...(await readMarker(prisma)), ...patch } as unknown as Prisma.InputJsonValue;
  await prisma.appSetting.upsert({ where: { key: MARKER_KEY }, update: { value: next }, create: { key: MARKER_KEY, value: next } });
}

interface AdminInput {
  phone: string;
  name: string;
  password: string;
  generated: boolean;
  email?: string;
}

function adminInput(env: Env, log: Log): AdminInput | null {
  const rawPhone = value(env, 'MEKSS_ADMIN_PHONE', 'SEED_ADMIN_PHONE');
  if (!rawPhone) return null;
  const phone = normalizeMobile(rawPhone);
  if (!phone) {
    log(`MEKSS_ADMIN_PHONE "${rawPhone}" is not a mobile number (09xxxxxxxxx); super admin not created.`);
    return null;
  }
  const given = value(env, 'MEKSS_ADMIN_PASSWORD', 'SEED_ADMIN_PASSWORD');
  if (given && !isStrong(given)) {
    log('MEKSS_ADMIN_PASSWORD must be 10-128 characters with letters and digits; super admin not created.');
    return null;
  }
  return {
    phone,
    name: value(env, 'MEKSS_ADMIN_NAME', 'SEED_ADMIN_NAME') || 'مدیر سامانه کاروم',
    password: given || generatePassword(),
    generated: !given,
    email: value(env, 'MEKSS_ADMIN_EMAIL', 'SEED_ADMIN_EMAIL') || undefined,
  };
}

const announce = (log: Log, verb: string, input: AdminInput) => {
  log(`Super admin ${verb}: ${input.phone}`);
  if (input.generated) {
    log(`Temporary password (shown only now; it must be changed at first sign-in): ${input.password}`);
  }
};

/** Creates the first super admin; does nothing while any active SUPER_ADMIN exists. */
export async function ensureSuperAdmin(prisma: PrismaClient, env: Env, log: Log): Promise<'exists' | 'created' | 'skipped'> {
  const existing = await prisma.user.count({ where: { role: Role.SUPER_ADMIN, isActive: true } });
  if (existing > 0) {
    log('Super admin already exists; left unchanged.');
    return 'exists';
  }
  const input = adminInput(env, log);
  if (!input) {
    log('No super admin yet. Set MEKSS_ADMIN_PHONE (and optionally MEKSS_ADMIN_PASSWORD) in .env and deploy again.');
    return 'skipped';
  }
  const taken = await prisma.user.findUnique({ where: { phoneNumber: input.phone }, select: { role: true } });
  if (taken) {
    log(`The number ${input.phone} already belongs to a ${taken.role} account; choose another number or use the "admin" command.`);
    return 'skipped';
  }
  await prisma.user.create({
    data: {
      phoneNumber: input.phone,
      name: input.name,
      email: input.email,
      role: Role.SUPER_ADMIN,
      password: await bcrypt.hash(input.password, BCRYPT_ROUNDS),
      isApproved: true,
      isActive: true,
      mustChangePassword: input.generated,
    },
  });
  await writeMarker(prisma, { superAdminCreatedAt: new Date().toISOString() });
  announce(log, 'created', input);
  return 'created';
}

/**
 * Operator command: creates the super admin, or gives an existing SUPER_ADMIN with that number a new
 * password, re-activates it and signs it out everywhere. Never promotes another role.
 */
export async function upsertSuperAdmin(prisma: PrismaClient, env: Env, log: Log): Promise<'created' | 'reset' | 'refused'> {
  const input = adminInput(env, log);
  if (!input) {
    log('Usage: MEKSS_ADMIN_PHONE=09xxxxxxxxx [MEKSS_ADMIN_PASSWORD=...] [MEKSS_ADMIN_NAME=...] bootstrap.ts admin');
    return 'refused';
  }
  const user = await prisma.user.findUnique({ where: { phoneNumber: input.phone } });
  const password = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  if (!user) {
    await prisma.user.create({
      data: { phoneNumber: input.phone, name: input.name, email: input.email, role: Role.SUPER_ADMIN, password, isApproved: true, isActive: true, mustChangePassword: input.generated },
    });
    announce(log, 'created', input);
    return 'created';
  }
  if (user.role !== Role.SUPER_ADMIN) {
    log(`${input.phone} is a ${user.role} account; it is not turned into a super admin. Use another number.`);
    return 'refused';
  }
  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { password, isActive: true, isApproved: true, mustChangePassword: input.generated, sessionVersion: { increment: 1 } },
    }),
    prisma.refreshToken.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);
  announce(log, 'password reset', input);
  return 'reset';
}

async function userIfMissing(prisma: PrismaClient, data: { phoneNumber: string; name: string; role: Role; password: string; email?: string }) {
  const found = await prisma.user.findUnique({ where: { phoneNumber: data.phoneNumber } });
  if (found) return found;
  if (data.email && (await prisma.user.findUnique({ where: { email: data.email } }))) data.email = undefined;
  return prisma.user.create({ data: { ...data, isApproved: true, isActive: true } });
}

/** Sample park, factory, users and records for trying the system; once per database, create-only. */
export async function seedDemo(prisma: PrismaClient, env: Env, log: Log): Promise<'seeded' | 'already' | 'off'> {
  if (!/^(1|true|yes|on)$/i.test(value(env, 'MEKSS_SEED_DEMO'))) return 'off';
  if ((await readMarker(prisma)).demoSeededAt) {
    log('Demo data was added before; not added again.');
    return 'already';
  }
  const given = value(env, 'MEKSS_SEED_DEMO_PASSWORD', 'SEED_DEMO_PASSWORD');
  const demoPassword = given && isStrong(given) ? given : generatePassword();
  const password = await bcrypt.hash(demoPassword, BCRYPT_ROUNDS);
  const admin = await prisma.user.findFirst({ where: { role: Role.SUPER_ADMIN }, orderBy: { createdAt: 'asc' } });

  const parkManager = await userIfMissing(prisma, { phoneNumber: '09120000001', name: 'مدیر پارک نمونه', role: Role.PARK_MANAGER, password, email: 'park.manager@example.test' });
  const factoryOwner = await userIfMissing(prisma, { phoneNumber: '09120000002', name: 'مالک کارخانه نمونه', role: Role.FACTORY_OWNER, password, email: 'factory.owner@example.test' });
  const guard = await userIfMissing(prisma, { phoneNumber: '09120000003', name: 'نگهبان نمونه', role: Role.SECURITY_GUARD, password });
  await userIfMissing(prisma, { phoneNumber: '09120000004', name: 'ناظر دولتی نمونه', role: Role.GOVERNMENT_OFFICIAL, password });

  const park = (await prisma.industrialPark.findUnique({ where: { code: 'MEKSS-DEMO' } }))
    ?? (await prisma.industrialPark.create({
      data: {
        code: 'MEKSS-DEMO',
        name: 'شهرک صنعتی نمونه کاروم',
        province: 'تهران',
        city: 'تهران',
        address: 'آدرس نمونه',
        phoneNumber: '02100000000',
        guardPhone: guard.phoneNumber,
        managers: { connect: { id: parkManager.id } },
      },
    }));

  const factory = (await prisma.factory.findUnique({ where: { licenseNumber: 'MEKSS-DEMO-LICENSE' } }))
    ?? (await prisma.factory.create({
      data: {
        name: 'کارخانه نمونه کاروم',
        licenseNumber: 'MEKSS-DEMO-LICENSE',
        nationalId: '14000000000',
        activityType: 'تولید نمونه',
        address: 'آدرس کارخانه نمونه',
        phoneNumber: '02100000001',
        managerId: factoryOwner.id,
        parkId: park.id,
        status: FactoryStatus.ACTIVE,
        isApproved: true,
      },
    }));

  if (!(await prisma.factoryEmployee.findUnique({ where: { nationalId: '0012345678' } }))) {
    await prisma.factoryEmployee.create({
      data: { name: 'کارمند نمونه', phoneNumber: '09120000005', nationalId: '0012345678', position: 'اپراتور', department: 'تولید', hireDate: new Date('2024-01-01'), salary: 100000000, factoryId: factory.id },
    });
  }
  if (admin && !(await prisma.invoice.findUnique({ where: { invoiceNumber: 'DEMO-0001' } }))) {
    await prisma.invoice.create({
      data: { invoiceNumber: 'DEMO-0001', amount: 10000000, taxAmount: 900000, totalAmount: 10900000, description: 'صورتحساب نمونه', dueDate: new Date(Date.now() + 30 * 86_400_000), status: InvoiceStatus.PENDING, factoryId: factory.id, createdById: admin.id },
    });
  }
  if (!(await prisma.gatePass.findFirst({ where: { qrCode: 'KAROUM-DEMO-GATE-PASS' } }))) {
    await prisma.gatePass.create({
      data: {
        cargoType: CargoType.RAW_MATERIALS, driverName: 'راننده نمونه', driverNationalId: '1234567890', driverPhone: '09120000006',
        vehicleType: VehicleType.KHAVAR, licensePlate: '12الف123-45', exitDate: new Date(Date.now() + 7 * 86_400_000),
        qrCode: 'KAROUM-DEMO-GATE-PASS', factoryId: factory.id, createdById: factoryOwner.id,
      },
    });
  }
  if (!(await prisma.request.findFirst({ where: { title: 'درخواست نمونه', factoryId: factory.id } }))) {
    await prisma.request.create({
      data: { type: RequestType.OTHER, title: 'درخواست نمونه', description: 'درخواست نمونه برای آشنایی با گردش کار.', data: { source: 'seed' }, attachments: [], status: RequestStatus.PENDING, priority: RequestPriority.MEDIUM, factoryId: factory.id, creatorId: factoryOwner.id },
    });
  }

  await writeMarker(prisma, { demoSeededAt: new Date().toISOString() });
  log('Demo data added: users 09120000001 (park manager), 09120000002 (factory owner), 09120000003 (guard), 09120000004 (government official).');
  log(given && isStrong(given) ? 'Demo users use MEKSS_SEED_DEMO_PASSWORD.' : `Demo users' password (shown only now): ${demoPassword}`);
  return 'seeded';
}

/**
 * Default names the pre-Karoum seed wrote, renamed once to the new brand. Only exact matches of
 * those built-in defaults change; a name anyone typed is never touched.
 */
const LEGACY_NAMES = {
  user: [['مدیر سامانه MEKSS', 'مدیر سامانه کاروم']],
  park: [['شهرک صنعتی نمونه MEKSS', 'شهرک صنعتی نمونه کاروم']],
  factory: [['کارخانه نمونه MEKSS', 'کارخانه نمونه کاروم']],
} as const;

export async function renameLegacyDefaults(prisma: PrismaClient, log: Log): Promise<number> {
  let renamed = 0;
  for (const [from, to] of LEGACY_NAMES.user) renamed += (await prisma.user.updateMany({ where: { name: from }, data: { name: to } })).count;
  for (const [from, to] of LEGACY_NAMES.park) renamed += (await prisma.industrialPark.updateMany({ where: { name: from }, data: { name: to } })).count;
  for (const [from, to] of LEGACY_NAMES.factory) renamed += (await prisma.factory.updateMany({ where: { name: from }, data: { name: to } })).count;
  if (renamed) log(`${renamed} نام پیش‌فرض قدیمی (MEKSS) به کاروم تغییر کرد.`);
  return renamed;
}

export async function bootstrap(prisma: PrismaClient, env: Env, log: Log) {
  await renameLegacyDefaults(prisma, log);
  return { superAdmin: await ensureSuperAdmin(prisma, env, log), demo: await seedDemo(prisma, env, log) };
}

if (require.main === module) {
  const prisma = new PrismaClient();
  const log: Log = (message) => console.info(`[bootstrap] ${message}`);
  const run = process.argv[2] === 'admin' ? upsertSuperAdmin(prisma, process.env, log) : bootstrap(prisma, process.env, log);
  run
    .then((result) => {
      if (result === 'refused') process.exitCode = 1;
    })
    .catch((error) => {
      // A failed first-run setup must not keep the site down: log it and let the backend start.
      console.error('[bootstrap] failed:', error instanceof Error ? error.message : error);
      if (process.argv[2] === 'admin') process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
