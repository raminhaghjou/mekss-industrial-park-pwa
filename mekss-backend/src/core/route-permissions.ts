import { Role } from '@prisma/client';
import { moduleOf, PermissionKey } from './permissions';

/**
 * Which permission each route needs, in one place. A route that is not listed is either public,
 * the person's own account (profile, notifications, dashboard) or reserved for the super admin
 * (system settings, SMS, access control), and keeps its `@Roles` rule.
 */
const route = (permission: PermissionKey, ...routes: string[]) => routes.map((item) => [item, permission] as const);

export const ROUTE_PERMISSIONS: ReadonlyMap<string, PermissionKey> = new Map<string, PermissionKey>([
  ...route('parks.view', 'GET industrial-parks', 'GET industrial-parks/:id', 'GET organizations/guild/parks'),
  ...route('parks.create', 'POST industrial-parks'),
  ...route('parks.update', 'PUT industrial-parks/:id'),
  ...route('parks.delete', 'DELETE industrial-parks/:id'),

  ...route('company.view', 'GET organizations/company-parks', 'GET organizations/company/:id', 'POST organizations/company/:id/documents'),
  ...route('company.create', 'POST organizations/company/:id/officers'),
  ...route('company.update', 'PUT organizations/company/:id/profile', 'PUT organizations/company/:id/officers/:officerId'),
  ...route('company.delete', 'POST organizations/company/:id/officers/:officerId/end'),

  ...route('guild.view', 'GET organizations/guild'),
  // Inspectors file their reports without the permission, so documents are checked by the service.
  ...route('guild.create', 'POST organizations/guild/officers'),
  ...route('guild.update', 'PUT organizations/guild/profile', 'PUT organizations/guild/officers/:id'),
  ...route('guild.delete', 'POST organizations/guild/officers/:id/end'),

  ...route('guildUsers.view', 'GET organizations/guild/users', 'GET organizations/guild/users/:id/permissions'),
  ...route('guildUsers.create', 'POST organizations/guild/users'),
  ...route('guildUsers.update', 'PATCH organizations/guild/users/:id', 'PUT organizations/guild/users/:id/permissions'),
  ...route('guildUsers.delete', 'DELETE organizations/guild/users/:id'),

  ...route('factories.view', 'GET factories', 'GET factories/management-scope', 'GET factories/managed', 'GET factories/managed/:id', 'GET factories/:id'),
  ...route('factories.create', 'POST factories'),
  ...route('factories.update', 'PUT factories/:id'),
  ...route('factories.delete', 'DELETE factories/:id', 'GET factories/:id/deletion-impact'),
  ...route('factories.approve', 'POST factories/:id/approve', 'POST factories/:id/reject', 'POST factories/:id/pending-changes/approve', 'POST factories/:id/pending-changes/reject'),
  ...route('factories.suspend', 'POST factories/:id/suspend', 'POST factories/:id/unsuspend'),
  ...route('factories.changeOwner', 'POST factories/:id/owner'),

  ...route('users.view', 'GET users', 'GET users/:id'),
  ...route('users.create', 'POST users'),
  ...route('users.update', 'PATCH users/:id', 'GET users/:id/role-impact', 'POST users/:id/activate', 'POST users/:id/deactivate', 'POST users/:id/reset-password'),
  ...route('users.delete', 'DELETE users/:id', 'GET users/:id/deletion-impact'),

  ...route('registrations.view', 'GET users/pending-registrations'),
  ...route('registrations.approve', 'POST users/:id/approve-registration', 'POST users/:id/reject-registration'),

  ...route('parkStaff.view', 'GET park-staff'),
  ...route('parkStaff.create', 'POST park-staff'),
  ...route('parkStaff.update', 'PATCH park-staff/:id'),
  ...route('parkStaff.delete', 'DELETE park-staff/:id'),

  ...route('factoryStaff.view', 'GET factories/:id/staff'),
  ...route('factoryStaff.create', 'POST factories/:id/staff'),
  ...route('factoryStaff.update', 'PATCH factories/:id/staff/:userId'),
  ...route('factoryStaff.delete', 'DELETE factories/:id/staff/:userId'),

  ...route('gatepass.view', 'GET gate-passes', 'GET gate-passes/:id'),
  ...route('gatepass.create', 'POST gate-passes'),
  ...route('gatepass.update', 'PUT gate-passes/:id'),
  ...route('gatepass.delete', 'POST gate-passes/:id/cancel'),
  ...route('gatepass.approve', 'POST gate-passes/:id/approve', 'POST gate-passes/:id/reject'),
  ...route(
    'gatepass.verify',
    'POST gate-passes/:id/verify', 'POST gate-passes/:id/deny', 'GET gate-passes/by-plate/:plate', 'GET gate-passes/by-qr/:code',
    'POST anpr/recognize', 'POST anpr/sessions/:sessionId/reset', 'POST anpr/match', 'POST anpr/reads/:id/confirm',
  ),

  ...route('invoices.view', 'GET invoices', 'GET invoices/:id/pdf', 'GET invoices/:id/adjustments'),
  ...route('invoices.create', 'POST invoices', 'GET invoices/import/template', 'POST invoices/import'),
  ...route(
    'invoices.update',
    'PUT invoices/:id', 'POST invoices/:id/discount', 'POST invoices/:id/installments', 'POST invoices/:id/settle',
    'POST invoices/:id/extend-due', 'POST invoices/:id/confirm-payment',
  ),
  ...route('invoices.delete', 'POST invoices/:id/cancel'),
  ...route('invoices.pay', 'POST invoices/:id/pay'),

  ...route('wallet.view', 'GET factories/:id/wallet'),
  ...route('wallet.update', 'POST factories/:id/wallet/top-up', 'POST factories/:id/wallet/pay'),

  ...route('requests.view', 'GET requests'),
  ...route('requests.create', 'POST requests'),
  ...route('requests.approve', 'POST requests/:id/approve', 'POST requests/:id/reject'),

  ...route('messages.view', 'GET messages/inbox', 'GET messages/sent'),
  ...route('messages.create', 'POST messages', 'POST messages/batch', 'POST messages/broadcast', 'POST messages/broadcast/factory-managers'),

  ...route('announcements.view', 'GET announcements', 'GET announcements/managed'),
  ...route('announcements.create', 'POST announcements'),
  ...route('announcements.update', 'PUT announcements/:id'),
  ...route('announcements.delete', 'DELETE announcements/:id'),

  ...route('ads.view', 'GET advertisements/mine', 'GET advertisements/mine/:id', 'GET advertisements/managed', 'GET advertisements/managed/pending', 'GET advertisements/managed/history', 'GET advertisements/managed/:id'),
  ...route('ads.create', 'POST advertisements', 'GET advertisements/creation-scope'),
  ...route('ads.update', 'PUT advertisements/mine/:id', 'POST advertisements/mine/:id/featured-request'),
  ...route('ads.delete', 'DELETE advertisements/mine/:id'),
  ...route('ads.approve', 'POST advertisements/:id/approve'),

  ...route('adCategories.view', 'GET advertisement-categories/managed'),
  ...route('adCategories.create', 'POST advertisement-categories'),
  ...route('adCategories.update', 'PUT advertisement-categories/:id'),
  ...route('adCategories.delete', 'DELETE advertisement-categories/:id'),

  ...route('banners.view', 'GET banners/managed'),
  ...route('banners.create', 'POST banners/managed'),
  ...route('banners.update', 'PUT banners/managed/:id'),
  ...route('banners.delete', 'DELETE banners/managed/:id'),

  ...route('emergency.view', 'GET emergency', 'GET emergency/active'),
  ...route('emergency.create', 'POST emergency'),
  ...route('emergency.update', 'POST emergency/:id/acknowledge', 'POST emergency/:id/resolve'),

  ...route('feedback.view', 'GET feedback'),
  ...route('feedback.create', 'POST feedback'),

  // General assemblies are checked by their own guard.
  ...route('assemblies.view', 'GET assemblies', 'GET assemblies/:id', 'GET assembly-companies', 'GET assembly-companies/:parkId', 'GET assembly-companies/:parkId/members'),
  ...route('assemblies.create', 'POST assemblies', 'POST assembly-companies/:parkId/members', 'POST assembly-companies/:parkId/members/import-factories'),
  ...route(
    'assemblies.update',
    'PATCH assemblies/:id', 'PUT assemblies/:id/operators', 'POST assemblies/:id/agenda', 'PUT assemblies/:id/agenda/:subId', 'DELETE assemblies/:id/agenda/:subId',
    'PUT assembly-companies/:parkId', 'POST assembly-companies/:parkId/confirm-rules', 'PUT assembly-companies/members/:id',
  ),
  ...route('assemblies.delete', 'POST assemblies/:id/cancel'),

  ...route('reports.view', 'GET reports', 'GET reports/overview'),
  ...route('market.update', 'PUT market-rates/:key'),
  ...route('archive.view', 'GET archive-records'),
]);

const trim = (value: string) => value.replace(/^\/+|\/+$/g, '');

/** `GET factories/:id` for the handler registered under `api/v1`. */
export function routeKey(method: string, controllerPath: string, handlerPath: string): string {
  const full = [trim(controllerPath), trim(handlerPath)].filter(Boolean).join('/');
  return `${method} ${full.replace(/^api\/v1\/?/, '')}`;
}

/**
 * These check the person themself (their own letters, their seat in the association), so they are
 * never run with a borrowed scope.
 */
const PERSONAL = /^(POST|GET) messages|^POST feedback|^\w+ organizations\/guild(?!\/parks)/;

/**
 * The data scope a granted permission is exercised with. The services scope by role, so the guild
 * works like the super admin (every park) and park staff like the park manager (their park). The
 * real role stays in `actualRole`, which is what permission checks and super-admin-only rules read.
 */
export function scopeRole(key: string, permission: PermissionKey, role: Role, natural: boolean): Role | null {
  if (PERSONAL.test(key)) return null;
  const { reach } = moduleOf(permission);
  if (reach === 'own') return null;
  // Their own route: the association's pages already serve the guild as itself.
  if (role === Role.GUILD) return Role.SUPER_ADMIN;
  if (!natural && reach === 'park' && (role === Role.COMPANY_OFFICER || role === Role.EMPLOYEE)) return Role.PARK_MANAGER;
  return null;
}
