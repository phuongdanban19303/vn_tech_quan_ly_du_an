import {
  DomainError,
  ERROR_CODES,
  requireNonEmptyString,
  requireObject
} from './errors.js';

export const SYSTEM_ROLES = Object.freeze({
  LEADER: 'LEADER',
  STAFF: 'STAFF'
});

export const SYSTEM_ROLE_LABELS = Object.freeze({
  LEADER: 'Admin',
  STAFF: 'Nhân viên'
});

export const FILE_APPROVAL_STATUSES = Object.freeze({
  PENDING: 'pending',
  APPROVED: 'approved'
});

export const PERMISSION_ACTIONS = Object.freeze({
  VIEW_PORTFOLIO: 'VIEW_PORTFOLIO',
  MANAGE_PROJECTS: 'MANAGE_PROJECTS',
  MANAGE_MASTER_DATA: 'MANAGE_MASTER_DATA',
  IMPORT_BOM: 'IMPORT_BOM',
  CREATE_TASK: 'CREATE_TASK',
  EDIT_TASK: 'EDIT_TASK',
  UPLOAD_TASK_FILE: 'UPLOAD_TASK_FILE',
  MODIFY_DOCUMENT: 'MODIFY_DOCUMENT',
  APPROVE_DOCUMENT: 'APPROVE_DOCUMENT',
  UNLOCK_DOCUMENT: 'UNLOCK_DOCUMENT',
  COMPLETE_ACCEPTANCE: 'COMPLETE_ACCEPTANCE',
  CREATE_BID_PACKAGE: 'CREATE_BID_PACKAGE',
  FINALIZE_BID_STEP3: 'FINALIZE_BID_STEP3',
  CONVERT_BID_TO_PROJECT: 'CONVERT_BID_TO_PROJECT',
  RESET_SEED: 'RESET_SEED'
});

const VALID_SYSTEM_ROLES = Object.values(SYSTEM_ROLES);
const LEADER_ONLY_ACTIONS = new Set([
  PERMISSION_ACTIONS.VIEW_PORTFOLIO,
  PERMISSION_ACTIONS.MANAGE_PROJECTS,
  PERMISSION_ACTIONS.MANAGE_MASTER_DATA,
  PERMISSION_ACTIONS.IMPORT_BOM,
  PERMISSION_ACTIONS.APPROVE_DOCUMENT,
  PERMISSION_ACTIONS.UNLOCK_DOCUMENT,
  PERMISSION_ACTIONS.COMPLETE_ACCEPTANCE,
  PERMISSION_ACTIONS.FINALIZE_BID_STEP3,
  PERMISSION_ACTIONS.CONVERT_BID_TO_PROJECT,
  PERMISSION_ACTIONS.RESET_SEED
]);

const APPROVED_STATUS_VALUES = new Set(['APPROVED', 'da_duoc_duyet', FILE_APPROVAL_STATUSES.APPROVED]);

/**
 * Validate and normalize a system role code (LEADER or STAFF).
 * @param {unknown} role
 * @returns {string}
 */
export function validateSystemRole(role) {
  const normalized = requireNonEmptyString(role, 'Vai trò hệ thống').toUpperCase();
  if (!VALID_SYSTEM_ROLES.includes(normalized)) {
    throw new DomainError(
      ERROR_CODES.INVALID_ENUM_VALUE,
      400,
      `Vai trò hệ thống "${normalized}" không hợp lệ (chỉ chấp nhận LEADER hoặc STAFF).`
    );
  }
  return normalized;
}

/**
 * Check whether the actor is an active Project Leader.
 * @param {unknown} actor
 * @returns {boolean}
 */
export function isLeader(actor) {
  if (!actor || typeof actor !== 'object') {
    return false;
  }
  if (actor.active === false) {
    return false;
  }
  return String(actor.systemRole || '').toUpperCase() === SYSTEM_ROLES.LEADER;
}

/**
 * Check whether the actor is a valid active user object.
 * @param {unknown} actor
 * @returns {boolean}
 */
export function isActiveActor(actor) {
  if (!actor || typeof actor !== 'object') {
    return false;
  }
  if (typeof actor.id !== 'string' || actor.id.trim().length === 0) {
    return false;
  }
  if (actor.active === false) {
    return false;
  }
  const role = String(actor.systemRole || '').toUpperCase();
  return VALID_SYSTEM_ROLES.includes(role);
}

/**
 * Authenticate a user by email or username and password.
 * @param {unknown} credentials
 * @param {Array<Record<string, any>>} users
 * @returns {{ user: Record<string, any> }}
 */
export function authenticateUser(credentials, users = []) {
  const input = requireObject(credentials, 'thông tin đăng nhập');
  const identifier = requireNonEmptyString(input.identifier, 'Tài khoản / Email').toLowerCase();
  const password = requireNonEmptyString(input.password, 'Mật khẩu');
  const list = Array.isArray(users) ? users : [];

  const matched = list.find((user) => {
    if (!user || typeof user !== 'object') return false;
    const email = String(user.email || '').trim().toLowerCase();
    const username = String(user.username || '').trim().toLowerCase();
    return (email && email === identifier) || (username && username === identifier);
  });

  if (!matched) {
    throw new DomainError(
      ERROR_CODES.UNAUTHORIZED,
      401,
      'Tài khoản hoặc mật khẩu không chính xác.'
    );
  }

  if (matched.active === false) {
    throw new DomainError(
      ERROR_CODES.UNAUTHORIZED,
      401,
      'Tài khoản đã bị vô hiệu hóa. Vui lòng liên hệ Leader dự án.'
    );
  }

  const expectedPassword = String(matched.password || '123456');
  if (password !== expectedPassword) {
    throw new DomainError(
      ERROR_CODES.UNAUTHORIZED,
      401,
      'Tài khoản hoặc mật khẩu không chính xác.'
    );
  }

  const safeUser = { ...matched };
  delete safeUser.password;
  return { user: safeUser };
}

function collectAssignedProjectIds(userId, state = {}) {
  const projectIds = new Set();
  const projects = Array.isArray(state.projects) ? state.projects : [];
  for (const proj of projects) {
    if (!proj) continue;
    if (proj.leaderId === userId) {
      projectIds.add(proj.id);
    }
    if (Array.isArray(proj.memberIds) && proj.memberIds.includes(userId)) {
      projectIds.add(proj.id);
    }
  }

  const addFromList = (items) => {
    if (!Array.isArray(items)) return;
    for (const item of items) {
      if (item && item.projectId && item.assigneeId === userId) {
        projectIds.add(item.projectId);
      }
    }
  };

  addFromList(state.procurements);
  addFromList(state.deliveries);
  addFromList(state.constructions);
  addFromList(state.acceptances);

  const bidToProjectMap = new Map();
  for (const proj of projects) {
    if (proj && proj.sourceBidPackageId) {
      bidToProjectMap.set(proj.sourceBidPackageId, proj.id);
    }
  }

  if (Array.isArray(state.projectTasks)) {
    for (const pTask of state.projectTasks) {
      if (!pTask) continue;
      const targetProjId = pTask.projectId || (pTask.bidPackageId ? bidToProjectMap.get(pTask.bidPackageId) : null);
      if (!targetProjId) continue;
      const isOpen = pTask.assigneeId === null || pTask.assigneeId === undefined || String(pTask.assigneeId).trim() === '';
      if (isOpen || pTask.assigneeId === userId) {
        projectIds.add(targetProjId);
      }
    }
  }

  if (Array.isArray(state.steps)) {
    for (const step of state.steps) {
      if (!step || !step.projectId) continue;
      if (step.assigneeId === userId) {
        projectIds.add(step.projectId);
      }
      if (Array.isArray(step.tasks) && step.tasks.some((t) => t && t.assigneeId === userId)) {
        projectIds.add(step.projectId);
      }
    }
  }

  return projectIds;
}

/**
 * Return all projects accessible to the given actor.
 * @param {unknown} actor
 * @param {Record<string, any>} state
 * @returns {Array<Record<string, any>>}
 */
export function getAccessibleProjects(actor, state = {}) {
  if (!isActiveActor(actor)) {
    return [];
  }
  const projects = Array.isArray(state?.projects) ? state.projects : [];
  if (isLeader(actor)) {
    return projects;
  }
  const allowedIds = collectAssignedProjectIds(actor.id, state);
  return projects.filter((proj) => proj && allowedIds.has(proj.id));
}

/**
 * Check if the actor can access a specific project.
 * @param {unknown} actor
 * @param {string} projectId
 * @param {Record<string, any>} state
 * @returns {boolean}
 */
export function canAccessProject(actor, projectId, state = {}) {
  if (!isActiveActor(actor) || typeof projectId !== 'string' || !projectId.trim()) {
    return false;
  }
  if (isLeader(actor)) {
    return true;
  }
  const allowedIds = collectAssignedProjectIds(actor.id, state);
  return allowedIds.has(projectId.trim());
}

/**
 * Return all bid packages accessible to the given actor.
 * @param {unknown} actor
 * @param {Record<string, any>} state
 * @returns {Array<Record<string, any>>}
 */
export function getAccessibleBidPackages(actor, state = {}) {
  if (!isActiveActor(actor)) {
    return [];
  }
  const packages = Array.isArray(state?.bidPackages) ? state.bidPackages : [];
  if (isLeader(actor)) {
    return packages;
  }
  const projectTasks = Array.isArray(state?.projectTasks) ? state.projectTasks : [];
  return packages.filter((pkg) => {
    if (!pkg) return false;
    if (pkg.createdBy === actor.id) return true;
    if (pkg.step1?.assigneeId === actor.id) return true;
    if (pkg.step2?.assigneeId === actor.id) return true;
    if (pkg.step3?.assigneeId === actor.id) return true;
    if (pkg.step4?.signerId === actor.id || pkg.step4?.assigneeId === actor.id) return true;
    const docs = Array.isArray(pkg.step3?.requiredDocuments)
      ? pkg.step3.requiredDocuments
      : (Array.isArray(pkg.step3?.documents) ? pkg.step3.documents : []);
    if (docs.some((doc) => doc && (doc.ownerId === actor.id || doc.assigneeId === actor.id))) {
      return true;
    }
    return projectTasks.some(
      (task) => task && task.bidPackageId === pkg.id && (!task.assigneeId || task.assigneeId === actor.id)
    );
  });
}

/**
 * Check if actor can edit/update a task/batch/step (Leader always yes; Staff only if assigned).
 * @param {unknown} actor
 * @param {Record<string, any> | null | undefined} task
 * @returns {boolean}
 */
export function canEditTask(actor, task) {
  if (!isActiveActor(actor)) {
    return false;
  }
  if (isLeader(actor)) {
    return true;
  }
  if (!task || typeof task !== 'object') {
    return false;
  }
  return (
    task.assigneeId === actor.id ||
    task.secondaryAssigneeId === actor.id ||
    (Array.isArray(task.assigneeIds) && task.assigneeIds.includes(actor.id)) ||
    task.signerId === actor.id ||
    task.ownerId === actor.id
  );
}

/**
 * Check whether a document item or file attachment is locked by Leader approval.
 * @param {Record<string, any> | null | undefined} docOrFile
 * @returns {boolean}
 */
export function isDocumentApprovedLocked(docOrFile) {
  if (!docOrFile || typeof docOrFile !== 'object') {
    return false;
  }
  if (docOrFile.lockedAfterApproval === true) {
    return true;
  }
  return (
    APPROVED_STATUS_VALUES.has(docOrFile.reviewStatus) ||
    APPROVED_STATUS_VALUES.has(docOrFile.approvalStatus)
  );
}

/**
 * Check if actor can modify (upload/replace/delete) a document or file attachment.
 * @param {unknown} actor
 * @param {Record<string, any> | null | undefined} docOrFile
 * @param {string | null | undefined} ownerAssigneeId
 * @returns {{ allowed: boolean, reason: string }}
 */
export function canModifyDocument(actor, docOrFile, ownerAssigneeId = null) {
  if (!isActiveActor(actor)) {
    return { allowed: false, reason: 'Vui lòng đăng nhập bằng tài khoản hợp lệ.' };
  }
  if (isLeader(actor)) {
    return { allowed: true, reason: '' };
  }
  const effectiveOwner = ownerAssigneeId || docOrFile?.assigneeId || null;
  if (effectiveOwner !== actor.id) {
    return {
      allowed: false,
      reason: 'Bạn chỉ có quyền xem mục này. Chỉ người được giao hoặc Leader dự án mới có thể chỉnh sửa.'
    };
  }
  if (isDocumentApprovedLocked(docOrFile)) {
    return {
      allowed: false,
      reason: 'Tài liệu đã được Leader duyệt và khóa chỉnh sửa. Vui lòng liên hệ Leader nếu cần mở khóa.'
    };
  }
  return { allowed: true, reason: '' };
}

/**
 * Evaluate permission for any action in the system.
 * @param {unknown} actor
 * @param {string} action
 * @param {Record<string, any> | null} target
 * @param {Record<string, any>} context
 * @returns {{ allowed: boolean, reason: string }}
 */
export function evaluatePermission(actor, action, target = null, context = {}) {
  if (!isActiveActor(actor)) {
    return { allowed: false, reason: 'Phiên đăng nhập không hợp lệ hoặc tài khoản đã bị khóa.' };
  }
  if (isLeader(actor)) {
    return { allowed: true, reason: '' };
  }
  if (
    action === PERMISSION_ACTIONS.CREATE_TASK ||
    action === PERMISSION_ACTIONS.CREATE_BID_PACKAGE
  ) {
    return { allowed: true, reason: '' };
  }
  if (LEADER_ONLY_ACTIONS.has(action)) {
    return {
      allowed: false,
      reason: 'Thao tác này chỉ dành cho Leader dự án.'
    };
  }
  if (action === PERMISSION_ACTIONS.EDIT_TASK || action === PERMISSION_ACTIONS.UPLOAD_TASK_FILE) {
    if (!canEditTask(actor, target)) {
      return {
        allowed: false,
        reason: 'Bạn chỉ được thao tác trên những đầu việc được giao cho mình.'
      };
    }
    return { allowed: true, reason: '' };
  }
  if (action === PERMISSION_ACTIONS.MODIFY_DOCUMENT) {
    return canModifyDocument(actor, target, context?.ownerAssigneeId);
  }
  return {
    allowed: false,
    reason: 'Bạn không có quyền thực hiện thao tác này.'
  };
}

/**
 * Assert permission or throw DomainError(FORBIDDEN, 403).
 * @param {unknown} actor
 * @param {string} action
 * @param {Record<string, any> | null} target
 * @param {Record<string, any>} context
 * @returns {true}
 */
export function assertPermission(actor, action, target = null, context = {}) {
  const result = evaluatePermission(actor, action, target, context);
  if (!result.allowed) {
    const status = isActiveActor(actor) ? 403 : 401;
    const code = status === 401 ? ERROR_CODES.UNAUTHORIZED : ERROR_CODES.FORBIDDEN;
    throw new DomainError(code, status, result.reason);
  }
  return true;
}

/**
 * Leader approves and locks a file attachment so Staff cannot edit/delete it.
 * @param {Record<string, any>} file
 * @param {unknown} actor
 * @param {string} now
 * @returns {Record<string, any>}
 */
export function approveFileAttachment(file, actor, now = new Date().toISOString()) {
  assertPermission(actor, PERMISSION_ACTIONS.APPROVE_DOCUMENT, file);
  const current = requireObject(file, 'file tài liệu');
  return {
    ...current,
    approvalStatus: FILE_APPROVAL_STATUSES.APPROVED,
    approvedBy: actor.id,
    approvedAt: now
  };
}

/**
 * Leader unlocks a previously approved file attachment so assigned Staff can edit again.
 * @param {Record<string, any>} file
 * @param {unknown} actor
 * @returns {Record<string, any>}
 */
export function unlockFileAttachment(file, actor) {
  assertPermission(actor, PERMISSION_ACTIONS.UNLOCK_DOCUMENT, file);
  const current = requireObject(file, 'file tài liệu');
  return {
    ...current,
    approvalStatus: FILE_APPROVAL_STATUSES.PENDING,
    approvedBy: null,
    approvedAt: null
  };
}
