import { PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { bootstrap, normalizeMobile, upsertSuperAdmin } from '../prisma/bootstrap';

/**
 * The deploy runs prisma/bootstrap.ts after every migration. On a real database: the first run
 * creates the super admin (and the demo data when asked), later runs change nothing, whatever the
 * environment now says.
 */
describe('Database bootstrap (e2e)', () => {
  const prisma = new PrismaClient();
  const lines: string[] = [];
  const log = (message: string) => lines.push(message);
  const ADMIN = '09129990001';
  let otherAdmins: string[] = [];

  beforeAll(async () => {
    // Earlier suites may have left super admins: park them so this one starts from an empty system.
    otherAdmins = (await prisma.user.findMany({ where: { role: Role.SUPER_ADMIN, isActive: true }, select: { id: true } })).map((user) => user.id);
    await prisma.user.updateMany({ where: { id: { in: otherAdmins } }, data: { isActive: false } });
    await prisma.appSetting.deleteMany({ where: { key: 'bootstrap' } });
  });

  afterAll(async () => {
    await prisma.user.updateMany({ where: { id: { in: otherAdmins } }, data: { isActive: true } });
    await prisma.$disconnect();
  });

  const tempPassword = () => {
    const line = lines.find((entry) => entry.startsWith('Temporary password'));
    return line?.split(': ').pop() ?? '';
  };

  it('reads mobile numbers the way people type them', () => {
    expect(normalizeMobile('۰۹۱۲ ۹۹۹ ۰۰۰۱')).toBe(ADMIN);
    expect(normalizeMobile('+989129990001')).toBe(ADMIN);
    expect(normalizeMobile('9129990001')).toBe(ADMIN);
    expect(normalizeMobile('02112345678')).toBeNull();
  });

  it('waits for a phone number, then creates the super admin once with a temporary password', async () => {
    expect((await bootstrap(prisma, {}, log)).superAdmin).toBe('skipped');
    expect(await prisma.user.count({ where: { phoneNumber: ADMIN } })).toBe(0);

    lines.length = 0;
    expect(await bootstrap(prisma, { MEKSS_ADMIN_PHONE: '۰۹۱۲۹۹۹۰۰۰۱', MEKSS_ADMIN_NAME: 'مدیر کل' }, log)).toEqual({ superAdmin: 'created', demo: 'off' });
    const admin = await prisma.user.findUniqueOrThrow({ where: { phoneNumber: ADMIN } });
    expect(admin).toMatchObject({ role: Role.SUPER_ADMIN, name: 'مدیر کل', isActive: true, isApproved: true, mustChangePassword: true });
    expect(tempPassword()).toMatch(/^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d]{16}$/);
    expect(await bcrypt.compare(tempPassword(), admin.password)).toBe(true);
  });

  it('never touches the super admin again on later deploys, whatever .env now holds', async () => {
    const changed = await bcrypt.hash('ChangedByAdmin123', 4);
    await prisma.user.update({ where: { phoneNumber: ADMIN }, data: { password: changed, name: 'نام جدید', mustChangePassword: false } });

    for (let run = 0; run < 2; run += 1) {
      expect((await bootstrap(prisma, { MEKSS_ADMIN_PHONE: ADMIN, MEKSS_ADMIN_PASSWORD: 'Another123456' }, log)).superAdmin).toBe('exists');
    }
    expect(await prisma.user.findUniqueOrThrow({ where: { phoneNumber: ADMIN } })).toMatchObject({ password: changed, name: 'نام جدید', mustChangePassword: false });
    expect(await prisma.user.count({ where: { role: Role.SUPER_ADMIN, isActive: true } })).toBe(1);
  });

  it('adds the demo data once, and a second run neither duplicates nor resets it', async () => {
    const env = { MEKSS_SEED_DEMO: 'true', MEKSS_SEED_DEMO_PASSWORD: 'DemoPass12345' };
    expect((await bootstrap(prisma, env, log)).demo).toBe('seeded');
    const manager = await prisma.user.findUniqueOrThrow({ where: { phoneNumber: '09120000001' } });
    expect(await bcrypt.compare('DemoPass12345', manager.password)).toBe(true);
    expect(await prisma.industrialPark.count({ where: { code: 'MEKSS-DEMO' } })).toBe(1);

    // Someone works with the demo records; the next deploy must keep their edits.
    await prisma.user.update({ where: { id: manager.id }, data: { name: 'ویرایش‌شده', password: 'kept-hash' } });
    await prisma.industrialPark.update({ where: { code: 'MEKSS-DEMO' }, data: { name: 'شهرک ویرایش‌شده' } });
    const counts = async () => Promise.all([prisma.user.count(), prisma.factory.count(), prisma.invoice.count(), prisma.gatePass.count(), prisma.request.count()]);
    const before = await counts();

    expect((await bootstrap(prisma, env, log)).demo).toBe('already');
    expect(await counts()).toEqual(before);
    expect(await prisma.user.findUniqueOrThrow({ where: { id: manager.id } })).toMatchObject({ name: 'ویرایش‌شده', password: 'kept-hash' });
    expect((await prisma.industrialPark.findUniqueOrThrow({ where: { code: 'MEKSS-DEMO' } })).name).toBe('شهرک ویرایش‌شده');
  });

  it('lets the operator reset the super admin password, signing it out, but never promotes another role', async () => {
    const admin = await prisma.user.findUniqueOrThrow({ where: { phoneNumber: ADMIN } });
    await prisma.refreshToken.create({ data: { tokenHash: 'bootstrap-test-token', userId: admin.id, expiresAt: new Date(Date.now() + 86_400_000) } });

    expect(await upsertSuperAdmin(prisma, { MEKSS_ADMIN_PHONE: ADMIN, MEKSS_ADMIN_PASSWORD: 'FreshStart2026' }, log)).toBe('reset');
    const reset = await prisma.user.findUniqueOrThrow({ where: { id: admin.id } });
    expect(await bcrypt.compare('FreshStart2026', reset.password)).toBe(true);
    expect(reset.sessionVersion).toBe(admin.sessionVersion + 1);
    expect(reset.mustChangePassword).toBe(false);
    expect(await prisma.refreshToken.count({ where: { userId: admin.id, revokedAt: null } })).toBe(0);

    expect(await upsertSuperAdmin(prisma, { MEKSS_ADMIN_PHONE: '09120000002' }, log)).toBe('refused');
    expect((await prisma.user.findUniqueOrThrow({ where: { phoneNumber: '09120000002' } })).role).toBe(Role.FACTORY_OWNER);
    expect(await upsertSuperAdmin(prisma, { MEKSS_ADMIN_PHONE: ADMIN, MEKSS_ADMIN_PASSWORD: 'short' }, log)).toBe('refused');
  });
});
