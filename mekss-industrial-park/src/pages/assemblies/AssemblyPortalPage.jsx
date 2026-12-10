import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button, Spinner } from '@heroui/react';
import { Gavel, LogOut } from 'lucide-react';
import { assemblyPortalAuthApi, portalAssemblyApi, portalSession } from '../../services/api/assembly.api';
import { useNotification } from '../../providers/NotificationProvider';
import { getErrorMessage } from '../../utils/apiError';
import { AssemblyApiContext } from './AssemblyContext';
import { AssemblyDetailView } from './AssemblyDetailView';
import { Field, Notice, Section, SelectField } from './components/ui';

const PHONE = /^09\d{9}$/;
const toLatinDigits = (value) => String(value).replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit))).replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));

/**
 * Entry for people without a platform account (representatives, attorneys, board members):
 * a one-time SMS code gives a token scoped to one assembly, which ends with the session.
 */
const PortalLogin = ({ onSignedIn }) => {
  const { showNotification } = useNotification();
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [choices, setChoices] = useState(/** @type {any[]} */ ([]));
  const [assemblyId, setAssemblyId] = useState('');
  const [busy, setBusy] = useState(false);
  const normalized = toLatinDigits(phone).trim();

  const request = async () => {
    setBusy(true);
    try {
      await assemblyPortalAuthApi.request(normalized);
      setSent(true);
      showNotification('اگر این شماره در مجمع فعالی نقش داشته باشد، کد ورود پیامک می‌شود', 'success');
    } catch (error) {
      showNotification(getErrorMessage(error, 'ارسال کد ناموفق بود'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    setBusy(true);
    try {
      const { data } = await assemblyPortalAuthApi.verify(normalized, toLatinDigits(code).trim(), assemblyId || undefined);
      portalSession.save(data.token, data.assembly.id);
      setChoices(data.assemblies || []);
      onSignedIn(data.assembly.id);
    } catch (error) {
      showNotification(getErrorMessage(error, 'کد واردشده معتبر نیست'), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title="ورود به مجمع با کد پیامکی" icon={<Gavel className="h-5 w-5 text-[var(--color-brand)]" />}>
      <Notice>این ورود برای نمایندگان، وکلا و اعضای هیئت‌رئیسه‌ای است که حساب کاربری سامانه ندارند. دسترسی فقط به همان مجمع و تا پایان جلسه معتبر است.</Notice>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="portal-phone" label="شماره همراه" value={phone} onChange={setPhone} dir="ltr" inputMode="numeric" placeholder="09xxxxxxxxx" />
        {sent && <Field id="portal-code" label="کد پیامک‌شده" value={code} onChange={setCode} dir="ltr" inputMode="numeric" />}
        {choices.length > 1 && (
          <SelectField id="portal-assembly" label="مجمع" value={assemblyId} onChange={setAssemblyId} options={choices.map((item) => ({ id: item.id, label: item.title }))} />
        )}
      </div>
      <div className="flex justify-end gap-2">
        {!sent ? (
          <Button variant="primary" isDisabled={busy || !PHONE.test(normalized)} onPress={request}>{busy ? <Spinner size="sm" /> : 'دریافت کد'}</Button>
        ) : (
          <>
            <Button variant="tertiary" isDisabled={busy} onPress={request}>ارسال مجدد</Button>
            <Button variant="primary" isDisabled={busy || toLatinDigits(code).trim().length < 4} onPress={verify}>{busy ? <Spinner size="sm" /> : 'ورود'}</Button>
          </>
        )}
      </div>
    </Section>
  );
};

const AssemblyPortalPage = () => {
  const queryClient = useQueryClient();
  const [assemblyId, setAssemblyId] = useState(() => (portalSession.token() ? portalSession.assemblyId() : null));
  const context = useMemo(() => ({ api: portalAssemblyApi, portal: true }), []);

  const signOut = async () => {
    try {
      await assemblyPortalAuthApi.logout();
    } catch {
      // The token may already have expired; signing out locally is enough.
    }
    portalSession.clear();
    queryClient.removeQueries({ queryKey: ['assemblies'] });
    setAssemblyId(null);
  };

  return (
    <div dir="rtl" className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-4 p-4 sm:p-6">
      <div className="page-toolbar">
        <h1 className="text-xl font-bold sm:text-2xl">سامانه مجامع</h1>
        {assemblyId && <Button size="sm" variant="tertiary" onPress={signOut}><LogOut className="h-4 w-4" /> خروج</Button>}
      </div>
      {assemblyId && portalSession.token() ? (
        <AssemblyApiContext.Provider value={context}>
          <AssemblyDetailView assemblyId={assemblyId} />
        </AssemblyApiContext.Provider>
      ) : (
        <PortalLogin onSignedIn={setAssemblyId} />
      )}
    </div>
  );
};

export default AssemblyPortalPage;
