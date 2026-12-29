import { useQuery } from '@tanstack/react-query';
import { permissionsApi } from '../services/api/organization.api';
import { useAuth } from '../providers/AuthProvider';

/**
 * What the signed-in person may do, as the server enforces it. Until the list arrives (or if it
 * cannot be read) nothing is hidden: the server refuses anything that is not allowed.
 */
export const usePermissions = () => {
  const { user } = useAuth();
  const { data } = useQuery({
    queryKey: ['me', 'permissions', user?.id],
    queryFn: () => permissionsApi.mine().then((res) => res.data?.permissions),
    enabled: Boolean(user),
  });
  const granted = Array.isArray(data) ? data : null;
  return {
    permissions: granted,
    can: (permission) => !permission || !granted || granted.includes(permission),
  };
};
