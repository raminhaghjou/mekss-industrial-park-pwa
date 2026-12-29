import { Body, Controller, Delete, Get, Headers, Param, Patch, Post, Put, Query, Req, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import type { Request, Response } from 'express';
import { memoryStorage } from 'multer';
import { AuthenticatedUser, JwtAuthGuard, Public, Roles, RolesGuard } from './auth.guard';
import { CaptchaService } from './security/captcha.service';
import { RATE_RULES, RateLimitService, clientIp } from './security/rate-limit.service';
import { IMPORT_MAX_FILE_BYTES } from './invoice-import';
import { SmsGateway } from './sms.gateway';
import { SmsSettingsService } from './sms/sms-settings.service';
import { PlatformSettingsService } from './platform-settings.service';
import {
  SmsTestDto,
  UpdateSmsSettingsDto,
  CreateBannerDto,
  InvoiceDiscountDto,
  InvoiceExtendDueDto,
  InvoiceImportQueryDto,
  InvoiceInstallmentsDto,
  InvoiceSettleDto,
  InvoiceTemplateQueryDto,
  ResolveEmergencyDto,
  UpdateBannerDto,
  UpdateAdSettingsDto,
  AdSlotClickParamDto,
  AdvertisementAdminQueryDto,
  AdvertisementModerationDto,
  ApproveRegistrationDto,
  CreateAdvertisementCategoryDto,
  CreateAnnouncementDto,
  CreateAdvertisementDto,
  ChangeFactoryOwnerDto,
  CreateFeedbackDto,
  FeedbackInboxQueryDto,
  OptionalReasonDto,
  PublicAdvertisementQueryDto,
  UpdateAdvertisementCategoryDto,
  UpdateAdvertisementFeaturedSettingDto,
  UpdateAssemblySettingsDto,
  UpdateGeneralSettingsDto,
  UpdatePaymentSettingsDto,
  UpdateAdvertisementDto,
  CreateEmergencyDto,
  CreateFactoryDto,
  CreateFactoryStaffDto,
  FactoryAdminQueryDto,
  CreateGatePassDto,
  UpdateGatePassDto,
  CreateInvoiceDto,
  ListInvoicesQueryDto,
  ListMessagesQueryDto,
  CreateManagedUserDto,
  CreateParkDto,
  CreateParkStaffDto,
  CreateRequestDto,
  MarketRateKeyParamDto,
  OpaqueIdParamDto,
  OpaqueUserIdParamDto,
  PaginationQueryDto,
  PublicSmsRequestDto,
  QrCodeParamDto,
  ReasonDto,
  RegisterFactoryDto,
  ReportQueryDto,
  ResetPasswordAdminDto,
  SendDirectMessageDto,
  SendMessageDto,
  BroadcastFactoryManagersMessageDto,
  BroadcastMessageDto,
  UpdateAnnouncementDto,
  UpdateFactoryDto,
  UpdateFactoryStaffDto,
  UpdateInvoiceDto,
  UpdateManagedUserDto,
  UpdateMarketRateDto,
  UpdateParkDto,
  UpdateParkStaffDto,
  WalletTopUpDto,
  StartWalletTopUpDto,
  UpdateGatePassWalletSettingDto,
} from './management.dto';
import { ManagementService } from './management.service';
import { RequirePermission } from './permissions';

type AuthenticatedRequest = { user: AuthenticatedUser };
const currentUser = (request: AuthenticatedRequest) => request.user;

@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1')
export class ManagementController {
  constructor(
    private readonly management: ManagementService,
    private readonly sms: SmsGateway,
    private readonly smsConfig: SmsSettingsService,
    private readonly captcha: CaptchaService,
    private readonly rateLimit: RateLimitService,
    private readonly platform: PlatformSettingsService,
  ) {}

  @Get('settings/payment') @Roles(Role.SUPER_ADMIN) @ApiTags('Settings') paymentSettings() { return this.platform.paymentView(); }
  @Put('settings/payment') @Roles(Role.SUPER_ADMIN) @ApiTags('Settings') updatePaymentSettings(@Req() req: AuthenticatedRequest, @Body() body: UpdatePaymentSettingsDto) { return this.platform.updatePayment(currentUser(req).id, body); }
  @Get('settings/assemblies') @Roles(Role.SUPER_ADMIN) @ApiTags('Settings') assemblySettings() { return this.platform.assembliesView(); }
  @Put('settings/assemblies') @Roles(Role.SUPER_ADMIN) @ApiTags('Settings') updateAssemblySettings(@Req() req: AuthenticatedRequest, @Body() body: UpdateAssemblySettingsDto) { return this.platform.updateAssemblies(currentUser(req).id, body); }
  @Get('settings/ads') @Roles(Role.SUPER_ADMIN) @ApiTags('Settings') adSettings() { return this.platform.ads(); }
  @Put('settings/ads') @Roles(Role.SUPER_ADMIN) @ApiTags('Settings') updateAdSettings(@Req() req: AuthenticatedRequest, @Body() body: UpdateAdSettingsDto) { return this.platform.updateAds(currentUser(req).id, body); }
  @Get('settings/general') @Roles(Role.SUPER_ADMIN) @ApiTags('Settings') generalSettings() { return this.platform.general(); }
  @Put('settings/general') @Roles(Role.SUPER_ADMIN) @ApiTags('Settings') updateGeneralSettings(@Req() req: AuthenticatedRequest, @Body() body: UpdateGeneralSettingsDto) { return this.platform.updateGeneral(currentUser(req).id, body); }
  @Public()
  @Get('public/site-info') @ApiTags('Public') async siteInfo() { return { contact: (await this.platform.general()).contact }; }

  @Get('users/pending-registrations') @RequirePermission('registrations.decide') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER) @ApiTags('Users') pendingRegistrations(@Req() req: AuthenticatedRequest) { return this.management.pendingRegistrations(currentUser(req)); }
  @Post('users/:id/approve-registration') @RequirePermission('registrations.decide') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER) @ApiTags('Users') approveRegistration(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto, @Body() body: ApproveRegistrationDto) { return this.management.decideRegistration(currentUser(req), params.id, true, undefined, body.canApproveRequestTypes); }
  @Post('users/:id/reject-registration') @RequirePermission('registrations.decide') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER) @ApiTags('Users') rejectRegistration(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto, @Body() body: ReasonDto) { return this.management.decideRegistration(currentUser(req), params.id, false, body.reason); }
  @Get('users') @Roles(Role.SUPER_ADMIN) @ApiTags('Users') users(@Query() query: PaginationQueryDto) { return this.management.users(query); }
  @Get('users/:id') @Roles(Role.SUPER_ADMIN) @ApiTags('Users') userDetail(@Param() params: OpaqueIdParamDto) { return this.management.userDetail(params.id); }
  @Post('users') @Roles(Role.SUPER_ADMIN) @ApiTags('Users') createUser(@Req() req: AuthenticatedRequest, @Body() body: CreateManagedUserDto) { return this.management.createUser(currentUser(req), body); }
  @Patch('users/:id') @Roles(Role.SUPER_ADMIN) @ApiTags('Users') updateUser(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto, @Body() body: UpdateManagedUserDto) { return this.management.updateUser(currentUser(req), params.id, body); }
  @Get('users/:id/deletion-impact') @Roles(Role.SUPER_ADMIN) @ApiTags('Users') userDeletionImpact(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto) { return this.management.userDeletionImpact(currentUser(req), params.id); }
  @Get('users/:id/role-impact') @Roles(Role.SUPER_ADMIN) @ApiTags('Users') roleChangeImpact(@Param() params: OpaqueIdParamDto, @Query('role') role?: string) { return this.management.roleChangeImpact(params.id, String(role || '')); }
  @Get('archive-records') @Roles(Role.SUPER_ADMIN) @ApiTags('Archive') archiveRecords(@Query('entity') entity?: string, @Query('search') search?: string, @Query('page') page?: string) { return this.management.archiveRecords({ entity, search, page: Number(page) || 1 }); }
  @Delete('users/:id') @Roles(Role.SUPER_ADMIN) @ApiTags('Users') deleteUser(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto, @Query('force') force?: string) { return this.management.deleteUser(currentUser(req), params.id, force === 'true'); }
  @Post('users/:id/activate') @Roles(Role.SUPER_ADMIN) @ApiTags('Users') activateUser(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto) { return this.management.setUserActive(currentUser(req), params.id, true); }
  @Post('users/:id/deactivate') @Roles(Role.SUPER_ADMIN) @ApiTags('Users') deactivateUser(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto) { return this.management.setUserActive(currentUser(req), params.id, false); }
  @Post('users/:id/reset-password') @Roles(Role.SUPER_ADMIN) @ApiTags('Users') resetUserPassword(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto, @Body() body: ResetPasswordAdminDto) { return this.management.resetUserPassword(currentUser(req), params.id, body.newPassword); }

  @Get('industrial-parks') @Roles(Role.SUPER_ADMIN) @ApiTags('Parks') parks(@Query() query: PaginationQueryDto) { return this.management.parks(query); }
  @Get('industrial-parks/:id') @Roles(Role.SUPER_ADMIN) @ApiTags('Parks') parkDetail(@Param() params: OpaqueIdParamDto) { return this.management.parkDetail(params.id); }
  @Post('industrial-parks') @Roles(Role.SUPER_ADMIN) @ApiTags('Parks') createPark(@Req() req: AuthenticatedRequest, @Body() body: CreateParkDto) { return this.management.createPark(currentUser(req), body); }
  @Put('industrial-parks/:id') @Roles(Role.SUPER_ADMIN) @ApiTags('Parks') updatePark(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto, @Body() body: UpdateParkDto) { return this.management.updatePark(currentUser(req), params.id, body); }
  @Delete('industrial-parks/:id') @Roles(Role.SUPER_ADMIN) @ApiTags('Parks') deletePark(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto) { return this.management.deletePark(currentUser(req), params.id); }

  @Get('park-staff') @RequirePermission('staff.park') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Park staff') listParkStaff(@Req() req: AuthenticatedRequest, @Query('parkId') parkId?: string) { return this.management.listParkStaff(currentUser(req), parkId); }
  @Post('park-staff') @RequirePermission('staff.park') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Park staff') createParkStaff(@Req() req: AuthenticatedRequest, @Body() body: CreateParkStaffDto) { return this.management.createParkStaff(currentUser(req), body); }
  @Patch('park-staff/:id') @RequirePermission('staff.park') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Park staff') updateParkStaff(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto, @Body() body: UpdateParkStaffDto) { return this.management.updateParkStaff(currentUser(req), params.id, body); }
  @Delete('park-staff/:id') @RequirePermission('staff.park') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Park staff') deleteParkStaff(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto) { return this.management.deleteParkStaff(currentUser(req), params.id); }

  @Get('factories') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER, Role.SECURITY_GUARD, Role.GOVERNMENT_OFFICIAL, Role.EMPLOYEE) @ApiTags('Factories') factories(@Req() req: AuthenticatedRequest) { return this.management.listFactories(currentUser(req)); }
  @Get('factories/management-scope') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Factories') factoryManagementScope(@Req() req: AuthenticatedRequest) { return this.management.factoryManagementScope(currentUser(req)); }
  @Get('factories/managed') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Factories') managedFactories(@Req() req: AuthenticatedRequest, @Query() query: FactoryAdminQueryDto) { return this.management.managedFactoryPage(currentUser(req), query); }
  @Get('factories/managed/:id') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Factories') managedFactoryDetail(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto) { return this.management.factoryDetail(currentUser(req), params.id); }
  @Get('factories/:id/staff') @RequirePermission('staff.factory') @Roles(Role.FACTORY_OWNER) @ApiTags('Factories') factoryStaff(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto) { return this.management.listFactoryStaff(currentUser(req), params.id); }
  @Post('factories/:id/staff') @RequirePermission('staff.factory') @Roles(Role.FACTORY_OWNER) @ApiTags('Factories') createFactoryStaff(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto, @Body() body: CreateFactoryStaffDto) { return this.management.createFactoryStaff(currentUser(req), params.id, body); }
  @Patch('factories/:id/staff/:userId') @RequirePermission('staff.factory') @Roles(Role.FACTORY_OWNER) @ApiTags('Factories') updateFactoryStaff(@Req() req: AuthenticatedRequest, @Param() params: OpaqueUserIdParamDto, @Body() body: UpdateFactoryStaffDto) { return this.management.updateFactoryStaff(currentUser(req), params.id, params.userId, body); }
  @Delete('factories/:id/staff/:userId') @RequirePermission('staff.factory') @Roles(Role.FACTORY_OWNER) @ApiTags('Factories') deleteFactoryStaff(@Req() req: AuthenticatedRequest, @Param() params: OpaqueUserIdParamDto) { return this.management.deleteFactoryStaff(currentUser(req), params.id, params.userId); }
  @Get('factories/:id/wallet') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER) @ApiTags('Factories') factoryWallet(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto) { return this.management.factoryWallet(currentUser(req), params.id); }
  @Post('factories/:id/wallet/top-up') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Factories') factoryWalletTopUp(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto, @Body() body: WalletTopUpDto) { return this.management.topUpFactoryWallet(currentUser(req), params.id, body.amount); }
  @Post('factories/:id/wallet/pay') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER) @ApiTags('Factories') factoryWalletPay(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto, @Body() body: StartWalletTopUpDto) { return this.management.startWalletTopUp(currentUser(req), params.id, body.amount); }
  @Get('factories/:id') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER, Role.SECURITY_GUARD, Role.GOVERNMENT_OFFICIAL, Role.EMPLOYEE) @ApiTags('Factories') factoryDetail(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto) { return this.management.factoryDetail(currentUser(req), params.id); }
  @Post('factories/register') @Roles(Role.FACTORY_OWNER) @ApiTags('Factories') registerFactory(@Req() req: AuthenticatedRequest, @Body() body: RegisterFactoryDto) { return this.management.registerFactory(currentUser(req), body); }
  @Post('factories') @RequirePermission('factories.create') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Factories') createFactory(@Req() req: AuthenticatedRequest, @Body() body: CreateFactoryDto) { return this.management.createFactory(currentUser(req), body); }
  @Put('factories/:id') @RequirePermission('factories.edit') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER) @ApiTags('Factories') updateFactory(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto, @Body() body: UpdateFactoryDto) { return this.management.updateFactory(currentUser(req), params.id, body); }
  @Post('factories/:id/pending-changes/approve') @RequirePermission('factories.approve') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Factories') approvePendingFactoryChanges(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto) { return this.management.decidePendingFactoryChanges(currentUser(req), params.id, true); }
  @Post('factories/:id/pending-changes/reject') @RequirePermission('factories.approve') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Factories') rejectPendingFactoryChanges(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto) { return this.management.decidePendingFactoryChanges(currentUser(req), params.id, false); }
  @Post('factories/:id/approve') @RequirePermission('factories.approve') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Factories') approveFactory(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto) { return this.management.decideFactory(currentUser(req), params.id, true); }
  @Post('factories/:id/reject') @RequirePermission('factories.approve') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Factories') rejectFactory(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto, @Body() body: ReasonDto) { return this.management.decideFactory(currentUser(req), params.id, false, body.reason); }
  @Post('factories/:id/suspend') @RequirePermission('factories.suspend') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Factories') suspendFactory(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto, @Body() body: ReasonDto) { return this.management.setFactorySuspended(currentUser(req), params.id, true, body.reason); }
  @Post('factories/:id/unsuspend') @RequirePermission('factories.suspend') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Factories') unsuspendFactory(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto) { return this.management.setFactorySuspended(currentUser(req), params.id, false); }
  @Post('factories/:id/owner') @RequirePermission('factories.changeOwner') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Factories') changeFactoryOwner(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto, @Body() body: ChangeFactoryOwnerDto) { return this.management.changeFactoryOwner(currentUser(req), params.id, body.managerId); }
  @Get('factories/:id/deletion-impact') @RequirePermission('factories.delete') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Factories') factoryDeletionImpact(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto) { return this.management.factoryDeletionImpact(currentUser(req), params.id); }
  @Delete('factories/:id') @RequirePermission('factories.delete') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Factories') deleteFactory(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto, @Query('force') force?: string) { return this.management.deleteFactory(currentUser(req), params.id, force === 'true'); }

  @Get('gate-passes') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER, Role.SECURITY_GUARD, Role.GOVERNMENT_OFFICIAL) @ApiTags('Gate passes') gatePasses(@Req() req: AuthenticatedRequest, @Query() query: Record<string, string>) {
    return this.management.listGatePasses(currentUser(req), {
      status: query.status,
      fromDate: query.fromDate,
      toDate: query.toDate,
      driverNationalId: query.driverNationalId,
      licensePlate: query.licensePlate,
      cargoType: query.cargoType,
    });
  }
  @Get('gate-passes/by-plate/:plate') @Roles(Role.SUPER_ADMIN, Role.SECURITY_GUARD, Role.PARK_MANAGER) @ApiTags('Gate passes') gatePassByPlate(@Req() req: AuthenticatedRequest, @Param('plate') plate: string) {
    return this.management.findOpenGatePassByPlate(currentUser(req), decodeURIComponent(plate));
  }
  @Get('gate-passes/by-qr/:code') @Roles(Role.SUPER_ADMIN, Role.SECURITY_GUARD) @ApiTags('Gate passes') gatePassByQr(@Req() req: AuthenticatedRequest, @Param() params: QrCodeParamDto) { return this.management.gatePassByQr(currentUser(req), params.code); }
  @Get('settings/gate-pass-wallet') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER) @ApiTags('Settings') gatePassWalletSettings() { return this.management.getGatePassWalletSettings(); }
  @Patch('settings/gate-pass-wallet') @Roles(Role.SUPER_ADMIN) @ApiTags('Settings') updateGatePassWalletSettings(@Req() req: AuthenticatedRequest, @Body() body: UpdateGatePassWalletSettingDto) { return this.management.updateGatePassWalletSettings(currentUser(req), body.requireWalletBalance); }
  @Post('gate-passes') @RequirePermission('gatepass.create') @Roles(Role.SUPER_ADMIN, Role.FACTORY_OWNER) @ApiTags('Gate passes') createGatePass(@Req() req: AuthenticatedRequest, @Body() body: CreateGatePassDto) { return this.management.createGatePass(currentUser(req), body); }
  @Put('gate-passes/:id') @RequirePermission('gatepass.create') @Roles(Role.SUPER_ADMIN, Role.FACTORY_OWNER) @ApiTags('Gate passes') updateGatePass(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto, @Body() body: UpdateGatePassDto) { return this.management.updateGatePass(currentUser(req), params.id, body); }
  @Post('gate-passes/:id/approve') @RequirePermission('gatepass.approve') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Gate passes') approveGatePass(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto) { return this.management.gatePassAction(currentUser(req), params.id, 'approve'); }
  @Post('gate-passes/:id/reject') @RequirePermission('gatepass.approve') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Gate passes') rejectGatePass(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto, @Body() body: ReasonDto) { return this.management.gatePassAction(currentUser(req), params.id, 'reject', body.reason); }
  @Post('gate-passes/:id/verify') @RequirePermission('gatepass.verify') @Roles(Role.SUPER_ADMIN, Role.SECURITY_GUARD) @ApiTags('Gate passes') verifyGatePass(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto) { return this.management.gatePassAction(currentUser(req), params.id, 'verify'); }
  @Post('gate-passes/:id/deny') @RequirePermission('gatepass.verify') @Roles(Role.SUPER_ADMIN, Role.SECURITY_GUARD) @ApiTags('Gate passes') denyGatePassExit(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto, @Body() body: ReasonDto) { return this.management.gatePassAction(currentUser(req), params.id, 'deny', body.reason); }
  @Post('gate-passes/:id/cancel') @RequirePermission('gatepass.cancel') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER) @ApiTags('Gate passes') cancelGatePass(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto, @Body() body: OptionalReasonDto) { return this.management.cancelGatePass(currentUser(req), params.id, body.reason); }
  @Get('gate-passes/:id') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER, Role.SECURITY_GUARD, Role.GOVERNMENT_OFFICIAL) @ApiTags('Gate passes') gatePassDetail(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto) { return this.management.gatePassDetail(currentUser(req), params.id); }

  @Get('invoices') @RequirePermission('invoices.view') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER, Role.GOVERNMENT_OFFICIAL) @ApiTags('Invoices') invoices(@Req() req: AuthenticatedRequest, @Query() query: ListInvoicesQueryDto) {
    return this.management.listInvoices(currentUser(req), query);
  }
  @Get('invoices/:id/pdf') @RequirePermission('invoices.view') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER, Role.GOVERNMENT_OFFICIAL) @ApiTags('Invoices') invoicePdf(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto) {
    return this.management.invoicePdfPayload(currentUser(req), params.id);
  }
  @Get('invoices/import/template') @RequirePermission('invoices.manage') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Invoices') async invoiceImportTemplate(@Req() req: AuthenticatedRequest, @Query() query: InvoiceTemplateQueryDto, @Res() res: Response) {
    const { buffer, fileName } = await this.management.invoiceImportTemplate(currentUser(req), query);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Length', String(buffer.length));
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`);
    res.send(buffer);
  }
  @Post('invoices/import') @RequirePermission('invoices.manage') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Invoices') @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: IMPORT_MAX_FILE_BYTES, files: 1 } }))
  importInvoices(@Req() req: AuthenticatedRequest, @UploadedFile() file: Express.Multer.File, @Query() query: InvoiceImportQueryDto) {
    return this.management.importInvoices(currentUser(req), file, { dryRun: query.dryRun === 'true' || query.dryRun === '1', target: query.target });
  }
  @Post('invoices') @RequirePermission('invoices.manage') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Invoices') createInvoice(@Req() req: AuthenticatedRequest, @Body() body: CreateInvoiceDto) { return this.management.createInvoice(currentUser(req), body); }
  @Put('invoices/:id') @RequirePermission('invoices.manage') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Invoices') updateInvoice(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto, @Body() body: UpdateInvoiceDto) { return this.management.updateInvoice(currentUser(req), params.id, body); }
  @Get('invoices/:id/adjustments') @RequirePermission('invoices.view') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER, Role.GOVERNMENT_OFFICIAL) @ApiTags('Invoices') invoiceAdjustments(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto) { return this.management.invoiceAdjustments(currentUser(req), params.id); }
  @Post('invoices/:id/discount') @RequirePermission('invoices.manage') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Invoices') discountInvoice(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto, @Body() body: InvoiceDiscountDto) { return this.management.discountInvoice(currentUser(req), params.id, body); }
  @Post('invoices/:id/installments') @RequirePermission('invoices.manage') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Invoices') splitInvoice(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto, @Body() body: InvoiceInstallmentsDto) { return this.management.splitInvoiceIntoInstallments(currentUser(req), params.id, body); }
  @Post('invoices/:id/settle') @RequirePermission('invoices.manage') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Invoices') settleInvoice(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto, @Body() body: InvoiceSettleDto) { return this.management.settleInvoiceManually(currentUser(req), params.id, body); }
  @Post('invoices/:id/extend-due') @RequirePermission('invoices.manage') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Invoices') extendInvoiceDue(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto, @Body() body: InvoiceExtendDueDto) { return this.management.extendInvoiceDueDate(currentUser(req), params.id, body); }
  @Post('invoices/:id/cancel') @RequirePermission('invoices.manage') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Invoices') cancelInvoice(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto, @Body() body: OptionalReasonDto) { return this.management.cancelInvoice(currentUser(req), params.id, body.reason); }
  @Post('invoices/:id/pay') @RequirePermission('invoices.pay') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER) @ApiTags('Invoices') startPayment(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto, @Headers('idempotency-key') idempotencyKey?: string) { return this.management.startPayment(currentUser(req), params.id, idempotencyKey); }
  @Post('invoices/:id/confirm-payment') @RequirePermission('invoices.manage') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Invoices') confirmInvoicePayment(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto) { return this.management.confirmInvoicePayment(currentUser(req), params.id); }

  @Get('requests') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER, Role.EMPLOYEE, Role.SECURITY_GUARD, Role.GOVERNMENT_OFFICIAL) @ApiTags('Requests') requests(@Req() req: AuthenticatedRequest) { return this.management.listRequests(currentUser(req)); }
  @Post('requests') @RequirePermission('requests.create') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER, Role.EMPLOYEE) @ApiTags('Requests') createRequest(@Req() req: AuthenticatedRequest, @Body() body: CreateRequestDto) { return this.management.createRequest(currentUser(req), body); }
  @Post('requests/:id/approve') @RequirePermission('requests.decide') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER, Role.EMPLOYEE) @ApiTags('Requests') approveRequest(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto) { return this.management.requestAction(currentUser(req), params.id, 'approve'); }
  @Post('requests/:id/reject') @RequirePermission('requests.decide') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER, Role.EMPLOYEE) @ApiTags('Requests') rejectRequest(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto, @Body() body: ReasonDto) { return this.management.requestAction(currentUser(req), params.id, 'reject', body.reason); }

  @Get('announcements') @ApiTags('Announcements') announcements(@Req() req: AuthenticatedRequest) { return this.management.announcements(currentUser(req)); }
  @Post('announcements') @RequirePermission('announcements.manage') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Announcements') createAnnouncement(@Req() req: AuthenticatedRequest, @Body() body: CreateAnnouncementDto) { return this.management.createAnnouncement(currentUser(req), body); }
  @Get('announcements/managed') @RequirePermission('announcements.manage') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Announcements') managedAnnouncements(@Req() req: AuthenticatedRequest) { return this.management.managedAnnouncements(currentUser(req)); }
  @Put('announcements/:id') @RequirePermission('announcements.manage') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Announcements') updateAnnouncement(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto, @Body() body: UpdateAnnouncementDto) { return this.management.updateAnnouncement(currentUser(req), params.id, body); }
  @Delete('announcements/:id') @RequirePermission('announcements.manage') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Announcements') deleteAnnouncement(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto) { return this.management.deleteAnnouncement(currentUser(req), params.id); }

  @Public()
  @Get('advertisements') @ApiTags('Advertisements') advertisements(@Query() query: PublicAdvertisementQueryDto) { return this.management.publicAdvertisements(query); }
  @Get('advertisements/favorites') @ApiTags('Advertisements') favoriteAdvertisements(@Req() req: AuthenticatedRequest) { return this.management.listFavoriteAdvertisements(currentUser(req)); }
  @Get('advertisements/creation-scope') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER) @ApiTags('Advertisements') advertisementCreationScope(@Req() req: AuthenticatedRequest) { return this.management.advertisementCreationScope(currentUser(req)); }
  @Get('advertisements/mine') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER) @ApiTags('Advertisements') myAdvertisements(@Req() req: AuthenticatedRequest) { return this.management.myAdvertisements(currentUser(req)); }
  @Get('advertisements/mine/:id') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER) @ApiTags('Advertisements') myAdvertisementDetail(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto) { return this.management.myAdvertisementDetail(currentUser(req), params.id); }
  @Put('advertisements/mine/:id') @RequirePermission('ads.create') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER) @ApiTags('Advertisements') updateMyAdvertisement(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto, @Body() body: UpdateAdvertisementDto) { return this.management.updateMyAdvertisement(currentUser(req), params.id, body); }
  @Delete('advertisements/mine/:id') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER) @ApiTags('Advertisements') deleteMyAdvertisement(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto) { return this.management.deleteMyAdvertisement(currentUser(req), params.id); }
  @Post('advertisements') @RequirePermission('ads.create') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER) @ApiTags('Advertisements') createAdvertisement(@Req() req: AuthenticatedRequest, @Body() body: CreateAdvertisementDto) { return this.management.createAdvertisement(currentUser(req), body); }
  @Get('advertisements/managed/pending') @RequirePermission('ads.moderate') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Advertisements') managedPendingAdvertisements(@Req() req: AuthenticatedRequest) { return this.management.managedAdvertisements(currentUser(req), 'PENDING'); }
  @Get('advertisements/managed/history') @RequirePermission('ads.moderate') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Advertisements') managedHistoryAdvertisements(@Req() req: AuthenticatedRequest) { return this.management.managedAdvertisements(currentUser(req), 'HISTORY'); }
  @Get('advertisements/managed') @RequirePermission('ads.moderate') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Advertisements') managedAdvertisementPage(@Req() req: AuthenticatedRequest, @Query() query: AdvertisementAdminQueryDto) { return this.management.managedAdvertisementPage(currentUser(req), query); }
  @Get('advertisements/managed/:id') @RequirePermission('ads.moderate') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Advertisements') managedAdvertisementDetail(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto) { return this.management.managedAdvertisementDetail(currentUser(req), params.id); }
  @Post('advertisements/:id/approve') @RequirePermission('ads.moderate') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Advertisements') approveAdvertisement(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto, @Body() body: AdvertisementModerationDto) { return this.management.approveAdvertisement(currentUser(req), params.id, body.approved, body.rejectionReason, body.promoteFeatured); }
  @Post('advertisements/:id/favorite') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER, Role.EMPLOYEE, Role.GOVERNMENT_OFFICIAL) @ApiTags('Advertisements') addAdvertisementFavorite(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto) { return this.management.addAdvertisementFavorite(currentUser(req), params.id); }
  @Delete('advertisements/:id/favorite') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER, Role.EMPLOYEE, Role.GOVERNMENT_OFFICIAL) @ApiTags('Advertisements') removeAdvertisementFavorite(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto) { return this.management.removeAdvertisementFavorite(currentUser(req), params.id); }
  @Post('advertisements/mine/:id/featured-request') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER) @ApiTags('Advertisements') requestFeaturedAdvertisement(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto) { return this.management.requestFeaturedAdvertisementPaymentStub(currentUser(req), params.id); }
  @Public()
  @Get('advertisement-categories') @ApiTags('Advertisements') advertisementCategories() { return this.management.listAdvertisementCategories(false); }
  @Get('advertisement-categories/managed') @Roles(Role.SUPER_ADMIN) @ApiTags('Advertisements') managedAdvertisementCategories() { return this.management.listAdvertisementCategories(true); }
  @Post('advertisement-categories') @Roles(Role.SUPER_ADMIN) @ApiTags('Advertisements') createAdvertisementCategory(@Req() req: AuthenticatedRequest, @Body() body: CreateAdvertisementCategoryDto) { return this.management.createAdvertisementCategory(currentUser(req), body); }
  @Put('advertisement-categories/:id') @Roles(Role.SUPER_ADMIN) @ApiTags('Advertisements') updateAdvertisementCategory(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto, @Body() body: UpdateAdvertisementCategoryDto) { return this.management.updateAdvertisementCategory(currentUser(req), params.id, body); }
  @Delete('advertisement-categories/:id') @Roles(Role.SUPER_ADMIN) @ApiTags('Advertisements') deleteAdvertisementCategory(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto) { return this.management.deleteAdvertisementCategory(currentUser(req), params.id); }
  @Get('settings/advertisement-featured') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Settings') advertisementFeaturedSettings() { return this.management.getAdvertisementFeaturedSettings(); }
  @Patch('settings/advertisement-featured') @Roles(Role.SUPER_ADMIN) @ApiTags('Settings') updateAdvertisementFeaturedSettings(@Req() req: AuthenticatedRequest, @Body() body: UpdateAdvertisementFeaturedSettingDto) { return this.management.updateAdvertisementFeaturedSettings(currentUser(req), body.monthlyCap); }
  @Get('feedback') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Feedback') feedbackInbox(@Req() req: AuthenticatedRequest, @Query() query: FeedbackInboxQueryDto) { return this.management.feedbackInbox(currentUser(req), query); }
  @Post('feedback') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER, Role.EMPLOYEE, Role.SECURITY_GUARD, Role.GOVERNMENT_OFFICIAL, Role.GUILD, Role.COMPANY_OFFICER) @ApiTags('Feedback') createFeedback(@Req() req: AuthenticatedRequest, @Body() body: CreateFeedbackDto) { return this.management.createFeedback(currentUser(req), body); }

  @Post('messages') @RequirePermission('messages.send') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER, Role.EMPLOYEE, Role.SECURITY_GUARD, Role.GOVERNMENT_OFFICIAL, Role.GUILD, Role.COMPANY_OFFICER) @ApiTags('Messages') sendDirectMessage(@Req() req: AuthenticatedRequest, @Body() body: SendDirectMessageDto) { return this.management.sendDirectMessage(currentUser(req), body); }
  @Post('messages/batch') @RequirePermission('messages.send') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER, Role.GUILD) @ApiTags('Messages') sendBatchMessage(@Req() req: AuthenticatedRequest, @Body() body: SendMessageDto) { return this.management.sendMessage(currentUser(req), body.recipientIds, body.subject, body.body); }
  @Post('messages/broadcast') @RequirePermission('messages.send') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER, Role.GUILD) @ApiTags('Messages') broadcastMessage(@Req() req: AuthenticatedRequest, @Body() body: BroadcastMessageDto) { return this.management.broadcastMessage(currentUser(req), body); }
  @Post('messages/broadcast/factory-managers') @RequirePermission('messages.send') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER) @ApiTags('Messages') broadcastFactoryManagers(@Req() req: AuthenticatedRequest, @Body() body: BroadcastFactoryManagersMessageDto) { return this.management.broadcastMessage(currentUser(req), { subject: body.subject, body: body.body, audience: 'PARK_ALL' }); }
  @Get('messages/recipients') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER, Role.EMPLOYEE, Role.SECURITY_GUARD, Role.GOVERNMENT_OFFICIAL, Role.GUILD, Role.COMPANY_OFFICER) @ApiTags('Messages') messageRecipients(@Req() req: AuthenticatedRequest) { return this.management.messageRecipients(currentUser(req)); }
  @Get('messages/inbox') @ApiTags('Messages') inboxMessages(@Req() req: AuthenticatedRequest, @Query() query: ListMessagesQueryDto) { return this.management.inboxMessages(currentUser(req), query); }
  @Get('messages/sent') @ApiTags('Messages') sentMessages(@Req() req: AuthenticatedRequest, @Query() query: ListMessagesQueryDto) { return this.management.sentMessages(currentUser(req), query); }
  @Get('messages/unread-count') @ApiTags('Messages') unreadMessageCount(@Req() req: AuthenticatedRequest) { return this.management.unreadMessageCount(currentUser(req)); }
  @Post('messages/:id/read') @ApiTags('Messages') markMessageRead(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto) { return this.management.markMessageRead(currentUser(req), params.id); }

  @Get('notifications') @ApiTags('Notifications') listNotifications(@Req() req: AuthenticatedRequest) { return this.management.listNotifications(currentUser(req)); }
  @Post('notifications/read-all') @ApiTags('Notifications') markAllNotificationsRead(@Req() req: AuthenticatedRequest) { return this.management.markAllNotificationsRead(currentUser(req)); }
  @Post('notifications/:id/read') @ApiTags('Notifications') markNotificationRead(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto) { return this.management.markNotificationRead(currentUser(req), params.id); }

  @Public()
  @Get('market-rates') @ApiTags('Market rates') marketRates() { return this.management.listMarketRates(); }
  @Get('market-rates/history') @ApiTags('Market rates') marketRateHistory(@Query('days') days?: string) { return this.management.marketRateHistory(Number(days) || 14); }
  @Post('market-rates/refresh') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER, Role.GOVERNMENT_OFFICIAL) @ApiTags('Market rates') refreshMarketRates(@Req() req: AuthenticatedRequest) { return this.management.refreshMarketRates(currentUser(req)); }
  @Put('market-rates/:key') @Roles(Role.SUPER_ADMIN) @ApiTags('Market rates') updateMarketRate(@Req() req: AuthenticatedRequest, @Param() params: MarketRateKeyParamDto, @Body() body: UpdateMarketRateDto) { return this.management.updateMarketRate(currentUser(req), params.key, body); }

  @Public()
  @Get('public/announcements') @ApiTags('Public') publicAnnouncements() { return this.management.publicAnnouncements(); }
  @Public()
  @Get('public/advertisements/featured') @ApiTags('Public') publicFeaturedAdvertisements() { return this.management.publicFeaturedAdvertisements(); }
  @Public()
  @Get('public/ad-slots/:slot') @ApiTags('Public') publicAdSlot(@Param('slot') slot: string, @Query('parkId') parkId?: string) {
    return this.management.publicAdSlot(slot, parkId && /^[A-Za-z0-9_-]{1,128}$/.test(parkId) ? parkId : null);
  }
  @Public()
  @Post('public/ad-slots/:slot/:id/click') @ApiTags('Public') async publicAdClick(@Req() req: Request, @Param() params: AdSlotClickParamDto) {
    await this.rateLimit.consume('ad-click', [{ key: clientIp(req), rule: RATE_RULES.adClickPerIp }]);
    return this.management.recordPublicAdClick(params.slot, params.id);
  }
  @Public()
  @Get('public/parks') @ApiTags('Public') publicParks() { return this.management.publicParks(); }
  @Public()
  @Get('public/factories') @ApiTags('Public') publicFactories() { return this.management.publicFactories(); }
  @Public()
  @Get('public/factories/:id') @ApiTags('Public') publicFactoryDetail(@Param() params: OpaqueIdParamDto) { return this.management.publicFactoryDetail(params.id); }
  @Public()
  @Get('public/shops') @ApiTags('Public') publicShops() { return this.management.publicShops(); }
  @Public()
  @Get('public/captcha') @ApiTags('Public') async publicCaptcha(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.rateLimit.consume('captcha', [{ key: clientIp(req), rule: RATE_RULES.captchaPerIp }]);
    res.setHeader('Cache-Control', 'no-store');
    return this.captcha.issue();
  }
  @Public()
  @Post('public/sms-requests') @ApiTags('Public') async publicSmsRequest(@Req() req: Request, @Body() body: PublicSmsRequestDto) {
    await this.rateLimit.consume('public-sms', [
      { key: clientIp(req), rule: RATE_RULES.publicSmsPerIp },
      { key: body.phoneNumber, rule: RATE_RULES.publicSmsPerPhone },
    ]);
    await this.captcha.verify(body.captchaId, body.captchaAnswer);
    return this.management.createPublicSmsRequest(body);
  }

  @Get('reports') @RequirePermission('reports.view') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.GOVERNMENT_OFFICIAL) @ApiTags('Reports') report(@Req() req: AuthenticatedRequest, @Query() query: ReportQueryDto) { return this.management.report(currentUser(req), query.type as 'financial' | 'gatepass' | 'requests', query.from, query.to); }

  @Get('sms/health') @Roles(Role.SUPER_ADMIN) @ApiTags('SMS') smsHealth() { return this.smsConfig.health(); }
  @Get('sms/settings') @Roles(Role.SUPER_ADMIN) @ApiTags('SMS') smsSettings() { return this.smsConfig.view(); }
  @Put('sms/settings') @Roles(Role.SUPER_ADMIN) @ApiTags('SMS') updateSmsSettings(@Req() req: AuthenticatedRequest, @Body() body: UpdateSmsSettingsDto) { return this.smsConfig.update(currentUser(req).id, body); }
  @Post('sms/test') @Roles(Role.SUPER_ADMIN) @ApiTags('SMS') testSms(@Body() body: SmsTestDto) { return this.sms.test(body.phoneNumber, body.kind, body.template); }
  @Get('sms/credit') @Roles(Role.SUPER_ADMIN) @ApiTags('SMS') smsCredit() { return this.sms.credit(); }

  @Get('emergency') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER, Role.SECURITY_GUARD, Role.GOVERNMENT_OFFICIAL, Role.EMPLOYEE) @ApiTags('Emergency') emergencies(@Req() req: AuthenticatedRequest) { return this.management.emergencies(currentUser(req)); }
  @Get('emergency/active') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER, Role.SECURITY_GUARD, Role.GOVERNMENT_OFFICIAL, Role.EMPLOYEE, Role.COMPANY_OFFICER) @ApiTags('Emergency') activeEmergencies(@Req() req: AuthenticatedRequest) { return this.management.activeEmergencies(currentUser(req)); }
  @Post('emergency') @RequirePermission('emergency.report') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER, Role.SECURITY_GUARD, Role.EMPLOYEE) @ApiTags('Emergency') createEmergency(@Req() req: AuthenticatedRequest, @Body() body: CreateEmergencyDto) { return this.management.createEmergency(currentUser(req), body); }
  @Post('emergency/:id/acknowledge') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.SECURITY_GUARD) @ApiTags('Emergency') acknowledgeEmergency(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto) { return this.management.emergencyAction(currentUser(req), params.id, 'acknowledge'); }
  @Post('emergency/:id/resolve') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER, Role.SECURITY_GUARD, Role.EMPLOYEE) @ApiTags('Emergency') resolveEmergency(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto, @Body() body: ResolveEmergencyDto) { return this.management.emergencyAction(currentUser(req), params.id, 'resolve', body?.note); }

  @Get('banners/active') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER, Role.SECURITY_GUARD, Role.GOVERNMENT_OFFICIAL, Role.EMPLOYEE, Role.GUILD, Role.COMPANY_OFFICER) @ApiTags('Banners') activeBanners(@Req() req: AuthenticatedRequest) { return this.management.activeBanners(currentUser(req)); }
  @Get('banners/managed') @Roles(Role.SUPER_ADMIN) @ApiTags('Banners') managedBanners() { return this.management.managedBanners(); }
  @Post('banners/managed') @Roles(Role.SUPER_ADMIN) @ApiTags('Banners') createBanner(@Req() req: AuthenticatedRequest, @Body() body: CreateBannerDto) { return this.management.createBanner(currentUser(req), body); }
  @Put('banners/managed/:id') @Roles(Role.SUPER_ADMIN) @ApiTags('Banners') updateBanner(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto, @Body() body: UpdateBannerDto) { return this.management.updateBanner(currentUser(req), params.id, body); }
  @Delete('banners/managed/:id') @Roles(Role.SUPER_ADMIN) @ApiTags('Banners') deleteBanner(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto) { return this.management.deleteBanner(currentUser(req), params.id); }
  @Post('banners/:id/click') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER, Role.SECURITY_GUARD, Role.GOVERNMENT_OFFICIAL, Role.EMPLOYEE, Role.GUILD, Role.COMPANY_OFFICER) @ApiTags('Banners') bannerClick(@Req() req: AuthenticatedRequest, @Param() params: OpaqueIdParamDto) { return this.management.recordBannerClick(currentUser(req), params.id); }

  @Get('analytics/dashboard') @Roles(Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.FACTORY_OWNER, Role.SECURITY_GUARD, Role.GOVERNMENT_OFFICIAL, Role.EMPLOYEE, Role.GUILD, Role.COMPANY_OFFICER) @ApiTags('Analytics') dashboard(@Req() req: AuthenticatedRequest) { return this.management.dashboard(currentUser(req)); }
}

@Controller('api/v1/invoices/payment')
export class PaymentCallbackController {
  constructor(private readonly management: ManagementService) {}

  /** Gateway redirect target: records the payment once, then sends the payer back to the invoices page. */
  @Get('callback')
  @ApiTags('Invoices')
  async callback(@Query('Authority') authority: string, @Query('Status') status: string, @Res() res: Response) {
    const target = await this.management.handleInvoicePaymentCallback(String(authority || ''), String(status || ''));
    return res.redirect(302, target);
  }
}

@Controller('api/v1/wallet/payment')
export class WalletPaymentCallbackController {
  constructor(private readonly management: ManagementService) {}

  /** Gateway redirect target: credits the wallet once, then sends the payer back to the wallet page. */
  @Get('callback')
  @ApiTags('Factories')
  async callback(@Query('Authority') authority: string, @Query('Status') status: string, @Res() res: Response) {
    const target = await this.management.handleWalletTopUpCallback(String(authority || ''), String(status || ''));
    return res.redirect(302, target);
  }
}
