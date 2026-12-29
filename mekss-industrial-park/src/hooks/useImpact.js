import { useQuery } from '@tanstack/react-query';

/** Loads what a delete or change would touch, only while its dialog is open. */
export const useImpact = (key, load, enabled) => {
  const query = useQuery({
    queryKey: ['impact', ...key],
    queryFn: () => Promise.resolve(load()).then((res) => res?.data ?? null),
    enabled,
    staleTime: 0,
    gcTime: 0,
  });
  return { impact: enabled ? query.data ?? null : null, loading: enabled && query.isLoading };
};
