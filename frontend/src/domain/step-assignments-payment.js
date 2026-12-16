import {
  DomainError,
  ERROR_CODES,
  optionalString,
  requireNonEmptyString,
  requireNumber,
  requireObject,
  validateDateRange
} from './errors.js';
import { PARTNER_TYPES, assertValidPartnerReference } from './partners-locations.js';
import { validateRoleCode } from './users-roles.js';

export const PAYMENT_STATUSES = Object.freeze({
  UNPAID: 'unpaid',
  VERIFYING: 'verifying',
  PARTIAL: 'partial',
  PAID: 'paid'
});

const MAX_PERCENT = 100;

function assertValidUser(userId, users, label) {
  if (userId === undefined || userId === null || userId === '') {
    return null;
  }
  const id = requireNonEmptyString(userId, label);
  const user = users.find((item) => item.id === id);
  if (!user) {
    throw new DomainError(ERROR_CODES.ENTITY_NOT_FOUND, 404, `${label} "${id}" không tồn tại.`);
  }
  if (user.active === false) {
    throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, `${label} "${user.fullName}" đang bị khóa.`);
  }
  return user.id;
}

function assertValidLocation(locationNodeId, projectId, locations) {
  if (locationNodeId === undefined || locationNodeId === null || locationNodeId === '') {
    return null;
  }
  const id = requireNonEmptyString(locationNodeId, 'Địa điểm triển khai');
  const node = locations.find(
    (item) => item.id === id && (!projectId || item.projectId === projectId)
  );
  if (!node) {
    throw new DomainError(ERROR_CODES.ENTITY_NOT_FOUND, 404, `Địa điểm "${id}" không tồn tại.`);
  }
  if (node.active === false) {
    throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, `Địa điểm "${node.name}" đang bị vô hiệu hóa.`);
  }
  return node.id;
}

/**
 * Normalize and validate payment reconciliation details for a step or task.
 * @param {unknown} paymentInput
 * @param {Array<Record<string, any>>} users
 * @returns {Record<string, any>}
 */
export function normalizePaymentInfo(paymentInput = {}, users = []) {
  const raw = paymentInput === null || paymentInput === undefined
    ? {}
    : requireObject(paymentInput, 'đối tiền');

  const plannedAmount = raw.plannedAmount !== undefined
    ? requireNumber(raw.plannedAmount, 'Số tiền dự kiến', 0, true)
    : 0;
  const paidAmount = raw.paidAmount !== undefined
    ? requireNumber(raw.paidAmount, 'Số tiền đã đối tiền / chi', 0, true)
    : 0;

  let status = raw.status === PAYMENT_STATUSES.VERIFYING
    ? PAYMENT_STATUSES.VERIFYING
    : PAYMENT_STATUSES.UNPAID;

  if (status !== PAYMENT_STATUSES.VERIFYING) {
    if (paidAmount === 0) {
      status = PAYMENT_STATUSES.UNPAID;
    } else if (plannedAmount > 0 && paidAmount >= plannedAmount) {
      status = PAYMENT_STATUSES.PAID;
    } else {
      status = PAYMENT_STATUSES.PARTIAL;
    }
  }

  return {
    plannedAmount,
    paidAmount,
    status,
    accountingUserId: assertValidUser(raw.accountingUserId, users, 'Người đối tiền'),
    contactNote: optionalString(raw.contactNote, 'Ghi chú liên hệ đối tiền')
  };
}

function applyAssignmentPatch(target, patch, context) {
  const updates = requireObject(patch, 'phân công');
  const users = context.users || [];
  const partners = context.partners || [];
  const locations = context.locations || [];
  const projectId = context.projectId || target.projectId || null;

  const nextStart = updates.startDate !== undefined ? updates.startDate : target.startDate;
  const nextDue = updates.dueDate !== undefined ? updates.dueDate : target.dueDate;
  const { startDate, dueDate } = validateDateRange(nextStart, nextDue);

  const progressPercent = updates.progressPercent !== undefined
    ? requireNumber(updates.progressPercent, 'Tiến độ (%)', 0, true)
    : Number(target.progressPercent || 0);
  if (progressPercent > MAX_PERCENT) {
    throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, 'Tiến độ (%) không được vượt quá 100.');
  }

  const supplierId = updates.supplierId !== undefined
    ? (updates.supplierId
        ? assertValidPartnerReference(updates.supplierId, PARTNER_TYPES.SUPPLIER, partners, 'Nhà cung cấp').id
        : null)
    : (target.supplierId || null);

  const contractorId = updates.contractorId !== undefined
    ? (updates.contractorId
        ? assertValidPartnerReference(updates.contractorId, PARTNER_TYPES.CONTRACTOR, partners, 'Nhà thầu').id
        : null)
    : (target.contractorId || null);

  const installerId = updates.installerId !== undefined
    ? (updates.installerId
        ? assertValidPartnerReference(updates.installerId, PARTNER_TYPES.INSTALLER, partners, 'Đội thi công').id
        : null)
    : (target.installerId || null);

  const locationNodeId = updates.locationNodeId !== undefined
    ? assertValidLocation(updates.locationNodeId, projectId, locations)
    : (target.locationNodeId || null);

  return {
    ...target,
    startDate,
    dueDate,
    progressPercent,
    assigneeId: updates.assigneeId !== undefined
      ? assertValidUser(updates.assigneeId, users, 'Người phụ trách')
      : (target.assigneeId || null),
    roleCode: updates.roleCode !== undefined
      ? (updates.roleCode ? validateRoleCode(updates.roleCode) : null)
      : (target.roleCode || null),
    managerId: updates.managerId !== undefined
      ? assertValidUser(updates.managerId, users, 'Người quản lý')
      : (target.managerId || null),
    howToDo: updates.howToDo !== undefined ? optionalString(updates.howToDo, 'Cách thực hiện') : (target.howToDo || ''),
    supplierId,
    contractorId,
    installerId,
    locationNodeId,
    payment: updates.payment !== undefined
      ? normalizePaymentInfo(updates.payment, users)
      : normalizePaymentInfo(target.payment || {}, users)
  };
}

/**
 * Assign people, dynamic role, catalog partners, schedule, and payment info to a workflow step.
 * @param {Record<string, any>} step
 * @param {unknown} patch
 * @param {Record<string, any>} context
 * @returns {Record<string, any>}
 */
export function assignStepDetails(step, patch, context = {}) {
  const baseStep = requireObject(step, 'bước quy trình');
  return applyAssignmentPatch(baseStep, patch, { ...context, projectId: baseStep.projectId });
}

/**
 * Assign people, dynamic role, catalog partners, schedule, and payment info to a sub-task.
 * @param {Record<string, any>} task
 * @param {unknown} patch
 * @param {Record<string, any>} context
 * @returns {Record<string, any>}
 */
export function assignTaskDetails(task, patch, context = {}) {
  const baseTask = requireObject(task, 'công việc con');
  return applyAssignmentPatch(baseTask, patch, context);
}

/**
 * Summarize planned, paid, and remaining amounts across workflow steps.
 * @param {Array<Record<string, any>>} steps
 * @returns {{ totalPlanned: number, totalPaid: number, remaining: number, byStatus: Record<string, number> }}
 */
export function summarizeProjectPayments(steps = []) {
  let totalPlanned = 0;
  let totalPaid = 0;
  const byStatus = {
    [PAYMENT_STATUSES.UNPAID]: 0,
    [PAYMENT_STATUSES.VERIFYING]: 0,
    [PAYMENT_STATUSES.PARTIAL]: 0,
    [PAYMENT_STATUSES.PAID]: 0
  };

  for (const step of steps) {
    const payment = step.payment || { plannedAmount: 0, paidAmount: 0, status: PAYMENT_STATUSES.UNPAID };
    totalPlanned += Number(payment.plannedAmount || 0);
    totalPaid += Number(payment.paidAmount || 0);
    const status = payment.status || PAYMENT_STATUSES.UNPAID;
    byStatus[status] = (byStatus[status] || 0) + 1;
  }

  return {
    totalPlanned,
    totalPaid,
    remaining: Math.max(0, totalPlanned - totalPaid),
    byStatus
  };
}
