import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';

// The switch is off (the default): nothing of the module may be reachable.
process.env.ASSEMBLIES_ENABLED = 'false';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { AppModule } = require('../src/app.module');

describe('General assemblies switched off (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('reports the feature as off and serves none of its routes', async () => {
    const features = await request(app.getHttpServer()).get('/api/v1/features');
    expect(features.status).toBe(200);
    expect(features.body).toEqual({ assemblies: false });
    for (const path of ['/api/v1/assemblies', '/api/v1/assembly-companies', '/api/v1/assemblies/x/hall']) {
      expect((await request(app.getHttpServer()).get(path)).status).toBe(404);
    }
    expect((await request(app.getHttpServer()).post('/api/v1/assembly-portal/request').send({ phone: '09120000000' })).status).toBe(404);
  });
});
