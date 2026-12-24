import {
  DomainError,
  ERROR_CODES,
  optionalString,
  requireNonEmptyString,
  requireObject
} from './errors.js';
import { isActiveActor, isLeader } from './auth-rbac.js';

export const PROJECT_TASK_PHASES = Object.freeze({
  PRE_PROJECT: 'PRE_PROJECT',
  EXECUTION: 'EXECUTION'
});

export const PROJECT_TASK_STEPS = Object.freeze({
  DT_B1: 'DT_B1',
  DT_B2: 'DT_B2',
  DT_B3: 'DT_B3',
  DT_B4: 'DT_B4',
  B1: 'B1',
  B2: 'B2',
  B3: 'B3',
  B4: 'B4',
  B5: 'B5',
  CHUNG: 'CHUNG'
});

export const PROJECT_TASK_STEP_LABELS = Object.freeze({
  DT_B1: 'ĐT · B1 Báo giá',
  DT_B2: 'ĐT · B2 Lập dự toán',
  DT_B3: 'ĐT · B3 Đấu thầu & Hồ sơ',
  DT_B4: 'ĐT · B4 Ký HĐ & Bàn giao',
  B1: 'B1 · Đơn nhập mua',
  B2: 'B2 · Giao nhận',
  B3: 'B3 · Phân loại LĐ',
  B4: 'B4 · Thi công (Có LĐ)',
  B5: 'B5 · Bàn giao Nghiệm thu',
  CHUNG: 'Việc chung Dự án'
});

export const PROJECT_TASK_STATUSES = Object.freeze({
  PENDING: 'pending',
  IN_PROGRESS: 'in_progress',
  COMPLETED: 'completed'
});

const VALID_PHASES = Object.values(PROJECT_TASK_PHASES);
const VALID_STEPS = Object.values(PROJECT_TASK_STEPS);
const VALID_STATUSES = Object.values(PROJECT_TASK_STATUSES);

export const DEFAULT_BIDDING_TASK_TEMPLATE = Object.freeze([
  {
    phase: PROJECT_TASK_PHASES.PRE_PROJECT,
    stepCode: PROJECT_TASK_STEPS.DT_B1,
    sortOrder: 1,
    title: 'Thu thập bảng kê hàng hóa & gửi báo giá Chủ đầu tư',
    description: 'Kiểm tra khối lượng thiết bị theo yêu cầu, liên hệ NCC lấy giá đầu vào và gửi báo giá.'
  },
  {
    phase: PROJECT_TASK_PHASES.PRE_PROJECT,
    stepCode: PROJECT_TASK_STEPS.DT_B2,
    sortOrder: 2,
    title: 'Lập bảng dự toán chi tiết & kiểm soát giá vốn',
    description: 'Hoàn thiện File dự toán gốc, tính chi phí triển khai và rà soát biên lợi nhuận.'
  },
  {
    phase: PROJECT_TASK_PHASES.PRE_PROJECT,
    stepCode: PROJECT_TASK_STEPS.DT_B3,
    sortOrder: 3,
    title: 'Chuẩn bị 6 bộ hồ sơ dự thầu & nộp thầu đúng hạn',
    description: 'Hoàn thiện hồ sơ pháp lý, phân bổ chi phí, bảo lãnh, năng lực, kỹ thuật, cam kết và nộp thầu.'
  },
  {
    phase: PROJECT_TASK_PHASES.PRE_PROJECT,
    stepCode: PROJECT_TASK_STEPS.DT_B4,
    sortOrder: 4,
    title: 'Thương thảo ký kết Hợp đồng & chuyển giao Dự án',
    description: 'Đàm phán điều khoản, trình ký hợp đồng và bàn giao sang giai đoạn Triển khai.'
  }
]);

export const DEFAULT_EXECUTION_TASK_TEMPLATE = Object.freeze([
  {
    phase: PROJECT_TASK_PHASES.EXECUTION,
    stepCode: PROJECT_TASK_STEPS.B1,
    sortOrder: 1,
    title: 'Rà soát danh mục & định mức hàng hóa hợp đồng',
    description: 'Kiểm tra mã hàng, số lượng theo hợp đồng và chuẩn bị định mức đối soát.'
  },
  {
    phase: PROJECT_TASK_PHASES.EXECUTION,
    stepCode: PROJECT_TASK_STEPS.B1,
    sortOrder: 2,
    title: 'Lập Đơn nhập mua & đặt hàng Nhà cung cấp',
    description: 'Chọn mặt hàng, thống nhất đơn giá, ngày NCC giao và địa điểm nhận hàng (TH1/TH2/TH3).'
  },
  {
    phase: PROJECT_TASK_PHASES.EXECUTION,
    stepCode: PROJECT_TASK_STEPS.B1,
    sortOrder: 3,
    title: 'Thu thập Hóa đơn đầu vào & CO-CQ / GTCNXX',
    description: 'Kiểm tra và tải lên đầy đủ chứng từ đầu vào khi hàng về.'
  },
  {
    phase: PROJECT_TASK_PHASES.EXECUTION,
    stepCode: PROJECT_TASK_STEPS.B2,
    sortOrder: 4,
    title: 'Điều phối lịch giao nhận đến điểm trường / kho',
    description: 'Liên hệ đầu mối nhận hàng tại trường hoặc kho tạm để chốt lịch bàn giao.'
  },
  {
    phase: PROJECT_TASK_PHASES.EXECUTION,
    stepCode: PROJECT_TASK_STEPS.B2,
    sortOrder: 5,
    title: 'Cập nhật chi phí vận chuyển & Biên bản giao nhận',
    description: 'Ghi nhận chi phí phát sinh (nếu có) và tải biên bản giao nhận có xác nhận.'
  },
  {
    phase: PROJECT_TASK_PHASES.EXECUTION,
    stepCode: PROJECT_TASK_STEPS.B3,
    sortOrder: 6,
    title: 'Kiểm tra phân loại hàng Có lắp đặt / Không lắp đặt',
    description: 'Đối chiếu các đơn/lô hàng đã giao xong để chuyển luồng thi công hoặc sang nghiệm thu.'
  },
  {
    phase: PROJECT_TASK_PHASES.EXECUTION,
    stepCode: PROJECT_TASK_STEPS.B4,
    sortOrder: 7,
    title: 'Phân công đội thợ / nhân công thi công lắp đặt',
    description: 'Giao thợ lắp đặt tại các điểm trường, theo dõi tiến độ & ngày thợ cam kết.'
  },
  {
    phase: PROJECT_TASK_PHASES.EXECUTION,
    stepCode: PROJECT_TASK_STEPS.B4,
    sortOrder: 8,
    title: 'Nghiệm thu lắp đặt & chốt chi phí thi công',
    description: 'Xác nhận hoàn thành tại điểm, cập nhật chi phí nhân công / phụ cấp & cam kết thanh toán.'
  },
  {
    phase: PROJECT_TASK_PHASES.EXECUTION,
    stepCode: PROJECT_TASK_STEPS.B5,
    sortOrder: 9,
    title: 'Hoàn thiện bộ hồ sơ Bàn giao Nghiệm thu tổng',
    description: 'Thu thập đủ hồ sơ ký kết từ các điểm trường và trình Leader duyệt đóng dự án.'
  }
]);

export const DEFAULT_PROJECT_TASK_TEMPLATE = DEFAULT_EXECUTION_TASK_TEMPLATE;

export function isBiddingStepCode(stepCode) {
  return typeof stepCode === 'string' && stepCode.trim().toUpperCase().startsWith('DT_');
}

function resolveTaskPhase(stepCode, rawPhase) {
  if (rawPhase !== undefined && rawPhase !== null && String(rawPhase).trim() !== '') {
    const normalized = String(rawPhase).trim().toUpperCase();
    if (!VALID_PHASES.includes(normalized)) {
      throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, `Giai đoạn "${normalized}" không hợp lệ.`);
    }
    return normalized;
  }
  return isBiddingStepCode(stepCode) ? PROJECT_TASK_PHASES.PRE_PROJECT : PROJECT_TASK_PHASES.EXECUTION;
}

function validateStepCode(stepCode) {
  const raw = stepCode === undefined || stepCode === null || String(stepCode).trim() === ''
    ? PROJECT_TASK_STEPS.CHUNG
    : String(stepCode).trim().toUpperCase();
  if (!VALID_STEPS.includes(raw)) {
    throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, `Bước "${raw}" không hợp lệ.`);
  }
  return raw;
}

function validateTaskStatus(status) {
  const raw = status === undefined || status === null || String(status).trim() === ''
    ? PROJECT_TASK_STATUSES.PENDING
    : String(status).trim().toLowerCase();
  if (!VALID_STATUSES.includes(raw)) {
    throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, `Trạng thái đầu việc "${raw}" không hợp lệ.`);
  }
  return raw;
}

function resolveAssigneeId(rawAssigneeId, users = []) {
  if (rawAssigneeId === undefined || rawAssigneeId === null || String(rawAssigneeId).trim() === '') {
    return null;
  }
  const targetId = String(rawAssigneeId).trim();
  if (Array.isArray(users) && users.length > 0) {
    const matched = users.find((u) => u && u.id === targetId && u.active !== false);
    if (!matched) {
      throw new DomainError(ERROR_CODES.ENTITY_NOT_FOUND, 404, `Không tìm thấy nhân sự "${targetId}".`);
    }
  }
  return targetId;
}

/**
 * Build default 5-step template tasks for a project.
 * @param {string} projectId
 * @param {string | null} createdBy
 * @param {string} now
 * @returns {Array<Record<string, any>>}
 */
export function buildDefaultProjectTasks(projectId, createdBy = null, now = new Date().toISOString()) {
  const pid = requireNonEmptyString(projectId, 'Mã dự án');
  return DEFAULT_EXECUTION_TASK_TEMPLATE.map((tpl, idx) => ({
    id: `ptask-${pid}-${idx + 1}`,
    projectId: pid,
    bidPackageId: null,
    phase: tpl.phase,
    stepCode: tpl.stepCode,
    sortOrder: tpl.sortOrder,
    title: tpl.title,
    description: tpl.description,
    assigneeId: null,
    claimedAt: null,
    dueDate: null,
    completedAt: null,
    status: PROJECT_TASK_STATUSES.PENDING,
    resultNote: '',
    attachments: [],
    createdBy: createdBy || null,
    createdAt: now
  }));
}

/**
 * Build default 13-task lifecycle template (4 Bidding + 9 Execution) attached to a bid package.
 * @param {string} bidPackageId
 * @param {{ createdBy?: string | null, projectId?: string | null, now?: string, includeExecution?: boolean }} options
 * @returns {Array<Record<string, any>>}
 */
export function buildDefaultBidTasks(bidPackageId, options = {}) {
  const bidId = requireNonEmptyString(bidPackageId, 'Mã gói thầu');
  const {
    createdBy = null,
    projectId = null,
    now = new Date().toISOString(),
    includeExecution = true
  } = options || {};
  const templates = includeExecution
    ? [...DEFAULT_BIDDING_TASK_TEMPLATE, ...DEFAULT_EXECUTION_TASK_TEMPLATE]
    : [...DEFAULT_BIDDING_TASK_TEMPLATE];

  return templates.map((tpl, idx) => ({
    id: `ptask-bid-${bidId}-${idx + 1}`,
    projectId: projectId ? String(projectId).trim() : null,
    bidPackageId: bidId,
    phase: tpl.phase,
    stepCode: tpl.stepCode,
    sortOrder: idx + 1,
    title: tpl.title,
    description: tpl.description,
    assigneeId: null,
    claimedAt: null,
    dueDate: null,
    completedAt: null,
    status: PROJECT_TASK_STATUSES.PENDING,
    resultNote: '',
    attachments: [],
    createdBy: createdBy || null,
    createdAt: now
  }));
}

/**
 * Build initial tasks for a bid package: uses validated custom initialTasks if supplied,
 * otherwise falls back to the 13-task lifecycle template unless autoApplyTaskTemplate is false.
 * @param {string} bidPackageId
 * @param {{ initialTasks?: unknown, autoApplyTaskTemplate?: boolean, createdBy?: string | null, projectId?: string | null, users?: Array<any>, now?: string }} options
 * @returns {Array<Record<string, any>>}
 */
export function buildInitialBidTasks(bidPackageId, options = {}) {
  const bidId = requireNonEmptyString(bidPackageId, 'Mã gói thầu');
  const {
    initialTasks,
    autoApplyTaskTemplate = true,
    createdBy = null,
    projectId = null,
    users = [],
    now = new Date().toISOString()
  } = options || {};

  if (initialTasks === undefined || initialTasks === null) {
    if (autoApplyTaskTemplate === false) {
      return [];
    }
    return buildDefaultBidTasks(bidId, { createdBy, projectId, now });
  }

  if (!Array.isArray(initialTasks)) {
    throw new DomainError(
      ERROR_CODES.INVALID_INPUT,
      400,
      'Danh sách công việc khởi tạo (initialTasks) phải là một mảng.'
    );
  }

  return initialTasks.map((item, idx) => {
    const raw = requireObject(item, `đầu việc khởi tạo #${idx + 1}`);
    const defaultStep = raw.phase === PROJECT_TASK_PHASES.EXECUTION
      ? PROJECT_TASK_STEPS.B1
      : PROJECT_TASK_STEPS.DT_B1;
    return createProjectTask(
      {
        ...raw,
        id: raw.id || `ptask-bid-${bidId}-${idx + 1}`,
        bidPackageId: bidId,
        projectId: projectId ? String(projectId).trim() : null,
        stepCode: raw.stepCode || defaultStep,
        sortOrder: Number.isFinite(Number(raw.sortOrder)) ? Number(raw.sortOrder) : idx + 1,
        createdBy: raw.createdBy || createdBy || null
      },
      { users, existingCount: idx, now }
    );
  });
}

/**
 * Link existing bid package tasks to a newly converted project without duplicating or resetting progress.
 * @param {Array<Record<string, any>>} tasks
 * @param {string} bidPackageId
 * @param {string} projectId
 * @returns {{ updatedTasks: Array<Record<string, any>>, linkedCount: number }}
 */
export function linkBidTasksToProject(tasks = [], bidPackageId, projectId) {
  const bidId = requireNonEmptyString(bidPackageId, 'Mã gói thầu');
  const pid = requireNonEmptyString(projectId, 'Mã dự án');
  const list = Array.isArray(tasks) ? tasks : [];
  let linkedCount = 0;

  const updatedTasks = list.map((task) => {
    if (!task || task.bidPackageId !== bidId) {
      return task;
    }
    if (task.projectId) {
      return task;
    }
    linkedCount += 1;
    return {
      ...task,
      projectId: pid
    };
  });

  return { updatedTasks, linkedCount };
}

/**
 * Check whether actor can edit an existing project task.
 * @param {unknown} actor
 * @param {Record<string, any> | null | undefined} task
 * @returns {boolean}
 */
export function canEditProjectTask(actor, task) {
  if (!isActiveActor(actor) || !task || typeof task !== 'object') {
    return false;
  }
  if (isLeader(actor)) {
    return true;
  }
  return Boolean(task.assigneeId && task.assigneeId === actor.id);
}

/**
 * Create a new project task (Admin or active Staff with project access).
 * @param {unknown} input
 * @param {{ actor?: any, users?: Array<any>, existingCount?: number, now?: string }} context
 * @returns {Record<string, any>}
 */
export function createProjectTask(input, context = {}) {
  const { actor, users = [], existingCount = 0, now = new Date().toISOString() } = context;
  if (actor && !isActiveActor(actor)) {
    throw new DomainError(ERROR_CODES.FORBIDDEN, 403, 'Tài khoản không hoạt động hoặc phiên đăng nhập không hợp lệ.');
  }
  const data = requireObject(input, 'đầu việc dự án');
  const projectId = data.projectId ? String(data.projectId).trim() : null;
  const bidPackageId = data.bidPackageId ? String(data.bidPackageId).trim() : null;
  if (!projectId && !bidPackageId) {
    throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, 'Đầu việc phải gắn với ít nhất một Gói thầu hoặc Dự án.');
  }
  const title = requireNonEmptyString(data.title, 'Tên đầu việc');
  const defaultStep = data.phase === PROJECT_TASK_PHASES.PRE_PROJECT ? PROJECT_TASK_STEPS.DT_B1 : PROJECT_TASK_STEPS.CHUNG;
  const stepCode = validateStepCode(data.stepCode || defaultStep);
  const phase = resolveTaskPhase(stepCode, data.phase);
  const status = validateTaskStatus(data.status);
  const assigneeId = resolveAssigneeId(data.assigneeId, users);
  const rawSecondary = resolveAssigneeId(data.secondaryAssigneeId, users);
  const secondaryAssigneeId = rawSecondary && rawSecondary !== assigneeId ? rawSecondary : null;
  const dueDate = data.dueDate ? String(data.dueDate).trim() : null;
  const sortOrder = Number.isFinite(Number(data.sortOrder)) ? Number(data.sortOrder) : existingCount + 1;

  return {
    id: data.id ? String(data.id).trim() : `ptask-${Date.now()}-${existingCount + 1}`,
    projectId,
    bidPackageId,
    phase,
    stepCode,
    sortOrder,
    title,
    description: optionalString(data.description, 'Hướng dẫn'),
    assigneeId,
    secondaryAssigneeId,
    claimedAt: assigneeId ? now : null,
    dueDate,
    completedAt: status === PROJECT_TASK_STATUSES.COMPLETED ? now : null,
    status,
    resultNote: optionalString(data.resultNote, 'Kết quả'),
    attachments: Array.isArray(data.attachments) ? [...data.attachments] : [],
    createdBy: actor?.id || data.createdBy || null,
    createdAt: now
  };
}

/**
 * Self-claim an unclaimed project task. Rejects with 409 TASK_ALREADY_CLAIMED if already claimed.
 * @param {Record<string, any>} task
 * @param {{ actor: any, now?: string }} context
 * @returns {Record<string, any>}
 */
export function claimProjectTask(task, context = {}) {
  const { actor, now = new Date().toISOString() } = context;
  if (!isActiveActor(actor)) {
    throw new DomainError(ERROR_CODES.UNAUTHORIZED, 401, 'Vui lòng đăng nhập bằng tài khoản hợp lệ.');
  }
  const current = requireObject(task, 'đầu việc dự án');
  if (current.assigneeId) {
    throw new DomainError('TASK_ALREADY_CLAIMED', 409, 'Đầu việc này đã có nhân sự khác nhận trước đó.');
  }
  return {
    ...current,
    assigneeId: actor.id,
    claimedAt: now,
    status: current.status === PROJECT_TASK_STATUSES.COMPLETED
      ? PROJECT_TASK_STATUSES.COMPLETED
      : PROJECT_TASK_STATUSES.PENDING
  };
}

/**
 * Update a project task. Leader edits all fields; Staff edits only status/resultNote/attachments of own task.
 * @param {Record<string, any>} task
 * @param {unknown} patch
 * @param {{ actor?: any, users?: Array<any>, now?: string }} context
 * @returns {Record<string, any>}
 */
export function updateProjectTask(task, patch, context = {}) {
  const { actor, users = [], now = new Date().toISOString() } = context;
  const current = requireObject(task, 'đầu việc dự án');
  const updates = requireObject(patch, 'cập nhật đầu việc');

  if (actor && !canEditProjectTask(actor, current)) {
    throw new DomainError(
      ERROR_CODES.FORBIDDEN,
      403,
      'Bạn chỉ có thể cập nhật thông tin trên đầu việc do mình phụ trách.'
    );
  }

  const actorIsLeader = !actor || isLeader(actor);
  const nextStatus = updates.status !== undefined ? validateTaskStatus(updates.status) : current.status;
  const isUnclaiming = updates.assigneeId !== undefined && (updates.assigneeId === null || String(updates.assigneeId).trim() === '');
  const nextAssigneeId = updates.assigneeId !== undefined && (actorIsLeader || isUnclaiming)
    ? resolveAssigneeId(updates.assigneeId, users)
    : current.assigneeId;
  const resolvedSecondary = actorIsLeader && updates.secondaryAssigneeId !== undefined
    ? resolveAssigneeId(updates.secondaryAssigneeId, users)
    : (current.secondaryAssigneeId || null);
  const nextSecondaryAssigneeId = resolvedSecondary && resolvedSecondary !== nextAssigneeId
    ? resolvedSecondary
    : null;

  const nextStepCode = actorIsLeader && updates.stepCode !== undefined
    ? validateStepCode(updates.stepCode)
    : current.stepCode;
  const nextPhase = actorIsLeader && (updates.phase !== undefined || updates.stepCode !== undefined)
    ? resolveTaskPhase(nextStepCode, updates.phase)
    : resolveTaskPhase(nextStepCode, current.phase);

  return {
    ...current,
    phase: nextPhase,
    stepCode: nextStepCode,
    sortOrder: actorIsLeader && updates.sortOrder !== undefined ? Number(updates.sortOrder) || 0 : current.sortOrder,
    title: actorIsLeader && updates.title !== undefined ? requireNonEmptyString(updates.title, 'Tên đầu việc') : current.title,
    description: actorIsLeader && updates.description !== undefined ? optionalString(updates.description, 'Hướng dẫn') : current.description,
    dueDate: actorIsLeader && updates.dueDate !== undefined ? (updates.dueDate ? String(updates.dueDate).trim() : null) : current.dueDate,
    assigneeId: nextAssigneeId,
    secondaryAssigneeId: nextSecondaryAssigneeId,
    claimedAt: nextAssigneeId ? (current.assigneeId === nextAssigneeId ? current.claimedAt : now) : null,
    status: nextStatus,
    completedAt: nextStatus === PROJECT_TASK_STATUSES.COMPLETED ? (current.completedAt || now) : null,
    resultNote: updates.resultNote !== undefined ? optionalString(updates.resultNote, 'Kết quả') : current.resultNote,
    attachments: updates.attachments !== undefined && Array.isArray(updates.attachments)
      ? [...updates.attachments]
      : (current.attachments || [])
  };
}

/**
 * Delete a project task (Leader only).
 * @param {string} taskId
 * @param {Array<Record<string, any>>} existingTasks
 * @param {{ actor?: any }} context
 * @returns {Array<Record<string, any>>}
 */
export function deleteProjectTask(taskId, existingTasks = [], context = {}) {
  const { actor } = context;
  if (actor && (!isActiveActor(actor) || !isLeader(actor))) {
    throw new DomainError(ERROR_CODES.FORBIDDEN, 403, 'Chỉ Leader dự án mới được xóa đầu việc.');
  }
  const targetId = requireNonEmptyString(taskId, 'Mã đầu việc');
  const list = Array.isArray(existingTasks) ? existingTasks : [];
  const exists = list.some((t) => t && t.id === targetId);
  if (!exists) {
    throw new DomainError(ERROR_CODES.ENTITY_NOT_FOUND, 404, `Không tìm thấy đầu việc "${targetId}".`);
  }
  return list.filter((t) => t && t.id !== targetId);
}

/**
 * Resolve navigation target step for a task across Phase 1 (Bidding DT_B1..DT_B4) and Phase 2 (Execution B1..B5).
 * @param {Record<string, any> | null | undefined} task
 * @param {Array<Record<string, any>>} bidPackages
 * @param {Array<Record<string, any>>} projects
 * @returns {{ phase: string, stepCode: string, stepNumber: number | null, targetView: string, bidPackageId: string | null, projectId: string | null, canJumpToStep: boolean, fallbackToBidStep4: boolean, blockedReason: string }}
 */
export function resolveTaskExecutionTarget(task, bidPackages = [], projects = []) {
  if (!task || typeof task !== 'object') {
    return {
      phase: 'GENERAL',
      stepCode: PROJECT_TASK_STEPS.CHUNG,
      stepNumber: null,
      targetView: 'detail',
      bidPackageId: null,
      projectId: null,
      canJumpToStep: false,
      fallbackToBidStep4: false,
      blockedReason: 'Không có thông tin đầu việc.'
    };
  }

  const bids = Array.isArray(bidPackages) ? bidPackages : [];
  const projList = Array.isArray(projects) ? projects : [];
  const stepCode = String(task.stepCode || PROJECT_TASK_STEPS.CHUNG).trim().toUpperCase();

  const directBid = task.bidPackageId ? bids.find((b) => b && b.id === task.bidPackageId) : null;
  const directProj = task.projectId ? projList.find((p) => p && p.id === task.projectId) : null;
  const resolvedBidId = task.bidPackageId || directProj?.sourceBidPackageId || null;
  const resolvedProjId = task.projectId || directBid?.linkedProjectId || null;

  const dtMatch = /^DT_B([1-4])$/.exec(stepCode);
  if (dtMatch) {
    const stepNumber = Number(dtMatch[1]);
    const hasBid = Boolean(resolvedBidId);
    return {
      phase: PROJECT_TASK_PHASES.PRE_PROJECT,
      stepCode,
      stepNumber,
      targetView: 'bidding',
      bidPackageId: resolvedBidId,
      projectId: resolvedProjId,
      canJumpToStep: hasBid,
      fallbackToBidStep4: false,
      blockedReason: hasBid ? '' : 'Đầu việc chưa gắn Gói thầu Đấu thầu.'
    };
  }

  const execMatch = /^B([1-5])$/.exec(stepCode);
  if (execMatch) {
    const stepNumber = Number(execMatch[1]);
    if (resolvedProjId) {
      return {
        phase: PROJECT_TASK_PHASES.EXECUTION,
        stepCode,
        stepNumber,
        targetView: 'fulfillment',
        bidPackageId: resolvedBidId,
        projectId: resolvedProjId,
        canJumpToStep: true,
        fallbackToBidStep4: false,
        blockedReason: ''
      };
    }
    return {
      phase: PROJECT_TASK_PHASES.EXECUTION,
      stepCode,
      stepNumber: 4,
      targetView: resolvedBidId ? 'bidding' : 'detail',
      bidPackageId: resolvedBidId,
      projectId: null,
      canJumpToStep: false,
      fallbackToBidStep4: Boolean(resolvedBidId),
      blockedReason: 'Gói thầu chưa chuyển giao thành Dự án triển khai (cần ký HĐ ở Bước 4 Đấu thầu).'
    };
  }

  return {
    phase: 'GENERAL',
    stepCode,
    stepNumber: null,
    targetView: 'detail',
    bidPackageId: resolvedBidId,
    projectId: resolvedProjId,
    canJumpToStep: false,
    fallbackToBidStep4: false,
    blockedReason: ''
  };
}

/**
 * Validate and build project/bid tasks from selected template items (optionally skipping duplicate titles).
 * @param {unknown} selectedItems
 * @param {{ bidPackageId?: string | null, projectId?: string | null, existingTasks?: Array<any>, skipExistingTitles?: boolean, users?: Array<any>, createdBy?: string | null, now?: string }} options
 * @returns {Array<Record<string, any>>}
 */
export function buildTasksFromTemplateItems(selectedItems, options = {}) {
  if (!Array.isArray(selectedItems) || selectedItems.length === 0) {
    throw new DomainError(
      ERROR_CODES.INVALID_INPUT,
      400,
      'Vui lòng chọn ít nhất 1 đầu việc từ khung mẫu.'
    );
  }

  const {
    bidPackageId = null,
    projectId = null,
    existingTasks = [],
    skipExistingTitles = true,
    users = [],
    createdBy = null,
    now = new Date().toISOString()
  } = options || {};

  const existingList = Array.isArray(existingTasks) ? existingTasks : [];
  const existingTitles = new Set(
    existingList
      .filter((t) => t && t.title)
      .map((t) => String(t.title).trim().toLowerCase())
  );

  const created = [];
  let orderOffset = existingList.length;
  for (let idx = 0; idx < selectedItems.length; idx += 1) {
    const raw = requireObject(selectedItems[idx], `mục khung mẫu #${idx + 1}`);
    const cleanTitle = requireNonEmptyString(raw.title, `Tên đầu việc mẫu #${idx + 1}`);
    if (skipExistingTitles && existingTitles.has(cleanTitle.toLowerCase())) {
      continue;
    }
    orderOffset += 1;
    const stepCode = validateStepCode(raw.stepCode || PROJECT_TASK_STEPS.CHUNG);
    const task = createProjectTask(
      {
        ...raw,
        id: raw.id || `ptask-tpl-${orderOffset}-${Math.random().toString(36).slice(2, 6)}`,
        projectId: projectId ? String(projectId).trim() : null,
        bidPackageId: bidPackageId ? String(bidPackageId).trim() : null,
        stepCode,
        title: cleanTitle,
        sortOrder: Number.isFinite(Number(raw.sortOrder)) ? Number(raw.sortOrder) : orderOffset,
        createdBy: raw.createdBy || createdBy || null
      },
      { users, existingCount: orderOffset - 1, now }
    );
    existingTitles.add(cleanTitle.toLowerCase());
    created.push(task);
  }
  return created;
}
