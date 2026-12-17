import { Module } from '@nestjs/common';
import { AssembliesEnabledGuard } from './assemblies-enabled.guard';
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
 * General assemblies of the service companies (سامانه مجامع). Always loaded; while the super admin
 * keeps the module off (Settings, default ASSEMBLIES_ENABLED) AssembliesEnabledGuard answers 404.
 */
@Module({
  imports: [CoreModule],
  controllers: [AssemblyCompaniesController, AssembliesController, AssemblyPortalController],
  providers: [
    AssembliesEnabledGuard,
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
