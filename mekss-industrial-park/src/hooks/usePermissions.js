import { useQuery } from '@tanstack/react-query';
import { permissionsApi } from '../services/api/organization.api';
import { useAuth } from '../providers/AuthProvider';

/**
 * What the signed-in person may do, as the server enforces it. Until the list arrives (or if it
 * cannot be read) nothing is hidden: the server refuses anything that is not allowed.
 */
export const usePermissions = () => {
  const { user } = useAuth();
  const { data, isLoading } = useQuery({
    queryKey: ['me', 'permissions', user?.id],
    queryFn: () => permissionsApi.mine().then((res) => res.data ?? null),
    enabled: Boolean(user),
  });
  const granted = Array.isArray(data?.permissions) ? data.permissions : null;
  return {
    permissions: granted,
    /** Permissions exercised with a wider scope than the role: see `lentViewRole`. */
    lent: Array.isArray(data?.lent) ? data.lent : [],
    /** What to call this person next to their name, e.g. «مدیرعامل انجمن صنفی». */
    title: data?.title || null,
    loading: isLoading,
    /** Board or inspector seats this account signs in for. */
    seats: data?.seats ?? [],
    can: (permission) => !permission || !granted || granted.includes(permission),
  };
};
