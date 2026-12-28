import {
  DomainError,
  ERROR_CODES,
  optionalString,
  requireNonEmptyString,
  requireObject
} from './errors.js';
import { isActiveActor, isLeader } from './auth-rbac.js';

export const DAILY_TASK_PRIORITIES = Object.freeze({
  URGENT: 'urgent',
  MEDIUM: 'medium'
});

export const DAILY_TASK_PRIORITY_LABELS = Object.freeze({
  urgent: 'Khẩn cấp',
  medium: 'Trung bình'
});

export const DAILY_TASK_STATUSES = Object.freeze({
  BACKLOG: 'backlog',
  IN_PROGRESS: 'in_progress',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled'
});

export const DAILY_TASK_STATUS_LABELS = Object.freeze({
  backlog: 'Tồn đọng',
  in_progress: 'Đang làm',
  completed: 'Hoàn thành',
  cancelled: 'Hủy'
});

const VALID_PRIORITIES = Object.values(DAILY_TASK_PRIORITIES);
const VALID_STATUSES = Object.values(DAILY_TASK_STATUSES);

function toLocalDateString(isoOrDate) {
  if (!isoOrDate) return getTodayIsoVn();
  const str = String(isoOrDate).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return getTodayIsoVn();
  const vnTime = new Date(parsed.getTime() + 7 * 60 * 60 * 1000);
  return vnTime.toISOString().slice(0, 10);
}

export function getTodayIsoVn(nowInput = null) {
  const base = nowInput ? new Date(nowInput) : new Date();
  const vnTime = new Date(base.getTime() + 7 * 60 * 60 * 1000);
  return vnTime.toISOString().slice(0, 10);
}

/**
 * Convert an ISO timestamp or YYYY-MM-DD string to a YYYY-MM-DD key in Vietnam timezone (+07:00).
 * Returns empty string if input is empty or invalid.
 */
export function toVnDateKey(isoOrDate) {
  if (!isoOrDate) return '';
  const str = String(isoOrDate).trim();
  if (!str) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return '';
  const vnTime = new Date(parsed.getTime() + 7 * 60 * 60 * 1000);
  return vnTime.toISOString().slice(0, 10);
}

/**
 * Shift a YYYY-MM-DD date string by deltaDays (e.g. -1 for yesterday).
 */
export function shiftIsoDateVn(baseIso, deltaDays = 0) {
  const key = toVnDateKey(baseIso) || getTodayIsoVn();
  const baseMs = Date.parse(`${key}T00:00:00Z`);
  if (!Number.isFinite(baseMs)) return getTodayIsoVn();
  return new Date(baseMs + deltaDays * 86400000).toISOString().slice(0, 10);
}

/**
 * Check whether a Daily Task falls within the inclusive [from, to] YYYY-MM-DD range
 * based on the selected date field ('dueDate' or 'createdDate').
 */
export function matchesDailyTaskDateRange(task, { field = 'dueDate', from = '', to = '' } = {}) {
  const cleanFrom = from ? String(from).trim().slice(0, 10) : '';
  const cleanTo = to ? String(to).trim().slice(0, 10) : '';
  if (!cleanFrom && !cleanTo) return true;
  if (!task || typeof task !== 'object') return false;

  const rawValue = field === 'createdDate'
    ? (task.createdDate || task.createdAt)
    : task.dueDate;
  const key = toVnDateKey(rawValue);
  if (!key) return false;

  if (cleanFrom && key < cleanFrom) return false;
  if (cleanTo && key > cleanTo) return false;
  return true;
}

function validatePriority(raw) {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return DAILY_TASK_PRIORITIES.MEDIUM;
  }
  const normalized = String(raw).trim().toLowerCase();
  if (!VALID_PRIORITIES.includes(normalized)) {
    throw new DomainError(
      ERROR_CODES.INVALID_INPUT,
      400,
      `Mức độ "${raw}" không hợp lệ (chỉ hỗ trợ Khẩn cấp hoặc Trung bình).`
    );
  }
  return normalized;
}

function validateStatus(raw) {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return DAILY_TASK_STATUSES.BACKLOG;
  }
  const normalized = String(raw).trim().toLowerCase();
  if (!VALID_STATUSES.includes(normalized)) {
    throw new DomainError(
      ERROR_CODES.INVALID_INPUT,
      400,
      `Trạng thái "${raw}" không hợp lệ.`
    );
  }
  return normalized;
}

function validateOptionalDate(raw, label) {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return null;
  }
  const clean = String(raw).trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean) || Number.isNaN(new Date(`${clean}T00:00:00Z`).getTime())) {
    throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, `${label} không đúng định dạng YYYY-MM-DD.`);
  }
  return clean;
}

function resolveOptionalAssignee(rawAssigneeId, users = []) {
  if (rawAssigneeId === undefined || rawAssigneeId === null || String(rawAssigneeId).trim() === '') {
    return null;
  }
  const targetId = String(rawAssigneeId).trim();
  const matched = Array.isArray(users) ? users.find((u) => u && u.id === targetId) : null;
  if (!matched || matched.active === false) {
    throw new DomainError(
      ERROR_CODES.INVALID_INPUT,
      400,
      `Nhân sự thực hiện "${targetId}" không tồn tại hoặc đã bị khóa.`
    );
  }
  return matched.id;
}

function assertDateOrder(createdDate, dueDate) {
  if (createdDate && dueDate && dueDate < createdDate) {
    throw new DomainError(
      ERROR_CODES.INVALID_INPUT,
      400,
      'Ngày kết thúc không được nhỏ hơn ngày tạo.'
    );
  }
}

export function collectDailyTaskAssignees(task) {
  const out = [];
  if (Array.isArray(task?.assigneeIds)) {
    for (const id of task.assigneeIds) {
      if (id && !out.includes(id)) out.push(id);
    }
  }
  if (task?.assigneeId && !out.includes(task.assigneeId)) out.unshift(task.assigneeId);
  if (task?.secondaryAssigneeId && !out.includes(task.secondaryAssigneeId)) out.push(task.secondaryAssigneeId);
  return out;
}

export function normalizeHandoverDocs(rawList) {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .filter((item) => item && typeof item === 'object')
    .map((item, idx) => ({
      id: item.id ? String(item.id).trim() : `hdoc-${Date.now()}-${idx + 1}`,
      name: String(item.name || '').trim(),
      status: item.status === 'da_nhan' ? 'da_nhan' : 'chua_nhan',
      receivedAt: item.receivedAt ? String(item.receivedAt).trim() : '',
      note: String(item.note || '').trim(),
      files: Array.isArray(item.files) ? [...item.files] : []
    }));
}

export function canEditDailyTask(actor, task) {
  if (!isActiveActor(actor) || !task || typeof task !== 'object') return false;
  if (isLeader(actor)) return true;
  const assignees = collectDailyTaskAssignees(task);
  if (assignees.includes(actor.id)) return true;
  if (assignees.length === 0 && task.createdBy === actor.id) return true;
  return false;
}

/**
 * Create a standalone Daily Task (unrelated to any Project or BidPackage).
 * @param {unknown} input
 * @param {{ actor?: any, users?: Array<any>, existingCount?: number, now?: string }} context
 * @returns {Record<string, any>}
 */
export function createDailyTask(input, context = {}) {
  const { actor, users = [], existingCount = 0, now = new Date().toISOString() } = context;
  if (actor && !isActiveActor(actor)) {
    throw new DomainError(ERROR_CODES.FORBIDDEN, 403, 'Tài khoản không hoạt động.');
  }

  const data = requireObject(input, 'công việc hàng ngày');
  const title = requireNonEmptyString(data.title, 'Tên công việc hàng ngày');
  const description = optionalString(data.description, 'Mô tả công việc');
  const priority = validatePriority(data.priority);
  const status = validateStatus(data.status);
  const resolvedAssigneeIds = Array.isArray(data.assigneeIds)
    ? Array.from(new Set(data.assigneeIds.map((id) => resolveOptionalAssignee(id, users)).filter(Boolean)))
    : Array.from(new Set([
        resolveOptionalAssignee(data.assigneeId, users),
        resolveOptionalAssignee(data.secondaryAssigneeId, users)
      ].filter(Boolean)));
  const assigneeId = resolvedAssigneeIds[0] || null;
  const secondaryAssigneeId = resolvedAssigneeIds[1] || null;
  const createdDate = validateOptionalDate(data.createdDate, 'Ngày tạo') || toLocalDateString(now);
  const dueDate = validateOptionalDate(data.dueDate, 'Ngày kết thúc');
  assertDateOrder(createdDate, dueDate);

  const resolvedStatus = assigneeId && status === DAILY_TASK_STATUSES.BACKLOG && data.status === undefined
    ? DAILY_TASK_STATUSES.IN_PROGRESS
    : status;

  return {
    id: data.id ? String(data.id).trim() : `dtask-${Date.now()}-${existingCount + 1}`,
    title,
    description,
    assigneeId,
    secondaryAssigneeId,
    assigneeIds: resolvedAssigneeIds,
    priority,
    status: resolvedStatus,
    createdDate,
    dueDate,
    claimedAt: assigneeId ? now : null,
    completedAt: resolvedStatus === DAILY_TASK_STATUSES.COMPLETED ? now : null,
    resultNote: optionalString(data.resultNote, 'Kết quả thực hiện'),
    attachments: Array.isArray(data.attachments) ? [...data.attachments] : [],
    handoverDocs: normalizeHandoverDocs(data.handoverDocs),
    createdBy: data.createdBy || actor?.id || null,
    createdAt: data.createdAt || now
  };
}

/**
 * Self-claim an unassigned Daily Task.
 * @param {string} taskId
 * @param {Array<Record<string, any>>} existingTasks
 * @param {{ actor: any, now?: string }} context
 * @returns {Record<string, any>}
 */
export function claimDailyTask(taskId, existingTasks = [], context = {}) {
  const { actor, now = new Date().toISOString() } = context;
  if (!isActiveActor(actor)) {
    throw new DomainError(ERROR_CODES.UNAUTHORIZED, 401, 'Cần đăng nhập để nhận việc hàng ngày.');
  }
  const cleanId = requireNonEmptyString(taskId, 'Mã công việc hàng ngày');
  const current = (Array.isArray(existingTasks) ? existingTasks : []).find((t) => t && t.id === cleanId);
  if (!current) {
    throw new DomainError(ERROR_CODES.ENTITY_NOT_FOUND, 404, `Không tìm thấy công việc hàng ngày "${cleanId}".`);
  }
  if (current.assigneeId) {
    throw new DomainError(ERROR_CODES.TASK_ALREADY_CLAIMED, 409, 'Công việc này đã có nhân sự nhận trước đó.');
  }
  return {
    ...current,
    assigneeId: actor.id,
    claimedAt: now,
    status: current.status === DAILY_TASK_STATUSES.BACKLOG ? DAILY_TASK_STATUSES.IN_PROGRESS : current.status
  };
}

/**
 * Update a Daily Task with RBAC enforcement.
 * @param {string} taskId
 * @param {unknown} updates
 * @param {Array<Record<string, any>>} existingTasks
 * @param {{ actor?: any, users?: Array<any>, now?: string }} context
 * @returns {Record<string, any>}
 */
export function updateDailyTask(taskId, updates, existingTasks = [], context = {}) {
  const { actor, users = [], now = new Date().toISOString() } = context;
  const cleanId = requireNonEmptyString(taskId, 'Mã công việc hàng ngày');
  const current = (Array.isArray(existingTasks) ? existingTasks : []).find((t) => t && t.id === cleanId);
  if (!current) {
    throw new DomainError(ERROR_CODES.ENTITY_NOT_FOUND, 404, `Không tìm thấy công việc hàng ngày "${cleanId}".`);
  }
  if (actor && !canEditDailyTask(actor, current)) {
    throw new DomainError(ERROR_CODES.FORBIDDEN, 403, 'Bạn chỉ được cập nhật công việc hàng ngày được giao cho mình.');
  }

  const patch = requireObject(updates, 'cập nhật công việc hàng ngày');
  const actorIsLeader = !actor || isLeader(actor);
  const canEditMeta = actorIsLeader || current.createdBy === actor?.id;

  const nextTitle = canEditMeta && patch.title !== undefined ? requireNonEmptyString(patch.title, 'Tên công việc') : current.title;
  const nextDesc = canEditMeta && patch.description !== undefined ? optionalString(patch.description, 'Mô tả') : current.description;
  const nextPriority = canEditMeta && patch.priority !== undefined ? validatePriority(patch.priority) : current.priority;
  const nextCreatedDate = canEditMeta && patch.createdDate !== undefined
    ? (validateOptionalDate(patch.createdDate, 'Ngày tạo') || current.createdDate)
    : current.createdDate;
  const nextDueDate = canEditMeta && patch.dueDate !== undefined
    ? validateOptionalDate(patch.dueDate, 'Ngày kết thúc')
    : current.dueDate;
  assertDateOrder(nextCreatedDate, nextDueDate);

  let nextAssigneeIds;
  if (actorIsLeader && Array.isArray(patch.assigneeIds)) {
    nextAssigneeIds = Array.from(new Set(patch.assigneeIds.map((id) => resolveOptionalAssignee(id, users)).filter(Boolean)));
  } else {
    const nextAssigneeId = actorIsLeader && patch.assigneeId !== undefined
      ? resolveOptionalAssignee(patch.assigneeId, users)
      : current.assigneeId;
    const resolvedSecondary = actorIsLeader && patch.secondaryAssigneeId !== undefined
      ? resolveOptionalAssignee(patch.secondaryAssigneeId, users)
      : (current.secondaryAssigneeId || null);
    const nextSecondaryAssigneeId = resolvedSecondary && resolvedSecondary !== nextAssigneeId
      ? resolvedSecondary
      : null;
    nextAssigneeIds = Array.from(new Set([
      nextAssigneeId,
      nextSecondaryAssigneeId,
      ...(Array.isArray(current.assigneeIds) ? current.assigneeIds : [])
    ].filter(Boolean)));
  }
  const nextAssigneeId = nextAssigneeIds[0] || null;
  const nextSecondaryAssigneeId = nextAssigneeIds[1] || null;

  const nextStatus = patch.status !== undefined ? validateStatus(patch.status) : current.status;

  return {
    ...current,
    title: nextTitle,
    description: nextDesc,
    priority: nextPriority,
    createdDate: nextCreatedDate,
    dueDate: nextDueDate,
    assigneeId: nextAssigneeId,
    secondaryAssigneeId: nextSecondaryAssigneeId,
    assigneeIds: nextAssigneeIds,
    claimedAt: nextAssigneeId ? (current.assigneeId === nextAssigneeId ? current.claimedAt : now) : null,
    status: nextStatus,
    completedAt: nextStatus === DAILY_TASK_STATUSES.COMPLETED ? (current.completedAt || now) : null,
    resultNote: patch.resultNote !== undefined ? optionalString(patch.resultNote, 'Kết quả') : current.resultNote,
    attachments: patch.attachments !== undefined && Array.isArray(patch.attachments)
      ? [...patch.attachments]
      : (current.attachments || []),
    handoverDocs: patch.handoverDocs !== undefined
      ? normalizeHandoverDocs(patch.handoverDocs)
      : normalizeHandoverDocs(current.handoverDocs)
  };
}

/**
 * Delete a Daily Task (Leader or creator if unassigned).
 * @param {string} taskId
 * @param {Array<Record<string, any>>} existingTasks
 * @param {{ actor?: any }} context
 * @returns {Array<Record<string, any>>}
 */
export function deleteDailyTask(taskId, existingTasks = [], context = {}) {
  const { actor } = context;
  const cleanId = requireNonEmptyString(taskId, 'Mã công việc hàng ngày');
  const list = Array.isArray(existingTasks) ? existingTasks : [];
  const current = list.find((t) => t && t.id === cleanId);
  if (!current) {
    throw new DomainError(ERROR_CODES.ENTITY_NOT_FOUND, 404, `Không tìm thấy công việc hàng ngày "${cleanId}".`);
  }
  const allowed = !actor || isLeader(actor) || (!current.assigneeId && current.createdBy === actor.id);
  if (!allowed) {
    throw new DomainError(ERROR_CODES.FORBIDDEN, 403, 'Chỉ Leader mới được xóa công việc hàng ngày đã giao.');
  }
  return list.filter((t) => t && t.id !== cleanId);
}

/**
 * Compute date range [startIso, endIso] for day / week (Mon-Sun) / month filtering.
 * @param {'day' | 'week' | 'month' | 'all'} period
 * @param {string} anchorDateIso
 * @returns {{ rangeStart: string | null, rangeEnd: string | null }}
 */
export function resolvePeriodRange(period = 'all', anchorDateIso = '') {
  const cleanPeriod = String(period || 'all').toLowerCase();
  if (cleanPeriod === 'all') {
    return { rangeStart: null, rangeEnd: null };
  }
  const anchor = /^\d{4}-\d{2}-\d{2}$/.test(String(anchorDateIso || '').slice(0, 10))
    ? String(anchorDateIso).slice(0, 10)
    : getTodayIsoVn();

  if (cleanPeriod === 'day') {
    return { rangeStart: anchor, rangeEnd: anchor };
  }
  if (cleanPeriod === 'month') {
    const [y, m] = anchor.split('-').map(Number);
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const mm = String(m).padStart(2, '0');
    return {
      rangeStart: `${y}-${mm}-01`,
      rangeEnd: `${y}-${mm}-${String(lastDay).padStart(2, '0')}`
    };
  }
  // week (Monday -> Sunday)
  const d = new Date(`${anchor}T00:00:00Z`);
  const dayOfWeek = d.getUTCDay(); // 0=Sun..6=Sat
  const diffToMon = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const mon = new Date(d.getTime() + diffToMon * 86400000);
  const sun = new Date(mon.getTime() + 6 * 86400000);
  return {
    rangeStart: mon.toISOString().slice(0, 10),
    rangeEnd: sun.toISOString().slice(0, 10)
  };
}

/**
 * Build overview analytics for standalone Daily Tasks:
 * 1. Status summary + tasks sorted by createdAt desc per status
 * 2. Personnel progress (completed/total + overdue + tasks)
 * 3. Workload Donut chart filtered by day/week/month/all and all/in_progress
 * @param {Array<Record<string, any>>} tasks
 * @param {Array<Record<string, any>>} users
 * @param {{ period?: string, date?: string, workloadScope?: string, now?: string }} options
 */
export function buildDailyTasksOverview(tasks = [], users = [], options = {}) {
  const {
    period = 'all',
    date = '',
    workloadScope = 'all',
    now = new Date().toISOString()
  } = options || {};
  const list = Array.isArray(tasks) ? tasks.filter(Boolean) : [];
  const userMap = new Map((Array.isArray(users) ? users : []).filter(Boolean).map((u) => [u.id, u]));
  const todayIso = getTodayIsoVn(now);

  const sortedByCreatedAt = [...list].sort((a, b) => {
    const tA = String(a.createdAt || a.createdDate || '');
    const tB = String(b.createdAt || b.createdDate || '');
    return tB.localeCompare(tA);
  });

  const counts = { backlog: 0, in_progress: 0, completed: 0, cancelled: 0 };
  const tasksByStatus = { backlog: [], in_progress: [], completed: [], cancelled: [] };

  for (const t of sortedByCreatedAt) {
    const st = VALID_STATUSES.includes(t.status) ? t.status : DAILY_TASK_STATUSES.BACKLOG;
    counts[st] += 1;
    tasksByStatus[st].push(t);
  }

  // Personnel Progress (count task for every assigned user)
  const progMap = new Map();
  for (const t of sortedByCreatedAt) {
    const assignees = collectDailyTaskAssignees(t);
    if (assignees.length === 0) continue;
    const isCompleted = t.status === DAILY_TASK_STATUSES.COMPLETED;
    const isOverdue = Boolean(
      t.dueDate &&
      toLocalDateString(t.dueDate) < todayIso &&
      t.status !== DAILY_TASK_STATUSES.COMPLETED &&
      t.status !== DAILY_TASK_STATUSES.CANCELLED
    );
    for (const uid of assignees) {
      const u = userMap.get(uid);
      if (!progMap.has(uid)) {
        progMap.set(uid, {
          userId: uid,
          fullName: u?.fullName || (uid === t.assigneeId ? t.assigneeName : '') || uid,
          department: u?.department || '',
          totalTasks: 0,
          completedTasks: 0,
          overdueCount: 0,
          tasks: []
        });
      }
      const entry = progMap.get(uid);
      entry.totalTasks += 1;
      if (isCompleted) entry.completedTasks += 1;
      if (isOverdue) entry.overdueCount += 1;
      entry.tasks.push(t);
    }
  }

  const personnelProgress = Array.from(progMap.values())
    .map((p) => ({
      ...p,
      completionRate: p.totalTasks > 0 ? Math.round((p.completedTasks * 100) / p.totalTasks) : 0
    }))
    .sort((a, b) => b.totalTasks - a.totalTasks || a.fullName.localeCompare(b.fullName, 'vi'));

  // Workload Donut filtered by period (day / week / month / all)
  const { rangeStart, rangeEnd } = resolvePeriodRange(period, date || todayIso);
  const periodTasks = sortedByCreatedAt.filter((t) => {
    if (workloadScope === 'in_progress' && t.status !== DAILY_TASK_STATUSES.IN_PROGRESS) return false;
    if (!rangeStart || !rangeEnd) return true;
    const refDate = toLocalDateString(t.createdDate || t.createdAt);
    return refDate >= rangeStart && refDate <= rangeEnd;
  });

  const workloadMap = new Map();
  let totalWorkloadShares = 0;
  for (const t of periodTasks) {
    const assignees = collectDailyTaskAssignees(t);
    const keys = assignees.length > 0 ? assignees : ['__unassigned__'];
    for (const key of keys) {
      const isUnassigned = key === '__unassigned__';
      const u = isUnassigned ? null : userMap.get(key);
      if (!workloadMap.has(key)) {
        workloadMap.set(key, {
          userId: key,
          fullName: isUnassigned
            ? 'Chưa giao'
            : (u?.fullName || (key === t.assigneeId ? t.assigneeName : '') || key),
          taskCount: 0
        });
      }
      workloadMap.get(key).taskCount += 1;
      totalWorkloadShares += 1;
    }
  }

  const totalPeriod = periodTasks.length;
  const workloadItems = Array.from(workloadMap.values())
    .map((w) => ({
      ...w,
      percentage: totalWorkloadShares > 0 ? Math.round((w.taskCount * 1000) / totalWorkloadShares) / 10 : 0
    }))
    .sort((a, b) => b.taskCount - a.taskCount || a.fullName.localeCompare(b.fullName, 'vi'));

  return {
    statusSummary: {
      total: sortedByCreatedAt.length,
      counts,
      tasksByStatus
    },
    personnelProgress,
    workloadPie: {
      period,
      rangeStart,
      rangeEnd,
      totalTasks: totalPeriod,
      totalShares: totalWorkloadShares,
      items: workloadItems
    }
  };
}

export function getDailyTaskDeadlineBadge(dueDate, status, todayIso = getTodayIsoVn()) {
  if (!dueDate) return null;
  if (status === DAILY_TASK_STATUSES.COMPLETED) {
    return { label: 'Đã hoàn thành', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
  }
  if (status === DAILY_TASK_STATUSES.CANCELLED) {
    return { label: 'Đã hủy', cls: 'bg-slate-100 text-slate-500 border-slate-200' };
  }
  const dueMs = Date.parse(`${String(dueDate).slice(0, 10)}T00:00:00Z`);
  const todayMs = Date.parse(`${String(todayIso).slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(dueMs) || !Number.isFinite(todayMs)) return null;

  const diffDays = Math.round((dueMs - todayMs) / 86400000);
  if (diffDays < 0) {
    return {
      label: `Quá hạn ${Math.abs(diffDays)} ngày`,
      cls: 'bg-rose-50 text-rose-700 border-rose-300 font-bold'
    };
  }
  if (diffDays === 0) {
    return {
      label: 'Hạn hôm nay',
      cls: 'bg-amber-100 text-amber-900 border-amber-300 font-bold'
    };
  }
  if (diffDays <= 2) {
    return {
      label: `Còn ${diffDays} ngày`,
      cls: 'bg-amber-50 text-amber-800 border-amber-200 font-semibold'
    };
  }
  return {
    label: `Còn ${diffDays} ngày`,
    cls: 'bg-blue-50 text-blue-700 border-blue-200 font-semibold'
  };
}
