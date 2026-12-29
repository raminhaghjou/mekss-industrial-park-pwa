import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Alert, AlertContent, AlertDescription, Button, Card, CardContent, Chip, Spinner } from '@heroui/react';
import { archiveApi } from '../../services/api/organization.api';
import { getErrorMessage } from '../../utils/apiError';
import { inputClass, toFaDate } from '../../components/organization/fields';

const ENTITIES = { Factory: 'واحد صنعتی', User: 'کاربر' };

/** Deleted units and accounts, as they were at the moment of deletion. */
const ArchivePage = () => {
  const [entity, setEntity] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const records = useQuery({
    queryKey: ['archive', entity, search, page],
    queryFn: () => archiveApi.list({ entity: entity || undefined, search: search || undefined, page }).then((res) => res.data),
  });
  const pages = Math.max(1, Math.ceil((records.data?.total || 0) / (records.data?.pageSize || 20)));

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-bold sm:text-2xl">بایگانی حذف‌شده‌ها</h1>
        <p className="mt-1 text-sm text-foreground-500">آنچه حذف شده، با مشخصات همان لحظه و نام حذف‌کننده نگهداری می‌شود.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <input className={inputClass} aria-label="جستجوی نام" placeholder="جستجوی نام..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
        <select className={inputClass} aria-label="نوع" value={entity} onChange={(e) => { setEntity(e.target.value); setPage(1); }}>
          <option value="">همه</option>
          {Object.entries(ENTITIES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>

      {records.isLoading && <div className="flex justify-center p-10"><Spinner size="lg" /></div>}
      {records.isError && <Alert status="danger"><AlertContent><AlertDescription>{getErrorMessage(records.error, 'دریافت بایگانی ناموفق بود.')}</AlertDescription></AlertContent></Alert>}
      {records.data && records.data.items.length === 0 && <p className="text-sm text-foreground-500">موردی در بایگانی نیست.</p>}
      {records.data?.items.map((item) => (
        <Card key={item.id} className="rounded-2xl border border-default-200 dark:border-white/10">
          <CardContent className="p-4">
            <p className="flex flex-wrap items-center gap-2 font-semibold">{item.title}<Chip size="sm" variant="soft">{ENTITIES[item.entity] || item.entity}</Chip></p>
            <p className="mt-1 text-xs text-foreground-500">حذف توسط {item.deletedByName} در {toFaDate(item.deletedAt)}</p>
            <p className="mt-2 flex flex-wrap gap-x-4 text-xs text-foreground-600">
              {Object.entries(item.summary || {}).filter(([, value]) => value !== null && value !== '').map(([label, value]) => (
                <span key={label}>{label}: {typeof value === 'number' ? value.toLocaleString('fa-IR') : value}</span>
              ))}
            </p>
          </CardContent>
        </Card>
      ))}
      {pages > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <Button size="sm" variant="tertiary" isDisabled={page <= 1} onPress={() => setPage(page - 1)}>قبلی</Button>
          <span>{page.toLocaleString('fa-IR')} از {pages.toLocaleString('fa-IR')}</span>
          <Button size="sm" variant="tertiary" isDisabled={page >= pages} onPress={() => setPage(page + 1)}>بعدی</Button>
        </div>
      )}
    </div>
  );
};

export default ArchivePage;
