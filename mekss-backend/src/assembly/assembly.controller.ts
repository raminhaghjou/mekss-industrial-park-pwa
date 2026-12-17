import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Req, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { RATE_RULES, RateLimitService, clientIp } from '../core/security/rate-limit.service';
import { Actor } from './assembly-actor.decorator';
import { AssemblyActorGuard } from './assembly-actor.guard';
import { AssembliesEnabledGuard } from './assemblies-enabled.guard';
import { AssemblyFileService } from './assembly-file.service';
import { AssemblyMinutesService } from './assembly-minutes.service';
import { AssemblyPortalService } from './assembly-portal.service';
import { AssemblyRegistryService } from './assembly-registry.service';
import { AssemblySessionService } from './assembly-session.service';
import { AssemblyViewService } from './assembly-view.service';
import { AssemblyVotingService } from './assembly-voting.service';
import {
  AdmitDto,
  AgendaDeliberationDto,
  AgendaItemDto,
  AssemblyIdParamDto,
  AssemblySubIdParamDto,
  AttachDocumentDto,
  BoardMemberDto,
  BoardRoleParamDto,
  CastVoteDto,
  ChecklistUpdateDto,
  CodeDto,
  ConfirmDto,
  ConnectionDto,
  CreateAssemblyDto,
  DecisionDto,
  DecisionRejectDto,
  FollowUpsDto,
  MinutesDraftDto,
  MinutesRegistryDto,
  MinutesSignedDto,
  ObjectionDto,
  OpenRoundDto,
  ParkIdParamDto,
  PortalRequestDto,
  PortalVerifyDto,
  ReasonBodyDto,
  SetOperatorsDto,
  UpdateAssemblyDto,
  UpsertCompanyProfileDto,
  UpsertMemberDto,
} from './assembly.dto';
import { AssemblyActor } from './assembly.types';

const sendFile = (res: Response, buffer: Buffer, contentType: string, fileName: string) => {
  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Length', String(buffer.length));
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(buffer);
};

/** Company profile (rules, authorities) and the member/shareholder registry. */
@ApiTags('Assemblies')
@ApiBearerAuth()
@UseGuards(AssembliesEnabledGuard, AssemblyActorGuard)
@Controller('api/v1/assembly-companies')
export class AssemblyCompaniesController {
  constructor(private readonly registry: AssemblyRegistryService) {}

  @Get()
  companies(@Actor() actor: AssemblyActor) { return this.registry.companies(actor); }

  @Get(':parkId')
  company(@Actor() actor: AssemblyActor, @Param() p: ParkIdParamDto) { return this.registry.company(actor, p.parkId); }

  @Put(':parkId')
  upsert(@Actor() actor: AssemblyActor, @Param() p: ParkIdParamDto, @Body() body: UpsertCompanyProfileDto) { return this.registry.upsertCompany(actor, p.parkId, body); }

  @Post(':parkId/confirm-rules')
  @HttpCode(200)
  confirmRules(@Actor() actor: AssemblyActor, @Param() p: ParkIdParamDto) { return this.registry.confirmRules(actor, p.parkId); }

  @Get(':parkId/members')
  members(@Actor() actor: AssemblyActor, @Param() p: ParkIdParamDto) { return this.registry.members(actor, p.parkId); }

  @Post(':parkId/members')
  createMember(@Actor() actor: AssemblyActor, @Param() p: ParkIdParamDto, @Body() body: UpsertMemberDto) { return this.registry.createMember(actor, p.parkId, body); }

  @Post(':parkId/members/import-factories')
  @HttpCode(200)
  importFactories(@Actor() actor: AssemblyActor, @Param() p: ParkIdParamDto) { return this.registry.importFactories(actor, p.parkId); }

  @Put('members/:id')
  updateMember(@Actor() actor: AssemblyActor, @Param() p: AssemblyIdParamDto, @Body() body: UpsertMemberDto) { return this.registry.updateMember(actor, p.id, body); }
}

/** Assembly files: preparation, admission, the session, voting and minutes. */
@ApiTags('Assemblies')
@ApiBearerAuth()
@UseGuards(AssembliesEnabledGuard, AssemblyActorGuard)
@Controller('api/v1/assemblies')
export class AssembliesController {
  constructor(
    private readonly files: AssemblyFileService,
    private readonly sessions: AssemblySessionService,
    private readonly voting: AssemblyVotingService,
    private readonly minutes: AssemblyMinutesService,
    private readonly views: AssemblyViewService,
  ) {}

  // ── file ──
  @Get()
  list(@Actor() actor: AssemblyActor) { return this.views.mine(actor); }

  @Post()
  create(@Actor() actor: AssemblyActor, @Body() body: CreateAssemblyDto) { return this.files.create(actor, body); }

  @Get(':id')
  detail(@Actor() actor: AssemblyActor, @Param() p: AssemblyIdParamDto) { return this.views.detail(actor, p.id); }

  @Get(':id/hall')
  hall(@Actor() actor: AssemblyActor, @Param() p: AssemblyIdParamDto) { return this.views.hall(actor, p.id); }

  @Patch(':id')
  update(@Actor() actor: AssemblyActor, @Param() p: AssemblyIdParamDto, @Body() body: UpdateAssemblyDto) { return this.files.update(actor, p.id, body); }

  @Post(':id/cancel')
  @HttpCode(200)
  cancel(@Actor() actor: AssemblyActor, @Param() p: AssemblyIdParamDto, @Body() body: ReasonBodyDto) { return this.files.cancel(actor, p.id, body.reason); }

  @Get(':id/operator-candidates')
  operatorCandidates(@Actor() actor: AssemblyActor, @Param() p: AssemblyIdParamDto) { return this.files.operatorCandidates(actor, p.id); }

  @Put(':id/operators')
  setOperators(@Actor() actor: AssemblyActor, @Param() p: AssemblyIdParamDto, @Body() body: SetOperatorsDto) { return this.files.setOperators(actor, p.id, body.userIds); }

  @Post(':id/agenda')
  addAgenda(@Actor() actor: AssemblyActor, @Param() p: AssemblyIdParamDto, @Body() body: AgendaItemDto) { return this.files.addAgendaItem(actor, p.id, body); }

  @Put(':id/agenda/:subId')
  updateAgenda(@Actor() actor: AssemblyActor, @Param() p: AssemblySubIdParamDto, @Body() body: AgendaItemDto) { return this.files.updateAgendaItem(actor, p.id, p.subId, body); }

  @Delete(':id/agenda/:subId')
  removeAgenda(@Actor() actor: AssemblyActor, @Param() p: AssemblySubIdParamDto) { return this.files.removeAgendaItem(actor, p.id, p.subId); }

  @Post(':id/documents')
  attach(@Actor() actor: AssemblyActor, @Param() p: AssemblyIdParamDto, @Body() body: AttachDocumentDto) { return this.files.attachDocument(actor, p.id, body); }

  @Get(':id/documents/:subId/content')
  async document(@Actor() actor: AssemblyActor, @Param() p: AssemblySubIdParamDto, @Res() res: Response) {
    const file = await this.files.documentContent(actor, p.id, p.subId);
    sendFile(res, file.buffer, file.contentType, file.originalName);
  }

  @Post(':id/lock')
  @HttpCode(200)
  lock(@Actor() actor: AssemblyActor, @Param() p: AssemblyIdParamDto) { return this.files.lock(actor, p.id); }

  @Post(':id/no-quorum-report')
  @HttpCode(200)
  noQuorumReport(@Actor() actor: AssemblyActor, @Param() p: AssemblyIdParamDto, @Body() body: ReasonBodyDto) { return this.files.recordNoQuorumReport(actor, p.id, body.reason); }

  // ── admission ──
  @Post(':id/admission/start')
  @HttpCode(200)
  startAdmission(@Actor() actor: AssemblyActor, @Param() p: AssemblyIdParamDto) { return this.files.startAdmission(actor, p.id); }

  @Get(':id/roster')
  roster(@Actor() actor: AssemblyActor, @Param() p: AssemblyIdParamDto) { return this.files.roster(actor, p.id); }

  @Post(':id/admission/close')
  @HttpCode(200)
  closeAdmission(@Actor() actor: AssemblyActor, @Param() p: AssemblyIdParamDto) { return this.sessions.closeAdmission(actor, p.id); }

  @Post(':id/attendance')
  admit(@Actor() actor: AssemblyActor, @Param() p: AssemblyIdParamDto, @Body() body: AdmitDto) { return this.sessions.admit(actor, p.id, body); }

  @Post(':id/attendance/:subId/resend-code')
  @HttpCode(200)
  resendCode(@Actor() actor: AssemblyActor, @Param() p: AssemblySubIdParamDto) { return this.sessions.resendProxyCode(actor, p.id, p.subId); }

  @Post(':id/attendance/:subId/confirm-code')
  @HttpCode(200)
  confirmCode(@Actor() actor: AssemblyActor, @Param() p: AssemblySubIdParamDto, @Body() body: CodeDto) { return this.sessions.confirmProxyByCode(actor, p.id, p.subId, body.code); }

  @Post(':id/attendance/:subId/approve')
  @HttpCode(200)
  approveProxy(@Actor() actor: AssemblyActor, @Param() p: AssemblySubIdParamDto) { return this.sessions.approveProxyAsMember(actor, p.id, p.subId); }

  @Post(':id/attendance/:subId/exit')
  @HttpCode(200)
  exit(@Actor() actor: AssemblyActor, @Param() p: AssemblySubIdParamDto, @Body() body: ReasonBodyDto) { return this.sessions.exitSeat(actor, p.id, p.subId, body.reason); }

  @Post(':id/attendance/:subId/confirm-details')
  @HttpCode(200)
  confirmDetails(@Actor() actor: AssemblyActor, @Param() p: AssemblySubIdParamDto) { return this.sessions.confirmDetails(actor, p.id, p.subId); }

  @Post(':id/attendance/:subId/objection')
  @HttpCode(200)
  objection(@Actor() actor: AssemblyActor, @Param() p: AssemblySubIdParamDto, @Body() body: ObjectionDto) { return this.sessions.raiseObjection(actor, p.id, p.subId, body.text); }

  // ── board, controller, decisions ──
  @Put(':id/board/:role')
  setBoard(@Actor() actor: AssemblyActor, @Param() p: BoardRoleParamDto, @Body() body: BoardMemberDto) { return this.sessions.setBoardMember(actor, p.id, p.role, body); }

  @Post(':id/board/:role/accept')
  @HttpCode(200)
  acceptBoard(@Actor() actor: AssemblyActor, @Param() p: BoardRoleParamDto) { return this.sessions.confirmBoardRole(actor, p.id, p.role); }

  @Post(':id/decisions')
  recordDecision(@Actor() actor: AssemblyActor, @Param() p: AssemblyIdParamDto, @Body() body: DecisionDto) { return this.sessions.recordDecision(actor, p.id, body); }

  @Post(':id/decisions/:subId/confirm')
  @HttpCode(200)
  confirmDecision(@Actor() actor: AssemblyActor, @Param() p: AssemblySubIdParamDto) { return this.sessions.confirmDecision(actor, p.id, p.subId); }

  @Post(':id/decisions/:subId/reject')
  @HttpCode(200)
  rejectDecision(@Actor() actor: AssemblyActor, @Param() p: AssemblySubIdParamDto, @Body() body: DecisionRejectDto) { return this.sessions.rejectDecision(actor, p.id, p.subId, body.reason); }

  @Post(':id/connection')
  @HttpCode(200)
  connection(@Actor() actor: AssemblyActor, @Param() p: AssemblyIdParamDto, @Body() body: ConnectionDto) { return this.sessions.setConnection(actor, p.id, body.status, body.note); }

  @Post(':id/suspend')
  @HttpCode(200)
  suspend(@Actor() actor: AssemblyActor, @Param() p: AssemblyIdParamDto, @Body() body: ReasonBodyDto) { return this.sessions.suspend(actor, p.id, body.reason); }

  // ── checklists and agenda review ──
  @Patch(':id/checklist/:subId')
  checklist(@Actor() actor: AssemblyActor, @Param() p: AssemblySubIdParamDto, @Body() body: ChecklistUpdateDto) { return this.sessions.updateChecklistItem(actor, p.id, p.subId, body); }

  @Post(':id/ceremony/confirm')
  @HttpCode(200)
  confirmCeremony(@Actor() actor: AssemblyActor, @Param() p: AssemblyIdParamDto, @Body() body: ConfirmDto) { return this.sessions.confirmCeremony(actor, p.id, body.comment); }

  @Post(':id/agenda/:subId/enter')
  @HttpCode(200)
  enterAgenda(@Actor() actor: AssemblyActor, @Param() p: AssemblySubIdParamDto, @Body() body: ConfirmDto) { return this.sessions.confirmAgendaStage(actor, p.id, p.subId, 'ENTER', body.comment); }

  @Post(':id/agenda/:subId/close')
  @HttpCode(200)
  closeAgenda(@Actor() actor: AssemblyActor, @Param() p: AssemblySubIdParamDto, @Body() body: ConfirmDto) { return this.sessions.confirmAgendaStage(actor, p.id, p.subId, 'CLOSE', body.comment); }

  @Patch(':id/agenda/:subId/deliberation')
  deliberation(@Actor() actor: AssemblyActor, @Param() p: AssemblySubIdParamDto, @Body() body: AgendaDeliberationDto) { return this.sessions.recordDeliberation(actor, p.id, p.subId, body); }

  @Put(':id/agenda/:subId/follow-ups')
  followUps(@Actor() actor: AssemblyActor, @Param() p: AssemblySubIdParamDto, @Body() body: FollowUpsDto) { return this.sessions.setFollowUps(actor, p.id, p.subId, body.followUps); }

  // ── voting ──
  @Post(':id/agenda/:subId/rounds')
  openRound(@Actor() actor: AssemblyActor, @Param() p: AssemblySubIdParamDto, @Body() body: OpenRoundDto) { return this.voting.openRound(actor, p.id, p.subId, body.durationMinutes); }

  @Get(':id/ballots')
  ballots(@Actor() actor: AssemblyActor, @Param() p: AssemblyIdParamDto) { return this.voting.myBallots(actor, p.id); }

  @Post(':id/rounds/:subId/votes')
  @HttpCode(200)
  vote(@Actor() actor: AssemblyActor, @Param() p: AssemblySubIdParamDto, @Body() body: CastVoteDto) { return this.voting.castVote(actor, p.id, p.subId, body); }

  @Get(':id/rounds/:subId/progress')
  progress(@Actor() actor: AssemblyActor, @Param() p: AssemblySubIdParamDto) { return this.voting.progress(actor, p.id, p.subId); }

  @Post(':id/rounds/:subId/close')
  @HttpCode(200)
  closeRound(@Actor() actor: AssemblyActor, @Param() p: AssemblySubIdParamDto) { return this.voting.closeRound(actor, p.id, p.subId); }

  @Post(':id/rounds/:subId/confirm')
  @HttpCode(200)
  confirmResult(@Actor() actor: AssemblyActor, @Param() p: AssemblySubIdParamDto, @Body() body: ConfirmDto) { return this.voting.confirmResult(actor, p.id, p.subId, body.comment); }

  // ── publication and minutes ──
  @Post(':id/publish')
  @HttpCode(200)
  publish(@Actor() actor: AssemblyActor, @Param() p: AssemblyIdParamDto) { return this.sessions.publish(actor, p.id); }

  @Get(':id/minutes')
  minutesList(@Actor() actor: AssemblyActor, @Param() p: AssemblyIdParamDto) { return this.minutes.list(actor, p.id); }

  @Post(':id/minutes')
  generateMinutes(@Actor() actor: AssemblyActor, @Param() p: AssemblyIdParamDto, @Body() body: MinutesDraftDto) { return this.minutes.generate(actor, p.id, body.draftFileId); }

  @Get(':id/minutes/:subId')
  async minutesContent(@Actor() actor: AssemblyActor, @Param() p: AssemblySubIdParamDto) {
    const { row, content } = await this.minutes.content(actor, p.id, p.subId);
    return { id: row.id, version: row.version, status: row.status, contentHash: row.contentHash, content };
  }

  @Post(':id/minutes/:subId/confirm')
  @HttpCode(200)
  confirmMinutes(@Actor() actor: AssemblyActor, @Param() p: AssemblySubIdParamDto, @Body() body: ConfirmDto) { return this.minutes.confirm(actor, p.id, p.subId, body.comment); }

  @Post(':id/minutes/:subId/signed')
  @HttpCode(200)
  signedMinutes(@Actor() actor: AssemblyActor, @Param() p: AssemblySubIdParamDto, @Body() body: MinutesSignedDto) { return this.minutes.uploadSigned(actor, p.id, p.subId, body.signedFileId); }

  @Post(':id/minutes/:subId/registry')
  @HttpCode(200)
  registry(@Actor() actor: AssemblyActor, @Param() p: AssemblySubIdParamDto, @Body() body: MinutesRegistryDto) { return this.minutes.updateRegistry(actor, p.id, p.subId, body); }

  @Get(':id/minutes/:subId/docx')
  async minutesDocx(@Actor() actor: AssemblyActor, @Param() p: AssemblySubIdParamDto, @Res() res: Response) {
    const file = await this.minutes.docx(actor, p.id, p.subId);
    sendFile(res, file.buffer, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', file.fileName);
  }
}

/** SMS sign-in for people without a system account (representatives, attorneys, board members). */
@ApiTags('Assemblies')
@UseGuards(AssembliesEnabledGuard)
@Controller('api/v1/assembly-portal')
export class AssemblyPortalController {
  constructor(private readonly portal: AssemblyPortalService, private readonly rateLimit: RateLimitService) {}

  @Post('request')
  @HttpCode(200)
  async request(@Body() body: PortalRequestDto, @Req() request: { ip?: string; socket?: { remoteAddress?: string } }) {
    await this.rateLimit.consume('assembly-portal', [
      { key: clientIp(request), rule: RATE_RULES.otpPerIp },
      { key: body.phone, rule: RATE_RULES.otpPerPhone },
    ]);
    return this.portal.requestLogin(body.phone);
  }

  @Post('verify')
  @HttpCode(200)
  async verify(@Body() body: PortalVerifyDto, @Req() request: { ip?: string; socket?: { remoteAddress?: string }; headers: Record<string, unknown> }) {
    await this.rateLimit.consume('assembly-portal-verify', [{ key: clientIp(request), rule: RATE_RULES.otpVerifyPerIp }]);
    const userAgent = typeof request.headers['user-agent'] === 'string' ? request.headers['user-agent'] : undefined;
    return this.portal.verifyLogin(body.phone, body.code, body.assemblyId, { ipAddress: clientIp(request), userAgent });
  }

  @UseGuards(AssemblyActorGuard)
  @ApiBearerAuth()
  @Post('logout')
  @HttpCode(200)
  async logout(@Actor() actor: AssemblyActor) {
    await this.portal.logout(actor);
    return { ok: true };
  }
}
