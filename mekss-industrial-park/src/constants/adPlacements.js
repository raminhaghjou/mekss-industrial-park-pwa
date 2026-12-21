/** Where a banner can appear (mirrors mekss-backend/src/core/ad-placements.ts). */
export const AD_PLACEMENTS = [
  { key: 'DASHBOARD', label: 'داشبورد', hint: 'اسلایدر بالای داشبورد کاربران' },
  { key: 'ASSEMBLY_LIST', label: 'رأی‌گیری: فهرست مجامع', hint: 'بالای صفحه مجامع و رأی‌گیری' },
  { key: 'ASSEMBLY_PAGE', label: 'رأی‌گیری: صفحه مجمع', hint: 'صفحه هر مجمع، برای اعضا و ورود پیامکی' },
  { key: 'ASSEMBLY_HALL', label: 'رأی‌گیری: سالن رأی‌گیری', hint: 'بالای برگه رأی و نمایش سالن جلسه' },
];
export const ASSEMBLY_AD_SLOTS = AD_PLACEMENTS.filter((item) => item.key.startsWith('ASSEMBLY_'));
export const placementLabel = (key) => AD_PLACEMENTS.find((item) => item.key === key)?.label || key;
