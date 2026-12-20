import { act } from 'react-dom/test-utils';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  settings: {
    getPayment: vi.fn(),
    updatePayment: vi.fn(),
    getAssemblies: vi.fn(),
    updateAssemblies: vi.fn(),
    getGeneral: vi.fn(),
    updateGeneral: vi.fn(),
    getGatePassWallet: vi.fn(),
    updateGatePassWallet: vi.fn(),
  },
  sms: { getSettings: vi.fn(), updateSettings: vi.fn(), sendTest: vi.fn(), getCredit: vi.fn() },
  notify: vi.fn(),
}));

vi.mock('../../services/api/settings.api', () => ({ settingsApi: mocks.settings }));
vi.mock('../../services/api/sms.api', () => ({ smsApi: mocks.sms }));
vi.mock('../../providers/NotificationProvider', () => ({ useNotification: () => ({ showNotification: mocks.notify }) }));

import { SystemSettingsPage } from './SystemSettingsPage';

const RULES = {
  version: 1,
  quorum: { ordinaryFirst: { num: 1, den: 2, strict: true }, ordinarySecondMinShares: 1, extraordinaryFirst: { num: 1, den: 2, strict: true }, extraordinarySecond: { num: 1, den: 3, strict: true } },
  secondCallGapDays: { min: 10, max: 40 },
  approval: { ordinary: { num: 1, den: 2, strict: true }, extraordinary: { num: 2, den: 3, strict: false }, denominator: 'PRESENT_VOTES' },
  election: { directorsCumulative: true, inspectorsCumulative: false },
  proxies: { maxPerPerson: 2 },
  recess: { maxDays: 14 },
};
const MERCHANT = '1a2b3c4d-1111-2222-3333-444455556666';

const flush = async (ms = 0) => act(async () => { await new Promise((resolve) => setTimeout(resolve, ms)); });
const waitFor = async (assertion) => {
  let failure;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try { assertion(); return; } catch (error) { failure = error; await flush(10); }
  }
  throw failure;
};
const type = async (input, value) => act(async () => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
});
const button = (container, text) => [...container.querySelectorAll('button')].find((b) => b.textContent.includes(text));

describe('SystemSettingsPage', () => {
  let container;
  let root;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.sms.getSettings.mockResolvedValue({ data: { provider: 'melipayamak', configured: false, melipayamak: { patterns: {}, patternSources: {} }, templates: [], kavenegar: {} } });
    mocks.settings.getPayment.mockResolvedValue({ data: {
      activeGateway: 'mock',
      zarinpal: { enabled: false, merchantId: '', sandbox: true, configured: false },
      mock: { enabled: true, allowed: true },
      callbacks: { invoice: 'https://karum.ir/api/v1/invoices/payment/callback', wallet: 'https://karum.ir/api/v1/wallet/payment/callback' },
      sources: { merchantId: 'env', zarinpalEnabled: 'env', sandbox: 'env', mockEnabled: 'env' },
    } });
    mocks.settings.updatePayment.mockImplementation(async (payload) => ({ data: { activeGateway: 'zarinpal', zarinpal: { enabled: true, merchantId: payload.zarinpalMerchantId, sandbox: true }, mock: { enabled: false, allowed: true }, callbacks: {}, sources: { merchantId: 'database' } } }));
    mocks.settings.getAssemblies.mockResolvedValue({ data: { enabled: false, enabledSource: 'env', portalTtlHours: 12, otpTtlMinutes: 5, otpMaxAttempts: 5, defaultRules: RULES, statutoryDefaults: RULES } });
    mocks.settings.updateAssemblies.mockImplementation(async (payload) => ({ data: { ...payload, defaultRules: RULES, statutoryDefaults: RULES } }));
    mocks.settings.getGeneral.mockResolvedValue({ data: { siteUrl: 'http://localhost:5173', siteUrlSource: 'env', contact: { email: 'support@karum.ir' } } });
    mocks.settings.getGatePassWallet.mockResolvedValue({ data: { requireWalletBalance: false, fee: 0 } });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  const render = async (url) => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await act(async () => {
      root.render(
        <QueryClientProvider client={client}>
          <MemoryRouter initialEntries={[url]}><SystemSettingsPage /></MemoryRouter>
        </QueryClientProvider>,
      );
    });
  };

  it('shows one tab per area and opens the one named in the address', async () => {
    await render('/superadmin/settings?tab=general');
    const tabs = [...container.querySelectorAll('[role="tab"]')].map((tab) => tab.textContent);
    expect(tabs).toEqual(['پیامک', 'درگاه پرداخت', 'مجامع', 'تبلیغات', 'عمومی']);
    await waitFor(() => expect(container.querySelector('[data-testid="general-settings"] input')).not.toBeNull());
    expect(container.textContent).toContain('تنظیماتی که فقط روی سرور انجام می‌شوند');

    await act(async () => button(container, 'درگاه پرداخت').click());
    await waitFor(() => expect(container.textContent).toContain('فعال: پرداخت آزمایشی'));
  });

  it('turns ZarinPal on with a merchant code and checks its format first', async () => {
    await render('/superadmin/settings?tab=payment');
    await waitFor(() => expect(container.querySelector('input[aria-label="مرچنت کد زرین‌پال"]')).not.toBeNull());
    const zarinpal = container.querySelector('[role="switch"][aria-label="فعال‌سازی زرین‌پال"]');
    expect(zarinpal.disabled).toBe(true);

    await type(container.querySelector('input[aria-label="مرچنت کد زرین‌پال"]'), 'bad-code');
    expect(container.textContent).toContain('۳۶ نویسه');
    expect(container.querySelector('button[type="submit"]').disabled).toBe(true);

    await type(container.querySelector('input[aria-label="مرچنت کد زرین‌پال"]'), MERCHANT);
    await act(async () => container.querySelector('[role="switch"][aria-label="فعال‌سازی زرین‌پال"]').click());
    await act(async () => container.querySelector('[role="switch"][aria-label="پرداخت آزمایشی"]').click());
    await act(async () => container.querySelector('button[type="submit"]').click());
    await waitFor(() => expect(mocks.settings.updatePayment).toHaveBeenCalledWith({ zarinpalEnabled: true, zarinpalMerchantId: MERCHANT, zarinpalSandbox: true, mockEnabled: false }));
  });

  it('switches assemblies on and saves the limits, keeping the statutory rules as the default', async () => {
    await render('/superadmin/settings?tab=assemblies');
    await waitFor(() => expect(container.querySelector('[role="switch"][aria-label="فعال بودن سامانه مجامع"]')).not.toBeNull());
    await act(async () => container.querySelector('[role="switch"][aria-label="فعال بودن سامانه مجامع"]').click());
    await type(container.querySelector('input[aria-label="اعتبار ورود پیامکی به مجمع (ساعت)"]'), '۸');
    await act(async () => container.querySelector('button[type="submit"]').click());
    await waitFor(() => expect(mocks.settings.updateAssemblies).toHaveBeenCalledWith({ enabled: true, portalTtlHours: 8, otpTtlMinutes: 5, otpMaxAttempts: 5 }));

    await type(container.querySelector('input[aria-label="تعداد مجاز ورود کد اشتباه"]'), '50');
    expect(container.textContent).toContain('خارج از بازه مجاز');
  });
});
