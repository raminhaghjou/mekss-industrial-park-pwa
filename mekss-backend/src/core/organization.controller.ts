import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AuthenticatedUser, JwtAuthGuard, Roles, RolesGuard } from './auth.guard';
import { OpaqueIdParamDto } from './management.dto';
import { CreateGuildUserDto, EndOfficerDto, OfficerDto, OrganizationDocumentDto, OrganizationProfileDto, PermissionChangesDto, RoleParamDto, UpdateGuildUserDto } from './organization.dto';
import { OrganizationService } from './organization.service';
import { RequirePermission } from './permissions';
import { PermissionsService } from './permissions.service';

type Request = { user: AuthenticatedUser };

const COMPANY_ROLES = [Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.COMPANY_OFFICER, Role.EMPLOYEE];
const GUILD_ROLES = [Role.SUPER_ADMIN, Role.GUILD];

@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1')
export class OrganizationController {
  constructor(
    private readonly organizations: OrganizationService,
    private readonly permissions: PermissionsService,
  ) {}

  // ── Permissions ──────────────────────────────────────────────────────────

  @Get('me/permissions') @ApiTags('Permissions') async mine(@Req() req: Request) { return { permissions: await this.permissions.effective(req.user), seats: await this.organizations.mySeats(req.user) }; }
  @Get('permissions/roles') @Roles(Role.SUPER_ADMIN) @ApiTags('Permissions') roleMatrix() { return this.permissions.roleMatrix(); }
  @Put('permissions/roles/:role') @Roles(Role.SUPER_ADMIN) @ApiTags('Permissions') setRole(@Req() req: Request, @Param() params: RoleParamDto, @Body() body: PermissionChangesDto) { return this.permissions.setRolePermissions(req.user.id, params.role, body.changes); }
  @Get('permissions/users/:id') @Roles(Role.SUPER_ADMIN) @ApiTags('Permissions') userSheet(@Param() params: OpaqueIdParamDto) { return this.permissions.userSheet(params.id); }
  @Put('permissions/users/:id') @Roles(Role.SUPER_ADMIN) @ApiTags('Permissions') setUser(@Req() req: Request, @Param() params: OpaqueIdParamDto, @Body() body: PermissionChangesDto) { return this.permissions.setUserPermissions(req.user.id, params.id, body.changes); }

  // ── Service companies ────────────────────────────────────────────────────

  @Get('organizations/company-parks') @Roles(...COMPANY_ROLES) @RequirePermission('company.view') @ApiTags('Service company') companyParks(@Req() req: Request) { return this.organizations.companyParks(req.user); }
  @Get('organizations/company/:id') @Roles(...COMPANY_ROLES) @RequirePermission('company.view') @ApiTags('Service company') company(@Req() req: Request, @Param() params: OpaqueIdParamDto) { return this.organizations.company(req.user, params.id); }
  @Put('organizations/company/:id/profile') @Roles(...COMPANY_ROLES) @RequirePermission('company.manage') @ApiTags('Service company') updateCompany(@Req() req: Request, @Param() params: OpaqueIdParamDto, @Body() body: OrganizationProfileDto) { return this.organizations.updateCompanyProfile(req.user, params.id, body); }
  @Post('organizations/company/:id/officers') @Roles(...COMPANY_ROLES) @RequirePermission('company.manage') @ApiTags('Service company') addOfficer(@Req() req: Request, @Param() params: OpaqueIdParamDto, @Body() body: OfficerDto) { return this.organizations.saveCompanyOfficer(req.user, params.id, body); }
  @Put('organizations/company/:id/officers/:officerId') @Roles(...COMPANY_ROLES) @RequirePermission('company.manage') @ApiTags('Service company') updateOfficer(@Req() req: Request, @Param('id') id: string, @Param('officerId') officerId: string, @Body() body: OfficerDto) { return this.organizations.saveCompanyOfficer(req.user, id, body, officerId); }
  @Post('organizations/company/:id/officers/:officerId/end') @Roles(...COMPANY_ROLES) @RequirePermission('company.manage') @ApiTags('Service company') endOfficer(@Req() req: Request, @Param('id') id: string, @Param('officerId') officerId: string, @Body() body: EndOfficerDto) { return this.organizations.endCompanyOfficer(req.user, id, officerId, body); }
  @Post('organizations/company/:id/documents') @Roles(...COMPANY_ROLES) @RequirePermission('company.view') @ApiTags('Service company') addDocument(@Req() req: Request, @Param() params: OpaqueIdParamDto, @Body() body: OrganizationDocumentDto) { return this.organizations.addCompanyDocument(req.user, params.id, body); }

  // ── Guild association ────────────────────────────────────────────────────

  @Get('organizations/guild') @Roles(...GUILD_ROLES) @ApiTags('Guild') guild(@Req() req: Request) { return this.organizations.guild(req.user); }
  @Put('organizations/guild/profile') @Roles(...GUILD_ROLES) @RequirePermission('guild.board.manage') @ApiTags('Guild') updateGuild(@Req() req: Request, @Body() body: OrganizationProfileDto) { return this.organizations.updateGuildProfile(req.user, body); }
  @Post('organizations/guild/officers') @Roles(...GUILD_ROLES) @RequirePermission('guild.board.manage') @ApiTags('Guild') addGuildOfficer(@Req() req: Request, @Body() body: OfficerDto) { return this.organizations.saveGuildOfficer(req.user, body); }
  @Put('organizations/guild/officers/:id') @Roles(...GUILD_ROLES) @RequirePermission('guild.board.manage') @ApiTags('Guild') updateGuildOfficer(@Req() req: Request, @Param() params: OpaqueIdParamDto, @Body() body: OfficerDto) { return this.organizations.saveGuildOfficer(req.user, body, params.id); }
  @Post('organizations/guild/officers/:id/end') @Roles(...GUILD_ROLES) @RequirePermission('guild.board.manage') @ApiTags('Guild') endGuildOfficer(@Req() req: Request, @Param() params: OpaqueIdParamDto, @Body() body: EndOfficerDto) { return this.organizations.endGuildOfficer(req.user, params.id, body); }
  @Post('organizations/guild/documents') @Roles(...GUILD_ROLES) @ApiTags('Guild') addGuildDocument(@Req() req: Request, @Body() body: OrganizationDocumentDto) { return this.organizations.addGuildDocument(req.user, body); }
  @Get('organizations/guild/parks') @Roles(...GUILD_ROLES) @RequirePermission('guild.parks.view') @ApiTags('Guild') guildParks() { return this.organizations.guildParks(); }

  @Get('organizations/guild/users') @Roles(...GUILD_ROLES) @RequirePermission('guild.users.manage') @ApiTags('Guild') guildUsers() { return this.organizations.guildUsers(); }
  @Post('organizations/guild/users') @Roles(...GUILD_ROLES) @RequirePermission('guild.users.manage') @ApiTags('Guild') createGuildUser(@Req() req: Request, @Body() body: CreateGuildUserDto) { return this.organizations.createGuildUser(req.user, body); }
  @Patch('organizations/guild/users/:id') @Roles(...GUILD_ROLES) @RequirePermission('guild.users.manage') @ApiTags('Guild') updateGuildUser(@Req() req: Request, @Param() params: OpaqueIdParamDto, @Body() body: UpdateGuildUserDto) { return this.organizations.updateGuildUser(req.user, params.id, body); }
  @Delete('organizations/guild/users/:id') @Roles(...GUILD_ROLES) @RequirePermission('guild.users.manage') @ApiTags('Guild') deleteGuildUser(@Req() req: Request, @Param() params: OpaqueIdParamDto) { return this.organizations.deleteGuildUser(req.user, params.id); }
  @Get('organizations/guild/users/:id/permissions') @Roles(...GUILD_ROLES) @RequirePermission('guild.users.manage') @ApiTags('Guild') guildUserPermissions(@Req() req: Request, @Param() params: OpaqueIdParamDto) { return this.organizations.guildUserPermissions(req.user, params.id); }
  @Put('organizations/guild/users/:id/permissions') @Roles(...GUILD_ROLES) @RequirePermission('guild.users.manage') @ApiTags('Guild') setGuildUserPermissions(@Req() req: Request, @Param() params: OpaqueIdParamDto, @Body() body: PermissionChangesDto) { return this.organizations.setGuildUserPermissions(req.user, params.id, body.changes); }
}
