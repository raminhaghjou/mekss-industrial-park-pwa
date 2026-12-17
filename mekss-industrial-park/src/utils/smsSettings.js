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

/**
 * Same rule as the server: an edited wording must use every variable {0}..{n-1} of its template and
 * no other. Returns the problem in Persian, or null when the text can be saved.
 */
export const templateTextProblem = (template, text) => {
  const clean = String(text ?? '').trim();
  if (!clean) return 'متن پیامک نمی‌تواند خالی باشد';
  if (clean.length > 500) return 'متن پیامک حداکثر ۵۰۰ نویسه است';
  const expected = template.variables.length;
  const used = new Set([...clean.matchAll(/\{(\d+)\}/g)].map((match) => Number(match[1])));
  for (const index of used) if (index >= expected) return `متغیر {${index}} در این پیامک وجود ندارد`;
  for (let index = 0; index < expected; index += 1) {
    if (!used.has(index)) return `متغیر {${index}} (${template.variables[index]}) در متن نیامده است`;
  }
  return null;
};

/** Wording per template for PUT /sms/settings: the built-in text (or an empty field) is sent as null. */
export const buildTemplateTextsPayload = (templates = [], texts = {}) =>
  Object.fromEntries(templates.map((template) => {
    const text = String(texts[template.key] ?? '').trim();
    return [template.key, text && text !== (template.defaultText ?? template.text) ? text : null];
  }));
