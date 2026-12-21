import apiClient from './base.api';

export const bannerApi = {
  getActive: () => apiClient.get('/banners/active'),
  getManaged: () => apiClient.get('/banners/managed'),
  create: (data) => apiClient.post('/banners/managed', data),
  update: (id, data) => apiClient.put(`/banners/managed/${id}`, data),
  remove: (id) => apiClient.delete(`/banners/managed/${id}`),
  recordClick: (id) => apiClient.post(`/banners/${id}/click`),
};

/** Same rule as the backend DTO: https:// URLs or internal paths starting with a single `/`. */
const BANNER_LINK = /^(https:\/\/[^\s<>"'\\]+|\/(?![/\\])[^\s<>"'\\]*)$/;

/** Direction marks and zero-width characters phone keyboards slip into fields on RTL pages. */
const INVISIBLE = /[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;

/**
 * Cleans a typed link: drops invisible characters, lower-cases the scheme (keyboards capitalise
 * "Https"), upgrades http:// and adds https:// to a bare domain such as "rafixai.com".
 */
export const normalizeBannerLink = (value) => {
  let link = String(value || '').replace(INVISIBLE, '').trim();
  if (!link) return '';
  link = link.replace(/^[a-z]+:\/\//i, (scheme) => scheme.toLowerCase());
  if (link.startsWith('http://')) link = `https://${link.slice(7)}`;
  if (!link.startsWith('https://') && !link.startsWith('/') && /^[\w-]+(\.[\w-]+)+([/?#].*)?$/.test(link)) link = `https://${link}`;
  return link;
};

export const isAllowedBannerLink = (value) => {
  const link = normalizeBannerLink(value);
  return !link || BANNER_LINK.test(link);
};

export const isExternalBannerLink = (value) => /^https:\/\//.test(String(value || '').trim());

export default bannerApi;
