import apiClient from './base.api';

export const userApi = {
  getUsers: (params) => apiClient.get('/users', { params }),
  getUser: (id) => apiClient.get(`/users/${id}`),
  getPendingRegistrations: () => apiClient.get('/users/pending-registrations'),
  approveRegistration: (id, data = {}) => apiClient.post(`/users/${id}/approve-registration`, data),
  rejectRegistration: (id, reason) => apiClient.post(`/users/${id}/reject-registration`, { reason }),
  createUser: (data) => apiClient.post('/users', data),
  updateUser: (id, data) => apiClient.patch(`/users/${id}`, data),
  /** `force` archives an account whose history blocks a plain delete. */
  deleteUser: (id, { force = false } = {}) => (force
    ? apiClient.delete(`/users/${id}`, { params: { force: true } })
    : apiClient.delete(`/users/${id}`)),
  getDeletionImpact: (id) => apiClient.get(`/users/${id}/deletion-impact`),
  getRoleImpact: (id, role) => apiClient.get(`/users/${id}/role-impact`, { params: { role } }),
  activateUser: (id) => apiClient.post(`/users/${id}/activate`),
  deactivateUser: (id) => apiClient.post(`/users/${id}/deactivate`),
  resetPassword: (id, newPassword) => apiClient.post(`/users/${id}/reset-password`, { newPassword }),
};
