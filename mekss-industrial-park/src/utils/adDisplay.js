import { allPhones } from './phoneList';

export const adPlace = (ad) => [ad.city, ad.province].filter(Boolean).filter((part, index, all) => all.indexOf(part) === index).join('، ');

export const adPrice = (ad) => {
  const value = Number(ad.price);
  return value > 0 ? `${value.toLocaleString('fa-IR')} ریال` : null;
};

export const adPhones = (ad) => allPhones(ad.contactInfo?.phones, ad.contactInfo?.phone, ad.contactInfo?.phoneNumber);

export const adAge = (value, now = Date.now()) => {
  const time = new Date(value).getTime();
  if (!Number.isFinite(time)) return '';
  const days = Math.floor((now - time) / 86_400_000);
  if (days <= 0) return 'امروز';
  if (days === 1) return 'دیروز';
  if (days < 30) return `${days.toLocaleString('fa-IR')} روز پیش`;
  return new Date(time).toLocaleDateString('fa-IR-u-ca-persian');
};
