import { isAllowedPushEndpoint } from './push.service';
import { smsNotification } from './sms/sms-inapp';
import { SMS_TEMPLATE_KEYS, SMS_TEMPLATES } from './sms/sms-templates';

describe('web push endpoints', () => {
  it('accepts only the browser vendors over https', () => {
    expect(isAllowedPushEndpoint('https://fcm.googleapis.com/fcm/send/abc')).toBe(true);
    expect(isAllowedPushEndpoint('https://web.push.apple.com/abc')).toBe(true);
    expect(isAllowedPushEndpoint('http://fcm.googleapis.com/x')).toBe(false);
    expect(isAllowedPushEndpoint('https://127.0.0.1/x')).toBe(false);
    expect(isAllowedPushEndpoint('https://fcm.googleapis.com.evil.test/x')).toBe(false);
    expect(isAllowedPushEndpoint('https://fcm.googleapis.com:8443/x')).toBe(false);
  });
});

describe('in-app copy of text messages', () => {
  it('exists for every message except the ones carrying a secret', () => {
    const without = SMS_TEMPLATE_KEYS.filter((key) => !smsNotification(key, SMS_TEMPLATES[key].sample));
    expect(without).toEqual(['OTP', 'PASSWORD_RESET_TEMP', 'ASSEMBLY_PROXY_CONFIRM']);
  });

  it('puts the reason where the text message points to the system', () => {
    const copy = smsNotification('GATE_PASS_REJECTED', ['فولاد', 'رضا', '12'], 'دلیل: مغایرت');
    expect(copy?.body).not.toContain('مراجعه کنید');
    expect(copy?.body).toContain('دلیل: مغایرت');
    expect(copy).toMatchObject({ title: 'رد برگ خروج', type: 'WARNING' });
  });
});
