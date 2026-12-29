import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const appSource = readFileSync('src/App.jsx', 'utf8');
const declaredRoutePaths = new Set(
  [...appSource.matchAll(/<Route\s+path="([^"]+)"/g)].map((match) => match[1]),
);

const preservedRoutePaths = [
  '/login',
  '/register',
  '/forgot-password',
  '/welcome',
  '/ads',
  '/directory',
  '/directory/:id',
  '/shops',
  '/sms-request',
  '/select-factory',
  '/',
  'dashboard',
  'profile',
  'settings',
  'about',
  'feedback',
  'factory/register',
  'factory/staff',
  'factory/wallet',
  'market-rates',
  'gate-passes',
  'invoices',
  'invoices/pay/:id',
  'messages',
  'requests',
  'requests/new/:type',
  'requests/tools',
  'announcements',
  'advertisements',
  'advertisements/new',
  'advertisements/:id/edit',
  'emergency',
  'admin/factories',
  'admin/registrations',
  'admin/finance',
  'admin/invoices',
  'admin/invoices/create',
  'admin/gate-passes',
  'admin/requests',
  'admin/messages',
  'admin/announcements',
  'admin/feedback',
  'admin/park-staff',
  'admin/advertisements',
  'admin/reports',
  'guard/gate-passes',
  'guard/gate-passes/:id/verify',
  'guard/scan',
  'guard/emergency',
  'superadmin/parks',
  'superadmin/users',
  'superadmin/advertisements',
  'superadmin/ad-categories',
  'superadmin/sms-config',
  'superadmin/settings',
  'superadmin/banners',
  'superadmin/permissions',
  'superadmin/archive',
  'company',
  'guild',
  '*',
];

/** Optional modules: present in the router, but every route sits behind its feature flag. */
const featureRoutePaths = {
  assemblies: ['/assembly-portal', 'assemblies', 'assemblies/companies', 'assemblies/:id', 'assemblies/:id/hall'],
};

describe('application route contract', () => {
  it('preserves every public, account, domain, admin, guard, and super-admin route identity', () => {
    const optional = Object.values(featureRoutePaths).flat();
    expect([...declaredRoutePaths].sort()).toEqual([...preservedRoutePaths, ...optional].sort());
  });

  it('gates every optional-module route behind its feature flag', () => {
    for (const [feature, paths] of Object.entries(featureRoutePaths)) {
      for (const path of paths) {
        const escaped = path.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
        const route = new RegExp(`<Route\\s+path="${escaped}"\\s+element=\\{\\s*<FeatureRoute feature="${feature}">`);
        expect(appSource, path).toMatch(route);
      }
    }
  });

  it('keeps the established React/Vite app independent from the retired react-admin layout', () => {
    expect(appSource).not.toMatch(/react-admin|MyLayout/);
  });
});
