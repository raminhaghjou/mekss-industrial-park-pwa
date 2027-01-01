import 'reflect-metadata';

jest.mock('bcrypt', () => ({
  compare: jest.fn(),
  hash: jest.fn(),
}));
import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, MODULE_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { AnprController } from '../anpr/anpr.controller';
import { AnprModule } from '../anpr/anpr.module';
import { AppModule } from '../app.module';
import { AssembliesController, AssemblyCompaniesController, AssemblyPortalController } from '../assembly/assembly.controller';
import { AssemblyModule } from '../assembly/assembly.module';
import { FeaturesController } from './features.controller';
import { envFlag } from './features';
import { AuthController } from './auth.controller';
import { CoreModule } from './core.module';
import { HealthController } from './health.controller';
import { ManagementController, PaymentCallbackController, WalletPaymentCallbackController } from './management.controller';
import { FilesController } from './files.controller';
import { OrganizationController } from './organization.controller';
import { PushController } from './push.controller';

type ControllerType = {
  name: string;
  prototype: object;
};

const asPaths = (path: string | string[] | undefined): string[] => {
  if (Array.isArray(path)) return path;
  return [path ?? ''];
};

const normalizePath = (...parts: string[]): string => {
  const path = parts
    .map((part) => part.replace(/^\/+|\/+$/g, ''))
    .filter(Boolean)
    .join('/');
  return `/${path}`;
};

const routesFor = (controller: ControllerType): string[] => {
  const controllerPaths = asPaths(Reflect.getMetadata(PATH_METADATA, controller));

  return Object.getOwnPropertyNames(controller.prototype).flatMap((memberName) => {
    if (memberName === 'constructor') return [];

    const handler = (controller.prototype as Record<string, unknown>)[memberName];
    if (typeof handler !== 'function') return [];

    const requestMethod = Reflect.getMetadata(METHOD_METADATA, handler) as RequestMethod | undefined;
    if (requestMethod === undefined) return [];

    const methodPaths = asPaths(Reflect.getMetadata(PATH_METADATA, handler));
    const methodName = String(RequestMethod[requestMethod]);

    return controllerPaths.flatMap((controllerPath) =>
      methodPaths.map((methodPath) => `${methodName} ${normalizePath(controllerPath, methodPath)}`),
    );
  });
};

const moduleName = (entry: unknown): string | undefined => {
  if (typeof entry === 'function') return entry.name;
  if (!entry || typeof entry !== 'object' || !('module' in entry)) return undefined;

  const moduleReference = (entry as { module?: unknown }).module;
  return typeof moduleReference === 'function' ? moduleReference.name : undefined;
};

describe('active backend route contract', () => {
  it('keeps AppModule limited to configuration, the active CoreModule, the ANPR module and the assemblies module', async () => {
    const imports = Reflect.getMetadata(MODULE_METADATA.IMPORTS, AppModule) as unknown[];
    const resolvedImports = await Promise.all(imports);
    const importedModuleNames = resolvedImports.map(moduleName).filter((name): name is string => Boolean(name)).sort();

    // AssemblyModule is always loaded; AssembliesEnabledGuard answers 404 while it is switched off.
    expect(importedModuleNames).toEqual(['AnprModule', 'AssemblyModule', 'ConfigModule', 'CoreModule']);
  });

  it('reads the assemblies switch strictly', () => {
    for (const on of ['true', 'TRUE', '1', 'yes', 'on', ' true ']) expect(envFlag(on)).toBe(true);
    for (const off of [undefined, '', 'false', '0', 'no', 'off', 'enabled']) expect(envFlag(off)).toBe(false);
  });

  it('exposes the assemblies endpoints only through AssemblyModule', () => {
    const controllers = Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, AssemblyModule) as ControllerType[];
    expect(controllers).toEqual([AssemblyCompaniesController, AssembliesController, AssemblyPortalController]);
    const routes = controllers.flatMap(routesFor);
    expect(new Set(routes).size).toBe(routes.length);
    expect(routes.every((route) => /^(GET|POST|PUT|PATCH|DELETE) \/api\/v1\/assembl(y-companies|ies|y-portal)(\/|$)/.test(route))).toBe(true);
    expect(routes).toEqual(expect.arrayContaining([
      'POST /api/v1/assembly-portal/request',
      'POST /api/v1/assemblies/:id/attendance',
      'POST /api/v1/assemblies/:id/admission/close',
      'POST /api/v1/assemblies/:id/rounds/:subId/votes',
      'GET /api/v1/assemblies/:id/minutes/:subId/docx',
    ]));
  });

  it('exposes the ANPR REST fallback endpoints', () => {
    const controllers = Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, AnprModule) as ControllerType[];
    expect(controllers).toEqual([AnprController]);
    expect(controllers.flatMap(routesFor).sort()).toEqual([
      'GET /api/v1/anpr/status',
      'POST /api/v1/anpr/match',
      'POST /api/v1/anpr/reads/:id/confirm',
      'POST /api/v1/anpr/recognize',
      'POST /api/v1/anpr/sessions/:sessionId/reset',
    ]);
  });

  it('does not register inactive parallel controllers', () => {
    const controllers = Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, CoreModule) as ControllerType[];

    expect(controllers).toEqual([
      PushController,
      AuthController,
      HealthController,
      FeaturesController,
      OrganizationController,
      ManagementController,
      PaymentCallbackController,
      WalletPaymentCallbackController,
      FilesController,
    ]);
  });

  it('preserves every active HTTP endpoint', () => {
    const controllers = Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, CoreModule) as ControllerType[];
    const routes = controllers.flatMap(routesFor).sort();

    expect(routes).toEqual(
      [
        'GET /api/v1/advertisement-categories',
        'GET /api/v1/advertisement-categories/managed',
        'GET /api/v1/advertisements',
        'GET /api/v1/advertisements/creation-scope',
        'GET /api/v1/advertisements/favorites',
        'GET /api/v1/advertisements/mine',
        'GET /api/v1/advertisements/mine/:id',
        'GET /api/v1/advertisements/managed',
        'GET /api/v1/advertisements/managed/:id',
        'GET /api/v1/advertisements/managed/history',
        'GET /api/v1/advertisements/managed/pending',
        'GET /api/v1/analytics/dashboard',
        'GET /api/v1/announcements',
        'GET /api/v1/announcements/managed',
        'GET /api/v1/auth/me',
        'GET /api/v1/auth/check-phone',
        'GET /api/v1/banners/active',
        'GET /api/v1/banners/managed',
        'POST /api/v1/banners/managed',
        'PUT /api/v1/banners/managed/:id',
        'DELETE /api/v1/banners/managed/:id',
        'POST /api/v1/banners/:id/click',
        'POST /api/v1/factories/:id/suspend',
        'POST /api/v1/factories/:id/unsuspend',
        'POST /api/v1/factories/:id/owner',
        'DELETE /api/v1/factories/:id',
        'DELETE /api/v1/factories/:id/staff/:userId',
        'POST /api/v1/gate-passes/:id/cancel',
        'POST /api/v1/invoices/:id/cancel',
        'GET /api/v1/features',
        'GET /api/v1/feedback',
        'GET /api/v1/invoices/import/template',
        'POST /api/v1/invoices/import',
        'GET /api/v1/invoices/:id/adjustments',
        'POST /api/v1/invoices/:id/discount',
        'POST /api/v1/invoices/:id/installments',
        'POST /api/v1/invoices/:id/settle',
        'POST /api/v1/invoices/:id/extend-due',
        'GET /api/v1/emergency',
        'GET /api/v1/emergency/active',
        'GET /api/v1/factories',
        'GET /api/v1/factories/:id',
        'GET /api/v1/factories/:id/staff',
        'GET /api/v1/factories/:id/wallet',
        'GET /api/v1/factories/managed',
        'GET /api/v1/factories/managed/:id',
        'GET /api/v1/factories/management-scope',
        'GET /api/v1/files/:id',
        'GET /api/v1/files/:id/content',
        'GET /api/v1/files/public/ad-images/:id',
        'GET /api/v1/files/public/advertisement-images/:id',
        'GET /api/v1/public/captcha',
        'GET /api/v1/gate-passes',
        'GET /api/v1/gate-passes/:id',
        'GET /api/v1/gate-passes/by-plate/:plate',
        'GET /api/v1/gate-passes/by-qr/:code',
        'GET /api/v1/industrial-parks',
        'GET /api/v1/industrial-parks/:id',
        'GET /api/v1/invoices',
        'GET /api/v1/invoices/:id/pdf',
        'GET /api/v1/invoices/payment/callback',
        'GET /api/v1/market-rates',
        'GET /api/v1/market-rates/history',
        'GET /api/v1/me/permissions',
        'GET /api/v1/permissions/roles',
        'PUT /api/v1/permissions/roles/:role',
        'GET /api/v1/permissions/users/:id',
        'PUT /api/v1/permissions/users/:id',
        'POST /api/v1/permissions/custom-roles',
        'PATCH /api/v1/permissions/custom-roles/:id',
        'DELETE /api/v1/permissions/custom-roles/:id',
        'PUT /api/v1/permissions/custom-roles/:id/permissions',
        'PUT /api/v1/permissions/users/:id/custom-role',
        'GET /api/v1/organizations/company-parks',
        'GET /api/v1/organizations/company/:id',
        'PUT /api/v1/organizations/company/:id/profile',
        'POST /api/v1/organizations/company/:id/officers',
        'PUT /api/v1/organizations/company/:id/officers/:officerId',
        'POST /api/v1/organizations/company/:id/officers/:officerId/end',
        'POST /api/v1/organizations/company/:id/documents',
        'GET /api/v1/organizations/guild',
        'PUT /api/v1/organizations/guild/profile',
        'POST /api/v1/organizations/guild/officers',
        'PUT /api/v1/organizations/guild/officers/:id',
        'POST /api/v1/organizations/guild/officers/:id/end',
        'POST /api/v1/organizations/guild/documents',
        'GET /api/v1/organizations/guild/parks',
        'GET /api/v1/organizations/guild/users',
        'POST /api/v1/organizations/guild/users',
        'PATCH /api/v1/organizations/guild/users/:id',
        'DELETE /api/v1/organizations/guild/users/:id',
        'GET /api/v1/organizations/guild/users/:id/permissions',
        'PUT /api/v1/organizations/guild/users/:id/permissions',
        'GET /api/v1/messages/inbox',
        'GET /api/v1/messages/recipients',
        'GET /api/v1/messages/sent',
        'GET /api/v1/messages/unread-count',
        'GET /api/v1/notifications',
        'GET /api/v1/push/public-key',
        'GET /api/v1/park-staff',
        'GET /api/v1/public/advertisements/featured',
        'GET /api/v1/public/announcements',
        'GET /api/v1/public/factories',
        'GET /api/v1/public/factories/:id',
        'GET /api/v1/public/ad-slots/:slot',
        'POST /api/v1/public/ad-slots/:slot/:id/click',
        'GET /api/v1/public/parks',
        'GET /api/v1/public/shops',
        'GET /api/v1/public/sitemap.xml',
        'GET /api/v1/reports',
        'GET /api/v1/reports/overview',
        'GET /api/v1/requests',
        'GET /api/v1/settings/advertisement-featured',
        'GET /api/v1/settings/gate-pass-wallet',
        'GET /api/v1/settings/payment',
        'PUT /api/v1/settings/payment',
        'GET /api/v1/settings/assemblies',
        'PUT /api/v1/settings/assemblies',
        'GET /api/v1/settings/ads',
        'PUT /api/v1/settings/ads',
        'GET /api/v1/settings/general',
        'PUT /api/v1/settings/general',
        'GET /api/v1/public/site-info',
        'GET /api/v1/sms/health',
        'GET /api/v1/sms/settings',
        'PUT /api/v1/sms/settings',
        'POST /api/v1/sms/test',
        'GET /api/v1/sms/credit',
        'GET /api/v1/users',
        'GET /api/v1/users/:id',
        'GET /api/v1/users/:id/deletion-impact',
        'GET /api/v1/factories/:id/deletion-impact',
        'GET /api/v1/archive-records',
        'GET /api/v1/users/:id/role-impact',
        'GET /api/v1/users/pending-registrations',
        'GET /health',
        'GET /ready',
        'DELETE /api/v1/announcements/:id',
        'DELETE /api/v1/advertisement-categories/:id',
        'DELETE /api/v1/advertisements/:id/favorite',
        'DELETE /api/v1/advertisements/mine/:id',
        'DELETE /api/v1/files/:id',
        'DELETE /api/v1/industrial-parks/:id',
        'DELETE /api/v1/park-staff/:id',
        'DELETE /api/v1/users/:id',
        'PATCH /api/v1/factories/:id/staff/:userId',
        'PATCH /api/v1/park-staff/:id',
        'PATCH /api/v1/settings/advertisement-featured',
        'PATCH /api/v1/settings/gate-pass-wallet',
        'PATCH /api/v1/users/:id',
        'POST /api/v1/advertisement-categories',
        'POST /api/v1/advertisements',
        'POST /api/v1/advertisements/:id/approve',
        'POST /api/v1/advertisements/:id/favorite',
        'POST /api/v1/advertisements/mine/:id/featured-request',
        'POST /api/v1/announcements',
        'POST /api/v1/auth/change-password',
        'POST /api/v1/auth/login',
        'POST /api/v1/auth/logout',
        'POST /api/v1/auth/otp/send',
        'POST /api/v1/auth/otp/verify',
        'POST /api/v1/auth/password/forgot',
        'POST /api/v1/auth/password/reset',
        'POST /api/v1/auth/refresh',
        'POST /api/v1/auth/register',
        'POST /api/v1/emergency',
        'POST /api/v1/feedback',
        'POST /api/v1/emergency/:id/acknowledge',
        'POST /api/v1/emergency/:id/resolve',
        'POST /api/v1/factories',
        'POST /api/v1/factories/:id/approve',
        'POST /api/v1/factories/:id/pending-changes/approve',
        'POST /api/v1/factories/:id/pending-changes/reject',
        'POST /api/v1/factories/:id/reject',
        'POST /api/v1/factories/:id/staff',
        'POST /api/v1/factories/:id/wallet/top-up',
        'POST /api/v1/factories/:id/wallet/pay',
        'GET /api/v1/wallet/payment/callback',
        'POST /api/v1/factories/register',
        'POST /api/v1/files/upload',
        'POST /api/v1/gate-passes',
        'PUT /api/v1/gate-passes/:id',
        'POST /api/v1/gate-passes/:id/approve',
        'POST /api/v1/gate-passes/:id/deny',
        'POST /api/v1/gate-passes/:id/reject',
        'POST /api/v1/gate-passes/:id/verify',
        'POST /api/v1/industrial-parks',
        'POST /api/v1/invoices',
        'POST /api/v1/invoices/:id/pay',
        'POST /api/v1/invoices/:id/confirm-payment',
        'POST /api/v1/market-rates/refresh',
        'POST /api/v1/messages',
        'POST /api/v1/messages/:id/read',
        'POST /api/v1/messages/batch',
        'POST /api/v1/messages/broadcast',
        'POST /api/v1/messages/broadcast/factory-managers',
        'POST /api/v1/notifications/:id/read',
        'POST /api/v1/notifications/read-all',
        'POST /api/v1/push/subscribe',
        'POST /api/v1/push/unsubscribe',
        'POST /api/v1/park-staff',
        'POST /api/v1/public/sms-requests',
        'POST /api/v1/requests',
        'POST /api/v1/requests/:id/approve',
        'POST /api/v1/requests/:id/reject',
        'POST /api/v1/users',
        'POST /api/v1/users/:id/activate',
        'POST /api/v1/users/:id/approve-registration',
        'POST /api/v1/users/:id/deactivate',
        'POST /api/v1/users/:id/reject-registration',
        'POST /api/v1/users/:id/reset-password',
        'PUT /api/v1/advertisement-categories/:id',
        'PUT /api/v1/announcements/:id',
        'PUT /api/v1/advertisements/mine/:id',
        'PUT /api/v1/auth/me',
        'PUT /api/v1/auth/me/default-driver',
        'PUT /api/v1/factories/:id',
        'PUT /api/v1/industrial-parks/:id',
        'PUT /api/v1/invoices/:id',
        'PUT /api/v1/market-rates/:key',
      ].sort(),
    );
  });
});
