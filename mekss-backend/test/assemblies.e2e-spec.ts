import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { Role } from '@prisma/client';
import * as request from 'supertest';
import { PrismaService } from '../src/core/prisma.service';
import { requestContextMiddleware } from '../src/core/request-context';
import { SmsTemplateKey } from '../src/core/sms/sms-templates';
import { SmsGateway } from '../src/core/sms.gateway';

// The module is switched on by default here; a value saved in the panel would override it, so the
// test removes any stored assembly settings first.
process.env.ASSEMBLIES_ENABLED = 'true';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { AppModule } = require('../src/app.module');

const createTestApp = async (): Promise<INestApplication> => {
  const moduleFixture: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleFixture.createNestApplication();
  app.use(requestContextMiddleware);
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  await app.init();
  return app;
};

const PHONES = {
  m1: '09121110001',
  m2: '09121110002',
  m3: '09121110003',
  m4: '09121110004',
  m5: '09121110005',
  rep: '09121119001',
  chair: '09121118001',
  secretary: '09121118002',
};

/**
 * Full general-assembly flow on a real database: company isolation, admission with proxies,
 * exact quorum, presiding board and controller, both checklists, weighted ballots with a
 * suspension in the middle, board-confirmed results, end of session, minutes and publication.
 */
describe('General assemblies (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let server: ReturnType<INestApplication['getHttpServer']>;
  const codes = new Map<string, string>();
  const templates: Array<{ phone: string; key: SmsTemplateKey; args: string[] }> = [];
  const tokens: Record<string, string> = {};
  const ids: Record<string, string> = {};

  const auth = (who: string) => ({ Authorization: `Bearer ${tokens[who]}` });
  const api = () => request(server);
  const expectOk = (response: request.Response, status = 200) => {
    if (response.status !== status) throw new Error(`${response.status}: ${JSON.stringify(response.body)}`);
    return response.body;
  };

  const portalLogin = async (who: keyof typeof PHONES) => {
    expectOk(await api().post('/api/v1/assembly-portal/request').send({ phone: PHONES[who] }));
    const code = codes.get(PHONES[who]);
    expect(code).toMatch(/^\d{6}$/);
    const body = expectOk(await api().post('/api/v1/assembly-portal/verify').send({ phone: PHONES[who], code, assemblyId: ids.assembly }));
    tokens[who] = body.token;
  };

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await prisma.appSetting.deleteMany({ where: { key: 'assembly_settings' } });
    server = app.getHttpServer();
    const jwt = app.get(JwtService);
    const sms = app.get(SmsGateway);
    jest.spyOn(sms, 'sendOtp').mockImplementation(async (phone: string, code: string) => {
      codes.set(phone, code);
    });
    // A confirmation code is always the last value of its template.
    jest.spyOn(sms, 'sendTemplate').mockImplementation(async (phone: string, key: SmsTemplateKey, args: string[]) => {
      templates.push({ phone, key, args });
      const last = args[args.length - 1];
      if (/^\d{6}$/.test(last)) codes.set(phone, last);
    });

    const park = (code: string) => ({ code, name: `${code} park`, province: 'Tehran', city: 'Tehran', address: 'Assembly test address', phoneNumber: '02112345678', guardPhone: '02187654321' });
    const [parkA, parkB] = await Promise.all([prisma.industrialPark.create({ data: park('ASM-A') }), prisma.industrialPark.create({ data: park('ASM-B') })]);
    ids.parkA = parkA.id;
    ids.parkB = parkB.id;
    const user = (phoneNumber: string, name: string, role: Role, extra: Record<string, unknown> = {}) =>
      prisma.user.create({ data: { phoneNumber, password: 'unused', name, role, isApproved: true, isActive: true, ...extra } });
    const [admin, managerA, managerB, operator, absent] = await Promise.all([
      user('09121117000', 'Association Admin', Role.SUPER_ADMIN),
      user('09121117001', 'Manager A', Role.PARK_MANAGER, { managedParks: { connect: [{ id: parkA.id }] } }),
      user('09121117002', 'Manager B', Role.PARK_MANAGER, { managedParks: { connect: [{ id: parkB.id }] } }),
      user('09121117003', 'Admission Operator', Role.EMPLOYEE, { employeeOfParkId: parkA.id }),
      user(PHONES.m5, 'Absent Member', Role.FACTORY_OWNER),
    ]);
    ids.operator = operator.id;
    ids.absentUser = absent.id;
    for (const [key, row] of Object.entries({ admin, managerA, managerB, operator, absent })) tokens[key] = await jwt.signAsync({ sub: row.id });
    const asset = (objectKey: string) => prisma.mediaAsset.create({ data: { objectKey, bucket: 'test', domain: 'document', originalName: `${objectKey}.pdf`, contentType: 'application/pdf', byteSize: 10, parkId: parkA.id, uploadedById: managerA.id } });
    ids.adAsset = (await asset('asm-ad')).id;
    ids.authorityAsset = (await asset('asm-authority')).id;
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('keeps a company profile and member registry per company', async () => {
    const company = expectOk(await api().get(`/api/v1/assembly-companies/${ids.parkA}`).set(auth('managerA')));
    expectOk(await api().put(`/api/v1/assembly-companies/${ids.parkA}`).set(auth('managerA')).send({
      companyName: 'شرکت خدماتی آزمون',
      registrationNumber: '12345',
      noQuorumReportAuthority: 'هیئت‌مدیره',
      secondCallAuthority: 'هیئت‌مدیره',
      scheduleAuthority: 'هیئت‌مدیره',
      rules: company.statutoryDefaults,
    }));
    expectOk(await api().post(`/api/v1/assembly-companies/${ids.parkA}/confirm-rules`).set(auth('managerA')));

    const members: Array<[string, string, string, string]> = [['1', 'm1', '40', 'عضو یک'], ['2', 'm2', '30', 'عضو دو'], ['3', 'm3', '30', 'عضو سه'], ['4', 'm4', '20', 'عضو چهار'], ['5', 'm5', '10', 'عضو پنج']];
    for (const [memberCode, phone, shares, name] of members) {
      const row = expectOk(await api().post(`/api/v1/assembly-companies/${ids.parkA}/members`).set(auth('managerA')).send({
        memberCode, name, phoneNumber: PHONES[phone as keyof typeof PHONES], allocatedArea: '1000', votingShares: shares, baseVotes: shares,
      }), 201);
      ids[phone] = row.id;
    }
    await prisma.assemblyMember.update({ where: { id: ids.m5 }, data: { userId: ids.absentUser } });

    // Company B's manager cannot see or touch company A's registry: nothing is disclosed.
    expect((await api().get(`/api/v1/assembly-companies/${ids.parkA}/members`).set(auth('managerB'))).status).toBe(404);
  });

  it('prepares and locks the file; type never changes by edit; other companies get 404', async () => {
    const created = expectOk(await api().post('/api/v1/assemblies').set(auth('managerA')).send({
      parkId: ids.parkA,
      kind: 'ORDINARY',
      ordinaryMode: 'ANNUAL',
      call: 'FIRST',
      fiscalYear: '1405',
      invitationReference: 'هیئت‌مدیره',
      newspaperName: 'روزنامه آزمون',
      adPublishedAt: new Date(Date.now() - 20 * 86_400_000).toISOString(),
      adText: 'دستور جلسه: تعیین روزنامه، انتخاب بازرس',
      scheduledAt: new Date().toISOString(),
      address: 'سالن اجتماعات شهرک',
    }), 201);
    ids.assembly = created.id;
    expect(created.title).toContain('مجمع عمومی عادی سالانه');

    const changeType = await api().patch(`/api/v1/assemblies/${ids.assembly}`).set(auth('managerA')).send({ kind: 'EXTRAORDINARY' });
    expect(changeType.status).toBe(409);
    const outOfCompetence = await api().post(`/api/v1/assemblies/${ids.assembly}/agenda`).set(auth('managerA')).send({ topic: 'DISSOLUTION', proposalText: 'انحلال' });
    expect(outOfCompetence.status).toBe(400);

    ids.item1 = expectOk(await api().post(`/api/v1/assemblies/${ids.assembly}/agenda`).set(auth('managerA')).send({ topic: 'NEWSPAPER', proposalText: 'روزنامه آزمون به‌عنوان روزنامه کثیرالانتشار تعیین شود' }), 201).id;
    ids.item2 = expectOk(await api().post(`/api/v1/assemblies/${ids.assembly}/agenda`).set(auth('managerA')).send({
      topic: 'ELECT_INSPECTORS', proposalText: 'انتخاب یک بازرس', seats: 1, candidates: [{ name: 'نامزد الف' }, { name: 'نامزد ب' }],
    }), 201).id;

    const notReady = await api().post(`/api/v1/assemblies/${ids.assembly}/lock`).set(auth('managerA'));
    expect(notReady.status).toBe(400);
    for (const [kind, fileId] of [['ADVERTISEMENT', ids.adAsset], ['AUTHORITY', ids.authorityAsset]]) {
      expectOk(await api().post(`/api/v1/assemblies/${ids.assembly}/documents`).set(auth('managerA')).send({ kind, fileId, title: kind }), 201);
    }
    expectOk(await api().post(`/api/v1/assemblies/${ids.assembly}/lock`).set(auth('managerA')));
    expectOk(await api().put(`/api/v1/assemblies/${ids.assembly}/operators`).set(auth('managerA')).send({ userIds: [ids.operator] }));

    for (const path of ['', '/hall', '/minutes']) {
      const foreign = await api().get(`/api/v1/assemblies/${ids.assembly}${path}`).set(auth('managerB'));
      expect(foreign.status).toBe(404);
    }
    expect((await api().get('/api/v1/assemblies').set(auth('managerB'))).body).toEqual([]);
  });

  it('admits principals and proxies with SMS consent, the proxy cap and no double presence', async () => {
    expectOk(await api().post(`/api/v1/assemblies/${ids.assembly}/admission/start`).set(auth('operator')));
    const admit = (memberId: string, extra: Record<string, unknown> = {}) =>
      api().post(`/api/v1/assemblies/${ids.assembly}/attendance`).set(auth('operator')).send({ memberId, type: 'PRINCIPAL', identityVerified: true, authorityVerified: true, ...extra });
    const proxy = { type: 'REPRESENTATIVE', actorName: 'نماینده', actorPhone: PHONES.rep, proxyDocNumber: 'N-1', proxyDocDate: new Date().toISOString() };

    ids.seat1 = expectOk(await admit(ids.m1), 201).id;
    ids.seat2 = expectOk(await admit(ids.m2), 201).id;
    // Principal present: a representative for the same member is refused.
    expect((await admit(ids.m1, proxy)).status).toBe(409);

    ids.seat3 = expectOk(await admit(ids.m3, proxy), 201).id;
    const seat4 = expectOk(await admit(ids.m4, proxy), 201).id;
    // Third proxy for the same person exceeds the statutory cap of two.
    expect((await admit(ids.m5, proxy)).status).toBe(409);

    // Member 3 consents by the SMS code; member 4 never does and the seat is rejected.
    expect((await api().post(`/api/v1/assemblies/${ids.assembly}/attendance/${ids.seat3}/confirm-code`).set(auth('operator')).send({ code: '000000' })).status).toBe(400);
    expectOk(await api().post(`/api/v1/assemblies/${ids.assembly}/attendance/${ids.seat3}/confirm-code`).set(auth('operator')).send({ code: codes.get(PHONES.m3) }));
    expect((await api().post(`/api/v1/assemblies/${ids.assembly}/admission/close`).set(auth('operator'))).status).toBe(409);
    expectOk(await api().post(`/api/v1/assemblies/${ids.assembly}/attendance/${seat4}/exit`).set(auth('operator')).send({ reason: 'عدم تأیید عضو' }));

    // Operators pick members from the registry with masked phones and each member's current seat.
    const roster = expectOk(await api().get(`/api/v1/assemblies/${ids.assembly}/roster`).set(auth('operator')));
    const m1 = roster.find((row: { id: string }) => row.id === ids.m1);
    expect(m1.phoneNumber).toBe(`${PHONES.m1.slice(0, 4)}***${PHONES.m1.slice(-4)}`);
    expect(m1.seat).toMatchObject({ id: ids.seat1, status: 'ADMITTED', type: 'PRINCIPAL' });
    expect(roster.find((row: { id: string }) => row.id === ids.m5).seat).toBeNull();
    expect((await api().get(`/api/v1/assemblies/${ids.assembly}/roster`).set(auth('absent'))).status).toBe(403);

    // The association never runs admission.
    expect((await api().post(`/api/v1/assemblies/${ids.assembly}/admission/close`).set(auth('admin'))).status).toBe(403);

    const quorum = expectOk(await api().post(`/api/v1/assemblies/${ids.assembly}/admission/close`).set(auth('operator')));
    // 100 of 130 shares present; first call of an ordinary assembly needs more than 65.
    expect(quorum).toMatchObject({ met: true, totalShares: '130', presentShares: '100', requiredShares: '66' });
  });

  it('forms the presiding board from people present and appoints the controller by decision', async () => {
    const setBoard = (role: string, body: Record<string, unknown>) => api().put(`/api/v1/assemblies/${ids.assembly}/board/${role}`).set(auth('operator')).send(body);
    expect((await setBoard('OBSERVER_1', { name: 'ناظر بیرونی', phone: '09121116000' })).status).toBe(400);
    expectOk(await setBoard('CHAIR', { name: 'رئیس جلسه', phone: PHONES.chair }));
    expectOk(await setBoard('OBSERVER_1', { attendanceId: ids.seat1 }));
    expectOk(await setBoard('OBSERVER_2', { attendanceId: ids.seat2 }));
    expectOk(await setBoard('SECRETARY', { name: 'منشی جلسه', phone: PHONES.secretary }));

    for (const who of ['chair', 'secretary', 'm1', 'm2', 'rep'] as const) await portalLogin(who);
    for (const [who, role] of [['chair', 'CHAIR'], ['m1', 'OBSERVER_1'], ['m2', 'OBSERVER_2'], ['secretary', 'SECRETARY']]) {
      // Nobody accepts a role on someone else's behalf.
      if (who === 'chair') expect((await api().post(`/api/v1/assemblies/${ids.assembly}/board/${role}/accept`).set(auth('secretary'))).status).toBe(403);
      expectOk(await api().post(`/api/v1/assemblies/${ids.assembly}/board/${role}/accept`).set(auth(who)));
    }

    const decision = expectOk(await api().post(`/api/v1/assemblies/${ids.assembly}/decisions`).set(auth('secretary')).send({
      type: 'CONTROLLER', boardRole: 'SECRETARY', emergencyStopRole: 'OBSERVER_1', reason: 'پیش‌فرض: منشی جلسه',
    }), 201);
    expect((await api().post(`/api/v1/assemblies/${ids.assembly}/decisions/${decision.id}/confirm`).set(auth('secretary'))).status).toBe(403);
    expectOk(await api().post(`/api/v1/assemblies/${ids.assembly}/decisions/${decision.id}/confirm`).set(auth('chair')));
    const detail = expectOk(await api().get(`/api/v1/assemblies/${ids.assembly}`).set(auth('chair')));
    expect(detail.controller).toMatchObject({ name: 'منشی جلسه', role: 'SECRETARY' });
  });

  it('runs the ceremony checklist and reviews agenda items in order with confirmations', async () => {
    let detail = expectOk(await api().get(`/api/v1/assemblies/${ids.assembly}`).set(auth('secretary')));
    for (const item of detail.ceremony.items) {
      expectOk(await api().patch(`/api/v1/assemblies/${ids.assembly}/checklist/${item.id}`).set(auth('secretary')).send({ status: 'DONE' }));
    }
    // Agenda review is blocked until the whole board confirms the ceremony.
    expect((await api().post(`/api/v1/assemblies/${ids.assembly}/agenda/${ids.item1}/enter`).set(auth('chair')).send({})).status).toBe(409);
    for (const who of ['chair', 'm1', 'm2', 'secretary']) expectOk(await api().post(`/api/v1/assemblies/${ids.assembly}/ceremony/confirm`).set(auth(who)).send({}));
    // SMS sign-ins are recorded under the name registered in this assembly, never the bare phone.
    detail = expectOk(await api().get(`/api/v1/assemblies/${ids.assembly}`).set(auth('secretary')));
    expect(detail.ceremony.items[0].recordedByName).toBe('منشی جلسه');
    expect(detail.ceremony.confirmations.map((row: { name: string }) => row.name)).not.toContain(PHONES.secretary);

    // Items are reviewed in order.
    expect((await api().post(`/api/v1/assemblies/${ids.assembly}/agenda/${ids.item2}/enter`).set(auth('chair')).send({})).status).toBe(409);
    for (const itemId of [ids.item1, ids.item2]) {
      for (const who of ['chair', 'm1', 'm2']) expectOk(await api().post(`/api/v1/assemblies/${ids.assembly}/agenda/${itemId}/enter`).set(auth(who)).send({}));
      detail = expectOk(await api().get(`/api/v1/assemblies/${ids.assembly}`).set(auth('secretary')));
      const item = detail.agenda.find((row: { id: string }) => row.id === itemId);
      expect(item.status).toBe('UNDER_REVIEW');
      for (const check of item.checklist) {
        expectOk(await api().patch(`/api/v1/assemblies/${ids.assembly}/checklist/${check.id}`).set(auth('secretary')).send({ status: 'DONE' }));
      }
      if (itemId === ids.item1) {
        // A ballot never opens before every item has been reviewed.
        expect((await api().post(`/api/v1/assemblies/${ids.assembly}/agenda/${ids.item1}/rounds`).set(auth('secretary')).send({ durationMinutes: 10 })).status).toBe(409);
      }
      // Chair confirms closing; a text edit then voids it and closing must be confirmed again.
      expectOk(await api().post(`/api/v1/assemblies/${ids.assembly}/agenda/${itemId}/close`).set(auth('chair')).send({}));
      if (itemId === ids.item1) {
        expect((await api().patch(`/api/v1/assemblies/${ids.assembly}/agenda/${itemId}/deliberation`).set(auth('secretary')).send({ proposalText: 'متن اصلاحی' })).status).toBe(400);
        expectOk(await api().patch(`/api/v1/assemblies/${ids.assembly}/agenda/${itemId}/deliberation`).set(auth('secretary')).send({ proposalText: 'روزنامه آزمون تعیین شود', reason: 'اصلاح نگارشی' }));
        expectOk(await api().post(`/api/v1/assemblies/${ids.assembly}/agenda/${itemId}/close`).set(auth('chair')).send({}));
      }
      for (const who of ['m1', 'm2']) expectOk(await api().post(`/api/v1/assemblies/${ids.assembly}/agenda/${itemId}/close`).set(auth(who)).send({}));
    }
    detail = expectOk(await api().get(`/api/v1/assemblies/${ids.assembly}`).set(auth('secretary')));
    expect(detail.agenda.map((row: { status: string }) => row.status)).toEqual(['REVIEWED', 'REVIEWED']);
  });

  it('votes by weight, idempotently, survives a suspension and needs the presidium to confirm', async () => {
    const round = expectOk(await api().post(`/api/v1/assemblies/${ids.assembly}/agenda/${ids.item1}/rounds`).set(auth('secretary')).send({ durationMinutes: 10 }), 201);
    expect(round.presentVotes).toBe('100');
    const vote = (who: string, attendanceId: string, body: Record<string, unknown>) =>
      api().post(`/api/v1/assemblies/${ids.assembly}/rounds/${round.id}/votes`).set(auth(who)).send({ attendanceId, ...body });

    const first = expectOk(await vote('m1', ids.seat1, { choice: 'FOR', requestId: 'req-m1-0001' }));
    const retried = expectOk(await vote('m1', ids.seat1, { choice: 'FOR', requestId: 'req-m1-0001' }));
    expect(retried.revision).toBe(first.revision);
    expect((await vote('m2', ids.seat1, { choice: 'AGAINST', requestId: 'req-m2-steal' })).status).toBe(403);
    expect((await vote('admin', ids.seat1, { choice: 'AGAINST', requestId: 'req-admin-01' })).status).toBe(403);
    expectOk(await vote('m2', ids.seat2, { choice: 'AGAINST', requestId: 'req-m2-0001' }));
    expectOk(await vote('rep', ids.seat3, { choice: 'FOR', requestId: 'req-rep-0001' }));

    // A seat holder sees only their own ballot, never interim results.
    const repView = expectOk(await api().get(`/api/v1/assemblies/${ids.assembly}`).set(auth('rep')));
    expect(repView.agenda[0].rounds[0].tally).toBeNull();
    expect(repView.attendance).toBeUndefined();

    // The controller records a lost connection with the chair: the session suspends at once.
    expectOk(await api().post(`/api/v1/assemblies/${ids.assembly}/connection`).set(auth('secretary')).send({ status: 'DISCONNECTED', note: 'قطع تماس تصویری رئیس' }));
    expect((await vote('rep', ids.seat3, { choice: 'AGAINST', requestId: 'req-rep-0002' })).status).toBe(409);
    expect(await prisma.assemblyVote.count({ where: { roundId: round.id } })).toBe(3);

    const resume = expectOk(await api().post(`/api/v1/assemblies/${ids.assembly}/decisions`).set(auth('secretary')).send({
      type: 'RESUME', connectionRetested: true, resumeAction: 'CONTINUE', extendMinutes: 5, reason: 'ارتباط دوباره آزمون شد',
    }), 201);
    expectOk(await api().post(`/api/v1/assemblies/${ids.assembly}/decisions/${resume.id}/confirm`).set(auth('chair')));

    // Vote changed before the final close: one vote per seat, revision 2.
    expect(expectOk(await vote('rep', ids.seat3, { choice: 'AGAINST', requestId: 'req-rep-0003' })).revision).toBe(2);
    const tally = expectOk(await api().post(`/api/v1/assemblies/${ids.assembly}/rounds/${round.id}/close`).set(auth('secretary')));
    // 40 for, 60 against of 100 present: an ordinary resolution needs more than half.
    expect(tally).toMatchObject({ forVotes: '40', againstVotes: '60', abstainVotes: '0', approved: false });
    for (const who of ['chair', 'm1', 'm2']) expectOk(await api().post(`/api/v1/assemblies/${ids.assembly}/rounds/${round.id}/confirm`).set(auth(who)).send({}));

    const election = expectOk(await api().post(`/api/v1/assemblies/${ids.assembly}/agenda/${ids.item2}/rounds`).set(auth('secretary')).send({ durationMinutes: 10 }), 201);
    const [a, b] = election.ballot.candidates as Array<{ id: string }>;
    const ballot = (who: string, seat: string, candidateIds: string[], requestId: string) =>
      api().post(`/api/v1/assemblies/${ids.assembly}/rounds/${election.id}/votes`).set(auth(who)).send({ attendanceId: seat, candidateIds, requestId });
    // An election never takes a for/against ballot.
    expect((await api().post(`/api/v1/assemblies/${ids.assembly}/rounds/${election.id}/votes`).set(auth('m1')).send({ attendanceId: ids.seat1, choice: 'FOR', requestId: 'req-elec-bad1' })).status).toBe(400);
    expectOk(await ballot('m1', ids.seat1, [a.id], 'req-elec-m1'));
    expectOk(await ballot('m2', ids.seat2, [b.id], 'req-elec-m2'));
    expectOk(await ballot('rep', ids.seat3, [b.id], 'req-elec-rep'));
    const electionTally = expectOk(await api().post(`/api/v1/assemblies/${ids.assembly}/rounds/${election.id}/close`).set(auth('secretary')));
    expect(electionTally.candidates.find((row: { id: string }) => row.id === b.id)).toMatchObject({ votes: '60', elected: true });
    for (const who of ['chair', 'm1', 'm2']) expectOk(await api().post(`/api/v1/assemblies/${ids.assembly}/rounds/${election.id}/confirm`).set(auth(who)).send({}));
  });

  it('ends the session, revokes proxies, keeps versioned minutes and publishes to absent members', async () => {
    const end = expectOk(await api().post(`/api/v1/assemblies/${ids.assembly}/decisions`).set(auth('secretary')).send({ type: 'END_SESSION', reason: 'پایان دستور جلسه' }), 201);
    expectOk(await api().post(`/api/v1/assemblies/${ids.assembly}/decisions/${end.id}/confirm`).set(auth('chair')));
    expect((await api().get(`/api/v1/assemblies/${ids.assembly}`).set(auth('rep'))).status).toBe(401);

    // Absent member: nothing before publication.
    expect(expectOk(await api().get(`/api/v1/assemblies/${ids.assembly}`).set(auth('absent'))).view).toBe('WAITING');

    const draft = expectOk(await api().post(`/api/v1/assemblies/${ids.assembly}/minutes`).set(auth('secretary')).send({}), 201);
    expect((await api().post(`/api/v1/assemblies/${ids.assembly}/publish`).set(auth('chair'))).status).toBe(409);
    for (const who of ['chair', 'm1', 'm2', 'secretary']) expectOk(await api().post(`/api/v1/assemblies/${ids.assembly}/minutes/${draft.id}/confirm`).set(auth(who)).send({}));
    const docx = await api().get(`/api/v1/assemblies/${ids.assembly}/minutes/${draft.id}/docx`).set(auth('managerA')).buffer(true).parse((res, done) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => done(null, Buffer.concat(chunks)));
    });
    expect(docx.status).toBe(200);
    expect((docx.body as Buffer).subarray(0, 2).toString()).toBe('PK');

    // Only the chair publishes.
    expect((await api().post(`/api/v1/assemblies/${ids.assembly}/publish`).set(auth('secretary'))).status).toBe(403);
    expectOk(await api().post(`/api/v1/assemblies/${ids.assembly}/publish`).set(auth('chair')));

    const results = expectOk(await api().get(`/api/v1/assemblies/${ids.assembly}`).set(auth('absent')));
    expect(results.view).toBe('RESULTS');
    expect(results.agenda.map((item: { result: string }) => item.result)).toEqual(['REJECTED', 'ELECTED']);
    expect(results.attendance).toBeUndefined();
    expect(JSON.stringify(results)).not.toContain('req-');
    expect(await prisma.notification.count({ where: { userId: ids.absentUser } })).toBe(1);

    // Every member hears by SMS at the registry phone, account or not, once.
    const published = templates.filter((sent) => sent.key === 'ASSEMBLY_RESULTS_PUBLISHED');
    expect(published.map((sent) => sent.phone).sort()).toEqual([PHONES.m1, PHONES.m2, PHONES.m3, PHONES.m4, PHONES.m5]);
    expect(published[0].args[0]).toBe(results.assembly.title);

    // A member without an account signs in with that phone and reads the results only.
    codes.delete(PHONES.m4);
    await portalLogin('m4');
    const portalResults = expectOk(await api().get(`/api/v1/assemblies/${ids.assembly}`).set(auth('m4')));
    expect(portalResults.view).toBe('RESULTS');
    expect(portalResults.attendance).toBeUndefined();
    expect((await api().get(`/api/v1/assemblies/${ids.assembly}/roster`).set(auth('m4'))).status).toBe(403);

    // Board members' temporary access ends with publication, and a board phone that is no member gets no new code.
    expect((await api().get(`/api/v1/assemblies/${ids.assembly}`).set(auth('secretary'))).status).toBe(401);
    codes.delete(PHONES.secretary);
    expectOk(await api().post('/api/v1/assembly-portal/request').send({ phone: PHONES.secretary }));
    expect(codes.get(PHONES.secretary)).toBeUndefined();

    // A correction after publication is a new version with its signed PDF; version 1 is kept as it was.
    const correction = expectOk(await api().post(`/api/v1/assemblies/${ids.assembly}/minutes`).set(auth('managerA')).send({}), 201);
    expect(correction.version).toBe(2);
    expectOk(await api().post(`/api/v1/assemblies/${ids.assembly}/minutes/${correction.id}/signed`).set(auth('managerA')).send({ signedFileId: ids.adAsset }));
    const versions = expectOk(await api().get(`/api/v1/assemblies/${ids.assembly}/minutes`).set(auth('managerA')));
    expect(versions.map((row: { version: number; status: string }) => [row.version, row.status])).toEqual([[2, 'SIGNED'], [1, 'SUPERSEDED']]);
    expect(versions[1].contentHash).toBe(draft.contentHash);
  });

  it('keeps the timeline append-only', async () => {
    const event = await prisma.assemblyEvent.findFirstOrThrow({ where: { assemblyId: ids.assembly } });
    await expect(prisma.assemblyEvent.update({ where: { id: event.id }, data: { reason: 'rewritten' } })).rejects.toThrow(/immutable/);
    await expect(prisma.assemblyEvent.delete({ where: { id: event.id } })).rejects.toThrow(/immutable/);
  });
});
