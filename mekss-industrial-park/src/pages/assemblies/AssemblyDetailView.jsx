import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, Skeleton } from '@heroui/react';
import { MonitorPlay, RefreshCw } from 'lucide-react';
import { getErrorMessage } from '../../utils/apiError';
import { assemblyKeys, useAssemblyApi } from './AssemblyContext';
import { ASSEMBLY_STATUS, SESSION_STATUS, faDateTime, faDigits } from './assemblyLabels';
import { KeyValue, Notice, Section, StatusChip } from './components/ui';
import { SetupSection, DocumentsPanel } from './components/SetupSection';
import { AdmissionSection } from './components/AdmissionSection';
import { BoardSection } from './components/BoardSection';
import { AgendaSection } from './components/AgendaSection';
import { BallotPanel } from './components/BallotPanel';
import { MinutesSection } from './components/MinutesSection';
import { PendingProxies, ResultsSection, Timeline } from './components/ResultsSection';
import { BannerCarousel } from '../../components/dashboard/BannerCarousel';

const LIVE_STATUSES = ['ADMISSION', 'IN_SESSION'];

const TABS = [
  { id: 'file', label: 'پرونده' },
  { id: 'admission', label: 'پذیرش' },
  { id: 'board', label: 'هیئت‌رئیسه و تصمیمات' },
  { id: 'agenda', label: 'دستور جلسه و رأی‌گیری' },
  { id: 'minutes', label: 'صورتجلسه و نتایج' },
  { id: 'events', label: 'رویدادها' },
];

/** The tab that matters most at the current stage, so nobody has to look for it. */
const defaultTab = (data) => {
  const { assembly, session } = data;
  if (['ENDED', 'PUBLISHED'].includes(assembly.status)) return 'minutes';
  if (session?.status === 'ADMISSION') return 'admission';
  if (assembly.status === 'IN_SESSION') return data.board?.length >= 4 && data.ceremony?.complete ? 'agenda' : 'board';
  return 'file';
};

const Header = ({ data, onHall }) => {
  const { assembly, session } = data;
  return (
    <Section
      title={assembly.title}
      actions={(
        <div className="flex flex-wrap items-center gap-2">
          <StatusChip meta={ASSEMBLY_STATUS[assembly.status]} />
          {session && <StatusChip meta={{ label: SESSION_STATUS[session.status] || session.status, color: session.status === 'SUSPENDED' ? 'danger' : 'default' }} />}
          {onHall && <Button size="sm" variant="secondary" onPress={onHall}><MonitorPlay className="h-4 w-4" /> نمایش سالن</Button>}
        </div>
      )}
    >
      <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <KeyValue label="نوع">{assembly.typeTitle} — {assembly.callTitle}</KeyValue>
        <KeyValue label="زمان">{faDateTime(assembly.scheduledAt)}</KeyValue>
        <KeyValue label="مکان">{assembly.address}</KeyValue>
        {session?.admissionClosedAt && (
          <KeyValue label="حد نصاب">
            {session.quorumMet ? 'حاصل شد' : 'حاصل نشد'} — {faDigits(session.presentShares)} از {faDigits(session.totalVotingShares)} سهم
          </KeyValue>
        )}
      </div>
      {session?.status === 'SUSPENDED' && <Notice tone="danger">جلسه معلق است: {session.suspensionReason}</Notice>}
      {assembly.status === 'RECESS' && session?.recessUntil && <Notice tone="warning">تنفس تا {faDateTime(session.recessUntil)}</Notice>}
      {assembly.cancelledReason && <Notice tone="danger">لغو شد: {assembly.cancelledReason}</Notice>}
    </Section>
  );
};

/**
 * One assembly file, for every role. What each person sees is decided by the server
 * (`view`: LIVE for the board/operators/present members, WAITING or RESULTS for absent members).
 */
export const AssemblyDetailView = ({ assemblyId, onHall = null }) => {
  const { api, portal } = useAssemblyApi();
  const [tab, setTab] = useState(/** @type {string | null} */ (null));
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: assemblyKeys.detail(assemblyId, portal),
    queryFn: () => api.detail(assemblyId).then((res) => res.data),
    refetchInterval: (query) => (LIVE_STATUSES.includes(query.state.data?.assembly?.status) ? 5000 : false),
  });

  if (isLoading) return <Skeleton className="h-64 rounded-2xl" />;
  if (error || !data) return <Notice tone="danger">{getErrorMessage(error, 'پرونده مجمع در دسترس نیست')}</Notice>;

  if (data.view !== 'LIVE') {
    return (
      <div className="flex flex-col gap-4">
        <Header data={data} onHall={null} />
        <BannerCarousel placement="ASSEMBLY_PAGE" parkId={data.assembly?.parkId} />
        {data.view === 'WAITING' && (
          <>
            <Notice>نتایج پس از ختم جلسه و اعلام رئیس مجمع در همین صفحه و از طریق اعلان به شما ابلاغ می‌شود.</Notice>
            <PendingProxies data={data} />
          </>
        )}
        {data.view === 'RESULTS' && <ResultsSection data={data} />}
        {data.view === 'RESULTS' && <MinutesSection data={data} />}
      </div>
    );
  }

  const active = tab || defaultTab(data);
  const managerOnly = data.me.manager && !data.me.superAdmin;
  const decided = data.agenda.some((item) => item.result);

  return (
    <div className="flex flex-col gap-4">
      <Header data={data} onHall={onHall} />
      <BannerCarousel placement="ASSEMBLY_HALL" parkId={data.assembly?.parkId} />
      <BallotPanel assemblyId={assemblyId} portal={portal} />
      <div className="flex items-center gap-2 overflow-x-auto pb-1" aria-label="بخش‌های پرونده">
        {TABS.map((item) => (
          <Button key={item.id} size="sm" variant={active === item.id ? 'primary' : 'tertiary'} className="shrink-0" onPress={() => setTab(item.id)}>
            {item.label}
            {item.id === 'board' && data.pendingDecisions > 0 && <span className="ms-1 rounded-full bg-danger px-1.5 text-[10px] text-white">{faDigits(data.pendingDecisions)}</span>}
          </Button>
        ))}
        <Button isIconOnly size="sm" variant="tertiary" aria-label="به‌روزرسانی" isDisabled={isFetching} onPress={() => refetch()}><RefreshCw className="h-4 w-4" /></Button>
      </div>
      {active === 'file' && (portal ? <DocumentsPanel data={data} canAttach={false} /> : <SetupSection data={data} />)}
      {active === 'admission' && <AdmissionSection data={data} />}
      {active === 'board' && <BoardSection data={data} />}
      {active === 'agenda' && <AgendaSection data={data} />}
      {active === 'minutes' && (
        <div className="flex flex-col gap-4">
          {decided && <ResultsSection data={data} editable={!portal && (managerOnly || data.me.boardRoles.includes('SECRETARY')) && ['ENDED', 'PUBLISHED'].includes(data.assembly.status)} />}
          <MinutesSection data={data} />
        </div>
      )}
      {active === 'events' && <Timeline events={data.events} />}
    </div>
  );
};

export default AssemblyDetailView;
