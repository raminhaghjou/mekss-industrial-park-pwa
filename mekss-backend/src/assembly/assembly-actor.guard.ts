import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { verifyAccessToken } from '../core/auth.guard';
import { PrismaService } from '../core/prisma.service';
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
    request.user = user;
    request.assemblyActor = { phone: user.phoneNumber, name: profile?.name || user.phoneNumber, userId: user.id, role: user.role } satisfies AssemblyActor;
    return true;
  }
}
