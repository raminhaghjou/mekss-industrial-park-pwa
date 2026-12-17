import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader } from '@heroui/react';
import { AtSign, Mail, Phone, Globe, MapPin, Send } from 'lucide-react';
import { brand } from '../constants/brand';
import { publicApi } from '../services/api/public.api';
import { SiteCredit } from '../components/common/SiteCredit';
import { splitPhones } from '../utils/phoneList';

/** Contact details as the super admin set them (Settings → عمومی); built-in values until then. */
const useSiteContact = () => {
  const { data } = useQuery({
    queryKey: ['public', 'site-info'],
    queryFn: () => publicApi.getSiteInfo().then((res) => res.data),
    staleTime: 10 * 60_000,
  });
  const contact = data?.contact || {};
  return {
    phone: contact.phone || '',
    mobile: contact.mobile || '',
    email: contact.email || brand.email,
    address: contact.address || '',
    instagram: contact.instagram || '',
    telegram: contact.telegram || '',
  };
};

export const AboutPage = () => {
  const contact = useSiteContact();
  const phones = [...new Set([...splitPhones(contact.phone), ...splitPhones(contact.mobile)])];
  return (
    <div className="mx-auto max-w-2xl animate-fade-in">
      <h1 className="mb-6 text-2xl font-bold text-foreground">درباره سامانه</h1>

      <Card>
        <CardHeader className="p-6">
          <div className="flex items-center gap-3">
            <img src="/icons/icon.svg" alt="" className="h-12 w-12 rounded-xl" />
            <div>
              <h2 className="text-lg font-semibold">{brand.brandName}</h2>
              <p className="text-sm text-foreground-500">{brand.tagline}</p>
            </div>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 p-6 text-foreground-600">
          <p>
            سامانه مدیریت یکپارچه شهرک‌های صنعتی (کاروم) یک پلتفرم جامع برای مدیریت
            واحدهای صنعتی، برگ‌های خروج، قبض‌ها، درخواست‌ها و اطلاعیه‌ها است.
          </p>
          <p className="text-sm leading-7">
            نام «کاروم» از کاروم کانش گرفته شده است؛ محله بازرگانان و صنعتگران در آناتولی باستان (حدود
            چهار هزار سال پیش) که از نخستین شهرک‌های تجاری و صنعتی تاریخ به شمار می‌رود. نشان کاروم حرف K
            را با گوه‌های خط میخی می‌سازد؛ خطی که لوح‌های گلی آن شهرک با آن نوشته شده‌اند.
          </p>
          <section className="rounded-xl border border-default-200 p-4">
            <h3 className="mb-3 text-sm font-bold text-foreground">راه‌های ارتباط با کاروم</h3>
            <ul className="flex flex-col gap-2 text-sm">
              {phones.length > 0 && (
                <li className="flex items-center gap-2">
                  <Phone className="h-4 w-4 text-primary" />
                  {phones.map((phone, index) => (
                    <span key={phone} className="flex items-center gap-2">
                      {index > 0 && <span className="text-foreground-400">|</span>}
                      <a href={`tel:${phone}`} dir="ltr" className="hover:text-primary">{phone}</a>
                    </span>
                  ))}
                </li>
              )}
              <li className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-primary" />
                <a href={`mailto:${contact.email}`} className="text-primary" dir="ltr">{contact.email}</a>
              </li>
              <li className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-primary" />
                <a href={brand.website} target="_blank" rel="noreferrer" className="text-primary" dir="ltr">{brand.website}</a>
              </li>
              {contact.instagram && (
                <li className="flex items-center gap-2">
                  <AtSign className="h-4 w-4 text-primary" />
                  <a href={contact.instagram} target="_blank" rel="noreferrer" className="text-primary" dir="ltr">{contact.instagram}</a>
                </li>
              )}
              {contact.telegram && (
                <li className="flex items-center gap-2">
                  <Send className="h-4 w-4 text-primary" />
                  <a href={contact.telegram} target="_blank" rel="noreferrer" className="text-primary" dir="ltr">{contact.telegram}</a>
                </li>
              )}
              {contact.address && (
                <li className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <span>{contact.address}</span>
                </li>
              )}
            </ul>
          </section>
          <div className="mt-2 rounded-lg bg-primary-50 p-4 dark:bg-primary-950">
            <p className="text-sm text-primary-700 dark:text-primary-300">نسخه: 1.0.0</p>
          </div>
          <SiteCredit className="!justify-start" />
        </CardContent>
      </Card>
    </div>
  );
};

export default AboutPage;
