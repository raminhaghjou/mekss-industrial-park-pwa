import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, AlertContent, AlertDescription, Card, CardContent, Spinner } from '@heroui/react';
import { organizationApi } from '../../services/api/organization.api';
import { getErrorMessage } from '../../utils/apiError';
import { OfficersBoard } from '../../components/organization/OfficersBoard';
import { OrganizationPapers } from '../../components/organization/OrganizationPapers';
import { inputClass } from '../../components/organization/fields';

const ServiceCompanyPage = () => {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState('');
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

  const { park, profile, officers, limits, canManage } = company.data;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold sm:text-2xl">{park.companyName}</h1>
          <p className="mt-1 text-sm text-foreground-500">{[park.province, park.city, park.address].filter(Boolean).join('، ')}</p>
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
            اطلاعات مدیرعامل از فهرست مدیران زیر خوانده می‌شود. برای مدیرعامل، رئیس هیئت مدیره و بازرسان با همان شمارهٔ همراه، حساب کاربری مکاتبات ساخته می‌شود و ورود با کد پیامکی یا «فراموشی رمز» است.
          </p>
        </CardContent>
      </Card>

      <OfficersBoard
        officers={officers}
        limits={limits}
        canManage={canManage}
        onSave={(data, id) => organizationApi.saveCompanyOfficer(parkId, data, id)}
        onDelete={(id) => organizationApi.deleteCompanyOfficer(parkId, id)}
        onChanged={refresh}
      />
      <OrganizationPapers
        key={parkId}
        profile={profile}
        parkId={parkId}
        canManage={canManage}
        onSave={(data) => organizationApi.saveCompanyProfile(parkId, data)}
        onChanged={refresh}
      />
    </div>
  );
};

export default ServiceCompanyPage;
