import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PlatformSettingsService } from './platform-settings.service';

/** Lets the PWA hide menus and routes of modules the super admin switched off. */
@ApiTags('Features')
@Controller('api/v1/features')
export class FeaturesController {
  constructor(private readonly settings: PlatformSettingsService) {}

  @Get()
  async features() {
    return { assemblies: (await this.settings.assemblies()).enabled };
  }
}
