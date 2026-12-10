import { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { AuthProvider, useAuth } from './providers/AuthProvider';
import { ActiveFactoryProvider, useActiveFactory } from './providers/ActiveFactoryProvider';
import { NotificationProvider } from './providers/NotificationProvider';
import { EmergencyAlarmProvider } from './providers/EmergencyAlarmProvider';
import { ThemeProvider } from './providers/ThemeProvider';
import { LoadingScreen } from './components/common/LoadingScreen';
import { OfflineBanner } from './components/common/OfflineBanner';
import { InstallPrompt } from './components/common/InstallPrompt';
import { DashboardLayout } from './layouts/DashboardLayout';
import { useFeatures } from './hooks/useFeatures';

const LoginPage = lazy(() => import('./pages/auth/LoginPage'));
const RegisterPage = lazy(() => import('./pages/auth/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('./pages/auth/ForgotPasswordPage'));
const LandingPage = lazy(() => import('./pages/public/LandingPage'));
const AdsWallPage = lazy(() => import('./pages/advertisements/AdsWallPage'));
const FeedbackPage = lazy(() => import('./pages/feedback/FeedbackPage'));
const FactoryDirectoryPage = lazy(() => import('./pages/public/FactoryDirectoryPage'));
const FactoryPublicDetailPage = lazy(() => import('./pages/public/FactoryPublicDetailPage'));
const ShopsPage = lazy(() => import('./pages/public/ShopsPage'));
const SmsRequestDemoPage = lazy(() => import('./pages/public/SmsRequestDemoPage'));
const DashboardPage = lazy(() => import('./pages/dashboard/DashboardPage'));
const RegisterFactoryPage = lazy(() => import('./pages/factory/RegisterFactoryPage'));
const FactoryStaffPage = lazy(() => import('./pages/factory/FactoryStaffPage'));
const FactoryWalletPage = lazy(() => import('./pages/factory/FactoryWalletPage'));
const MarketRatesPage = lazy(() => import('./pages/market/MarketRatesPage'));
const ScanQrPage = lazy(() => import('./pages/guard/ScanQrPage'));
const ProfilePage = lazy(() => import('./pages/profile/ProfilePage'));
const SettingsPage = lazy(() => import('./pages/settings/SettingsPage'));
const AboutPage = lazy(() => import('./pages/AboutPage'));
const GatePassesPage = lazy(() => import('./pages/gate-passes/GatePassesPage'));
const InvoicesPage = lazy(() => import('./pages/invoices/InvoicesPage'));
const InvoicePaymentPage = lazy(() => import('./pages/invoices/InvoicePaymentPage'));
const MessagesPage = lazy(() => import('./pages/messages/MessagesPage'));
const RequestsPage = lazy(() => import('./pages/requests/RequestsPage'));
const NewRequestPage = lazy(() => import('./pages/requests/NewRequestPage'));
const RequestToolsPage = lazy(() => import('./pages/requests/RequestToolsPage'));
const AnnouncementsPage = lazy(() => import('./pages/announcements/AnnouncementsPage'));
const AdvertisementsPage = lazy(() => import('./pages/advertisements/AdvertisementsPage'));
const NewAdvertisementPage = lazy(() => import('./pages/advertisements/NewAdvertisementPage'));
const EmergencyPage = lazy(() => import('./pages/emergency/EmergencyPage'));
const ManageFactoriesPage = lazy(() => import('./pages/admin/ManageFactoriesPage'));
const FinanceAccountingPage = lazy(() => import('./pages/admin/FinanceAccountingPage'));
const CreateInvoicePage = lazy(() => import('./pages/admin/CreateInvoicePage'));
const ApproveGatePassesPage = lazy(() => import('./pages/admin/ApproveGatePassesPage'));
const ApproveRequestsPage = lazy(() => import('./pages/admin/ApproveRequestsPage'));
const SendMessagePage = lazy(() => import('./pages/admin/SendMessagePage'));
const ManageAnnouncementsPage = lazy(() => import('./pages/admin/ManageAnnouncementsPage'));
const FeedbackInboxPage = lazy(() => import('./pages/admin/FeedbackInboxPage'));
const ParkStaffPage = lazy(() => import('./pages/admin/ParkStaffPage'));
const ApproveAdvertisementsPage = lazy(() => import('./pages/admin/ApproveAdvertisementsPage'));
const ReportsPage = lazy(() => import('./pages/admin/ReportsPage'));
const PendingRegistrationsPage = lazy(() => import('./pages/admin/PendingRegistrationsPage'));
const GuardGatePassesPage = lazy(() => import('./pages/guard/GuardGatePassesPage'));
const VerifyGatePassPage = lazy(() => import('./pages/guard/VerifyGatePassPage'));
const GuardEmergencyPage = lazy(() => import('./pages/guard/GuardEmergencyPage'));
const ManageParksPage = lazy(() => import('./pages/superadmin/ManageParksPage'));
const ManageUsersPage = lazy(() => import('./pages/superadmin/ManageUsersPage'));
const SuperAdminAdsPage = lazy(() => import('./pages/superadmin/SuperAdminAdsPage'));
const ManageAdCategoriesPage = lazy(() => import('./pages/superadmin/ManageAdCategoriesPage'));
const SmsConfigPage = lazy(() => import('./pages/superadmin/SmsConfigPage'));
const ManageBannersPage = lazy(() => import('./pages/superadmin/ManageBannersPage'));
const SelectFactoryPage = lazy(() => import('./pages/factory/SelectFactoryPage'));
const AssembliesPage = lazy(() => import('./pages/assemblies/AssembliesPage'));
const AssemblyCompaniesPage = lazy(() => import('./pages/assemblies/AssemblyCompaniesPage'));
const AssemblyDetailPage = lazy(() => import('./pages/assemblies/AssemblyDetailPage'));
const AssemblyHallPage = lazy(() => import('./pages/assemblies/AssemblyHallPage'));
const AssemblyPortalPage = lazy(() => import('./pages/assemblies/AssemblyPortalPage'));

const queryClient = new QueryClient({ 
  defaultOptions: { 
    queries: { retry: 1, refetchOnWindowFocus: false } 
  } 
});

const ProtectedRoute = ({ children }) => {
  const { user, loading } = useAuth();
  return loading ? <LoadingScreen /> : user ? children : <Navigate to="/welcome" replace />;
};

const RoleRoute = ({ roles, children }) => {
  const { user } = useAuth();
  return roles.includes(user?.role) ? children : <Navigate to="/dashboard" replace />;
};

const AdminHostRoute = ({ children }) => {
  const { user } = useAuth();
  const isAdminHost = typeof window !== 'undefined' && window.location.hostname.startsWith('admin.');
  return !isAdminHost || user?.role === 'SUPER_ADMIN' ? children : <Navigate to="/dashboard" replace />;
};

/** Optional modules switched off in the backend .env do not exist in the UI either. */
const FeatureRoute = ({ feature, children }) => {
  const { features, isLoading } = useFeatures();
  if (isLoading) return <LoadingScreen />;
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

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/welcome" element={<LandingPage />} />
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
      
      <Route path="/" element={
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
        <Route index element={<Navigate to="/dashboard" replace />} />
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
        <Route path="superadmin/sms-config" element={
          <RoleRoute roles={['SUPER_ADMIN']}>
            <SmsConfigPage />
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
