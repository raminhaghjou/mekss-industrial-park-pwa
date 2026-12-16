import { Card, CardContent, CardHeader } from '@heroui/react';
import { Mail, Phone, Globe, MapPin } from 'lucide-react';
import { brand } from '../constants/brand';

export const AboutPage = () => {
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
              <li className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-primary" />
                <span dir="ltr">{brand.phone}</span>
                <span className="text-foreground-400">|</span>
                <span dir="ltr">{brand.mobile}</span>
              </li>
              <li className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-primary" />
                <a href={`mailto:${brand.email}`} className="text-primary">{brand.email}</a>
              </li>
              <li className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-primary" />
                <a href={brand.website} target="_blank" rel="noreferrer" className="text-primary">{brand.website}</a>
              </li>
              <li className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span>{brand.address}</span>
              </li>
            </ul>
          </section>
          <div className="mt-2 rounded-lg bg-primary-50 p-4 dark:bg-primary-950">
            <p className="text-sm text-primary-700 dark:text-primary-300">نسخه: 1.0.0</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default AboutPage;
