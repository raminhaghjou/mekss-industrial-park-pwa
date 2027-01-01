import { Suspense, lazy, useEffect, useLayoutEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { AuthProvider, LentRole, useAuth } from './providers/AuthProvider';
import { usePermissions } from './hooks/usePermissions';
import { grantForPath, lentViewRole } from './constants/appServices';
import { ActiveFactoryProvider, useActiveFactory } from './providers/ActiveFactoryProvider';
import { NotificationProvider } from './providers/NotificationProvider';
import { EmergencyAlarmProvider } from './providers/EmergencyAlarmProvider';
import { DeviceNotifications } from './components/common/DeviceNotifications';
import { RouteSeo } from './components/common/RouteSeo';
import { ThemeProvider } from './providers/ThemeProvider';
import { LoadingScreen, PageLoader } from './components/common/LoadingScreen';
import { OfflineBanner } from './components/common/OfflineBanner';
import { InstallPrompt } from './components/common/InstallPrompt';
import { DashboardLayout } from './layouts/DashboardLayout';
import { useFeatures } from './hooks/useFeatures';
import { TableCellLabels } from './components/common/TableCellLabels';

/**
 * Every page is its own chunk. Once someone is signed in, the chunks are fetched in the background
 * while the browser is idle, so moving between pages is instant instead of waiting for the network
 * (the service worker then keeps them across visits). The three heavy pages (camera OCR, charts)
 * load on demand.
 */
const pageLoaders = [];
const lazyPage = (load, { preload = true } = {}) => {
  if (preload) pageLoaders.push(load);
  return lazy(load);
};

const preloadPages = async () => {
  const connection = typeof navigator !== 'undefined' ? /** @type {any} */ (navigator).connection : undefined;
  if (connection?.saveData || /(^|-)2g$/.test(connection?.effectiveType || '')) return;
  for (let index = 0; index < pageLoaders.length; index += 4) {
    await Promise.allSettled(pageLoaders.slice(index, index + 4).map((load) => load()));
  }
};

const whenIdle = (callback) => {
  if (typeof window === 'undefined') return () => {};
  const w = /** @type {any} */ (window);
  if (typeof w.requestIdleCallback === 'function') {
    const id = w.requestIdleCallback(callback, { timeout: 3000 });
    return () => w.cancelIdleCallback(id);
  }
  const id = w.setTimeout(callback, 1200);
  return () => w.clearTimeout(id);
};

const PagePreloader = () => {
  const { user } = useAuth();
  useEffect(() => (user ? whenIdle(() => { preloadPages(); }) : undefined), [user]);
  return null;
};

const LoginPage = lazyPage(() => import('./pages/auth/LoginPage'));
const RegisterPage = lazyPage(() => import('./pages/auth/RegisterPage'));
const ForgotPasswordPage = lazyPage(() => import('./pages/auth/ForgotPasswordPage'));
const LandingPage = lazyPage(() => import('./pages/public/LandingPage'));
const AdsWallPage = lazyPage(() => import('./pages/advertisements/AdsWallPage'));
const FeedbackPage = lazyPage(() => import('./pages/feedback/FeedbackPage'));
const FactoryDirectoryPage = lazyPage(() => import('./pages/public/FactoryDirectoryPage'));
const FactoryPublicDetailPage = lazyPage(() => import('./pages/public/FactoryPublicDetailPage'));
const ShopsPage = lazyPage(() => import('./pages/public/ShopsPage'));
const SmsRequestDemoPage = lazyPage(() => import('./pages/public/SmsRequestDemoPage'));
const DashboardPage = lazyPage(() => import('./pages/dashboard/DashboardPage'));
const RegisterFactoryPage = lazyPage(() => import('./pages/factory/RegisterFactoryPage'));
const FactoryStaffPage = lazyPage(() => import('./pages/factory/FactoryStaffPage'));
const FactoryWalletPage = lazyPage(() => import('./pages/factory/FactoryWalletPage'));
const MarketRatesPage = lazyPage(() => import('./pages/market/MarketRatesPage'), { preload: false });
const ScanQrPage = lazyPage(() => import('./pages/guard/ScanQrPage'), { preload: false });
const ProfilePage = lazyPage(() => import('./pages/profile/ProfilePage'));
const SettingsPage = lazyPage(() => import('./pages/settings/SettingsPage'));
const AboutPage = lazyPage(() => import('./pages/AboutPage'));
const GatePassesPage = lazyPage(() => import('./pages/gate-passes/GatePassesPage'));
const InvoicesPage = lazyPage(() => import('./pages/invoices/InvoicesPage'));
const InvoicePaymentPage = lazyPage(() => import('./pages/invoices/InvoicePaymentPage'));
const MessagesPage = lazyPage(() => import('./pages/messages/MessagesPage'));
const RequestsPage = lazyPage(() => import('./pages/requests/RequestsPage'));
const NewRequestPage = lazyPage(() => import('./pages/requests/NewRequestPage'));
const RequestToolsPage = lazyPage(() => import('./pages/requests/RequestToolsPage'));
const AnnouncementsPage = lazyPage(() => import('./pages/announcements/AnnouncementsPage'));
const AdvertisementsPage = lazyPage(() => import('./pages/advertisements/AdvertisementsPage'));
const NewAdvertisementPage = lazyPage(() => import('./pages/advertisements/NewAdvertisementPage'));
const EmergencyPage = lazyPage(() => import('./pages/emergency/EmergencyPage'));
const ManageFactoriesPage = lazyPage(() => import('./pages/admin/ManageFactoriesPage'));
const FinanceAccountingPage = lazyPage(() => import('./pages/admin/FinanceAccountingPage'));
const CreateInvoicePage = lazyPage(() => import('./pages/admin/CreateInvoicePage'));
const ApproveGatePassesPage = lazyPage(() => import('./pages/admin/ApproveGatePassesPage'));
const ApproveRequestsPage = lazyPage(() => import('./pages/admin/ApproveRequestsPage'));
const SendMessagePage = lazyPage(() => import('./pages/admin/SendMessagePage'));
const ManageAnnouncementsPage = lazyPage(() => import('./pages/admin/ManageAnnouncementsPage'));
const FeedbackInboxPage = lazyPage(() => import('./pages/admin/FeedbackInboxPage'));
const ParkStaffPage = lazyPage(() => import('./pages/admin/ParkStaffPage'));
const ApproveAdvertisementsPage = lazyPage(() => import('./pages/admin/ApproveAdvertisementsPage'));
const ReportsPage = lazyPage(() => import('./pages/admin/ReportsPage'), { preload: false });
const PendingRegistrationsPage = lazyPage(() => import('./pages/admin/PendingRegistrationsPage'));
const GuardGatePassesPage = lazyPage(() => import('./pages/guard/GuardGatePassesPage'));
const VerifyGatePassPage = lazyPage(() => import('./pages/guard/VerifyGatePassPage'));
const GuardEmergencyPage = lazyPage(() => import('./pages/guard/GuardEmergencyPage'));
const ManageParksPage = lazyPage(() => import('./pages/superadmin/ManageParksPage'));
const ManageUsersPage = lazyPage(() => import('./pages/superadmin/ManageUsersPage'));
const SuperAdminAdsPage = lazyPage(() => import('./pages/superadmin/SuperAdminAdsPage'));
const ManageAdCategoriesPage = lazyPage(() => import('./pages/superadmin/ManageAdCategoriesPage'));
const SystemSettingsPage = lazyPage(() => import('./pages/superadmin/SystemSettingsPage'));
const ManageBannersPage = lazyPage(() => import('./pages/superadmin/ManageBannersPage'));
const ServiceCompanyPage = lazyPage(() => import('./pages/company/ServiceCompanyPage'));
const GuildPage = lazyPage(() => import('./pages/guild/GuildPage'));
const PermissionsPage = lazyPage(() => import('./pages/superadmin/PermissionsPage'));
const ArchivePage = lazyPage(() => import('./pages/superadmin/ArchivePage'));
const SelectFactoryPage = lazyPage(() => import('./pages/factory/SelectFactoryPage'));
const AssembliesPage = lazyPage(() => import('./pages/assemblies/AssembliesPage'));
const AssemblyCompaniesPage = lazyPage(() => import('./pages/assemblies/AssemblyCompaniesPage'));
const AssemblyDetailPage = lazyPage(() => import('./pages/assemblies/AssemblyDetailPage'));
const AssemblyHallPage = lazyPage(() => import('./pages/assemblies/AssemblyHallPage'));
const AssemblyPortalPage = lazyPage(() => import('./pages/assemblies/AssemblyPortalPage'));

const queryClient = new QueryClient({
  defaultOptions: {
    // Data fetched in the last 30 s is shown at once when a page is opened again (and refreshed in
    // the background after that); mutations invalidate what they change.
    queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 30_000 },
  },
});

const ProtectedRoute = ({ children }) => {
  const { user, loading } = useAuth();
  return loading ? <LoadingScreen /> : user ? children : <Navigate to="/" replace />;
};

/** `roles` open a page by themselves; a granted permission can open it to the guild or park staff. */
const RoleRoute = ({ roles, children }) => {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const { lent, loading } = usePermissions();
  if (roles.includes(user?.role)) return children;
  const grant = grantForPath(pathname);
  const viewRole = lentViewRole(user?.role, grant, lent);
  if (viewRole) return <LentRole role={viewRole}>{children}</LentRole>;
  return grant && loading ? <PageLoader /> : <Navigate to="/dashboard" replace />;
};

/** A new page starts at its top, not where the previous one was scrolled to. */
const ScrollToTop = () => {
  const { pathname } = useLocation();
  useLayoutEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
};

const AdminHostRoute = ({ children }) => {
  const { user } = useAuth();
  const isAdminHost = typeof window !== 'undefined' && window.location.hostname.startsWith('admin.');
  return !isAdminHost || user?.role === 'SUPER_ADMIN' ? children : <Navigate to="/dashboard" replace />;
};

/** Optional modules switched off in the backend .env do not exist in the UI either. */
const FeatureRoute = ({ feature, children }) => {
  const { features, isLoading } = useFeatures();
  if (isLoading) return <PageLoader />;
  return features[feature] ? children : <Navigate to="/dashboard" replace />;
};

const FACTORY_SELECTION_EXEMPT_PATHS = ['/factory/register', '/profile', '/settings'];

/** Multi-factory owners must pick a unit before scoped data loads (requests carry X-Factory-Id). */
const FactorySelectionGate = ({ children }) => {
  const { isLoading, needsSelection } = useActiveFactory();
  const location = useLocation();
  if (isLoading) return <LoadingScreen />;
  if (needsSelection && !FACTORY_SELECTION_EXEMPT_PATHS.includes(location.pathname)) {
    return <Navigate to="/select-factory" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }
  return children;
};

/** Someone who is still signed in goes straight to the dashboard instead of signing in again. */
const GuestRoute = ({ children }) => {
  const { user, loading } = useAuth();
  // Decided once: signing in on the page itself keeps the page's own navigation.
  const [arrivedSignedIn, setArrivedSignedIn] = useState(null);
  if (arrivedSignedIn === null && !loading) setArrivedSignedIn(Boolean(user));
  if (loading || arrivedSignedIn === null) return <LoadingScreen />;
  return arrivedSignedIn ? <Navigate to="/dashboard" replace /> : children;
};

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<GuestRoute><LoginPage /></GuestRoute>} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/" element={<LandingPage />} />
      <Route path="/welcome" element={<Navigate to="/" replace />} />
      <Route path="/ads" element={<AdsWallPage />} />
      <Route path="/directory" element={<FactoryDirectoryPage />} />
      <Route path="/directory/:id" element={<FactoryPublicDetailPage />} />
      <Route path="/shops" element={<ShopsPage />} />
      <Route path="/sms-request" element={<SmsRequestDemoPage />} />
      <Route path="/assembly-portal" element={<FeatureRoute feature="assemblies"><AssemblyPortalPage /></FeatureRoute>} />
      <Route path="/select-factory" element={
        <ProtectedRoute>
          <AdminHostRoute>
            <RoleRoute roles={['FACTORY_OWNER']}>
              <ActiveFactoryProvider>
                <SelectFactoryPage />
              </ActiveFactoryProvider>
            </RoleRoute>
          </AdminHostRoute>
        </ProtectedRoute>
      } />
      
      {/* Signed-in pages share this layout; the address itself belongs to the introduction page. */}
      <Route element={
        <ProtectedRoute>
          <AdminHostRoute>
            <ActiveFactoryProvider>
              <FactorySelectionGate>
                <EmergencyAlarmProvider>
                  <DashboardLayout />
                </EmergencyAlarmProvider>
              </FactorySelectionGate>
            </ActiveFactoryProvider>
          </AdminHostRoute>
        </ProtectedRoute>
      }>
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="about" element={<AboutPage />} />
        <Route path="feedback" element={<FeedbackPage />} />
        <Route path="assemblies" element={
          <FeatureRoute feature="assemblies">
            <RoleRoute roles={['SUPER_ADMIN', 'PARK_MANAGER', 'FACTORY_OWNER', 'EMPLOYEE']}><AssembliesPage /></RoleRoute>
          </FeatureRoute>
        } />
        <Route path="assemblies/companies" element={
          <FeatureRoute feature="assemblies">
            <RoleRoute roles={['SUPER_ADMIN', 'PARK_MANAGER']}><AssemblyCompaniesPage /></RoleRoute>
          </FeatureRoute>
        } />
        <Route path="assemblies/:id" element={
          <FeatureRoute feature="assemblies">
            <RoleRoute roles={['SUPER_ADMIN', 'PARK_MANAGER', 'FACTORY_OWNER', 'EMPLOYEE']}><AssemblyDetailPage /></RoleRoute>
          </FeatureRoute>
        } />
        <Route path="assemblies/:id/hall" element={
          <FeatureRoute feature="assemblies">
            <RoleRoute roles={['SUPER_ADMIN', 'PARK_MANAGER', 'FACTORY_OWNER', 'EMPLOYEE']}><AssemblyHallPage /></RoleRoute>
          </FeatureRoute>
        } />
        
        <Route path="factory/register" element={
          <RoleRoute roles={['FACTORY_OWNER']}>
            <RegisterFactoryPage />
          </RoleRoute>
        } />
        <Route path="factory/staff" element={
          <RoleRoute roles={['FACTORY_OWNER']}>
            <FactoryStaffPage />
          </RoleRoute>
        } />
        <Route path="factory/wallet" element={
          <RoleRoute roles={['SUPER_ADMIN', 'PARK_MANAGER', 'FACTORY_OWNER']}>
            <FactoryWalletPage />
          </RoleRoute>
        } />
        <Route path="market-rates" element={
          <RoleRoute roles={['SUPER_ADMIN', 'PARK_MANAGER', 'FACTORY_OWNER', 'GOVERNMENT_OFFICIAL']}>
            <MarketRatesPage />
          </RoleRoute>
        } />

        <Route path="gate-passes" element={
          <RoleRoute roles={['SUPER_ADMIN', 'PARK_MANAGER', 'FACTORY_OWNER', 'SECURITY_GUARD']}>
            <GatePassesPage />
          </RoleRoute>
        } />
        
        <Route path="invoices" element={
          <RoleRoute roles={['SUPER_ADMIN', 'PARK_MANAGER', 'FACTORY_OWNER', 'GOVERNMENT_OFFICIAL']}>
            <InvoicesPage />
          </RoleRoute>
        } />
        <Route path="invoices/pay/:id" element={
          <RoleRoute roles={['SUPER_ADMIN', 'PARK_MANAGER', 'FACTORY_OWNER']}>
            <InvoicePaymentPage />
          </RoleRoute>
        } />
        
        <Route path="messages" element={<MessagesPage />} />
        <Route path="requests" element={<RequestsPage />} />
        <Route path="requests/new/:type" element={
          <RoleRoute roles={['SUPER_ADMIN', 'PARK_MANAGER', 'FACTORY_OWNER', 'EMPLOYEE']}>
            <NewRequestPage />
          </RoleRoute>
        } />
        <Route path="requests/tools" element={
          <RoleRoute roles={['SUPER_ADMIN', 'PARK_MANAGER', 'FACTORY_OWNER', 'EMPLOYEE']}>
            <RequestToolsPage />
          </RoleRoute>
        } />
        
        <Route path="announcements" element={<AnnouncementsPage />} />
        <Route path="advertisements" element={<AdvertisementsPage />} />
        <Route path="advertisements/new" element={
          <RoleRoute roles={['SUPER_ADMIN', 'PARK_MANAGER', 'FACTORY_OWNER']}>
            <NewAdvertisementPage />
          </RoleRoute>
        } />
        <Route path="advertisements/:id/edit" element={
          <RoleRoute roles={['SUPER_ADMIN', 'PARK_MANAGER', 'FACTORY_OWNER']}>
            <NewAdvertisementPage />
          </RoleRoute>
        } />
        <Route path="emergency" element={<EmergencyPage />} />
        
        {/* Admin Routes */}
        <Route path="admin/factories" element={
          <RoleRoute roles={['SUPER_ADMIN', 'PARK_MANAGER']}>
            <ManageFactoriesPage />
          </RoleRoute>
        } />
        <Route path="admin/finance" element={
          <RoleRoute roles={['SUPER_ADMIN', 'PARK_MANAGER']}>
            <FinanceAccountingPage />
          </RoleRoute>
        } />
        <Route path="admin/invoices" element={
          <RoleRoute roles={['SUPER_ADMIN', 'PARK_MANAGER']}>
            <FinanceAccountingPage />
          </RoleRoute>
        } />
        <Route path="admin/invoices/create" element={
          <RoleRoute roles={['SUPER_ADMIN', 'PARK_MANAGER']}>
            <CreateInvoicePage />
          </RoleRoute>
        } />
        <Route path="admin/gate-passes" element={
          <RoleRoute roles={['SUPER_ADMIN', 'PARK_MANAGER']}>
            <ApproveGatePassesPage />
          </RoleRoute>
        } />
        <Route path="admin/requests" element={
          <RoleRoute roles={['SUPER_ADMIN', 'PARK_MANAGER']}>
            <ApproveRequestsPage />
          </RoleRoute>
        } />
        <Route path="admin/messages" element={
          <RoleRoute roles={['SUPER_ADMIN', 'PARK_MANAGER']}>
            <SendMessagePage />
          </RoleRoute>
        } />
        <Route path="admin/announcements" element={
          <RoleRoute roles={['SUPER_ADMIN', 'PARK_MANAGER']}>
            <ManageAnnouncementsPage />
          </RoleRoute>
        } />
        <Route path="admin/feedback" element={
          <RoleRoute roles={['SUPER_ADMIN', 'PARK_MANAGER']}>
            <FeedbackInboxPage />
          </RoleRoute>
        } />
        <Route path="admin/park-staff" element={
          <RoleRoute roles={['SUPER_ADMIN', 'PARK_MANAGER']}>
            <ParkStaffPage />
          </RoleRoute>
        } />
        <Route path="admin/advertisements" element={
          <RoleRoute roles={['SUPER_ADMIN', 'PARK_MANAGER']}>
            <ApproveAdvertisementsPage />
          </RoleRoute>
        } />
        <Route path="admin/reports" element={
          <RoleRoute roles={['SUPER_ADMIN', 'PARK_MANAGER', 'GOVERNMENT_OFFICIAL']}>
            <ReportsPage />
          </RoleRoute>
        } />
        <Route path="admin/registrations" element={
          <RoleRoute roles={['SUPER_ADMIN', 'PARK_MANAGER', 'FACTORY_OWNER']}>
            <PendingRegistrationsPage />
          </RoleRoute>
        } />
        
        <Route path="company" element={
          <RoleRoute roles={['SUPER_ADMIN', 'PARK_MANAGER', 'COMPANY_OFFICER', 'EMPLOYEE']}>
            <ServiceCompanyPage />
          </RoleRoute>
        } />
        <Route path="guild" element={
          <RoleRoute roles={['SUPER_ADMIN', 'GUILD']}>
            <GuildPage />
          </RoleRoute>
        } />
        <Route path="superadmin/archive" element={
          <RoleRoute roles={['SUPER_ADMIN']}>
            <ArchivePage />
          </RoleRoute>
        } />
        <Route path="superadmin/permissions" element={
          <RoleRoute roles={['SUPER_ADMIN']}>
            <PermissionsPage />
          </RoleRoute>
        } />

        {/* Guard Routes */}
        <Route path="guard/gate-passes" element={
          <RoleRoute roles={['SUPER_ADMIN', 'SECURITY_GUARD']}>
            <GuardGatePassesPage />
          </RoleRoute>
        } />
        <Route path="guard/gate-passes/:id/verify" element={
          <RoleRoute roles={['SUPER_ADMIN', 'SECURITY_GUARD']}>
            <VerifyGatePassPage />
          </RoleRoute>
        } />
        <Route path="guard/scan" element={
          <RoleRoute roles={['SUPER_ADMIN', 'SECURITY_GUARD']}>
            <ScanQrPage />
          </RoleRoute>
        } />
        <Route path="guard/emergency" element={
          <RoleRoute roles={['SUPER_ADMIN', 'SECURITY_GUARD']}>
            <GuardEmergencyPage />
          </RoleRoute>
        } />
        
        {/* SuperAdmin Routes */}
        <Route path="superadmin/parks" element={
          <RoleRoute roles={['SUPER_ADMIN']}>
            <ManageParksPage />
          </RoleRoute>
        } />
        <Route path="superadmin/users" element={
          <RoleRoute roles={['SUPER_ADMIN']}>
            <ManageUsersPage />
          </RoleRoute>
        } />
        <Route path="superadmin/advertisements" element={
          <RoleRoute roles={['SUPER_ADMIN']}>
            <SuperAdminAdsPage />
          </RoleRoute>
        } />
        <Route path="superadmin/ad-categories" element={
          <RoleRoute roles={['SUPER_ADMIN']}>
            <ManageAdCategoriesPage />
          </RoleRoute>
        } />
        <Route path="superadmin/settings" element={
          <RoleRoute roles={['SUPER_ADMIN']}>
            <SystemSettingsPage />
          </RoleRoute>
        } />
        {/* Older link to the SMS page: same settings center, SMS tab. */}
        <Route path="superadmin/sms-config" element={
          <RoleRoute roles={['SUPER_ADMIN']}>
            <SystemSettingsPage defaultTab="sms" />
          </RoleRoute>
        } />
        <Route path="superadmin/banners" element={
          <RoleRoute roles={['SUPER_ADMIN']}>
            <ManageBannersPage />
          </RoleRoute>
        } />
        
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <NotificationProvider>
          <OfflineBanner />
          <Router>
            <AuthProvider>
              <ScrollToTop />
              <PagePreloader />
              <TableCellLabels />
              <DeviceNotifications />
              <RouteSeo />
              <Suspense fallback={<LoadingScreen />}>
                <AppRoutes />
              </Suspense>
            </AuthProvider>
          </Router>
          <InstallPrompt />
        </NotificationProvider>
      </ThemeProvider>
      {import.meta.env.DEV && <ReactQueryDevtools initialIsOpen={false} />}
    </QueryClientProvider>
  );
}
