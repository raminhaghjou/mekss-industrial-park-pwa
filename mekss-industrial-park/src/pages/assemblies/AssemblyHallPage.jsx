import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Spinner } from '@heroui/react';
import { assemblyApi } from '../../services/api/assembly.api';
import { getErrorMessage } from '../../utils/apiError';
import { assemblyKeys } from './AssemblyContext';
import { AGENDA_STATUS, ASSEMBLY_STATUS, CONNECTION_STATUS, SESSION_STATUS, faDateTime, faDigits } from './assemblyLabels';
import { BannerCarousel } from '../../components/dashboard/BannerCarousel';

/**
 * Projector view for the hall: who chairs, which item is on the floor and whether a ballot is
 * open. It never shows a running count or individual votes.
 */
const AssemblyHallPage = () => {
  const { id } = useParams();
  const { data, isLoading, error } = useQuery({
    queryKey: assemblyKeys.hall(id),
    queryFn: () => assemblyApi.hall(id).then((res) => res.data),
    refetchInterval: 3000,
  });
  if (isLoading) return <div className="flex min-h-[60vh] items-center justify-center"><Spinner /></div>;
  if (error || !data) return <p className="p-8 text-center text-danger">{getErrorMessage(error, 'نمایش سالن در دسترس نیست')}</p>;
  const sessionLabel = data.sessionStatus ? SESSION_STATUS[data.sessionStatus] : ASSEMBLY_STATUS[data.status]?.label;
  return (
    <div className="flex min-h-[80vh] flex-col items-center justify-center gap-6 p-6 text-center">
      <h1 className="text-3xl font-bold sm:text-5xl">{data.title}</h1>
      <p className="text-lg text-foreground-500 sm:text-2xl">{data.typeTitle} — {data.callTitle}{data.sessionSequence > 1 ? ` — جلسه ${faDigits(data.sessionSequence)}` : ''}</p>
      <p className="rounded-2xl bg-default-100 px-6 py-3 text-xl font-semibold sm:text-3xl dark:bg-white/10">{sessionLabel}</p>
      {data.suspensionReason && <p className="text-xl text-danger sm:text-2xl">تعلیق: {data.suspensionReason}</p>}
      {data.recessUntil && <p className="text-xl sm:text-2xl">تنفس تا {faDateTime(data.recessUntil)}</p>}
      {data.chair && <p className="text-lg sm:text-2xl">رئیس جلسه: {data.chair.name}<br /><span className="text-base text-foreground-500">{CONNECTION_STATUS[data.chair.connection]?.label || data.chair.connection}</span></p>}
      {data.controller && <p className="text-base text-foreground-500 sm:text-xl">کنترل‌کننده سامانه: {data.controller.name} ({data.controller.roleTitle})</p>}
      {data.quorum && <p className="text-lg sm:text-2xl">حد نصاب: {data.quorum.met ? 'حاصل شد' : 'حاصل نشد'} ({faDigits(data.quorum.presentShares)} از {faDigits(data.quorum.totalShares)} سهم)</p>}
      {data.currentItem && (
        <div className="rounded-3xl border border-default-200 px-8 py-6 dark:border-white/10">
          <p className="text-sm text-foreground-500">دستور جاری</p>
          <p className="text-2xl font-bold sm:text-4xl">{faDigits(data.currentItem.sequence)}. {data.currentItem.title}</p>
          <p className="mt-2 text-lg">{AGENDA_STATUS[data.currentItem.status]?.label}</p>
        </div>
      )}
      {data.ballot && (
        <p className="text-xl font-semibold text-[var(--color-brand)] sm:text-3xl">
          رأی‌گیری دور {faDigits(data.ballot.roundNo)}: {data.ballot.status === 'OPEN' ? `باز تا ${faDateTime(data.ballot.deadlineAt)}` : 'معلق'}
        </p>
      )}
      <div className="w-full max-w-4xl">
        <BannerCarousel placement="ASSEMBLY_HALL" parkId={data.parkId} />
      </div>
    </div>
  );
};

export default AssemblyHallPage;
