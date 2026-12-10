import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { AssemblyActor } from './assembly.types';

/** The actor resolved by AssemblyActorGuard (system user or assembly-portal sign-in). */
export const Actor = createParamDecorator((_data: unknown, context: ExecutionContext): AssemblyActor => context.switchToHttp().getRequest().assemblyActor);
