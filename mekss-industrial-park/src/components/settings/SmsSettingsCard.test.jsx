import React from 'react';
import { act } from 'react-dom/test-utils';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getSettings: vi.fn(),
  updateSettings: vi.fn(),
  sendTest: vi.fn(),
  getCredit: vi.fn(),
  notify: vi.fn(),
}));

vi.mock('../../services/api/sms.api', () => ({ smsApi: mocks }));
vi.mock('../../providers/NotificationProvider', () => ({
  useNotification: () => ({ showNotification: mocks.notify }),
}));

import { SmsSettingsCard } from './SmsSettingsCard';
import { buildSmsSettingsPayload, buildTemplateTextsPayload, templateTextProblem } from '../../utils/smsSettings';

const settings = {
  provider: 'melipayamak',
  providerSource: 'database',
  configured: true,
  melipayamak: {
    username: 'meli-user', sender: '50001234', otpBodyId: '1234', hasPassword: true, passwordSource: 'database', passwordUnreadable: false,
    patterns: { FACTORY_APPROVED: '7788', WALLET_TOP_UP: '5500' },
    patternSources: { FACTORY_APPROVED: 'database', WALLET_TOP_UP: 'env' },
  },
  templates: [
    { key: 'OTP', group: 'حساب کاربری', title: 'کد تایید', text: 'کد تایید سامانه کاروم: {0}', variables: ['کد ۶ رقمی'], sample: ['123456'] },
    { key: 'FACTORY_APPROVED', group: 'واحدهای صنعتی', title: 'تایید واحد', text: 'کاروم: درخواست واحد صنعتی «{0}» تایید شد.', variables: ['نام واحد'], sample: ['نمونه'] },
    { key: 'WALLET_TOP_UP', group: 'مالی', title: 'شارژ کیف پول', text: 'کاروم: کیف پول واحد «{0}» شارژ شد.', variables: ['نام واحد'], sample: ['نمونه'] },
  ],
  kavenegar: { configured: false },
  encryptionKeySource: 'SETTINGS_ENCRYPTION_KEY',
};

const flush = async (ms = 0) => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
};
const waitFor = async (assertion) => {
  let failure;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      assertion();
      return;
    } catch (error) {
      failure = error;
      await flush(10);
    }
  }
  throw failure;
};

describe('buildSmsSettingsPayload', () => {
  it('omits an empty API key so the stored one is kept, and normalises Persian digits', () => {
    expect(buildSmsSettingsPayload({ provider: 'melipayamak', username: ' u ', password: '  ', sender: '۵۰۰۰۱', otpBodyId: '۱۲' })).toEqual({
      provider: 'melipayamak',
      melipayamakUsername: 'u',
      melipayamakSender: '50001',
      melipayamakOtpBodyId: '12',
    });
    expect(buildSmsSettingsPayload({ provider: 'melipayamak', username: '', password: 'key', sender: '', otpBodyId: '' }).melipayamakPassword).toBe('key');
  });

  it('sends every pattern code, ASCII digits, an empty field as null', () => {
    const payload = buildSmsSettingsPayload({ provider: 'melipayamak', username: '', password: '', sender: '', otpBodyId: '', patterns: { FACTORY_APPROVED: ' ۷۷۸۸ ', WALLET_TOP_UP: '' } });
    expect(payload.melipayamakPatterns).toEqual({ FACTORY_APPROVED: '7788', WALLET_TOP_UP: null });
  });
});

describe('template wording helpers', () => {
  const template = settings.templates[1];
  it('requires every variable and no unknown one', () => {
    expect(templateTextProblem(template, 'واحد «{0}» تایید شد')).toBeNull();
    expect(templateTextProblem(template, 'واحد تایید شد')).toContain('{0}');
    expect(templateTextProblem(template, '{0} {1}')).toContain('{1}');
    expect(templateTextProblem(template, '  ')).not.toBeNull();
  });
  it('sends only wording that differs from the built-in text', () => {
    expect(buildTemplateTextsPayload(settings.templates, { OTP: settings.templates[0].text, FACTORY_APPROVED: ' واحد {0} فعال شد ', WALLET_TOP_UP: '' }))
      .toEqual({ OTP: null, FACTORY_APPROVED: 'واحد {0} فعال شد', WALLET_TOP_UP: null });
  });
});

describe('SmsSettingsCard', () => {
  let container;
  let root;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSettings.mockResolvedValue({ data: settings });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('shows the stored configuration without ever rendering the API key', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await act(async () => {
      root.render(
        <QueryClientProvider client={client}>
          <SmsSettingsCard />
        </QueryClientProvider>,
      );
    });
    await waitFor(() => expect(container.querySelector('[data-testid="sms-setting-state"]')?.textContent).toContain('آماده ارسال'));
    const values = [...container.querySelectorAll('input')].map((input) => input.value);
    expect(values).toEqual(expect.arrayContaining(['meli-user', '50001234', '1234']));
    expect(container.querySelector('input[type="password"]').value).toBe('');
    expect(container.textContent).toContain('کلید ثبت شده است');
    expect(container.querySelector('[role="radio"][aria-checked="true"]').textContent).toBe('ملی پیامک');
  });

  it('lists every template with its text, keeps .env codes as placeholders, and test-sends one pattern', async () => {
    mocks.updateSettings.mockResolvedValue({ data: settings });
    mocks.sendTest.mockResolvedValue({ data: { ok: true, message: 'ارسال شد' } });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await act(async () => {
      root.render(
        <QueryClientProvider client={client}>
          <SmsSettingsCard />
        </QueryClientProvider>,
      );
    });
    await waitFor(() => expect(container.querySelector('[data-testid="sms-pattern-FACTORY_APPROVED"]')).not.toBeNull());
    expect(container.textContent).toContain('کاروم: درخواست واحد صنعتی «{0}» تایید شد.');
    expect(container.textContent).toContain('۳ از ۳ ثبت شده');
    const row = (key) => container.querySelector(`[data-testid="sms-pattern-${key}"]`);
    expect(row('FACTORY_APPROVED').querySelector('input').value).toBe('7788');
    expect(row('WALLET_TOP_UP').querySelector('input').value).toBe('');
    expect(row('WALLET_TOP_UP').querySelector('input').placeholder).toContain('5500');

    const type = async (input, value) => {
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
    };
    await type(container.querySelector('input[placeholder="09xxxxxxxxx"]'), '09121234567');
    const testButton = [...row('FACTORY_APPROVED').querySelectorAll('button')].find((button) => button.textContent === 'ارسال آزمایشی');
    await act(async () => testButton.click());
    await waitFor(() => expect(mocks.sendTest).toHaveBeenCalledWith('09121234567', 'template', 'FACTORY_APPROVED'));

    await type(row('FACTORY_APPROVED').querySelector('input'), '');
    await act(async () => container.querySelector('button[type="submit"]').click());
    await waitFor(() => expect(mocks.updateSettings).toHaveBeenCalled());
    expect(mocks.updateSettings.mock.calls[0][0].melipayamakPatterns).toEqual({ FACTORY_APPROVED: null, WALLET_TOP_UP: null });
  });
});
