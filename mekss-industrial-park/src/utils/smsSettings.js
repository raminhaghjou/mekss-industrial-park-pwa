import { toAsciiDigits } from './digits';

export const isMobileNumber = (value) => /^0?9\d{9}$/.test(toAsciiDigits(value).trim());

/** Pattern codes typed in the panel: Persian digits become ASCII, an empty field clears the stored code (null). */
export const buildPatternPayload = (patterns = {}) =>
  Object.fromEntries(Object.entries(patterns).map(([key, value]) => [key, toAsciiDigits(value ?? '').trim() || null]));

/**
 * Builds the PUT /sms/settings body: an empty API key field is omitted so the stored key is kept;
 * every listed pattern is sent, so clearing a field removes the panel's code (the .env one then applies).
 */
export const buildSmsSettingsPayload = (form) => {
  const payload = {
    provider: form.provider,
    melipayamakUsername: form.username.trim(),
    melipayamakSender: toAsciiDigits(form.sender).trim(),
    melipayamakOtpBodyId: toAsciiDigits(form.otpBodyId).trim(),
  };
  if (form.password.trim()) payload.melipayamakPassword = form.password.trim();
  if (form.patterns) payload.melipayamakPatterns = buildPatternPayload(form.patterns);
  return payload;
};
