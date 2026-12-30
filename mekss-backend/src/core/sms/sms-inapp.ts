import { NotificationType } from '@prisma/client';
import { renderSmsTemplate, SMS_TEMPLATES, SmsTemplateKey } from './sms-templates';

export interface SmsInApp {
  /** The account it is for, when the caller already knows it (the number may be shared). */
  userId?: string | null;
  /** Accounts that already got their own, fuller notification about this event. */
  skip?: Array<string | null | undefined>;
  /** What the text message is too short (or not allowed) to say, e.g. the reason. */
  detail?: string | null;
}

/** These carry a code or a password: they stay on the phone and are never copied into the app. */
const SECRET: ReadonlySet<SmsTemplateKey> = new Set(['OTP', 'PASSWORD_RESET_TEMP', 'ASSEMBLY_PROXY_CONFIRM']);

const typeOf = (key: SmsTemplateKey): NotificationType => {
  if (key.startsWith('EMERGENCY')) return 'EMERGENCY';
  if (/REJECTED|SUSPENDED|CANCELLED|BLOCKED|TRANSFERRED/.test(key) && key !== 'FACTORY_UNSUSPENDED') return 'WARNING';
  return /APPROVED|VERIFIED|TOP_UP|UNSUSPENDED/.test(key) ? 'SUCCESS' : 'INFO';
};

/** The in-app copy of a text message; null for the ones that must not be copied. */
export const smsNotification = (key: SmsTemplateKey, args: ReadonlyArray<string | number | null | undefined>, detail?: string | null) => {
  if (SECRET.has(key)) return null;
  // Inside the app there is nothing to "go to the system" for: the reason follows right here.
  const text = renderSmsTemplate(key, args).replace(/ ?برای مشاهده دلیل به سامانه مراجعه کنید\./, '');
  return {
    title: SMS_TEMPLATES[key].title.replace(/\s*\([^)]*\)\s*$/, ''),
    body: detail ? `${text}\n${detail}` : text,
    type: typeOf(key),
  };
};
