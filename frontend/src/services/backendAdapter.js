import { apiRequest, clearJwtToken, setJwtToken } from './apiClient.js';

export const backendAdapter = {
  async checkHealth() {
    try {
      const data = await apiRequest('/api/health', { skipAuth: true, timeoutMs: 2000 });
      return Boolean(data && data.status === 'UP');
    } catch {
      return false;
    }
  },

  fetchDemoAccounts() {
    return apiRequest('/api/auth/demo-accounts', { skipAuth: true });
  },

  async login(identifier, password, remember = true) {
    const res = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { identifier, password },
      skipAuth: true
    });
    const token = res?.accessToken || res?.token;
    if (token) {
      setJwtToken(token, remember);
    }
    return res;
  },

  fetchMe() {
    return apiRequest('/api/auth/me');
  },

  changePassword(currentPassword, newPassword) {
    return apiRequest('/api/auth/change-password', {
      method: 'POST',
      body: { currentPassword, newPassword }
    });
  },

  async logout() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST', skipAuth: true });
    } catch {
      // Ignore logout network errors
    } finally {
      clearJwtToken();
    }
  },

  fetchWorkspaceBootstrap() {
    return apiRequest('/api/workspace/bootstrap');
  },

  // Per-Page REST API GET Endpoints (SPEC-012)
  fetchUsers() {
    return apiRequest('/api/users');
  },
  fetchUsersWorkspace() {
    return apiRequest('/api/users/workspace');
  },
  fetchFulfillmentWorkspace(projectId) {
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/fulfillment/workspace`);
  },
  fetchPartners(type = '') {
    const qs = type ? `?type=${encodeURIComponent(type)}` : '';
    return apiRequest(`/api/partners${qs}`);
  },
  fetchProducts(category = '') {
    const qs = category ? `?category=${encodeURIComponent(category)}` : '';
    return apiRequest(`/api/products${qs}`);
  },
  fetchProjects() {
    return apiRequest('/api/projects');
  },
  fetchLocations(projectId = '') {
    const qs = projectId ? `?projectId=${encodeURIComponent(projectId)}` : '';
    return apiRequest(`/api/locations${qs}`);
  },
  fetchAllocations(projectId) {
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/allocations`);
  },
  fetchBidPackages() {
    return apiRequest('/api/bid-packages');
  },
  fetchProcurements(projectId) {
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/procurements`);
  },
  fetchDeliveries(projectId) {
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/deliveries`);
  },
  fetchConstructions(projectId) {
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/constructions`);
  },
  fetchAcceptance(projectId) {
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/acceptance`);
  },

  resetSeed() {
    return apiRequest('/api/admin/reset-seed', { method: 'POST' });
  },

  // Reports & Analytics (100% Server-Side)
  fetchProjectOverviewReport(projectId) {
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/overview-report`);
  },
  fetchPortfolioReport({ period = 'all', status = 'all' } = {}) {
    const params = new URLSearchParams({ period, status });
    return apiRequest(`/api/reports/portfolio?${params.toString()}`);
  },
  fetchFulfillmentSummary(projectId) {
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/fulfillment/summary`);
  },

  // Projects
  createProject(input) {
    return apiRequest('/api/projects', { method: 'POST', body: input });
  },
  updateProject(id, patch) {
    return apiRequest(`/api/projects/${encodeURIComponent(id)}`, { method: 'PATCH', body: patch });
  },
  deleteProject(id) {
    return apiRequest(`/api/projects/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  updateProjectMembers(projectId, memberIds) {
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/members`, {
      method: 'PATCH',
      body: { memberIds }
    });
  },

  // Users
  createUser(input) {
    return apiRequest('/api/users', { method: 'POST', body: input });
  },
  bulkCreateUsers(rows) {
    return apiRequest('/api/users/bulk', { method: 'POST', body: { rows } });
  },
  updateUser(userId, patch) {
    return apiRequest(`/api/users/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      body: patch
    });
  },
  updateUserRole(userId, systemRole) {
    return apiRequest(`/api/users/${encodeURIComponent(userId)}/role`, {
      method: 'PATCH',
      body: { systemRole }
    });
  },
  fetchTelegramStatus() {
    return apiRequest('/api/telegram/status');
  },
  sendTelegramTestMessage(message) {
    return apiRequest('/api/telegram/test-message', {
      method: 'POST',
      body: message ? { message } : {}
    });
  },

  // Partners
  createPartner(input) {
    return apiRequest('/api/partners', { method: 'POST', body: input });
  },
  updatePartner(id, patch) {
    return apiRequest(`/api/partners/${encodeURIComponent(id)}`, { method: 'PATCH', body: patch });
  },
  bulkCreatePartners(rows) {
    return apiRequest('/api/partners/bulk', { method: 'POST', body: { rows } });
  },

  // Products (Master 159-item Catalog)
  createProduct(input) {
    return apiRequest('/api/products', { method: 'POST', body: input });
  },
  updateProduct(id, patch) {
    return apiRequest(`/api/products/${encodeURIComponent(id)}`, { method: 'PATCH', body: patch });
  },
  bulkCreateProducts(rows) {
    return apiRequest('/api/products/bulk', { method: 'POST', body: { rows } });
  },

  // Locations
  createLocation(input) {
    return apiRequest('/api/locations', { method: 'POST', body: input });
  },
  bulkCreateLocations(projectId, rows) {
    return apiRequest('/api/locations/bulk', { method: 'POST', body: { projectId, rows } });
  },
  updateLocation(id, patch) {
    return apiRequest(`/api/locations/${encodeURIComponent(id)}`, { method: 'PATCH', body: patch });
  },

  // Allocations / BOM
  importProjectBom(projectId, rows, options = {}) {
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/allocations/import`, {
      method: 'POST',
      body: { rows, mode: options.mode || 'append' }
    });
  },
  updateAllocationClassification(projectId, allocationId, patch) {
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/allocations/${encodeURIComponent(allocationId)}/classification`, {
      method: 'PATCH',
      body: patch
    });
  },

  // Project Tasks (SPEC-014)
  fetchProjectTasks(projectId) {
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/tasks`);
  },
  createProjectTask(projectId, input) {
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/tasks`, { method: 'POST', body: input });
  },
  applyProjectTaskTemplate(projectId, modeOrOptions = 'skip_if_exists') {
    const body = typeof modeOrOptions === 'string'
      ? { mode: modeOrOptions }
      : { mode: modeOrOptions?.mode || 'fill_missing', ...(modeOrOptions?.items ? { items: modeOrOptions.items } : {}) };
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/tasks/apply-template`, {
      method: 'POST',
      body
    });
  },
  updateProjectTask(projectId, taskId, patch) {
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`, {
      method: 'PATCH',
      body: patch
    });
  },
  claimProjectTask(projectId, taskId) {
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}/claim`, {
      method: 'POST'
    });
  },
  deleteProjectTask(projectId, taskId) {
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`, {
      method: 'DELETE'
    });
  },
  fetchWorkspaceTasks({ phase = 'ALL', status = 'ALL', scope = 'all', bidPackageId = '', projectId = '' } = {}) {
    const params = new URLSearchParams({ phase, status, scope });
    if (bidPackageId) params.set('bidPackageId', bidPackageId);
    if (projectId) params.set('projectId', projectId);
    return apiRequest(`/api/tasks/workspace?${params.toString()}`);
  },
  fetchBidTasks(bidId) {
    return apiRequest(`/api/bid-packages/${encodeURIComponent(bidId)}/tasks`);
  },
  createBidTask(bidId, input) {
    return apiRequest(`/api/bid-packages/${encodeURIComponent(bidId)}/tasks`, { method: 'POST', body: input });
  },
  applyBidTaskTemplate(bidId, modeOrOptions = 'skip_if_exists') {
    const body = typeof modeOrOptions === 'string'
      ? { mode: modeOrOptions }
      : { mode: modeOrOptions?.mode || 'fill_missing', ...(modeOrOptions?.items ? { items: modeOrOptions.items } : {}) };
    return apiRequest(`/api/bid-packages/${encodeURIComponent(bidId)}/tasks/apply-template`, {
      method: 'POST',
      body
    });
  },
  updateBidTask(bidId, taskId, patch) {
    return apiRequest(`/api/bid-packages/${encodeURIComponent(bidId)}/tasks/${encodeURIComponent(taskId)}`, {
      method: 'PATCH',
      body: patch
    });
  },
  claimBidTask(bidId, taskId) {
    return apiRequest(`/api/bid-packages/${encodeURIComponent(bidId)}/tasks/${encodeURIComponent(taskId)}/claim`, {
      method: 'POST'
    });
  },
  deleteBidTask(bidId, taskId) {
    return apiRequest(`/api/bid-packages/${encodeURIComponent(bidId)}/tasks/${encodeURIComponent(taskId)}`, {
      method: 'DELETE'
    });
  },

  // Standalone Daily Tasks (SPEC-018)
  fetchDailyTasks() {
    return apiRequest('/api/daily-tasks');
  },
  createDailyTask(input) {
    return apiRequest('/api/daily-tasks', { method: 'POST', body: input });
  },
  updateDailyTask(taskId, patch) {
    return apiRequest(`/api/daily-tasks/${encodeURIComponent(taskId)}`, { method: 'PATCH', body: patch });
  },
  claimDailyTask(taskId) {
    return apiRequest(`/api/daily-tasks/${encodeURIComponent(taskId)}/claim`, { method: 'POST' });
  },
  deleteDailyTask(taskId) {
    return apiRequest(`/api/daily-tasks/${encodeURIComponent(taskId)}`, { method: 'DELETE' });
  },
  fetchDailyTasksOverview({ period = 'all', date = '', workloadScope = 'all' } = {}) {
    const params = new URLSearchParams({ period, workloadScope });
    if (date) params.set('date', date);
    return apiRequest(`/api/daily-tasks/overview?${params.toString()}`);
  },

  // Daily Tickets Pool (SPEC-031)
  fetchDailyTickets() {
    return apiRequest('/api/daily-tickets');
  },
  createDailyTicket(input) {
    return apiRequest('/api/daily-tickets', { method: 'POST', body: input });
  },
  updateDailyTicket(ticketId, patch) {
    return apiRequest(`/api/daily-tickets/${encodeURIComponent(ticketId)}`, { method: 'PATCH', body: patch });
  },
  deleteDailyTicket(ticketId) {
    return apiRequest(`/api/daily-tickets/${encodeURIComponent(ticketId)}`, { method: 'DELETE' });
  },
  createTaskFromDailyTicket(ticketId, taskInput) {
    return apiRequest(`/api/daily-tickets/${encodeURIComponent(ticketId)}/create-task`, {
      method: 'POST',
      body: taskInput
    });
  },

  // Project Documents (SPEC-019)
  fetchProjectDocuments() {
    return apiRequest('/api/project-documents');
  },
  createProjectDocument(input) {
    return apiRequest('/api/project-documents', { method: 'POST', body: input });
  },
  updateProjectDocument(docId, patch) {
    return apiRequest(`/api/project-documents/${encodeURIComponent(docId)}`, { method: 'PATCH', body: patch });
  },
  deleteProjectDocument(docId) {
    return apiRequest(`/api/project-documents/${encodeURIComponent(docId)}`, { method: 'DELETE' });
  },

  // Fulfillment (5 Steps)
  createProcurement(projectId, input) {
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/procurements`, { method: 'POST', body: input });
  },
  bulkCreateProcurements(projectId, rows) {
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/procurements/bulk`, { method: 'POST', body: { rows } });
  },
  updateProcurement(projectId, batchId, patch) {
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/procurements/${encodeURIComponent(batchId)}`, {
      method: 'PATCH',
      body: patch
    });
  },
  addProcurementFile(projectId, batchId, docInput) {
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/procurements/${encodeURIComponent(batchId)}/files`, {
      method: 'POST',
      body: docInput
    });
  },
  deleteProcurement(projectId, batchId) {
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/procurements/${encodeURIComponent(batchId)}`, {
      method: 'DELETE'
    });
  },

  createDelivery(projectId, input) {
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/deliveries`, { method: 'POST', body: input });
  },
  bulkCreateDeliveries(projectId, rows) {
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/deliveries/bulk`, { method: 'POST', body: { rows } });
  },
  updateDelivery(projectId, batchId, patch) {
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/deliveries/${encodeURIComponent(batchId)}`, {
      method: 'PATCH',
      body: patch
    });
  },
  addDeliveryFile(projectId, batchId, fileInput) {
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/deliveries/${encodeURIComponent(batchId)}/files`, {
      method: 'POST',
      body: fileInput
    });
  },
  deleteDelivery(projectId, batchId) {
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/deliveries/${encodeURIComponent(batchId)}`, {
      method: 'DELETE'
    });
  },

  createConstruction(projectId, input) {
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/constructions`, { method: 'POST', body: input });
  },
  bulkCreateConstructions(projectId, rows) {
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/constructions/bulk`, { method: 'POST', body: { rows } });
  },
  updateConstruction(projectId, taskId, patch) {
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/constructions/${encodeURIComponent(taskId)}`, {
      method: 'PATCH',
      body: patch
    });
  },
  addConstructionCommitment(projectId, taskId, fileInput) {
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/constructions/${encodeURIComponent(taskId)}/commitment-files`, {
      method: 'POST',
      body: fileInput
    });
  },
  deleteConstruction(projectId, taskId) {
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/constructions/${encodeURIComponent(taskId)}`, {
      method: 'DELETE'
    });
  },

  updateAcceptanceMeta(projectId, patch) {
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/acceptance`, { method: 'PATCH', body: patch });
  },
  addAcceptanceDoc(projectId, input) {
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/acceptance/documents`, { method: 'POST', body: input });
  },
  uploadAcceptanceFile(projectId, docId, fileInput) {
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/acceptance/documents/${encodeURIComponent(docId)}/files`, {
      method: 'POST',
      body: fileInput
    });
  },
  updateAcceptanceDocStatus(projectId, docId, patch) {
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/acceptance/documents/${encodeURIComponent(docId)}`, {
      method: 'PATCH',
      body: patch
    });
  },
  completeAcceptance(projectId) {
    return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/acceptance/complete`, { method: 'POST' });
  },

  // Bidding (4 Steps)
  createBidPackage(input) {
    return apiRequest('/api/bid-packages', { method: 'POST', body: input });
  },
  updateBidPackage(id, patch) {
    return apiRequest(`/api/bid-packages/${encodeURIComponent(id)}`, { method: 'PATCH', body: patch });
  },
  deleteBidPackage(id) {
    return apiRequest(`/api/bid-packages/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  updateBidStep1(bidId, patch) {
    return apiRequest(`/api/bid-packages/${encodeURIComponent(bidId)}/step1`, { method: 'PATCH', body: patch });
  },
  addBidStep1File(bidId, fileInput) {
    return apiRequest(`/api/bid-packages/${encodeURIComponent(bidId)}/step1/files`, { method: 'POST', body: fileInput });
  },
  updateBidStep2(bidId, patch) {
    return apiRequest(`/api/bid-packages/${encodeURIComponent(bidId)}/step2`, { method: 'PATCH', body: patch });
  },
  addBidStep2File(bidId, fileInput) {
    return apiRequest(`/api/bid-packages/${encodeURIComponent(bidId)}/step2/files`, { method: 'POST', body: fileInput });
  },
  updateBidStep3(bidId, patch) {
    return apiRequest(`/api/bid-packages/${encodeURIComponent(bidId)}/step3`, { method: 'PATCH', body: patch });
  },
  addBidStep3Doc(bidId, input) {
    return apiRequest(`/api/bid-packages/${encodeURIComponent(bidId)}/step3/documents`, { method: 'POST', body: input });
  },
  updateBidStep3Doc(bidId, docId, patch) {
    return apiRequest(`/api/bid-packages/${encodeURIComponent(bidId)}/step3/documents/${encodeURIComponent(docId)}`, {
      method: 'PATCH',
      body: patch
    });
  },
  uploadBidStep3DocFile(bidId, docId, fileInput) {
    return apiRequest(`/api/bid-packages/${encodeURIComponent(bidId)}/step3/documents/${encodeURIComponent(docId)}/files`, {
      method: 'POST',
      body: fileInput
    });
  },
  removeBidStep3DocFile(bidId, docId, fileId) {
    return apiRequest(
      `/api/bid-packages/${encodeURIComponent(bidId)}/step3/documents/${encodeURIComponent(docId)}/files/${encodeURIComponent(fileId)}`,
      { method: 'DELETE' }
    );
  },
  reviewBidStep3Doc(bidId, docId, input) {
    return apiRequest(`/api/bid-packages/${encodeURIComponent(bidId)}/step3/documents/${encodeURIComponent(docId)}/review`, {
      method: 'PATCH',
      body: input
    });
  },
  unlockBidStep3Doc(bidId, docId, input) {
    return apiRequest(`/api/bid-packages/${encodeURIComponent(bidId)}/step3/documents/${encodeURIComponent(docId)}/unlock`, {
      method: 'POST',
      body: input
    });
  },
  finalizeBidStep3(bidId, input) {
    return apiRequest(`/api/bid-packages/${encodeURIComponent(bidId)}/step3/finalize`, {
      method: 'POST',
      body: input || { result: 'duyet' }
    });
  },
  updateBidStep4(bidId, patch) {
    return apiRequest(`/api/bid-packages/${encodeURIComponent(bidId)}/step4`, { method: 'PATCH', body: patch });
  },
  addBidStep4File(bidId, fileInput) {
    return apiRequest(`/api/bid-packages/${encodeURIComponent(bidId)}/step4/files`, { method: 'POST', body: fileInput });
  },
  convertBidToProject(bidId) {
    return apiRequest(`/api/bid-packages/${encodeURIComponent(bidId)}/convert-to-project`, {
      method: 'POST',
      body: {}
    });
  },

  // Attachments Approval & Delete
  setAttachmentApproval(entityType, entityId, fileId, approve) {
    return apiRequest('/api/attachments/approval', {
      method: 'PATCH',
      body: { entityType, entityId, fileId, approve }
    });
  },
  deleteAttachment(entityType, entityId, fileId, docId = null) {
    return apiRequest('/api/attachments', {
      method: 'DELETE',
      body: { entityType, entityId, fileId, ...(docId ? { docId } : {}) }
    });
  },

  // Notifications (SSE + History)
  fetchNotifications() {
    return apiRequest('/api/notifications');
  },
  markNotificationRead(id) {
    return apiRequest(`/api/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
      body: {}
    });
  },
  markAllNotificationsRead() {
    return apiRequest('/api/notifications/read-all', {
      method: 'PATCH',
      body: {}
    });
  }
};
