import { useLocation } from 'react-router-dom';
import { useSeo } from '../../hooks/useSeo';

const PUBLIC_PAGES = {
  '/': ['کاروم | سامانه مدیریت شهرک صنعتی', 'سامانه مدیریت هوشمند شهرک صنعتی: برگ خروج بار، درخواست‌ها، صورتحساب، هشدار اضطراری، دایرکتوری واحدها و دیوار آگهی.'],
  '/ads': ['دیوار آگهی شهرک‌های صنعتی', 'آگهی‌های تأییدشده‌ی واحدهای صنعتی: خرید و فروش، خدمات، استخدام و اجاره در شهرک‌های صنعتی.'],
  '/directory': ['شهرک‌ها و واحدهای صنعتی', 'فهرست شهرک‌های صنعتی و واحدهای تولیدی فعال در هر شهرک، با زمینه‌ی فعالیت و راه تماس.'],
  '/shops': ['فروشگاه واحدهای صنعتی', 'فروشگاه‌های اینترنتی واحدهای صنعتی شهرک‌ها.'],
  '/sms-request': ['درخواست پیامکی', 'ثبت درخواست برگ خروج و پیگیری آن با پیامک.'],
  '/register': ['ثبت‌نام', 'ثبت‌نام واحدهای صنعتی و کارکنان در سامانه کاروم.'],
};

/** Every address gets its own title; only the public ones are offered to search engines. */
export const RouteSeo = () => {
  const { pathname } = useLocation();
  const path = pathname.replace(/\/+$/, '') || '/';
  const page = PUBLIC_PAGES[path];
  // A factory's page sets its own details once they are loaded.
  const detail = path.startsWith('/directory/');
  useSeo({
    title: page?.[0] || (detail ? 'واحد صنعتی' : 'کاروم | سامانه مدیریت شهرک صنعتی'),
    description: page?.[1],
    path,
    noindex: !page && !detail,
  });
  return null;
};
