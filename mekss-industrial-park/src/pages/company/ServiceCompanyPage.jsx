import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, AlertContent, AlertDescription, Card, CardContent, Spinner } from '@heroui/react';
import { organizationApi } from '../../services/api/organization.api';
import { getErrorMessage } from '../../utils/apiError';
import { OfficersBoard } from '../../components/organization/OfficersBoard';
import { OrganizationPapers } from '../../components/organization/OrganizationPapers';
import { OrganizationDocuments, OrganizationHistory } from '../../components/organization/OrganizationRecords';
import { SectionTabs } from '../../components/organization/SectionTabs';
import { usePermissions } from '../../hooks/usePermissions';
import { inputClass } from '../../components/organization/fields';

const ServiceCompanyPage = () => {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState('');
  const [tab, setTab] = useState('board');
  const { seats } = usePermissions();
  const parks = useQuery({ queryKey: ['organization', 'company-parks'], queryFn: () => organizationApi.companyParks().then((res) => res.data) });
  const parkId = selected || parks.data?.[0]?.id || '';
  const company = useQuery({
    queryKey: ['organization', 'company', parkId],
    queryFn: () => organizationApi.company(parkId).then((res) => res.data),
    enabled: Boolean(parkId),
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['organization', 'company', parkId] });

  if (parks.isLoading || (parkId && company.isLoading)) return <div className="flex justify-center p-10"><Spinner size="lg" /></div>;
  const failure = parks.error || company.error;
  if (failure) {
    return <Alert status="danger"><AlertContent><AlertDescription>{getErrorMessage(failure, 'دریافت اطلاعات شرکت خدماتی ناموفق بود.')}</AlertDescription></AlertContent></Alert>;
  }
  if (!parkId || !company.data) return <p className="text-sm text-foreground-500">شرکت خدماتی‌ای به حساب شما متصل نیست.</p>;

  const { park, profile, officers = [], formerOfficers, documents, history, limits, canManage, isInspector } = company.data;
  const mySeats = seats.filter((seat) => seat.orgKey === parkId);
  const executive = officers.find((officer) => officer.position === 'CEO');
  const sameChair = executive && officers.some((officer) => officer.position === 'CHAIRMAN' && officer.nationalId === executive.nationalId);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold sm:text-2xl">{park.companyName}</h1>
          <p className="mt-1 text-sm text-foreground-500">{[park.province, park.city, park.address].filter(Boolean).join('، ')}</p>
          {mySeats.length > 0 && <p className="mt-1 text-sm font-semibold">پروفایل شما: {mySeats.map((seat) => seat.positionLabel).join('، ')}</p>}
        </div>
        {parks.data.length > 1 && (
          <label className="flex w-full flex-col gap-1 text-xs sm:w-72">شهرک صنعتی
            <select className={inputClass} value={parkId} onChange={(e) => setSelected(e.target.value)}>
              {parks.data.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
        )}
      </div>

      <Card className="rounded-2xl border border-default-200 dark:border-white/10">
        <CardContent className="flex flex-wrap gap-x-8 gap-y-2 p-4 text-sm">
          <p><span className="text-foreground-500">مدیرعامل: </span><b>{park.ceoName || 'ثبت نشده'}</b></p>
          {park.ceoPhones?.length > 0 && <p><span className="text-foreground-500">همراه مدیرعامل: </span><bdi dir="ltr">{park.ceoPhones.join(' ، ')}</bdi></p>}
          <p className="w-full text-xs text-foreground-500">
            اطلاعات مدیرعامل از فهرست مدیران خوانده می‌شود. هر سمت نام کاربری و رمز عبور مجزای خود را دارد که با حساب شخصی یا واحد صنعتی فرد یکی نیست. طبق اساسنامهٔ نمونه، هیئت مدیره حداکثر ۷ عضو اصلی دارد، دورهٔ آن ۲ سال و دورهٔ بازرس ۱ سال است.
          </p>
        </CardContent>
      </Card>

      {sameChair && (
        <Alert status="warning"><AlertContent><AlertDescription>مدیرعامل و رئیس هیئت مدیره یک نفر است؛ طبق اساسنامهٔ نمونه این کار به تصویب سه‌چهارم مجمع عمومی نیاز دارد.</AlertDescription></AlertContent></Alert>
      )}

      <SectionTabs
        active={tab}
        onChange={setTab}
        tabs={[{ id: 'board', label: 'مدیران و بازرسان' }, { id: 'documents', label: 'بودجه و اسناد' }, { id: 'history', label: 'سوابق' }]}
      />

      {tab === 'board' && (
        <OfficersBoard
          key={parkId}
          officers={officers}
          limits={limits}
          canManage={canManage}
          company
          termYears={{ directors: 2, inspectors: 1 }}
          onSave={(data, id) => organizationApi.saveCompanyOfficer(parkId, data, id)}
          onEnd={(id, data) => organizationApi.endCompanyOfficer(parkId, id, data)}
          onChanged={refresh}
        />
      )}
      {tab === 'documents' && (
        <>
          <OrganizationPapers
            key={parkId}
            profile={profile}
            parkId={parkId}
            canManage={canManage}
            onSave={(data) => organizationApi.saveCompanyProfile(parkId, data)}
            onChanged={refresh}
          />
          <OrganizationDocuments
            documents={documents}
            parkId={parkId}
            canManage={canManage}
            isInspector={isInspector}
            onAdd={(data) => organizationApi.addCompanyDocument(parkId, data)}
            onChanged={refresh}
          />
        </>
      )}
      {tab === 'history' && <OrganizationHistory formerOfficers={formerOfficers} history={history} />}
    </div>
  );
};

export default ServiceCompanyPage;
