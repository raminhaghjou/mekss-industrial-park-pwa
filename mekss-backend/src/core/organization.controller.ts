import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AuthenticatedUser, JwtAuthGuard, Roles, RolesGuard } from './auth.guard';
import { OpaqueIdParamDto } from './management.dto';
import { AssignRoleDto, CreateGuildUserDto, CustomRoleDto, UpdateCustomRoleDto, EndOfficerDto, OfficerDto, OrganizationDocumentDto, OrganizationProfileDto, PermissionChangesDto, RoleParamDto, UpdateGuildUserDto } from './organization.dto';
import { OrganizationService } from './organization.service';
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

  @Get('me/permissions') @ApiTags('Permissions') async mine(@Req() req: Request) { const seats = await this.organizations.mySeats(req.user); const permissions = await this.permissions.effective(req.user); return { permissions, lent: await this.permissions.lent(req.user, permissions), seats, title: await this.organizations.myTitle(req.user, seats) }; }
  @Get('permissions/roles') @Roles(Role.SUPER_ADMIN) @ApiTags('Permissions') roleMatrix() { return this.permissions.roleMatrix(); }
  @Put('permissions/roles/:role') @Roles(Role.SUPER_ADMIN) @ApiTags('Permissions') setRole(@Req() req: Request, @Param() params: RoleParamDto, @Body() body: PermissionChangesDto) { return this.permissions.setRolePermissions(req.user.id, params.role, body.changes); }
  @Post('permissions/custom-roles') @Roles(Role.SUPER_ADMIN) @ApiTags('Permissions') createRole(@Req() req: Request, @Body() body: CustomRoleDto) { return this.permissions.createRole(req.user.id, body); }
  @Patch('permissions/custom-roles/:id') @Roles(Role.SUPER_ADMIN) @ApiTags('Permissions') updateRole(@Req() req: Request, @Param() params: OpaqueIdParamDto, @Body() body: UpdateCustomRoleDto) { return this.permissions.updateRole(req.user.id, params.id, body); }
  @Delete('permissions/custom-roles/:id') @Roles(Role.SUPER_ADMIN) @ApiTags('Permissions') deleteRole(@Req() req: Request, @Param() params: OpaqueIdParamDto) { return this.permissions.deleteRole(req.user.id, params.id); }
  @Put('permissions/custom-roles/:id/permissions') @Roles(Role.SUPER_ADMIN) @ApiTags('Permissions') setCustomRole(@Req() req: Request, @Param() params: OpaqueIdParamDto, @Body() body: PermissionChangesDto) { return this.permissions.setCustomRolePermissions(req.user.id, params.id, body.changes); }
  @Put('permissions/users/:id/custom-role') @Roles(Role.SUPER_ADMIN) @ApiTags('Permissions') assignRole(@Req() req: Request, @Param() params: OpaqueIdParamDto, @Body() body: AssignRoleDto) { return this.permissions.setUserRole(req.user.id, params.id, body.accessRoleId); }
  @Get('permissions/users/:id') @Roles(Role.SUPER_ADMIN) @ApiTags('Permissions') userSheet(@Param() params: OpaqueIdParamDto) { return this.permissions.userSheet(params.id); }
  @Put('permissions/users/:id') @Roles(Role.SUPER_ADMIN) @ApiTags('Permissions') setUser(@Req() req: Request, @Param() params: OpaqueIdParamDto, @Body() body: PermissionChangesDto) { return this.permissions.setUserPermissions(req.user.id, params.id, body.changes); }

  // ── Service companies ────────────────────────────────────────────────────

  @Get('organizations/company-parks') @Roles(...COMPANY_ROLES) @ApiTags('Service company') companyParks(@Req() req: Request) { return this.organizations.companyParks(req.user); }
  @Get('organizations/company/:id') @Roles(...COMPANY_ROLES) @ApiTags('Service company') company(@Req() req: Request, @Param() params: OpaqueIdParamDto) { return this.organizations.company(req.user, params.id); }
  @Put('organizations/company/:id/profile') @Roles(...COMPANY_ROLES) @ApiTags('Service company') updateCompany(@Req() req: Request, @Param() params: OpaqueIdParamDto, @Body() body: OrganizationProfileDto) { return this.organizations.updateCompanyProfile(req.user, params.id, body); }
  @Post('organizations/company/:id/officers') @Roles(...COMPANY_ROLES) @ApiTags('Service company') addOfficer(@Req() req: Request, @Param() params: OpaqueIdParamDto, @Body() body: OfficerDto) { return this.organizations.saveCompanyOfficer(req.user, params.id, body); }
  @Put('organizations/company/:id/officers/:officerId') @Roles(...COMPANY_ROLES) @ApiTags('Service company') updateOfficer(@Req() req: Request, @Param('id') id: string, @Param('officerId') officerId: string, @Body() body: OfficerDto) { return this.organizations.saveCompanyOfficer(req.user, id, body, officerId); }
  @Post('organizations/company/:id/officers/:officerId/end') @Roles(...COMPANY_ROLES) @ApiTags('Service company') endOfficer(@Req() req: Request, @Param('id') id: string, @Param('officerId') officerId: string, @Body() body: EndOfficerDto) { return this.organizations.endCompanyOfficer(req.user, id, officerId, body); }
  @Post('organizations/company/:id/documents') @Roles(...COMPANY_ROLES) @ApiTags('Service company') addDocument(@Req() req: Request, @Param() params: OpaqueIdParamDto, @Body() body: OrganizationDocumentDto) { return this.organizations.addCompanyDocument(req.user, params.id, body); }

  // ── Guild association ────────────────────────────────────────────────────

  @Get('organizations/guild') @Roles(...GUILD_ROLES) @ApiTags('Guild') guild(@Req() req: Request) { return this.organizations.guild(req.user); }
  @Put('organizations/guild/profile') @Roles(...GUILD_ROLES) @ApiTags('Guild') updateGuild(@Req() req: Request, @Body() body: OrganizationProfileDto) { return this.organizations.updateGuildProfile(req.user, body); }
  @Post('organizations/guild/officers') @Roles(...GUILD_ROLES) @ApiTags('Guild') addGuildOfficer(@Req() req: Request, @Body() body: OfficerDto) { return this.organizations.saveGuildOfficer(req.user, body); }
  @Put('organizations/guild/officers/:id') @Roles(...GUILD_ROLES) @ApiTags('Guild') updateGuildOfficer(@Req() req: Request, @Param() params: OpaqueIdParamDto, @Body() body: OfficerDto) { return this.organizations.saveGuildOfficer(req.user, body, params.id); }
  @Post('organizations/guild/officers/:id/end') @Roles(...GUILD_ROLES) @ApiTags('Guild') endGuildOfficer(@Req() req: Request, @Param() params: OpaqueIdParamDto, @Body() body: EndOfficerDto) { return this.organizations.endGuildOfficer(req.user, params.id, body); }
  @Post('organizations/guild/documents') @Roles(...GUILD_ROLES) @ApiTags('Guild') addGuildDocument(@Req() req: Request, @Body() body: OrganizationDocumentDto) { return this.organizations.addGuildDocument(req.user, body); }
  @Get('organizations/guild/parks') @Roles(...GUILD_ROLES) @ApiTags('Guild') guildParks() { return this.organizations.guildParks(); }

  @Get('organizations/guild/users') @Roles(...GUILD_ROLES) @ApiTags('Guild') guildUsers() { return this.organizations.guildUsers(); }
  @Post('organizations/guild/users') @Roles(...GUILD_ROLES) @ApiTags('Guild') createGuildUser(@Req() req: Request, @Body() body: CreateGuildUserDto) { return this.organizations.createGuildUser(req.user, body); }
  @Patch('organizations/guild/users/:id') @Roles(...GUILD_ROLES) @ApiTags('Guild') updateGuildUser(@Req() req: Request, @Param() params: OpaqueIdParamDto, @Body() body: UpdateGuildUserDto) { return this.organizations.updateGuildUser(req.user, params.id, body); }
  @Delete('organizations/guild/users/:id') @Roles(...GUILD_ROLES) @ApiTags('Guild') deleteGuildUser(@Req() req: Request, @Param() params: OpaqueIdParamDto) { return this.organizations.deleteGuildUser(req.user, params.id); }
  @Get('organizations/guild/users/:id/permissions') @Roles(...GUILD_ROLES) @ApiTags('Guild') guildUserPermissions(@Req() req: Request, @Param() params: OpaqueIdParamDto) { return this.organizations.guildUserPermissions(req.user, params.id); }
  @Put('organizations/guild/users/:id/permissions') @Roles(...GUILD_ROLES) @ApiTags('Guild') setGuildUserPermissions(@Req() req: Request, @Param() params: OpaqueIdParamDto, @Body() body: PermissionChangesDto) { return this.organizations.setGuildUserPermissions(req.user, params.id, body.changes); }
}
