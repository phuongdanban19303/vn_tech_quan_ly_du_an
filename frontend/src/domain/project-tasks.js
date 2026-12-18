import {
  DomainError,
  ERROR_CODES,
  optionalString,
  requireNonEmptyString,
  requireObject
} from './errors.js';
import { isActiveActor, isLeader } from './auth-rbac.js';

export const PROJECT_TASK_STEPS = Object.freeze({
  B1: 'B1',
  B2: 'B2',
  B3: 'B3',
  B4: 'B4',
  B5: 'B5',
  CHUNG: 'CHUNG'
});

export const PROJECT_TASK_STEP_LABELS = Object.freeze({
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

const VALID_STEPS = Object.values(PROJECT_TASK_STEPS);
const VALID_STATUSES = Object.values(PROJECT_TASK_STATUSES);

export const DEFAULT_PROJECT_TASK_TEMPLATE = Object.freeze([
  {
    stepCode: PROJECT_TASK_STEPS.B1,
    sortOrder: 1,
    title: 'Rà soát danh mục & định mức hàng hóa hợp đồng',
    description: 'Kiểm tra mã hàng, số lượng theo hợp đồng và chuẩn bị định mức đối soát.'
  },
  {
    stepCode: PROJECT_TASK_STEPS.B1,
    sortOrder: 2,
    title: 'Lập Đơn nhập mua & đặt hàng Nhà cung cấp',
    description: 'Chọn mặt hàng, thống nhất đơn giá, ngày NCC giao và địa điểm nhận hàng (TH1/TH2/TH3).'
  },
  {
    stepCode: PROJECT_TASK_STEPS.B1,
    sortOrder: 3,
    title: 'Thu thập Hóa đơn đầu vào & CO-CQ / GTCNXX',
    description: 'Kiểm tra và tải lên đầy đủ chứng từ đầu vào khi hàng về.'
  },
  {
    stepCode: PROJECT_TASK_STEPS.B2,
    sortOrder: 4,
    title: 'Điều phối lịch giao nhận đến điểm trường / kho',
    description: 'Liên hệ đầu mối nhận hàng tại trường hoặc kho tạm để chốt lịch bàn giao.'
  },
  {
    stepCode: PROJECT_TASK_STEPS.B2,
    sortOrder: 5,
    title: 'Cập nhật chi phí vận chuyển & Biên bản giao nhận',
    description: 'Ghi nhận chi phí phát sinh (nếu có) và tải biên bản giao nhận có xác nhận.'
  },
  {
    stepCode: PROJECT_TASK_STEPS.B3,
    sortOrder: 6,
    title: 'Kiểm tra phân loại hàng Có lắp đặt / Không lắp đặt',
    description: 'Đối chiếu các đơn/lô hàng đã giao xong để chuyển luồng thi công hoặc sang nghiệm thu.'
  },
  {
    stepCode: PROJECT_TASK_STEPS.B4,
    sortOrder: 7,
    title: 'Phân công đội thợ / nhân công thi công lắp đặt',
    description: 'Giao thợ lắp đặt tại các điểm trường, theo dõi tiến độ & ngày thợ cam kết.'
  },
  {
    stepCode: PROJECT_TASK_STEPS.B4,
    sortOrder: 8,
    title: 'Nghiệm thu lắp đặt & chốt chi phí thi công',
    description: 'Xác nhận hoàn thành tại điểm, cập nhật chi phí nhân công / phụ cấp & cam kết thanh toán.'
  },
  {
    stepCode: PROJECT_TASK_STEPS.B5,
    sortOrder: 9,
    title: 'Hoàn thiện bộ hồ sơ Bàn giao Nghiệm thu tổng',
    description: 'Thu thập đủ hồ sơ ký kết từ các điểm trường và trình Leader duyệt đóng dự án.'
  }
]);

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
  return DEFAULT_PROJECT_TASK_TEMPLATE.map((tpl, idx) => ({
    id: `ptask-${pid}-${idx + 1}`,
    projectId: pid,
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
 * Create a new project task (Leader only).
 * @param {unknown} input
 * @param {{ actor?: any, users?: Array<any>, existingCount?: number, now?: string }} context
 * @returns {Record<string, any>}
 */
export function createProjectTask(input, context = {}) {
  const { actor, users = [], existingCount = 0, now = new Date().toISOString() } = context;
  if (actor) {
    if (!isActiveActor(actor) || !isLeader(actor)) {
      throw new DomainError(ERROR_CODES.FORBIDDEN, 403, 'Chỉ Leader dự án mới được thêm đầu việc mới.');
    }
  }
  const data = requireObject(input, 'đầu việc dự án');
  const projectId = requireNonEmptyString(data.projectId, 'Mã dự án');
  const title = requireNonEmptyString(data.title, 'Tên đầu việc');
  const stepCode = validateStepCode(data.stepCode);
  const status = validateTaskStatus(data.status);
  const assigneeId = resolveAssigneeId(data.assigneeId, users);
  const dueDate = data.dueDate ? String(data.dueDate).trim() : null;
  const sortOrder = Number.isFinite(Number(data.sortOrder)) ? Number(data.sortOrder) : existingCount + 1;

  return {
    id: data.id ? String(data.id).trim() : `ptask-${Date.now()}-${existingCount + 1}`,
    projectId,
    stepCode,
    sortOrder,
    title,
    description: optionalString(data.description, 'Hướng dẫn'),
    assigneeId,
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
      : PROJECT_TASK_STATUSES.IN_PROGRESS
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
  const nextAssigneeId = actorIsLeader && updates.assigneeId !== undefined
    ? resolveAssigneeId(updates.assigneeId, users)
    : current.assigneeId;

  return {
    ...current,
    stepCode: actorIsLeader && updates.stepCode !== undefined ? validateStepCode(updates.stepCode) : current.stepCode,
    sortOrder: actorIsLeader && updates.sortOrder !== undefined ? Number(updates.sortOrder) || 0 : current.sortOrder,
    title: actorIsLeader && updates.title !== undefined ? requireNonEmptyString(updates.title, 'Tên đầu việc') : current.title,
    description: actorIsLeader && updates.description !== undefined ? optionalString(updates.description, 'Hướng dẫn') : current.description,
    dueDate: actorIsLeader && updates.dueDate !== undefined ? (updates.dueDate ? String(updates.dueDate).trim() : null) : current.dueDate,
    assigneeId: nextAssigneeId,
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
