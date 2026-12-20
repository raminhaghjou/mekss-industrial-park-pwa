import apiClient from './base.api';

export const publicApi = {
  getAnnouncements: () => apiClient.get('/public/announcements'),
  getFeaturedAdvertisements: () => apiClient.get('/public/advertisements/featured'),
  getMarketRates: () => apiClient.get('/market-rates'),
  getParks: () => apiClient.get('/public/parks'),
  getFactories: () => apiClient.get('/public/factories'),
  getFactory: (id) => apiClient.get(`/public/factories/${id}`),
  getShops: () => apiClient.get('/public/shops'),
  getCaptcha: () => apiClient.get('/public/captcha'),
  submitSmsRequest: (data) => apiClient.post('/public/sms-requests', data),
  getSiteInfo: () => apiClient.get('/public/site-info'),
  getAdSlot: (slot, parkId) => apiClient.get(`/public/ad-slots/${slot}`, { params: parkId ? { parkId } : {} }),
  recordAdClick: (slot, id) => apiClient.post(`/public/ad-slots/${slot}/${id}/click`),
};
