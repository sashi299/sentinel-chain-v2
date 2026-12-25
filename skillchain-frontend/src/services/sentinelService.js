import api from './api'

// Credentials & Schemas
export const listSchemas = () => api.get('/api/credentials/schemas')
export const issueVC = (payload) => api.post('/api/credentials/issue', payload)
export const listIssuedVCs = () => api.get('/api/credentials/issued')
export const getWalletVCs = () => api.get('/api/credentials/wallet')
export const revokeVC = (id, reason) => api.post(`/api/credentials/${id}/revoke`, { reason })
export const verifyVC = (payload) => api.post('/api/credentials/verify', payload)

// Encrypted Documents & AI Extraction
export const uploadDocument = (formData) =>
  api.post('/api/documents/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } })
export const listMyDocuments = () => api.get('/api/documents/my')
export const reviewDocument = (id, reviewed_fields) =>
  api.patch(`/api/documents/${id}/review`, { reviewed_fields })
export const deleteDocument = (id) => api.delete(`/api/documents/${id}`)
export const downloadDocumentBlob = (id) =>
  api.get(`/api/documents/${id}/download`, { responseType: 'blob' })

// Consent, Verification Requests & Short-Lived QR
export const createVerificationRequest = (payload) => api.post('/api/consent/requests', payload)
export const getIncomingRequests = () => api.get('/api/consent/requests/incoming')
export const getOutgoingRequests = () => api.get('/api/consent/requests/outgoing')
export const approveRequest = (id, payload) => api.post(`/api/consent/requests/${id}/approve`, payload)
export const denyRequest = (id) => api.post(`/api/consent/requests/${id}/deny`)
export const cancelRequest = (id) => api.post(`/api/consent/requests/${id}/cancel`)
export const redeemPresentation = (presentation_token) =>
  api.post('/api/consent/presentations/redeem', { presentation_token })
export const createSelfShareQR = (payload) => api.post('/api/consent/self-share', payload)
export const createDocumentShareQR = (payload) => api.post('/api/consent/self-share-document', payload)
export const redeemIssuerPresentation = (presentation_token) =>
  api.post('/api/consent/presentations/redeem-issuer', { presentation_token })
export const redeemPublicPresentation = (presentation_token) =>
  api.post('/api/consent/presentations/redeem-public', { presentation_token })
export const getConsentHistory = () => api.get('/api/consent/history')

// AI Service Assistant & Connectors
export const listWorkflows = () => api.get('/api/assistant/workflows')
export const generateChecklist = (payload) => api.post('/api/assistant/checklist', payload)
export const listConnectors = () => api.get('/api/connectors')

// Admin Console
export const listOrganizations = () => api.get('/api/admin/organizations')
export const createOrganization = (payload) => api.post('/api/admin/organizations', payload)
export const updateOrgStatus = (id, status, reason) =>
  api.patch(`/api/admin/organizations/${id}/status`, { status, reason })
export const updateOrgSchemas = (id, allowed_schemas) =>
  api.patch(`/api/admin/organizations/${id}/schemas`, { allowed_schemas })
export const listAdminUsers = () => api.get('/api/admin/users')
export const listAuditLogs = (limit = 100) => api.get(`/api/admin/audit-logs?limit=${limit}`)
export const getAdminHealth = () => api.get('/api/admin/health')
