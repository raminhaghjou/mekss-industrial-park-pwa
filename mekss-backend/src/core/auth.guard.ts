import { CanActivate, ExecutionContext, ForbiddenException, Injectable, Optional, SetMetadata, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import { PermissionKey } from './permissions';
import { ROUTE_PERMISSIONS, routeKey, scopeRole } from './route-permissions';
import { PermissionsService } from './permissions.service';
import { PrismaService } from './prisma.service';

export const PUBLIC_ROUTE_KEY = 'publicRoute';
export const Public = () => SetMetadata(PUBLIC_ROUTE_KEY, true);
export const ROLES_KEY = 'roles';
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

/** activeFactoryId: a factory owner's verified X-Factory-Id selection (multi-factory accounts). */
export type AuthenticatedUser = {
  id: string;
  role: Role;
  phoneNumber: string;
  activeFactoryId?: string;
  /** Set when a granted permission is exercised with a wider data scope than the person's role. */
  actualRole?: Role;
};

/** The super admin in person, not someone working with the super admin's data scope. */
export const isRealSuperAdmin = (user: { role: Role; actualRole?: Role }) => user.role === Role.SUPER_ADMIN && !user.actualRole;

const HTTP_METHODS = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'];

const ACTIVE_FACTORY_HEADER = 'x-factory-id';
const opaqueIdPattern = /^[A-Za-z0-9_-]{1,128}$/;

/** Narrows a factory owner to the factory picked in the UI, but only if they own it. */
export async function resolveActiveFactoryId(prisma: PrismaService, user: AuthenticatedUser, headerValue: unknown): Promise<string | undefined> {
  if (user.role !== Role.FACTORY_OWNER) return undefined;
  const requested = Array.isArray(headerValue) ? headerValue[0] : headerValue;
  if (typeof requested !== 'string' || !opaqueIdPattern.test(requested)) return undefined;
  const owned = await prisma.factory.count({ where: { id: requested, managerId: user.id } });
  return owned ? requested : undefined;
}
type AccessTokenPayload = { sub: string; sessionVersion?: number };

/** Verifies a bearer access token against the live user record (shared by HTTP and WebSocket auth). */
export async function verifyAccessToken(jwt: JwtService, prisma: PrismaService, token: string | undefined): Promise<AuthenticatedUser> {
  if (!token) throw new UnauthorizedException('Authentication is required');

  let payload: AccessTokenPayload;
  try {
    payload = await jwt.verifyAsync<AccessTokenPayload>(token);
  } catch {
    throw new UnauthorizedException('Invalid or expired access token');
  }

  if (!payload || typeof payload.sub !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(payload.sub)) {
    throw new UnauthorizedException('Invalid or expired access token');
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: { id: true, role: true, phoneNumber: true, isActive: true, isApproved: true, sessionVersion: true },
  });
  const tokenSessionVersion = payload.sessionVersion ?? 0;
  const currentSessionVersion = user?.sessionVersion ?? 0;
  if (!user?.isActive || !user.isApproved || !Number.isInteger(tokenSessionVersion) || tokenSessionVersion !== currentSessionVersion) {
    throw new UnauthorizedException('Invalid or expired access token');
  }
  return { id: user.id, role: user.role, phoneNumber: user.phoneNumber };
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector = new Reflector(),
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const handler = context.getHandler?.();
    const controller = context.getClass?.();
    const isPublic = handler && controller
      ? this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE_KEY, [handler, controller])
      : false;
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest();
    const value = request.headers.authorization;
    const token = typeof value === 'string' && value.startsWith('Bearer ') ? value.slice(7) : undefined;
    request.user = await verifyAccessToken(this.jwt, this.prisma, token);
    const activeFactoryId = await resolveActiveFactoryId(this.prisma, request.user, request.headers[ACTIVE_FACTORY_HEADER]);
    if (activeFactoryId) request.user.activeFactoryId = activeFactoryId;
    return true;
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Optional() private readonly permissions?: PermissionsService,
  ) {}

  /**
   * A route listed in `ROUTE_PERMISSIONS` is opened by its permission, which the panel switches;
   * any other route only by `@Roles`.
   */
  canActivate(context: ExecutionContext): boolean | Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    const roles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, targets);
    const request = context.switchToHttp().getRequest();
    const user: AuthenticatedUser | undefined = request.user;
    const natural = !roles?.length || Boolean(user && roles.includes(user.role));
    const key = this.permissions ? this.routeOf(context) : null;
    const permission = key ? ROUTE_PERMISSIONS.get(key) : undefined;
    if (!permission || !key || !this.permissions || !user) {
      if (!natural) throw new ForbiddenException('You do not have permission to perform this action');
      return true;
    }
    return this.authorize(request, user, this.permissions, key, permission, natural);
  }

  private async authorize(
    request: { user?: AuthenticatedUser },
    user: AuthenticatedUser,
    permissions: PermissionsService,
    key: string,
    permission: PermissionKey,
    natural: boolean,
  ): Promise<boolean> {
    if (!(await permissions.can(user, permission))) throw new ForbiddenException('دسترسی شما به این بخش توسط مدیر سامانه بسته شده است.');
    const scope = scopeRole(key, permission, user.role, natural);
    const lent = scope !== null && (await permissions.lent(user, [permission])).length > 0;
    if (scope && lent) request.user = { ...user, role: scope, actualRole: user.role };
    // A grant the route's data scoping cannot serve opens nothing.
    else if (!natural) throw new ForbiddenException('You do not have permission to perform this action');
    return true;
  }

  private routeOf(context: ExecutionContext): string | null {
    const handler = context.getHandler();
    const method = Reflect.getMetadata('method', handler);
    if (method === undefined) return null;
    return routeKey(HTTP_METHODS[method], String(Reflect.getMetadata('path', context.getClass()) ?? ''), String(Reflect.getMetadata('path', handler) ?? ''));
  }
}
