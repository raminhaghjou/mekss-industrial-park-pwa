import { CanActivate, Injectable, NotFoundException } from '@nestjs/common';
import { PlatformSettingsService } from '../core/platform-settings.service';

/**
 * The general-assemblies module is switched on and off by the super admin (Settings → مجامع, with
 * ASSEMBLIES_ENABLED in .env as the default). While it is off every route of the module answers 404,
 * as if it were not installed; switching it back on needs no restart and keeps every record intact.
 */
@Injectable()
export class AssembliesEnabledGuard implements CanActivate {
  constructor(private readonly settings: PlatformSettingsService) {}

  async canActivate(): Promise<boolean> {
    if ((await this.settings.assemblies()).enabled) return true;
    throw new NotFoundException('سامانه مجامع فعال نیست');
  }
}
