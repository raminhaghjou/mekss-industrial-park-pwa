import { useQuery } from '@tanstack/react-query';
import { featuresApi } from '../services/api/assembly.api';

/** Modules switched on in the backend .env (e.g. ASSEMBLIES_ENABLED). Off until the server says otherwise. */
export const FEATURES_OFF = Object.freeze({ assemblies: false });

export const useFeatures = () => {
  const { data, isLoading } = useQuery({
    queryKey: ['features'],
    queryFn: () => featuresApi.get().then((res) => ({ ...FEATURES_OFF, ...(res.data || {}) })),
    staleTime: 5 * 60_000,
    retry: 1,
  });
  return { features: data || FEATURES_OFF, isLoading };
};
