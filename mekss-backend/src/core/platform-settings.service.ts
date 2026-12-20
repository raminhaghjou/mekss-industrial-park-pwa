import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { AssemblyRulesProfile, parseRulesProfile, STATUTORY_DEFAULT_RULES } from '../assembly/domain/rules-profile';
import { ASSEMBLY_AD_SLOTS, AssemblyAdSlot } from './ad-placements';
import { AuditService } from './audit.service';
import { envFlag } from './features';
import { PrismaService } from './prisma.service';

/**
 * Settings the super admin manages in the panel (Settings center) instead of `.env`: payment
 * gateways, the general-assemblies module and the site's public details. Each section is one
 * AppSetting row; any value never saved in the panel falls back to the environment, so an
 * `.env`-only deployment behaves exactly as before. Server secrets (database, JWT, encryption keys)
 * stay in `.env` on purpose: they are needed before the database can be read.
 */
export const PLATFORM_SETTING_KEYS = {
  payment: 'payment_settings',
  assemblies: 'assembly_settings',
  general: 'general_settings',
  ads: 'ad_slot_settings',
} as const;
type Section = keyof typeof PLATFORM_SETTING_KEYS;

const CACHE_MS = 15_000;
const ZARINPAL_MERCHANT = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

export type PaymentGateway = 'zarinpal' | 'mock';

interface StoredPayment {
  zarinpal?: { enabled?: boolean; merchantId?: string | null; sandbox?: boolean };
  mock?: { enabled?: boolean };
}

export interface EffectivePayment {
  /** Gateway used for new payments; null = online payment is switched off. */
  gateway: PaymentGateway | null;
  zarinpal: { enabled: boolean; merchantId: string; sandbox: boolean; baseUrl: string };
  mock: { enabled: boolean; /** Mock payments credit without real money: production needs PAYMENT_ALLOW_MOCK. */ allowed: boolean };
  invoiceCallbackUrl: string;
  walletCallbackUrl: string;
  sources: Record<'zarinpalEnabled' | 'merchantId' | 'sandbox' | 'mockEnabled', 'database' | 'env'>;
}

interface StoredAssemblies {
  enabled?: boolean;
  portalTtlHours?: number;
  otpTtlMinutes?: number;
  otpMaxAttempts?: number;
  defaultRules?: unknown;
}

export interface EffectiveAssemblies {
  enabled: boolean;
  enabledSource: 'database' | 'env';
  portalTtlHours: number;
  otpTtlMinutes: number;
  otpMaxAttempts: number;
  /** Rules a new company profile starts from (each park then edits and confirms its own). */
  defaultRules: AssemblyRulesProfile;
}

export interface SiteContact {
  phone: string;
  mobile: string;
  email: string;
  address: string;
  instagram: string;
  telegram: string;
}

interface StoredGeneral {
  siteUrl?: string | null;
  contact?: Partial<SiteContact>;
}

export interface EffectiveGeneral {
  siteUrl: string;
  siteUrlSource: 'database' | 'env';
  contact: SiteContact;
}

export interface PaymentSettingsUpdate {
  zarinpalEnabled?: boolean;
  zarinpalMerchantId?: string | null;
  zarinpalSandbox?: boolean;
  mockEnabled?: boolean;
}

export interface AssemblySettingsUpdate {
  enabled?: boolean;
  portalTtlHours?: number;
  otpTtlMinutes?: number;
  otpMaxAttempts?: number;
  /** null restores the statutory defaults. */
  defaultRules?: unknown;
}

interface StoredAds {
  enabled?: boolean;
  rotationSeconds?: number;
  slots?: Partial<Record<AssemblyAdSlot, boolean>>;
}

export interface EffectiveAds {
  enabled: boolean;
  rotationSeconds: number;
  slots: Record<AssemblyAdSlot, boolean>;
}

export interface AdSettingsUpdate {
  enabled?: boolean;
  rotationSeconds?: number;
  slots?: Partial<Record<AssemblyAdSlot, boolean>>;
}

export interface GeneralSettingsUpdate {
  siteUrl?: string | null;
  contact?: Partial<Record<keyof SiteContact, string | null>>;
}

const CONTACT_KEYS: (keyof SiteContact)[] = ['phone', 'mobile', 'email', 'address', 'instagram', 'telegram'];
const DEFAULT_CONTACT: SiteContact = {
  phone: '',
  mobile: '',
  email: 'support@karum.ir',
  address: '',
  instagram: '',
  telegram: '',
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const bool = (value: unknown): boolean | undefined => (typeof value === 'boolean' ? value : undefined);
const intIn = (value: unknown, min: number, max: number): number | undefined =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max ? (value as number) : undefined;

@Injectable()
export class PlatformSettingsService {
  private readonly logger = new Logger(PlatformSettingsService.name);
  private readonly cache = new Map<Section, { at: number; value: unknown }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly audit?: AuditService,
  ) {}

  // ── payment gateways ───────────────────────────────────────────────────────

  async payment(): Promise<EffectivePayment> {
    const [stored, general] = await Promise.all([this.stored<StoredPayment>('payment'), this.general()]);
    const env = (key: string) => (this.config.get<string>(key) || '').trim();
    const envProvider = env('PAYMENT_PROVIDER').toLowerCase() === 'zarinpal' ? 'zarinpal' : 'mock';
    const zarinpalEnabled = bool(stored.zarinpal?.enabled) ?? envProvider === 'zarinpal';
    const storedMerchant = typeof stored.zarinpal?.merchantId === 'string' ? stored.zarinpal.merchantId.trim() : '';
    const merchantId = storedMerchant || env('ZARINPAL_MERCHANT_ID');
    const storedSandbox = bool(stored.zarinpal?.sandbox);
    const sandbox = storedSandbox ?? (env('ZARINPAL_SANDBOX') || 'true') === 'true';
    const mockEnabled = bool(stored.mock?.enabled) ?? envProvider === 'mock';
    const mockAllowed = env('NODE_ENV') !== 'production' || env('PAYMENT_ALLOW_MOCK') === 'true';

    const gateway: PaymentGateway | null = zarinpalEnabled && merchantId ? 'zarinpal' : mockEnabled && mockAllowed ? 'mock' : null;
    const site = general.siteUrlSource === 'database' ? general.siteUrl : '';
    const invoiceCallbackUrl = site
      ? `${site}/api/v1/invoices/payment/callback`
      : env('ZARINPAL_CALLBACK_URL') || `${general.siteUrl}/api/v1/invoices/payment/callback`;
    const walletCallbackUrl = site
      ? `${site}/api/v1/wallet/payment/callback`
      : env('ZARINPAL_WALLET_CALLBACK_URL') || `${this.origin(env('ZARINPAL_CALLBACK_URL')) || general.siteUrl}/api/v1/wallet/payment/callback`;
    return {
      gateway,
      zarinpal: {
        enabled: zarinpalEnabled,
        merchantId,
        sandbox,
        baseUrl: sandbox ? 'https://sandbox.zarinpal.com' : 'https://payment.zarinpal.com',
      },
      mock: { enabled: mockEnabled, allowed: mockAllowed },
      invoiceCallbackUrl,
      walletCallbackUrl,
      sources: {
        zarinpalEnabled: bool(stored.zarinpal?.enabled) === undefined ? 'env' : 'database',
        merchantId: storedMerchant ? 'database' : 'env',
        sandbox: storedSandbox === undefined ? 'env' : 'database',
        mockEnabled: bool(stored.mock?.enabled) === undefined ? 'env' : 'database',
      },
    };
  }

  async updatePayment(actorId: string, input: PaymentSettingsUpdate) {
    const current = await this.stored<StoredPayment>('payment');
    const merchant = input.zarinpalMerchantId === undefined ? current.zarinpal?.merchantId ?? null : (input.zarinpalMerchantId?.trim() || null);
    if (merchant && !ZARINPAL_MERCHANT.test(merchant)) throw new BadRequestException('مرچنت کد زرین‌پال باید ۳۶ نویسه به شکل xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx باشد');
    const next: StoredPayment = {
      zarinpal: {
        enabled: input.zarinpalEnabled ?? current.zarinpal?.enabled,
        merchantId: merchant,
        sandbox: input.zarinpalSandbox ?? current.zarinpal?.sandbox,
      },
      mock: { enabled: input.mockEnabled ?? current.mock?.enabled },
    };
    const effectiveBefore = await this.payment();
    if (next.zarinpal?.enabled && !(merchant || effectiveBefore.zarinpal.merchantId)) {
      throw new BadRequestException('برای فعال‌سازی زرین‌پال ابتدا مرچنت کد را وارد کنید');
    }
    await this.save('payment', actorId, next, 'PAYMENT_SETTINGS_UPDATED');
    return this.paymentView();
  }

  async paymentView() {
    const p = await this.payment();
    return {
      activeGateway: p.gateway,
      zarinpal: { enabled: p.zarinpal.enabled, merchantId: p.zarinpal.merchantId, sandbox: p.zarinpal.sandbox, configured: Boolean(p.zarinpal.merchantId) },
      mock: p.mock,
      callbacks: { invoice: p.invoiceCallbackUrl, wallet: p.walletCallbackUrl },
      sources: p.sources,
      production: (this.config.get<string>('NODE_ENV') || '') === 'production',
    };
  }

  // ── general assemblies ─────────────────────────────────────────────────────

  async assemblies(): Promise<EffectiveAssemblies> {
    const stored = await this.stored<StoredAssemblies>('assemblies');
    const envHours = Number(this.config.get<string>('ASSEMBLY_PORTAL_TTL_HOURS', '12'));
    const parsedRules = stored.defaultRules === undefined ? null : parseRulesProfile(stored.defaultRules);
    return {
      enabled: bool(stored.enabled) ?? envFlag(this.config.get<string>('ASSEMBLIES_ENABLED')),
      enabledSource: bool(stored.enabled) === undefined ? 'env' : 'database',
      portalTtlHours: intIn(stored.portalTtlHours, 1, 72) ?? (Number.isFinite(envHours) && envHours > 0 ? envHours : 12),
      otpTtlMinutes: intIn(stored.otpTtlMinutes, 1, 30) ?? 5,
      otpMaxAttempts: intIn(stored.otpMaxAttempts, 1, 10) ?? 5,
      defaultRules: parsedRules?.ok ? parsedRules.rules : STATUTORY_DEFAULT_RULES,
    };
  }

  async updateAssemblies(actorId: string, input: AssemblySettingsUpdate) {
    const current = await this.stored<StoredAssemblies>('assemblies');
    let defaultRules = current.defaultRules;
    if (input.defaultRules === null) defaultRules = undefined;
    else if (input.defaultRules !== undefined) {
      const parsed = parseRulesProfile(input.defaultRules);
      if (!parsed.ok) throw new BadRequestException(parsed.errors);
      defaultRules = parsed.rules;
    }
    const next: StoredAssemblies = {
      enabled: input.enabled ?? current.enabled,
      portalTtlHours: input.portalTtlHours ?? current.portalTtlHours,
      otpTtlMinutes: input.otpTtlMinutes ?? current.otpTtlMinutes,
      otpMaxAttempts: input.otpMaxAttempts ?? current.otpMaxAttempts,
      ...(defaultRules === undefined ? {} : { defaultRules }),
    };
    await this.save('assemblies', actorId, next, 'ASSEMBLY_SETTINGS_UPDATED');
    return this.assembliesView();
  }

  async assembliesView() {
    const a = await this.assemblies();
    return { ...a, statutoryDefaults: STATUTORY_DEFAULT_RULES };
  }

  // ── site details ───────────────────────────────────────────────────────────

  async general(): Promise<EffectiveGeneral> {
    const stored = await this.stored<StoredGeneral>('general');
    const storedUrl = typeof stored.siteUrl === 'string' ? stored.siteUrl.trim().replace(/\/+$/, '') : '';
    const envUrl = (this.config.get<string>('FRONTEND_URL') || 'http://localhost:5173').trim().replace(/\/+$/, '');
    const contact = { ...DEFAULT_CONTACT };
    for (const key of CONTACT_KEYS) {
      const value = stored.contact?.[key];
      if (typeof value === 'string' && value.trim()) contact[key] = value.trim();
    }
    return { siteUrl: storedUrl || envUrl, siteUrlSource: storedUrl ? 'database' : 'env', contact };
  }

  async updateGeneral(actorId: string, input: GeneralSettingsUpdate) {
    const current = await this.stored<StoredGeneral>('general');
    let siteUrl = current.siteUrl ?? null;
    if (input.siteUrl !== undefined) {
      siteUrl = input.siteUrl?.trim().replace(/\/+$/, '') || null;
      if (siteUrl) {
        let parsed: URL;
        try {
          parsed = new URL(siteUrl);
        } catch {
          throw new BadRequestException('آدرس سایت معتبر نیست');
        }
        if (!['http:', 'https:'].includes(parsed.protocol) || parsed.pathname.replace(/\/+$/, '') || parsed.search) {
          throw new BadRequestException('آدرس سایت باید فقط دامنه باشد، مانند https://karum.ir');
        }
        siteUrl = parsed.origin;
      }
    }
    const contact: Partial<SiteContact> = { ...(current.contact || {}) };
    for (const key of CONTACT_KEYS) {
      if (!input.contact || !Object.prototype.hasOwnProperty.call(input.contact, key)) continue;
      const value = input.contact[key]?.trim();
      if (value) contact[key] = value;
      else delete contact[key];
    }
    await this.save('general', actorId, { siteUrl, contact } satisfies StoredGeneral, 'GENERAL_SETTINGS_UPDATED');
    return this.general();
  }

  // ── advertising slots (voting section) ─────────────────────────────────────

  async ads(): Promise<EffectiveAds> {
    const stored = await this.stored<StoredAds>('ads');
    const slots = {} as Record<AssemblyAdSlot, boolean>;
    for (const slot of ASSEMBLY_AD_SLOTS) slots[slot] = bool(stored.slots?.[slot]) ?? true;
    return {
      enabled: bool(stored.enabled) ?? true,
      rotationSeconds: intIn(stored.rotationSeconds, 3, 60) ?? 7,
      slots,
    };
  }

  async updateAds(actorId: string, input: AdSettingsUpdate) {
    const current = await this.stored<StoredAds>('ads');
    const slots: Partial<Record<AssemblyAdSlot, boolean>> = { ...(current.slots || {}) };
    for (const slot of ASSEMBLY_AD_SLOTS) {
      const value = input.slots?.[slot];
      if (typeof value === 'boolean') slots[slot] = value;
    }
    const next: StoredAds = {
      enabled: input.enabled ?? current.enabled,
      rotationSeconds: input.rotationSeconds ?? current.rotationSeconds,
      slots,
    };
    await this.save('ads', actorId, next, 'AD_SETTINGS_UPDATED');
    return this.ads();
  }

  // ── storage ────────────────────────────────────────────────────────────────

  private async stored<T extends object>(section: Section): Promise<T> {
    const hit = this.cache.get(section);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.value as T;
    let value: T = {} as T;
    try {
      const row = await this.prisma.appSetting.findUnique({ where: { key: PLATFORM_SETTING_KEYS[section] } });
      if (isRecord(row?.value)) value = row!.value as unknown as T;
    } catch (error) {
      this.logger.warn(`Settings "${section}" unavailable, using environment: ${error instanceof Error ? error.message : error}`);
      return value;
    }
    this.cache.set(section, { at: Date.now(), value });
    return value;
  }

  private async save(section: Section, actorId: string, next: object, action: string) {
    const key = PLATFORM_SETTING_KEYS[section];
    const value = JSON.parse(JSON.stringify(next)) as Prisma.InputJsonValue;
    await this.prisma.appSetting.upsert({
      where: { key },
      create: { key, value, updatedById: actorId },
      update: { value, updatedById: actorId },
    });
    this.cache.delete(section);
    await this.audit?.record({ userId: actorId, action, entity: 'AppSetting', entityId: key, changes: value });
  }

  private origin(url: string): string {
    if (!url) return '';
    try {
      return new URL(url).origin;
    } catch {
      return '';
    }
  }
}
