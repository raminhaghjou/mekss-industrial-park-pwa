import { createContext, useContext } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { assemblyApi } from '../../services/api/assembly.api';
import { useNotification } from '../../providers/NotificationProvider';
import { getErrorMessage } from '../../utils/apiError';

/** Which client the assembly pages talk through: the signed-in user's or the SMS portal's. */
export const AssemblyApiContext = createContext({ api: assemblyApi, portal: false });
export const useAssemblyApi = () => useContext(AssemblyApiContext);

export const assemblyKeys = {
  all: ['assemblies'],
  list: (portal) => ['assemblies', 'list', portal ? 'portal' : 'user'],
  detail: (id, portal) => ['assemblies', 'detail', id, portal ? 'portal' : 'user'],
  ballots: (id, portal) => ['assemblies', 'ballots', id, portal ? 'portal' : 'user'],
  minutes: (id, portal) => ['assemblies', 'minutes', id, portal ? 'portal' : 'user'],
  hall: (id) => ['assemblies', 'hall', id],
};

/**
 * One mutation runner for every action on an assembly: shows the server's (Persian) message on
 * failure and refreshes the assembly views on success.
 */
export const useAssemblyAction = () => {
  const { showNotification } = useNotification();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    /** @param {{ run: () => Promise<any>, success?: string, onDone?: (data: any) => void }} vars */
    mutationFn: (vars) => vars.run(),
    onSuccess: (response, vars) => {
      if (vars.success) showNotification(vars.success, 'success');
      queryClient.invalidateQueries({ queryKey: assemblyKeys.all });
      vars.onDone?.(response?.data);
    },
    onError: (error) => showNotification(getErrorMessage(error, 'انجام عملیات ناموفق بود'), 'error'),
  });
  return {
    /**
     * @param {() => Promise<any>} run
     * @param {string} [success]
     * @param {(data: any) => void} [onDone]
     */
    run: (run, success, onDone) => mutation.mutate({ run, success, onDone }),
    pending: mutation.isPending,
  };
};
