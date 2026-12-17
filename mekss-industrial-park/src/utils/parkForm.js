import { phoneListProblem } from './phoneList';

/** Mirrors the server DTO limits so the user sees why "save" is refused before a round-trip. */
export const validateParkForm = (form) => {
  const errors = {};
  const name = form.name.trim();
  const address = form.address.trim();
  if (name.length < 2) errors.name = 'نام شهرک را وارد کنید (حداقل ۲ حرف).';
  else if (name.length > 160) errors.name = 'نام شهرک حداکثر ۱۶۰ کاراکتر است.';
  if (!form.province) errors.province = 'استان را انتخاب کنید.';
  if (!form.city) errors.city = 'شهر را انتخاب کنید.';
  if (address.length < 2) errors.address = 'آدرس شهرک را وارد کنید.';
  else if (address.length > 240) errors.address = 'آدرس حداکثر ۲۴۰ کاراکتر است.';
  const phoneProblem = phoneListProblem(form.phoneNumbers, { required: true, label: 'شماره تماس شهرک' });
  if (phoneProblem) errors.phoneNumbers = phoneProblem;
  const guardProblem = phoneListProblem(form.guardPhones, { label: 'شماره نگهبانی' });
  if (guardProblem) errors.guardPhones = guardProblem;
  if ((form.ceoName || '').trim().length > 120) errors.ceoName = 'نام مدیر عامل حداکثر ۱۲۰ کاراکتر است.';
  const ceoProblem = phoneListProblem(form.ceoPhones, { label: 'شماره مدیر عامل' });
  if (ceoProblem) errors.ceoPhones = ceoProblem;
  return errors;
};
