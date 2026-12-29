import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Spinner } from '@heroui/react';
import { useNotification } from '../../providers/NotificationProvider';
import { getErrorMessage } from '../../utils/apiError';

const toAllowed = (value) => (value === 'inherit' ? null : value === 'allow');
const toValue = (override) => (override === null ? 'inherit' : override ? 'allow' : 'deny');

/** One person's permissions: inherit from the role, or allow / deny just for them. */
export const PermissionSheet = ({ queryKey, load, save }) => {
  const queryClient = useQueryClient();
  const { showNotification } = useNotification();
  const sheet = useQuery({ queryKey, queryFn: () => load().then((res) => res.data) });
  const update = useMutation({
    mutationFn: (/** @type {any} */ change) => save([change]),
    onSuccess: (/** @type {any} */ res) => { queryClient.setQueryData(queryKey, res.data); showNotification('دسترسی ذخیره شد', 'success'); },
    onError: (error) => showNotification(getErrorMessage(error, 'ذخیره دسترسی ناموفق بود'), 'error'),
  });

  if (sheet.isLoading) return <div className="flex justify-center p-4"><Spinner /></div>;
  if (sheet.isError) return <p className="text-sm text-danger">{getErrorMessage(sheet.error, 'دریافت دسترسی‌ها ناموفق بود.')}</p>;
  const rows = sheet.data.permissions;
  if (!rows.length) return <p className="text-sm text-foreground-500">برای این نقش دسترسی قابل تنظیمی وجود ندارد.</p>;

  return (
    <ul className="divide-y divide-default-100 dark:divide-white/5">
      {rows.map((row) => (
        <li key={row.key} className="flex flex-wrap items-center justify-between gap-2 py-2">
          <div>
            <p className="text-sm font-medium">{row.label}</p>
            <p className={`text-xs ${row.allowed ? 'text-emerald-600' : 'text-danger'}`}>
              {row.group} · {row.allowed ? 'مجاز است' : 'مجاز نیست'}
            </p>
          </div>
          <select
            aria-label={row.label}
            className="h-10 rounded-xl border border-default-200 bg-default-50 px-2 text-sm"
            value={toValue(row.override)}
            disabled={update.isPending}
            onChange={(e) => update.mutate({ permission: row.key, allowed: toAllowed(e.target.value) })}
          >
            <option value="inherit">طبق نقش ({row.inherited ? 'مجاز' : 'غیرمجاز'})</option>
            <option value="allow">مجاز</option>
            <option value="deny">غیرمجاز</option>
          </select>
        </li>
      ))}
    </ul>
  );
};

export default PermissionSheet;
