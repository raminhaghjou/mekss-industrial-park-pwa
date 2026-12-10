import { Module } from '@nestjs/common';
import { CoreModule } from '../core/core.module';
import { AssemblyAccessService } from './assembly-access.service';
import { AssemblyActorGuard } from './assembly-actor.guard';
import { AssemblyFileService } from './assembly-file.service';
import { AssemblyMinutesService } from './assembly-minutes.service';
import { AssemblyPortalService } from './assembly-portal.service';
import { AssemblyRegistryService } from './assembly-registry.service';
import { AssemblySessionService } from './assembly-session.service';
import { AssemblyViewService } from './assembly-view.service';
import { AssemblyVotingService } from './assembly-voting.service';
import { AssembliesController, AssemblyCompaniesController, AssemblyPortalController } from './assembly.controller';

/**
 * General assemblies of the service companies (سامانه مجامع). Loaded only when the
 * ASSEMBLIES_ENABLED switch is on (see app.module.ts); when off, none of these routes exist.
 */
@Module({
  imports: [CoreModule],
  controllers: [AssemblyCompaniesController, AssembliesController, AssemblyPortalController],
  providers: [
    AssemblyAccessService,
    AssemblyPortalService,
    AssemblyActorGuard,
    AssemblyRegistryService,
    AssemblyFileService,
    AssemblyVotingService,
    AssemblySessionService,
    AssemblyMinutesService,
    AssemblyViewService,
  ],
})
export class AssemblyModule {}
