import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AuditService } from './audit.service';
import { HealthController } from './health.controller';
import { JwtAuthGuard, RolesGuard } from './auth.guard';
import { PrismaService } from './prisma.service';
import { SmsGateway } from './sms.gateway';
import { SmsSettingsService } from './sms/sms-settings.service';
import { PlatformSettingsService } from './platform-settings.service';
import { ManagementController, PaymentCallbackController, WalletPaymentCallbackController } from './management.controller';
import { ManagementService } from './management.service';
import { ApiExceptionFilter } from './api-exception.filter';
import { FilesController } from './files.controller';
import { FilesService } from './files.service';
import { StorageService } from './storage.service';
import { GatePassEvents } from './gate-pass-events';
import { EphemeralStore } from './security/ephemeral-store';
import { RateLimitService } from './security/rate-limit.service';
import { CaptchaService } from './security/captcha.service';
import { FeaturesController } from './features.controller';
import { PermissionsService } from './permissions.service';
import { OrganizationController } from './organization.controller';
import { OrganizationService } from './organization.service';
import { PushController } from './push.controller';
import { PushService } from './push.service';
import { resolveSigningKey } from './signing-key';

@Module({
  imports: [
    ConfigModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: async (config: ConfigService) => {
        const secret = config.get<string>('JWT_ACCESS_SECRET') || config.get<string>('JWT_SECRET');
        if (!secret && config.get<string>('NODE_ENV') === 'production') {
          throw new Error('JWT_ACCESS_SECRET is required in production');
        }
        return { secret: await resolveSigningKey(secret), signOptions: { expiresIn: config.get<string>('JWT_ACCESS_TTL', '15m') } };
      },
    }),
  ],
  controllers: [PushController, AuthController, HealthController, FeaturesController, OrganizationController, ManagementController, PaymentCallbackController, WalletPaymentCallbackController, FilesController],
  providers: [
    PrismaService,
    AuditService,
    AuthService,
    SmsSettingsService,
    PlatformSettingsService,
    SmsGateway,
    ManagementService,
    StorageService,
    FilesService,
    GatePassEvents,
    EphemeralStore,
    RateLimitService,
    CaptchaService,
    JwtAuthGuard,
    RolesGuard,
    PermissionsService,
    OrganizationService,
    PushService,
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
  ],
  exports: [PrismaService, AuditService, JwtAuthGuard, RolesGuard, PermissionsService, StorageService, FilesService, GatePassEvents, ManagementService, JwtModule, SmsGateway, RateLimitService, PlatformSettingsService],
})
export class CoreModule {}
