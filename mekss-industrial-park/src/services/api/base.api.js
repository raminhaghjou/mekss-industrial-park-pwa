import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';

// Create axios instance
const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

let refreshPromise = null;

export const ACTIVE_FACTORY_STORAGE_KEY = 'activeFactoryId';
export const ACTIVE_FACTORY_HEADER = 'X-Factory-Id';
/** Set at sign-in for factory owners; cleared once a unit is picked on /select-factory. */
export const FACTORY_SELECTION_PENDING_KEY = 'factorySelectionPending';
/** The signed-in person as last seen, so a start without network does not look like a sign-out. */
export const SESSION_USER_KEY = 'sessionUser';

const clearSession = () => {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
  localStorage.removeItem(SESSION_USER_KEY);
};

/** Only the server saying "no" ends a session; no network or a restarting server does not. */
export const isSessionRejected = (error) => [400, 401, 403].includes(error?.response?.status);

export const refreshSession = () => {
  if (refreshPromise) return refreshPromise;
  const refreshToken = localStorage.getItem('refreshToken');
  if (!refreshToken) return Promise.reject(new Error('Refresh token is unavailable'));

  const rotate = () => {
    // Another open tab may have rotated the token while this one waited: its pair is the valid one.
    if (localStorage.getItem('refreshToken') !== refreshToken && localStorage.getItem('accessToken')) {
      return localStorage.getItem('accessToken');
    }
    return axios.post(`${API_BASE_URL}/auth/refresh`, { refreshToken }).then(({ data }) => {
      const { accessToken, refreshToken: rotatedRefreshToken } = data;
      if (typeof accessToken !== 'string' || typeof rotatedRefreshToken !== 'string') {
        throw new Error('Invalid token refresh response');
      }
      // localStorage writes are synchronous; no other interceptor task can observe
      // the pair between these writes before this promise resolves.
      localStorage.setItem('accessToken', accessToken);
      localStorage.setItem('refreshToken', rotatedRefreshToken);
      return accessToken;
    });
  };
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  refreshPromise = (locks ? locks.request('karoum-session-refresh', rotate) : Promise.resolve(rotate()))
    .finally(() => {
      refreshPromise = null;
    });
  return refreshPromise;
};

// Request interceptor
apiClient.interceptors.request.use(
  (config) => {
    const method = (config.method || 'get').toLowerCase();
    // Block mutations while offline instead of letting them appear to
    // "succeed" locally or queue for silent background replay; the caller's
    // error handler surfaces this as an explicit non-mutating failure.
    if (method !== 'get' && typeof navigator !== 'undefined' && navigator.onLine === false) {
      return Promise.reject(new axios.Cancel('Offline: mutation blocked until reconnect'));
    }
    const token = localStorage.getItem('accessToken');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    // Multi-factory owners: the server narrows data to this factory after verifying ownership.
    const activeFactoryId = localStorage.getItem(ACTIVE_FACTORY_STORAGE_KEY);
    if (activeFactoryId && !(/** @type {any} */ (config)).skipActiveFactory) {
      config.headers[ACTIVE_FACTORY_HEADER] = activeFactoryId;
    }
    // FormData must keep its multipart boundary; drop JSON default.
    if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
      if (config.headers) {
        delete config.headers['Content-Type'];
        delete config.headers['content-type'];
      }
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

/**
 * Credential endpoints answer 401 for a wrong password/OTP; that is a form error for the
 * caller to show, not an expired session to refresh (or a reason to reload /login).
 */
const SESSIONLESS_AUTH_PATH = /\/auth\/(login|register|refresh|logout|check-phone|otp\/|password\/)/;
export const isSessionlessAuthRequest = (url) => SESSIONLESS_AUTH_PATH.test(String(url || ''));

// Response interceptor
apiClient.interceptors.response.use(
  (response) => {
    return response;
  },
  async (error) => {
    const originalRequest = error.config;

    // If error is 401 and we haven't retried yet
    if (
      error.response?.status === 401
      && originalRequest
      && !originalRequest._retry
      && !isSessionlessAuthRequest(originalRequest.url)
    ) {
      originalRequest._retry = true;

      try {
        const accessToken = await refreshSession();
        originalRequest.headers = originalRequest.headers || {};
        originalRequest.headers.Authorization = `Bearer ${accessToken}`;
        return apiClient(originalRequest);
      } catch (refreshError) {
        // A single shared refresh failure invalidates the session. Concurrent
        // requests never clear a token pair written by another refresh attempt.
        if (isSessionRejected(refreshError) || !localStorage.getItem('refreshToken')) {
          clearSession();
          if (typeof window !== 'undefined') window.location.href = '/login';
        }
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

export default apiClient;