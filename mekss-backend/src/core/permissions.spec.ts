import 'reflect-metadata';
import { GuildPosition, Role } from '@prisma/client';

jest.mock('bcrypt', () => ({ compare: jest.fn(), hash: jest.fn() }));
import { assignable, GUILD_PRESIDENT, PERMISSION_KEYS, permissionDefault, resolvePermission } from './permissions';
import { ROUTE_PERMISSIONS, routeKey, scopeRole } from './route-permissions';
import { AnprController } from '../anpr/anpr.controller';
import { ManagementController } from './management.controller';
import { OrganizationController } from './organization.controller';

const president = { id: 'p', role: Role.GUILD, guildPosition: GuildPosition.PRESIDENT };
const member = { id: 'm', role: Role.GUILD, guildPosition: GuildPosition.STAFF };

describe('role based access control', () => {
  it('only maps routes to permissions that exist', () => {
    for (const key of ROUTE_PERMISSIONS.values()) expect(PERMISSION_KEYS).toContain(key);
  });

  it('lets the guild president register parks and see everything, and members only see', () => {
    expect(resolvePermission('parks.create', president, [])).toBe(true);
    expect(resolvePermission('parks.delete', president, [])).toBe(false);
    expect(resolvePermission('invoices.view', president, [])).toBe(true);
    expect(resolvePermission('invoices.create', president, [])).toBe(false);
    expect(resolvePermission('parks.create', member, [])).toBe(false);
    expect(resolvePermission('factories.view', member, [])).toBe(true);
    expect(resolvePermission('guildUsers.view', member, [])).toBe(false);
  });

  it('gives the super admin the last word over the president', () => {
    const closed = [{ subjectType: 'ROLE', subjectId: GUILD_PRESIDENT, permission: 'parks.create', allowed: false }];
    expect(resolvePermission('parks.create', president, closed)).toBe(false);
    expect(resolvePermission('parks.create', { id: 'sa', role: Role.SUPER_ADMIN }, closed)).toBe(true);
  });

  it('treats a custom role as a complete list, with a per-person exception on top', () => {
    const subject = { ...member, accessRole: { id: 'r1', baseRole: Role.GUILD } };
    const overrides = [{ subjectType: 'CUSTOM', subjectId: 'r1', permission: 'invoices.create', allowed: true }];
    expect(resolvePermission('invoices.create', subject, overrides)).toBe(true);
    expect(resolvePermission('factories.view', subject, overrides)).toBe(false);
    expect(resolvePermission('invoices.create', subject, [...overrides, { subjectType: 'USER', subjectId: 'm', permission: 'invoices.create', allowed: false }])).toBe(false);
  });

  it('ignores a custom role made for another level', () => {
    const subject = { ...member, accessRole: { id: 'r1', baseRole: Role.EMPLOYEE } };
    expect(resolvePermission('factories.view', subject, [])).toBe(true);
  });

  it('cannot hand a unit owner the parks', () => {
    expect(assignable('parks.update', Role.FACTORY_OWNER)).toBe(false);
    expect(assignable('parks.update', Role.PARK_MANAGER)).toBe(false);
    expect(assignable('invoices.create', Role.COMPANY_OFFICER)).toBe(true);
    expect(permissionDefault('invoices.create', Role.COMPANY_OFFICER)).toBe(false);
  });

  it('lends the guild every park and park staff their own, but never for personal mail', () => {
    expect(scopeRole('GET industrial-parks', 'parks.view', Role.GUILD, false)).toBe(Role.SUPER_ADMIN);
    expect(scopeRole('POST invoices', 'invoices.create', Role.COMPANY_OFFICER, false)).toBe(Role.PARK_MANAGER);
    expect(scopeRole('GET organizations/company/:id', 'company.view', Role.COMPANY_OFFICER, true)).toBeNull();
    expect(scopeRole('POST messages/broadcast', 'messages.create', Role.GUILD, true)).toBeNull();
    expect(scopeRole('POST organizations/guild/users', 'guildUsers.create', Role.GUILD, true)).toBeNull();
  });

  it('keeps every role a route already served able to hold its permission', () => {
    const methods = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'];
    const missing: string[] = [];
    for (const controller of [ManagementController, OrganizationController, AnprController]) {
      for (const name of Object.getOwnPropertyNames(controller.prototype)) {
        const handler = (controller.prototype as unknown as Record<string, object>)[name];
        const method = Reflect.getMetadata('method', handler);
        if (method === undefined) continue;
        const key = routeKey(methods[method], Reflect.getMetadata('path', controller), Reflect.getMetadata('path', handler));
        const permission = ROUTE_PERMISSIONS.get(key);
        if (!permission) continue;
        const roles: Role[] = Reflect.getMetadata('roles', handler) ?? Reflect.getMetadata('roles', controller) ?? [];
        for (const role of roles) {
          // The association and the service company start closed to some of their route's roles on purpose;
          // those only need to be able to receive the permission.
          const held = key.includes('organizations/') ? assignable(permission, role) : permissionDefault(permission, role);
          if (role !== Role.SUPER_ADMIN && !held) missing.push(`${key} ${permission} ${role}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it('builds the route key the map uses', () => {
    expect(routeKey('GET', 'api/v1', 'factories/:id')).toBe('GET factories/:id');
    expect(routeKey('POST', 'api/v1/anpr', 'match')).toBe('POST anpr/match');
    expect(routeKey('GET', 'api/v1/assemblies', '/')).toBe('GET assemblies');
  });
});

describe('scope of feedback', () => {
  it('reads the inbox with the lent scope but sends feedback as oneself', () => {
    expect(scopeRole('GET feedback', 'feedback.view', Role.GUILD, false)).toBe(Role.SUPER_ADMIN);
    expect(scopeRole('POST feedback', 'feedback.create', Role.GUILD, true)).toBeNull();
  });
});
