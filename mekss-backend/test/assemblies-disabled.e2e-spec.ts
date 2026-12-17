import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { PlatformSettingsService } from '../src/core/platform-settings.service';
import { PrismaService } from '../src/core/prisma.service';

// The .env default is off: nothing of the module may be reachable until the panel switches it on.
process.env.ASSEMBLIES_ENABLED = 'false';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { AppModule } = require('../src/app.module');

describe('General assemblies switched off (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminId = '';

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    await prisma.appSetting.deleteMany({ where: { key: 'assembly_settings' } });
    // Settings changes are audited against a real user; the audit log is append-only, so this
    // inactive account stays in the disposable test schema.
    adminId = (await prisma.user.upsert({
      where: { phoneNumber: '09129990077' },
      update: {},
      create: { phoneNumber: '09129990077', name: 'admin (assemblies switch test)', password: 'x', role: 'SUPER_ADMIN', isActive: false },
    })).id;
  });

  afterAll(async () => {
    if (prisma) await prisma.appSetting.deleteMany({ where: { key: 'assembly_settings' } });
    if (app) await app.close();
  });

  const routesStatus = async () => {
    const server = app.getHttpServer();
    const list = await Promise.all(['/api/v1/assemblies', '/api/v1/assembly-companies', '/api/v1/assemblies/x/hall'].map((path) => request(server).get(path)));
    return list.map((response) => response.status);
  };

  it('reports the feature as off and serves none of its routes', async () => {
    const features = await request(app.getHttpServer()).get('/api/v1/features');
    expect(features.status).toBe(200);
    expect(features.body).toEqual({ assemblies: false });
    expect(await routesStatus()).toEqual([404, 404, 404]);
    expect((await request(app.getHttpServer()).post('/api/v1/assembly-portal/request').send({ phone: '09120000000' })).status).toBe(404);
  });

  it('is switched on and off again from the panel without a restart', async () => {
    const settings = app.get(PlatformSettingsService);
    await settings.updateAssemblies(adminId, { enabled: true });
    expect((await request(app.getHttpServer()).get('/api/v1/features')).body).toEqual({ assemblies: true });
    // Reachable again: without a token the module now asks for authentication instead of 404.
    expect(await routesStatus()).toEqual([401, 401, 401]);

    await settings.updateAssemblies(adminId, { enabled: false });
    expect((await request(app.getHttpServer()).get('/api/v1/features')).body).toEqual({ assemblies: false });
    expect(await routesStatus()).toEqual([404, 404, 404]);
  });
});
