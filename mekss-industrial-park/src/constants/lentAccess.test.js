import { describe, expect, it } from 'vitest';
import { grantForPath, lentViewRole, servicesForRole } from './appServices';

const ids = (role, options) => servicesForRole(role, options).map((service) => service.id);

describe('lent access', () => {
  it('shows the guild a global page only once the permission is granted', () => {
    expect(ids('GUILD', { can: () => true })).not.toContain('parks');
    expect(ids('GUILD', { can: () => true, lent: ['parks.view'] })).toContain('parks');
    expect(lentViewRole('GUILD', grantForPath('/superadmin/parks'), ['parks.view'])).toBe('SUPER_ADMIN');
  });

  it('lends park staff only park pages', () => {
    const lent = ['factories.view', 'users.view'];
    expect(lentViewRole('COMPANY_OFFICER', grantForPath('/admin/factories'), lent)).toBe('PARK_MANAGER');
    expect(lentViewRole('COMPANY_OFFICER', grantForPath('/superadmin/users'), lent)).toBeNull();
    expect(lentViewRole('FACTORY_OWNER', grantForPath('/admin/factories'), lent)).toBeNull();
  });

  it('takes the most specific page for a path', () => {
    expect(grantForPath('/admin/invoices/create').permission).toBe('invoices.create');
    expect(grantForPath('/superadmin/permissions')).toBeNull();
  });
});
