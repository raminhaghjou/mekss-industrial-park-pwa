import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import { AuthenticatedUser, verifyAccessToken } from '../core/auth.guard';
import { PermissionsService } from '../core/permissions.service';
import { PrismaService } from '../core/prisma.service';
import { ROUTE_PERMISSIONS, routeKey } from '../core/route-permissions';
import { AssemblyPortalService } from './assembly-portal.service';
import { AssemblyActor } from './assembly.types';

/**
 * Accepts either an assembly-portal token or a normal access token and exposes a uniform
 * `request.assemblyActor`. Which assembly and which action the actor may touch is decided by
 * AssemblyAccessService against the live records, never by the token alone.
 */
@Injectable()
export class AssemblyActorGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    private readonly portal: AssemblyPortalService,
    private readonly permissions: PermissionsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const header = request.headers?.authorization;
    const token = typeof header === 'string' && header.startsWith('Bearer ') ? header.slice(7) : undefined;
    if (!token) throw new UnauthorizedException('Authentication is required');

    const portalActor = await this.portal.verifyToken(token);
    if (portalActor) {
      request.assemblyActor = portalActor;
      return true;
    }
    const user = await verifyAccessToken(this.jwt, this.prisma, token);
    const profile = await this.prisma.user.findUnique({ where: { id: user.id }, select: { name: true } });
    await this.applyPermissions(context, user);
    request.user = user;
    request.assemblyActor = { phone: user.phoneNumber, name: profile?.name || user.phoneNumber, userId: user.id, role: user.role } satisfies AssemblyActor;
    return true;
  }

  /**
   * Unit owners and staff take part in assemblies through their seat in the meeting, so the panel
   * only rules who may run them: the guild, park managers and park officers.
   */
  private async applyPermissions(context: ExecutionContext, user: AuthenticatedUser): Promise<void> {
    if (user.role !== Role.GUILD && user.role !== Role.PARK_MANAGER && user.role !== Role.COMPANY_OFFICER) return;
    const handler = context.getHandler?.();
    const method = handler ? Reflect.getMetadata('method', handler) : undefined;
    if (method === undefined) return;
    const key = routeKey(['GET', 'POST', 'PUT', 'DELETE', 'PATCH'][method], String(Reflect.getMetadata('path', context.getClass())), String(Reflect.getMetadata('path', handler)));
    const permission = ROUTE_PERMISSIONS.get(key);
    if (!permission) return;
    if (!(await this.permissions.can(user, permission))) throw new ForbiddenException('دسترسی شما به این بخش توسط مدیر سامانه بسته شده است.');
    const wider = user.role === Role.GUILD ? Role.SUPER_ADMIN : user.role === Role.COMPANY_OFFICER ? Role.PARK_MANAGER : null;
    if (wider && (await this.permissions.lent(user, [permission])).length) {
      user.actualRole = user.role;
      user.role = wider;
    }
  }
}
