import axios from 'axios';
import apiClient from './base.api';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';

/** Assembly-scoped SMS sign-in (representatives, attorneys, board members without an account). */
export const PORTAL_TOKEN_KEY = 'assemblyPortalToken';
export const PORTAL_ASSEMBLY_KEY = 'assemblyPortalAssemblyId';

export const portalSession = {
  token: () => sessionStorage.getItem(PORTAL_TOKEN_KEY),
  assemblyId: () => sessionStorage.getItem(PORTAL_ASSEMBLY_KEY),
  save: (token, assemblyId) => {
    sessionStorage.setItem(PORTAL_TOKEN_KEY, token);
    sessionStorage.setItem(PORTAL_ASSEMBLY_KEY, assemblyId);
  },
  clear: () => {
    sessionStorage.removeItem(PORTAL_TOKEN_KEY);
    sessionStorage.removeItem(PORTAL_ASSEMBLY_KEY);
  },
};

/** Separate client: a portal token must never be mixed with (or refreshed like) a user session. */
export const portalClient = axios.create({ baseURL: API_BASE_URL, timeout: 30000, headers: { 'Content-Type': 'application/json' } });
portalClient.interceptors.request.use((config) => {
  const token = portalSession.token();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
portalClient.interceptors.response.use(
  (response) => response,
  (error) => {
    // Temporary access ended (session closed or published): drop the token, the page asks to sign in again.
    if (error.response?.status === 401) portalSession.clear();
    return Promise.reject(error);
  },
);

/** Unique id per user action; a retried request with the same id never records a second vote. */
export const newRequestId = () => {
  const random = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
  return random.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
};

/**
 * Every assembly endpoint, bound to a client: the signed-in user's (apiClient) or the
 * assembly portal's. Return values are axios promises, like the other API modules.
 * @param {import('axios').AxiosInstance} client
 */
export const createAssemblyApi = (client) => {
  const base = (id) => `/assemblies/${id}`;
  return {
    // file
    list: () => client.get('/assemblies'),
    create: (payload) => client.post('/assemblies', payload),
    detail: (id) => client.get(base(id)),
    hall: (id) => client.get(`${base(id)}/hall`),
    update: (id, payload) => client.patch(base(id), payload),
    cancel: (id, reason) => client.post(`${base(id)}/cancel`, { reason }),
    operatorCandidates: (id) => client.get(`${base(id)}/operator-candidates`),
    setOperators: (id, userIds) => client.put(`${base(id)}/operators`, { userIds }),
    addAgenda: (id, payload) => client.post(`${base(id)}/agenda`, payload),
    updateAgenda: (id, itemId, payload) => client.put(`${base(id)}/agenda/${itemId}`, payload),
    removeAgenda: (id, itemId) => client.delete(`${base(id)}/agenda/${itemId}`),
    attachDocument: (id, payload) => client.post(`${base(id)}/documents`, payload),
    documentBlob: (id, documentId) => client.get(`${base(id)}/documents/${documentId}/content`, { responseType: 'blob', timeout: 120000 }),
    lock: (id) => client.post(`${base(id)}/lock`),
    noQuorumReport: (id, reason) => client.post(`${base(id)}/no-quorum-report`, { reason }),

    // admission
    roster: (id) => client.get(`${base(id)}/roster`),
    startAdmission: (id) => client.post(`${base(id)}/admission/start`),
    closeAdmission: (id) => client.post(`${base(id)}/admission/close`),
    admit: (id, payload) => client.post(`${base(id)}/attendance`, payload),
    resendProxyCode: (id, seatId) => client.post(`${base(id)}/attendance/${seatId}/resend-code`),
    confirmProxyCode: (id, seatId, code) => client.post(`${base(id)}/attendance/${seatId}/confirm-code`, { code }),
    approveProxy: (id, seatId) => client.post(`${base(id)}/attendance/${seatId}/approve`),
    exitSeat: (id, seatId, reason) => client.post(`${base(id)}/attendance/${seatId}/exit`, { reason }),
    confirmSeatDetails: (id, seatId) => client.post(`${base(id)}/attendance/${seatId}/confirm-details`),
    objection: (id, seatId, text) => client.post(`${base(id)}/attendance/${seatId}/objection`, { text }),

    // board, controller, decisions
    setBoardMember: (id, role, payload) => client.put(`${base(id)}/board/${role}`, payload),
    acceptBoardRole: (id, role) => client.post(`${base(id)}/board/${role}/accept`),
    recordDecision: (id, payload) => client.post(`${base(id)}/decisions`, payload),
    confirmDecision: (id, decisionId) => client.post(`${base(id)}/decisions/${decisionId}/confirm`),
    rejectDecision: (id, decisionId, reason) => client.post(`${base(id)}/decisions/${decisionId}/reject`, { reason }),
    setConnection: (id, status, note) => client.post(`${base(id)}/connection`, { status, note: note || undefined }),
    suspend: (id, reason) => client.post(`${base(id)}/suspend`, { reason }),

    // checklists and review
    updateChecklist: (id, itemId, payload) => client.patch(`${base(id)}/checklist/${itemId}`, payload),
    confirmCeremony: (id, comment) => client.post(`${base(id)}/ceremony/confirm`, { comment: comment || undefined }),
    enterAgenda: (id, itemId, comment) => client.post(`${base(id)}/agenda/${itemId}/enter`, { comment: comment || undefined }),
    closeAgenda: (id, itemId, comment) => client.post(`${base(id)}/agenda/${itemId}/close`, { comment: comment || undefined }),
    deliberation: (id, itemId, payload) => client.patch(`${base(id)}/agenda/${itemId}/deliberation`, payload),
    followUps: (id, itemId, followUps) => client.put(`${base(id)}/agenda/${itemId}/follow-ups`, { followUps }),

    // voting
    openRound: (id, itemId, durationMinutes) => client.post(`${base(id)}/agenda/${itemId}/rounds`, { durationMinutes }),
    ballots: (id) => client.get(`${base(id)}/ballots`),
    vote: (id, roundId, payload) => client.post(`${base(id)}/rounds/${roundId}/votes`, payload),
    roundProgress: (id, roundId) => client.get(`${base(id)}/rounds/${roundId}/progress`),
    closeRound: (id, roundId) => client.post(`${base(id)}/rounds/${roundId}/close`),
    confirmResult: (id, roundId, comment) => client.post(`${base(id)}/rounds/${roundId}/confirm`, { comment: comment || undefined }),

    // publication and minutes
    publish: (id) => client.post(`${base(id)}/publish`),
    minutes: (id) => client.get(`${base(id)}/minutes`),
    generateMinutes: (id, draftFileId) => client.post(`${base(id)}/minutes`, { draftFileId: draftFileId || undefined }),
    minutesContent: (id, minutesId) => client.get(`${base(id)}/minutes/${minutesId}`),
    confirmMinutes: (id, minutesId, comment) => client.post(`${base(id)}/minutes/${minutesId}/confirm`, { comment: comment || undefined }),
    signedMinutes: (id, minutesId, signedFileId) => client.post(`${base(id)}/minutes/${minutesId}/signed`, { signedFileId }),
    minutesRegistry: (id, minutesId, payload) => client.post(`${base(id)}/minutes/${minutesId}/registry`, payload),
    minutesDocx: (id, minutesId) => client.get(`${base(id)}/minutes/${minutesId}/docx`, { responseType: 'blob', timeout: 120000 }),
  };
};

export const assemblyApi = createAssemblyApi(apiClient);
export const portalAssemblyApi = createAssemblyApi(portalClient);

/** Company profile, rules and member registry (association and company managers). */
export const assemblyRegistryApi = {
  companies: () => apiClient.get('/assembly-companies'),
  company: (parkId) => apiClient.get(`/assembly-companies/${parkId}`),
  saveCompany: (parkId, payload) => apiClient.put(`/assembly-companies/${parkId}`, payload),
  confirmRules: (parkId) => apiClient.post(`/assembly-companies/${parkId}/confirm-rules`),
  members: (parkId) => apiClient.get(`/assembly-companies/${parkId}/members`),
  createMember: (parkId, payload) => apiClient.post(`/assembly-companies/${parkId}/members`, payload),
  updateMember: (memberId, payload) => apiClient.put(`/assembly-companies/members/${memberId}`, payload),
  importFactories: (parkId) => apiClient.post(`/assembly-companies/${parkId}/members/import-factories`),
};

export const assemblyPortalAuthApi = {
  request: (phone) => portalClient.post('/assembly-portal/request', { phone }),
  verify: (phone, code, assemblyId) => portalClient.post('/assembly-portal/verify', { phone, code, assemblyId: assemblyId || undefined }),
  logout: () => portalClient.post('/assembly-portal/logout'),
};

export const featuresApi = {
  get: () => apiClient.get('/features'),
};
