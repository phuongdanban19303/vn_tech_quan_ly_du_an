import {
  DomainError,
  ERROR_CODES,
  optionalString,
  requireNonEmptyString,
  requireObject
} from './errors.js';
import { SYSTEM_ROLES, validateSystemRole } from './auth-rbac.js';
import { normalizeTelegramUsername } from './telegram-bot.js';

export const JOB_TITLE_SUGGESTIONS = Object.freeze([
  'Quản lý dự án',
  'Kế toán',
  'Mua hàng',
  'Kho vận & Giao nhận',
  'Kỹ thuật Triển khai',
  'Vận hành & Hồ sơ',
  'Giám sát'
]);

export const DYNAMIC_ROLES = Object.freeze({
  LEADER: 'Leader dự án',
  KE_TOAN: 'Kế toán / Đối tiền',
  KIEM_KE: 'Kiểm kê kho',
  TRIEN_KHAI: 'Triển khai / Lắp đặt',
  VAN_HANH: 'Vận hành',
  GIAM_SAT: 'Giám sát'
});

/**
 * Validate a dynamic role code.
 * @param {unknown} roleCode
 * @returns {string}
 */
export function validateRoleCode(roleCode) {
  const normalized = requireNonEmptyString(roleCode, 'Mã vai trò').toUpperCase();
  if (!Object.prototype.hasOwnProperty.call(DYNAMIC_ROLES, normalized)) {
    throw new DomainError(
      ERROR_CODES.INVALID_INPUT,
      400,
      `Vai trò "${normalized}" không thuộc danh mục vai trò hợp lệ.`
    );
  }
  return normalized;
}

/**
 * Create a user record without a hardcoded system role.
 * @param {unknown} input
 * @param {Array<Record<string, any>>} existingUsers
 * @returns {Record<string, any>}
 */
export function createUser(input, existingUsers = []) {
  const data = requireObject(input, 'nhân sự');
  const fullName = requireNonEmptyString(data.fullName, 'Họ tên nhân sự');
  const phone = optionalString(data.phone, 'Số điện thoại');
  const email = optionalString(data.email, 'Email');
  const department = optionalString(data.department, 'Phòng ban');
  const active = data.active === undefined ? true : Boolean(data.active);
  const systemRole = data.systemRole !== undefined && data.systemRole !== null && data.systemRole !== ''
    ? validateSystemRole(data.systemRole)
    : SYSTEM_ROLES.STAFF;
  const username = data.username !== undefined && data.username !== null && String(data.username).trim() !== ''
    ? requireNonEmptyString(data.username, 'Tên đăng nhập')
    : (email || fullName.toLowerCase().replace(/\s+/g, '.'));
  const password = data.password !== undefined && data.password !== null && String(data.password).trim() !== ''
    ? String(data.password).trim()
    : '123456';
  const telegramUsername = normalizeTelegramUsername(data.telegramUsername || '');
  const telegramChatId = optionalString(data.telegramChatId, 'Telegram Chat ID');

  const id = data.id
    ? requireNonEmptyString(data.id, 'Mã nhân sự')
    : `user-${Date.now()}-${existingUsers.length + 1}`;

  if (existingUsers.some((user) => user.id === id)) {
    throw new DomainError(ERROR_CODES.DUPLICATE_CODE, 409, `Mã nhân sự "${id}" đã tồn tại.`);
  }

  return { id, fullName, phone, email, department, active, systemRole, username, password, telegramUsername, telegramChatId };
}

/**
 * Update an existing user record.
 * @param {string} userId
 * @param {unknown} patch
 * @param {Array<Record<string, any>>} existingUsers
 * @returns {Record<string, any>}
 */
export function updateUser(userId, patch, existingUsers = []) {
  const targetId = requireNonEmptyString(userId, 'Mã nhân sự');
  const updates = requireObject(patch, 'cập nhật nhân sự');
  const current = existingUsers.find((user) => user.id === targetId);
  if (!current) {
    throw new DomainError(ERROR_CODES.ENTITY_NOT_FOUND, 404, `Không tìm thấy nhân sự "${targetId}".`);
  }

  return {
    ...current,
    fullName: updates.fullName !== undefined
      ? requireNonEmptyString(updates.fullName, 'Họ tên nhân sự')
      : current.fullName,
    phone: updates.phone !== undefined ? optionalString(updates.phone, 'Số điện thoại') : current.phone,
    email: updates.email !== undefined ? optionalString(updates.email, 'Email') : current.email,
    department: updates.department !== undefined
      ? optionalString(updates.department, 'Phòng ban')
      : current.department,
    active: updates.active !== undefined ? Boolean(updates.active) : current.active,
    systemRole: updates.systemRole !== undefined
      ? validateSystemRole(updates.systemRole)
      : (current.systemRole || SYSTEM_ROLES.STAFF),
    username: updates.username !== undefined
      ? requireNonEmptyString(updates.username, 'Tên đăng nhập')
      : (current.username || current.email || current.id),
    password: updates.password !== undefined && String(updates.password).trim() !== ''
      ? String(updates.password).trim()
      : (current.password || '123456'),
    telegramUsername: updates.telegramUsername !== undefined
      ? normalizeTelegramUsername(updates.telegramUsername)
      : (current.telegramUsername || ''),
    telegramChatId: updates.telegramChatId !== undefined
      ? optionalString(updates.telegramChatId, 'Telegram Chat ID')
      : (current.telegramChatId || '')
  };
}

/**
 * Collect all dynamic role assignments of a user across projects, steps, and tasks.
 * @param {string} userId
 * @param {Array<Record<string, any>>} projects
 * @param {Array<Record<string, any>>} steps
 * @returns {Array<Record<string, any>>}
 */
export function getUserRoleAssignments(userId, projects = [], steps = []) {
  const targetId = requireNonEmptyString(userId, 'Mã nhân sự');
  const projectMap = new Map(projects.map((project) => [project.id, project]));
  const assignments = [];

  for (const project of projects) {
    if (project.leaderId === targetId) {
      assignments.push({
        scope: 'PROJECT',
        projectId: project.id,
        projectName: project.name,
        targetId: project.id,
        targetName: project.name,
        roleCode: 'LEADER',
        roleLabel: DYNAMIC_ROLES.LEADER
      });
    }
  }

  for (const step of steps) {
    const project = projectMap.get(step.projectId);
    const projectName = project ? project.name : step.projectId;
    if (step.assigneeId === targetId && step.roleCode) {
      const roleCode = validateRoleCode(step.roleCode);
      assignments.push({
        scope: 'STEP',
        projectId: step.projectId,
        projectName,
        targetId: step.id,
        targetName: `${step.code || ''} ${step.name}`.trim(),
        roleCode,
        roleLabel: DYNAMIC_ROLES[roleCode]
      });
    }

    const tasks = Array.isArray(step.tasks) ? step.tasks : [];
    for (const task of tasks) {
      if (task.assigneeId === targetId && task.roleCode) {
        const roleCode = validateRoleCode(task.roleCode);
        assignments.push({
          scope: 'TASK',
          projectId: step.projectId,
          projectName,
          targetId: task.id,
          targetName: task.name,
          roleCode,
          roleLabel: DYNAMIC_ROLES[roleCode]
        });
      }
    }
  }

  return assignments;
}
