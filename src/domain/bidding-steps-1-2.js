import {
  DomainError,
  ERROR_CODES,
  optionalString,
  requireNonEmptyString,
  requireNumber,
  requireObject,
  validateDateRange
} from './errors.js';
import {
  OVERALL_BID_STATUSES,
  assertActiveUser,
  assertEnumValue,
  optionalIsoTimestamp,
  validateDocumentAttachment
} from './bidding-common.js';

export const STEP1_SEND_STATUSES = Object.freeze(['chua_gui', 'da_gui']);
export const STEP1_RESULTS = Object.freeze(['pending', 'thanh_cong', 'bi_tu_choi']);
export const STEP2_STATUSES = Object.freeze(['not_started', 'in_progress', 'completed']);

function assertStep1Succeeded(pkg) {
  if (pkg?.step1?.result !== 'thanh_cong') {
    throw new DomainError(
      ERROR_CODES.STEP_PREREQUISITE_NOT_MET,
      409,
      'Bước 1 (Báo giá) phải đạt kết quả Thành công trước khi thực hiện Bước 2.'
    );
  }
}

/**
 * Attach a quotation file to Step 1.
 * @param {Record<string, any>} pkg
 * @param {unknown} fileInput
 * @param {{ users?: Array<Record<string, any>>, now?: string }} context
 * @returns {Record<string, any>}
 */
export function addStep1File(pkg, fileInput, { users = [], now = new Date().toISOString() } = {}) {
  const current = requireObject(pkg, 'gói thầu');
  const existingFiles = Array.isArray(current.step1?.files) ? current.step1.files : [];
  const attachment = validateDocumentAttachment(fileInput, {
    step: 'STEP1',
    existingFiles,
    users,
    now
  });

  return {
    ...current,
    step1: {
      ...current.step1,
      files: [...existingFiles, attachment]
    }
  };
}

/**
 * Update Step 1 (Quotation) fields and enforce Gate 1 -> 2 transitions.
 * @param {Record<string, any>} pkg
 * @param {unknown} patch
 * @param {{ users?: Array<Record<string, any>> }} context
 * @returns {Record<string, any>}
 */
export function updateStep1Quotation(pkg, patch, { users = [] } = {}) {
  const current = requireObject(pkg, 'gói thầu');
  const updates = requireObject(patch, 'cập nhật Bước 1');
  const prevStep1 = current.step1;

  const assigneeId = updates.assigneeId !== undefined
    ? assertActiveUser(updates.assigneeId, users, 'Người báo giá').id
    : prevStep1.assigneeId;

  const { startDate, dueDate } = validateDateRange(
    updates.startDate !== undefined ? updates.startDate : prevStep1.startDate,
    updates.dueDate !== undefined ? updates.dueDate : prevStep1.dueDate
  );

  const executedAt = updates.executedAt !== undefined
    ? optionalIsoTimestamp(updates.executedAt, 'Thời gian thực hiện báo giá')
    : prevStep1.executedAt;

  const sendStatus = updates.sendStatus !== undefined
    ? assertEnumValue(updates.sendStatus, STEP1_SEND_STATUSES, 'Trạng thái gửi báo giá')
    : prevStep1.sendStatus;

  const files = Array.isArray(prevStep1.files) ? prevStep1.files : [];
  if (sendStatus === 'da_gui' && files.length === 0) {
    throw new DomainError(
      ERROR_CODES.MISSING_REQUIRED_FILE,
      400,
      'Phải tải lên ít nhất 1 file báo giá trước khi chuyển sang Đã gửi.'
    );
  }

  const result = updates.result !== undefined
    ? assertEnumValue(updates.result, STEP1_RESULTS, 'Kết quả báo giá')
    : prevStep1.result;

  if (result !== 'pending' && sendStatus !== 'da_gui') {
    throw new DomainError(
      ERROR_CODES.INVALID_STATE_TRANSITION,
      409,
      'Chỉ được chốt kết quả báo giá sau khi đã gửi báo giá.'
    );
  }

  const resultNote = updates.resultNote !== undefined
    ? optionalString(updates.resultNote, 'Ghi chú kết quả báo giá')
    : prevStep1.resultNote;

  let nextOverallStatus = current.overallStatus;
  if (result === 'bi_tu_choi') {
    nextOverallStatus = OVERALL_BID_STATUSES.STEP1_REJECTED;
  } else if (result === 'thanh_cong' && current.overallStatus === OVERALL_BID_STATUSES.STEP1_QUOTING) {
    nextOverallStatus = OVERALL_BID_STATUSES.STEP2_ESTIMATING;
  } else if (result === 'thanh_cong' && current.overallStatus === OVERALL_BID_STATUSES.STEP1_REJECTED) {
    nextOverallStatus = OVERALL_BID_STATUSES.STEP2_ESTIMATING;
  }

  return {
    ...current,
    overallStatus: nextOverallStatus,
    step1: {
      ...prevStep1,
      assigneeId,
      startDate,
      dueDate,
      executedAt,
      sendStatus,
      result,
      resultNote
    }
  };
}

/**
 * Attach a cost estimation file to Step 2 (requires Step 1 passed).
 * @param {Record<string, any>} pkg
 * @param {unknown} fileInput
 * @param {{ users?: Array<Record<string, any>>, now?: string }} context
 * @returns {Record<string, any>}
 */
export function addStep2File(pkg, fileInput, { users = [], now = new Date().toISOString() } = {}) {
  const current = requireObject(pkg, 'gói thầu');
  assertStep1Succeeded(current);

  const existingFiles = Array.isArray(current.step2?.files) ? current.step2.files : [];
  const attachment = validateDocumentAttachment(fileInput, {
    step: 'STEP2',
    existingFiles,
    users,
    now
  });

  return {
    ...current,
    step2: {
      ...current.step2,
      files: [...existingFiles, attachment]
    }
  };
}

/**
 * Update Step 2 (Cost Estimation) and enforce Gate 2 -> 3 requirements.
 * @param {Record<string, any>} pkg
 * @param {unknown} patch
 * @param {{ users?: Array<Record<string, any>>, now?: string }} context
 * @returns {Record<string, any>}
 */
export function updateStep2Estimation(pkg, patch, { users = [], now = new Date().toISOString() } = {}) {
  const current = requireObject(pkg, 'gói thầu');
  assertStep1Succeeded(current);

  const updates = requireObject(patch, 'cập nhật Bước 2');
  const prevStep2 = current.step2;

  let assigneeId = prevStep2.assigneeId;
  if (updates.assigneeId !== undefined) {
    assigneeId = updates.assigneeId
      ? assertActiveUser(updates.assigneeId, users, 'Người lập dự toán').id
      : null;
  }

  const { startDate, dueDate } = validateDateRange(
    updates.startDate !== undefined ? updates.startDate : prevStep2.startDate,
    updates.dueDate !== undefined ? updates.dueDate : prevStep2.dueDate
  );

  const estimatedAmount = updates.estimatedAmount !== undefined
    ? requireNumber(updates.estimatedAmount, 'Giá trị dự toán', 0, true)
    : prevStep2.estimatedAmount;

  const status = updates.status !== undefined
    ? assertEnumValue(updates.status, STEP2_STATUSES, 'Trạng thái Bước 2')
    : prevStep2.status;

  const files = Array.isArray(prevStep2.files) ? prevStep2.files : [];
  if (status === 'completed') {
    requireNonEmptyString(assigneeId, 'Người lập dự toán');
    if (files.length === 0) {
      throw new DomainError(
        ERROR_CODES.MISSING_REQUIRED_FILE,
        400,
        'Phải tải lên ít nhất 1 file dự toán trước khi hoàn tất Bước 2.'
      );
    }
  }

  let completedAt = updates.completedAt !== undefined
    ? optionalIsoTimestamp(updates.completedAt, 'Thời điểm hoàn thành dự toán')
    : prevStep2.completedAt;

  if (status === 'completed' && !completedAt) {
    completedAt = now;
  }

  const note = updates.note !== undefined
    ? optionalString(updates.note, 'Ghi chú dự toán')
    : prevStep2.note;

  let nextOverallStatus = current.overallStatus;
  if (status === 'completed' && current.overallStatus === OVERALL_BID_STATUSES.STEP2_ESTIMATING) {
    nextOverallStatus = OVERALL_BID_STATUSES.STEP3_BIDDING;
  }

  return {
    ...current,
    overallStatus: nextOverallStatus,
    step2: {
      ...prevStep2,
      assigneeId,
      startDate,
      dueDate,
      completedAt,
      estimatedAmount,
      status,
      note
    }
  };
}
