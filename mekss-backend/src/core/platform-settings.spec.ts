import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AssembliesEnabledGuard } from '../assembly/assemblies-enabled.guard';
import { STATUTORY_DEFAULT_RULES } from '../assembly/domain/rules-profile';
import { PlatformSettingsService } from './platform-settings.service';
import { SMS_TEMPLATES, renderSmsTemplate, smsTemplateTextProblem } from './sms/sms-templates';

const MERCHANT = '1a2b3c4d-1111-2222-3333-444455556666';

/** In-memory AppSetting table. */
const settingsPrisma = () => {
  const rows = new Map<string, unknown>();
  return {
    rows,
    appSetting: {
      findUnique: jest.fn(async ({ where }: { where: { key: string } }) => (rows.has(where.key) ? { key: where.key, value: rows.get(where.key) } : null)),
      upsert: jest.fn(async ({ where, create }: { where: { key: string }; create: { value: unknown } }) => {
        rows.set(where.key, create.value);
        return { key: where.key, value: create.value };
      }),
    },
  };
};
const configOf = (values: Record<string, string>) => ({ get: (key: string, fallback?: string) => values[key] ?? fallback }) as any;
const serviceWith = (env: Record<string, string> = {}, prisma = settingsPrisma()) => ({
  prisma,
  service: new PlatformSettingsService(prisma as any, configOf(env), { record: jest.fn() } as any),
});

describe('PlatformSettingsService — payment gateways', () => {
  it('keeps the .env behaviour when nothing was saved in the panel', async () => {
    const { service } = serviceWith({ PAYMENT_PROVIDER: 'zarinpal', ZARINPAL_MERCHANT_ID: MERCHANT, ZARINPAL_SANDBOX: 'false', FRONTEND_URL: 'https://karum.ir/' });
    const payment = await service.payment();
    expect(payment.gateway).toBe('zarinpal');
    expect(payment.zarinpal).toEqual(expect.objectContaining({ merchantId: MERCHANT, sandbox: false, baseUrl: 'https://payment.zarinpal.com' }));
    expect(payment.invoiceCallbackUrl).toBe('https://karum.ir/api/v1/invoices/payment/callback');
    expect(payment.walletCallbackUrl).toBe('https://karum.ir/api/v1/wallet/payment/callback');
  });

  it('switches gateways from the panel and derives callbacks from the saved site address', async () => {
    const { service } = serviceWith({ PAYMENT_PROVIDER: 'mock', FRONTEND_URL: 'http://localhost:5173' });
    expect((await service.payment()).gateway).toBe('mock');

    await service.updateGeneral('admin', { siteUrl: 'https://karum.ir/' });
    await service.updatePayment('admin', { zarinpalEnabled: true, zarinpalMerchantId: MERCHANT, zarinpalSandbox: true });
    const payment = await service.payment();
    expect(payment.gateway).toBe('zarinpal');
    expect(payment.zarinpal.baseUrl).toBe('https://sandbox.zarinpal.com');
    expect(payment.invoiceCallbackUrl).toBe('https://karum.ir/api/v1/invoices/payment/callback');

    await service.updatePayment('admin', { zarinpalEnabled: false, mockEnabled: false });
    expect((await service.payment()).gateway).toBeNull();
  });

  it('refuses a malformed merchant code and enabling ZarinPal without one', async () => {
    const { service } = serviceWith();
    await expect(service.updatePayment('admin', { zarinpalMerchantId: 'not-a-merchant' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.updatePayment('admin', { zarinpalEnabled: true })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('never lets the panel turn on mock payments in production without PAYMENT_ALLOW_MOCK', async () => {
    const { service } = serviceWith({ NODE_ENV: 'production' });
    await service.updatePayment('admin', { mockEnabled: true });
    const payment = await service.payment();
    expect(payment.mock).toEqual({ enabled: true, allowed: false });
    expect(payment.gateway).toBeNull();
  });
});

describe('PlatformSettingsService — assemblies and site details', () => {
  it('defaults to ASSEMBLIES_ENABLED and lets the panel override it without a restart', async () => {
    const { service } = serviceWith({ ASSEMBLIES_ENABLED: 'false', ASSEMBLY_PORTAL_TTL_HOURS: '8' });
    expect(await service.assemblies()).toEqual(expect.objectContaining({ enabled: false, enabledSource: 'env', portalTtlHours: 8, otpTtlMinutes: 5, otpMaxAttempts: 5 }));
    const guard = new AssembliesEnabledGuard(service);
    await expect(guard.canActivate()).rejects.toBeInstanceOf(NotFoundException);

    await service.updateAssemblies('admin', { enabled: true, portalTtlHours: 4, otpTtlMinutes: 3, otpMaxAttempts: 4 });
    expect(await service.assemblies()).toEqual(expect.objectContaining({ enabled: true, enabledSource: 'database', portalTtlHours: 4, otpTtlMinutes: 3, otpMaxAttempts: 4 }));
    await expect(guard.canActivate()).resolves.toBe(true);
  });

  it('validates the default rules strictly and restores the statutory ones on null', async () => {
    const { service } = serviceWith();
    await expect(service.updateAssemblies('admin', { defaultRules: { version: 1 } })).rejects.toBeInstanceOf(BadRequestException);
    const stricter = { ...STATUTORY_DEFAULT_RULES, proxies: { maxPerPerson: 1 } };
    await service.updateAssemblies('admin', { defaultRules: stricter });
    expect((await service.assemblies()).defaultRules.proxies.maxPerPerson).toBe(1);
    await service.updateAssemblies('admin', { defaultRules: null });
    expect((await service.assemblies()).defaultRules).toEqual(STATUTORY_DEFAULT_RULES);
  });

  it('accepts only a bare site origin and merges contact details', async () => {
    const { service } = serviceWith({ FRONTEND_URL: 'http://localhost:5173' });
    await expect(service.updateGeneral('admin', { siteUrl: 'karum.ir' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.updateGeneral('admin', { siteUrl: 'https://karum.ir/panel' })).rejects.toBeInstanceOf(BadRequestException);
    await service.updateGeneral('admin', { siteUrl: 'https://karum.ir', contact: { phone: '071-1234', email: 'info@karum.ir' } });
    await service.updateGeneral('admin', { contact: { phone: null } });
    const general = await service.general();
    expect(general.siteUrl).toBe('https://karum.ir');
    expect(general.contact).toEqual(expect.objectContaining({ phone: '', email: 'info@karum.ir' }));
  });

  it('falls back to the environment when the settings table cannot be read', async () => {
    const prisma = { appSetting: { findUnique: jest.fn().mockRejectedValue(new Error('down')), upsert: jest.fn() } };
    const service = new PlatformSettingsService(prisma as any, configOf({ ASSEMBLIES_ENABLED: 'true' }));
    expect((await service.assemblies()).enabled).toBe(true);
  });
});

describe('SMS template wording edited in the panel', () => {
  it('must keep every variable of the template and add none', () => {
    expect(smsTemplateTextProblem('REGISTRATION_PENDING', 'کاروم: واحد {0} رد شد؛ علت: {1}')).toBeNull();
    expect(smsTemplateTextProblem('REGISTRATION_PENDING', 'کاروم: واحد {0} رد شد.')).toMatch(/\{1\}/);
    expect(smsTemplateTextProblem('REGISTRATION_PENDING', 'کاروم: {0} {1} {2}')).toMatch(/\{2\}/);
    expect(smsTemplateTextProblem('OTP', '   ')).not.toBeNull();
  });

  it('renders the edited wording in place of the built-in one', () => {
    expect(renderSmsTemplate('OTP', ['123456'], 'کد ورود شما به کاروم: {0}')).toBe('کد ورود شما به کاروم: 123456');
    expect(renderSmsTemplate('OTP', ['123456'])).toBe(SMS_TEMPLATES.OTP.text.replace('{0}', '123456'));
  });
});
