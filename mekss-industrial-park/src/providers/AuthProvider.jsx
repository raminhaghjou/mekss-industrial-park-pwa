import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { authApi } from '../services/api/auth.api';
import { getErrorMessage } from '../utils/apiError';
import { ACTIVE_FACTORY_STORAGE_KEY, FACTORY_SELECTION_PENDING_KEY, SESSION_USER_KEY, isSessionRejected } from '../services/api/base.api';
import { unsubscribeDevice } from '../services/push';

const AuthContext = createContext(null);

const storedUser = () => {
  try { return JSON.parse(localStorage.getItem(SESSION_USER_KEY) || 'null'); } catch { return null; }
};
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};

/** Shows a page as the role whose data scope a granted permission lends; the real role is kept. */
export const LentRole = ({ role, children }) => {
  const auth = useAuth();
  const value = { ...auth, user: { ...auth.user, role, actualRole: auth.user.role }, hasRole: (wanted) => wanted === role };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const clearSession = useCallback(() => {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem(ACTIVE_FACTORY_STORAGE_KEY);
    localStorage.removeItem(FACTORY_SELECTION_PENDING_KEY);
    localStorage.removeItem(SESSION_USER_KEY);
    setUser(null);
    queryClient.clear();
  }, [queryClient]);
  const setSession = ({ accessToken, refreshToken, user: nextUser }) => {
    localStorage.setItem('accessToken', accessToken);
    localStorage.setItem('refreshToken', refreshToken);
    setUser(nextUser);
  };
  /** A fresh sign-in starts clean; factory owners with several units pick one on /select-factory. */
  const beginSignedInSession = (data) => {
    localStorage.removeItem(ACTIVE_FACTORY_STORAGE_KEY);
    if (data?.user?.role === 'FACTORY_OWNER') localStorage.setItem(FACTORY_SELECTION_PENDING_KEY, '1');
    else localStorage.removeItem(FACTORY_SELECTION_PENDING_KEY);
    queryClient.clear();
    setSession(data);
  };
  const checkAuth = useCallback(async () => {
    try {
      if (!localStorage.getItem('accessToken')) return;
      const response = await authApi.getProfile();
      setUser(response.data);
    } catch (error) {
      // Offline or a restarting server: stay signed in with what was last known.
      const known = isSessionRejected(error) ? null : storedUser();
      if (known) setUser(known);
      else if (isSessionRejected(error)) clearSession();
    } finally {
      setLoading(false);
    }
  }, [clearSession]);
  useEffect(() => { checkAuth(); }, [checkAuth]);
  useEffect(() => {
    if (user) localStorage.setItem(SESSION_USER_KEY, JSON.stringify(user));
  }, [user]);

  const login = async (credentials) => {
    try {
      const { data } = await authApi.login(credentials);
      beginSignedInSession(data);
      return { success: true, mustChangePassword: Boolean(data.mustChangePassword || data.user?.mustChangePassword) };
    } catch (error) {
      return { success: false, error: getErrorMessage(error, 'ورود ناموفق بود. لطفاً اطلاعات را بررسی کنید.') };
    }
  };
  const register = async (userData) => {
    try {
      const { data } = await authApi.register(userData);
      navigate('/login');
      return { success: true, message: data.message || 'ثبت‌نام انجام شد؛ حساب شما پس از تأیید فعال می‌شود.' };
    } catch (error) {
      return { success: false, error: getErrorMessage(error, 'ثبت‌نام ناموفق بود. لطفاً دوباره تلاش کنید.') };
    }
  };
  const logout = async () => {
    await unsubscribeDevice();
    const refreshToken = localStorage.getItem('refreshToken');
    try { if (refreshToken) await authApi.logout(refreshToken); } catch { /* local logout remains valid when offline */ }
    clearSession();
    navigate('/login');
  };
  const refreshAccessToken = async () => {
    const refreshToken = localStorage.getItem('refreshToken');
    if (!refreshToken) throw new Error('No refresh token available');
    try {
      const { data } = await authApi.refreshToken({ refreshToken });
      setSession(data);
      return data.accessToken;
    } catch (error) {
      if (isSessionRejected(error)) { clearSession(); navigate('/login'); }
      throw error;
    }
  };
  const sendOtp = async (phoneNumber) => {
    try { await authApi.sendOtp({ phoneNumber }); return { success: true }; }
    catch (error) { return { success: false, error: getErrorMessage(error, 'ارسال رمز یک‌بار مصرف ناموفق بود.') }; }
  };
  const verifyOtp = async (phoneNumber, otp) => {
    try { const { data } = await authApi.verifyOtp({ phoneNumber, otp }); beginSignedInSession(data); return { success: true, data }; }
    catch (error) { return { success: false, error: getErrorMessage(error, 'رمز یک‌بار مصرف نامعتبر است.') }; }
  };
  const refreshProfile = useCallback(async () => {
    const response = await authApi.getProfile();
    setUser(response.data);
    return response.data;
  }, []);
  /** The server revokes every session on a password change and returns a fresh pair for this device. */
  const changePassword = async (payload) => {
    const { data } = await authApi.changePassword(payload);
    if (data?.accessToken && data?.refreshToken) {
      localStorage.setItem('accessToken', data.accessToken);
      localStorage.setItem('refreshToken', data.refreshToken);
    }
    return refreshProfile();
  };

  return <AuthContext.Provider value={{ user, loading, login, register, logout, refreshAccessToken, sendOtp, verifyOtp, refreshProfile, changePassword, hasRole: (role) => user?.role === role, checkAuth }}>{children}</AuthContext.Provider>;
};
