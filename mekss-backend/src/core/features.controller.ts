import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiTags } from '@nestjs/swagger';
import { featureEnabled } from './features';

/** Lets the PWA hide menus and routes of modules that are switched off in the backend .env. */
@ApiTags('Features')
@Controller('api/v1/features')
export class FeaturesController {
  constructor(private readonly config: ConfigService) {}

  @Get()
  features() {
    return { assemblies: featureEnabled(this.config, 'assemblies') };
  }
}
