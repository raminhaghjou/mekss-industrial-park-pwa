import { ChevronLeft, Moon, SlidersHorizontal, Sun } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, Separator } from '@heroui/react';
import { useTheme } from '../../providers/ThemeProvider';
import { useAuth } from '../../providers/AuthProvider';
import { SettingToggle } from '../../components/common/SettingToggle';

export const SettingsPage = () => {
  const { isDark, setTheme } = useTheme();
  const { user } = useAuth();

  return (
    <div className="mx-auto max-w-2xl animate-fade-in flex flex-col gap-6">
      <h1 className="text-2xl font-bold text-foreground">تنظیمات</h1>

      {user?.role === 'SUPER_ADMIN' && (
        <Link
          to="/superadmin/settings"
          className="flex items-center gap-3 rounded-2xl border border-default-200 bg-content1 p-4 transition hover:border-[var(--color-brand)] dark:border-white/10"
          data-testid="system-settings-link"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-100 text-primary-700 dark:bg-primary-900/40 dark:text-primary-300">
            <SlidersHorizontal className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-bold text-foreground">تنظیمات سامانه</span>
            <span className="block text-sm text-foreground-500">پیامک و الگوها، درگاه پرداخت، مجامع، کیف پول برگ خروج و اطلاعات سایت</span>
          </span>
          <ChevronLeft className="h-5 w-5 text-foreground-400" />
        </Link>
      )}

      <Card className="border border-default-200 dark:border-white/10">
        <CardHeader className="p-6">
          <h2 className="text-lg font-semibold">تنظیمات عمومی</h2>
        </CardHeader>
        <Separator />
        <CardContent className="p-6">
          <div className="flex flex-col gap-6">
            <div className="flex items-center justify-between gap-4">
              <div className="flex min-w-0 items-center gap-3">
                {isDark ? (
                  <Moon className="h-5 w-5 shrink-0 text-primary" />
                ) : (
                  <Sun className="h-5 w-5 shrink-0 text-foreground-500" />
                )}
                <div className="min-w-0">
                  <p className="font-medium text-foreground">حالت تاریک</p>
                  <p className="text-sm text-foreground-500">
                    {isDark ? 'تم تاریک فعال است' : 'استفاده از تم تاریک برای محافظت از چشم'}
                  </p>
                </div>
              </div>
              <SettingToggle
                checked={isDark}
                label="تغییر حالت تاریک"
                onChange={(on) => setTheme(on ? 'dark' : 'light')}
              />
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default SettingsPage;
