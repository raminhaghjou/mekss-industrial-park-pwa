import { ConfigService } from '@nestjs/config';

/** Accepts the usual spellings of an on/off environment switch; anything else is off. */
export const envFlag = (value: string | boolean | undefined | null): boolean =>
  typeof value === 'boolean' ? value : /^(1|true|yes|on)$/i.test(String(value ?? '').trim());

/**
 * Optional product modules: the `.env` switch is the default, the super admin can override it in
 * the panel (see PlatformSettingsService); a disabled module's routes answer 404.
 */
export const FEATURE_FLAGS = {
  /** General assemblies of the service company (سامانه مجامع). */
  assemblies: 'ASSEMBLIES_ENABLED',
} as const;

export const featureEnabled = (config: Pick<ConfigService, 'get'>, feature: keyof typeof FEATURE_FLAGS): boolean =>
  envFlag(config.get<string>(FEATURE_FLAGS[feature]));
