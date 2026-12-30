import apiClient from './base.api';

export const organizationApi = {
  companyParks: () => apiClient.get('/organizations/company-parks'),
  company: (parkId) => apiClient.get(`/organizations/company/${parkId}`),
  saveCompanyProfile: (parkId, data) => apiClient.put(`/organizations/company/${parkId}/profile`, data),
  saveCompanyOfficer: (parkId, data, id) => (id
    ? apiClient.put(`/organizations/company/${parkId}/officers/${id}`, data)
    : apiClient.post(`/organizations/company/${parkId}/officers`, data)),
  endCompanyOfficer: (parkId, id, data) => apiClient.post(`/organizations/company/${parkId}/officers/${id}/end`, data),
  addCompanyDocument: (parkId, data) => apiClient.post(`/organizations/company/${parkId}/documents`, data),

  guild: () => apiClient.get('/organizations/guild'),
  saveGuildProfile: (data) => apiClient.put('/organizations/guild/profile', data),
  saveGuildOfficer: (data, id) => (id
    ? apiClient.put(`/organizations/guild/officers/${id}`, data)
    : apiClient.post('/organizations/guild/officers', data)),
  endGuildOfficer: (id, data) => apiClient.post(`/organizations/guild/officers/${id}/end`, data),
  addGuildDocument: (data) => apiClient.post('/organizations/guild/documents', data),
  guildParks: () => apiClient.get('/organizations/guild/parks'),
  guildUsers: () => apiClient.get('/organizations/guild/users'),
  createGuildUser: (data) => apiClient.post('/organizations/guild/users', data),
  updateGuildUser: (id, data) => apiClient.patch(`/organizations/guild/users/${id}`, data),
  deleteGuildUser: (id) => apiClient.delete(`/organizations/guild/users/${id}`),
  guildUserPermissions: (id) => apiClient.get(`/organizations/guild/users/${id}/permissions`),
  setGuildUserPermissions: (id, changes) => apiClient.put(`/organizations/guild/users/${id}/permissions`, { changes }),
};

export const permissionsApi = {
  mine: () => apiClient.get('/me/permissions'),
  roles: () => apiClient.get('/permissions/roles'),
  setRole: (role, changes) => apiClient.put(`/permissions/roles/${role}`, { changes }),
  user: (id) => apiClient.get(`/permissions/users/${id}`),
  setUser: (id, changes) => apiClient.put(`/permissions/users/${id}`, { changes }),
  createRole: (data) => apiClient.post('/permissions/custom-roles', data),
  updateRole: (id, data) => apiClient.patch(`/permissions/custom-roles/${id}`, data),
  deleteRole: (id) => apiClient.delete(`/permissions/custom-roles/${id}`),
  setCustomRole: (id, changes) => apiClient.put(`/permissions/custom-roles/${id}/permissions`, { changes }),
  assignRole: (userId, accessRoleId) => apiClient.put(`/permissions/users/${userId}/custom-role`, { accessRoleId }),
};

export const reportsApi = {
  overview: (parkId) => apiClient.get('/reports/overview', { params: parkId ? { parkId } : undefined }),
};

export const archiveApi = {
  list: (params) => apiClient.get('/archive-records', { params }),
};
