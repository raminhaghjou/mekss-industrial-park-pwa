import apiClient from './base.api';

export const settingsApi = {
  getGatePassWallet: () => apiClient.get('/settings/gate-pass-wallet'),
  updateGatePassWallet: (requireWalletBalance) =>
    apiClient.patch('/settings/gate-pass-wallet', { requireWalletBalance }),
  // Super-admin settings center (تنظیمات سامانه)
  getPayment: () => apiClient.get('/settings/payment'),
  updatePayment: (payload) => apiClient.put('/settings/payment', payload),
  getAssemblies: () => apiClient.get('/settings/assemblies'),
  updateAssemblies: (payload) => apiClient.put('/settings/assemblies', payload),
  getAds: () => apiClient.get('/settings/ads'),
  updateAds: (payload) => apiClient.put('/settings/ads', payload),
  getGeneral: () => apiClient.get('/settings/general'),
  updateGeneral: (payload) => apiClient.put('/settings/general', payload),
};
