export const ERROR_CODES = Object.freeze({
  INVALID_INPUT: 'INVALID_INPUT',
  INVALID_DATE_RANGE: 'INVALID_DATE_RANGE',
  ALLOCATION_EXCEEDED: 'ALLOCATION_EXCEEDED',
  ALLOCATION_NON_LEAF_NODE: 'ALLOCATION_NON_LEAF_NODE',
  CYCLE_DETECTED: 'CYCLE_DETECTED',
  LOCATION_CYCLE_DETECTED: 'LOCATION_CYCLE_DETECTED',
  ENTITY_NOT_FOUND: 'ENTITY_NOT_FOUND',
  DUPLICATE_CODE: 'DUPLICATE_CODE',
  PREREQUISITE_NOT_COMPLETED: 'PREREQUISITE_NOT_COMPLETED',
  PARTNER_TYPE_MISMATCH: 'PARTNER_TYPE_MISMATCH',
  INVALID_DOC_DEADLINE: 'INVALID_DOC_DEADLINE',
  INVALID_FILE_TYPE: 'INVALID_FILE_TYPE',
  FILE_TOO_LARGE: 'FILE_TOO_LARGE',
  MISSING_REQUIRED_FILE: 'MISSING_REQUIRED_FILE',
  INVALID_BIDDING_DURATION: 'INVALID_BIDDING_DURATION',
  INVALID_ENUM_VALUE: 'INVALID_ENUM_VALUE',
  DOCUMENT_ITEM_NOT_FOUND: 'DOCUMENT_ITEM_NOT_FOUND',
  STEP_PREREQUISITE_NOT_MET: 'STEP_PREREQUISITE_NOT_MET',
  INVALID_STATE_TRANSITION: 'INVALID_STATE_TRANSITION',
  INCOMPLETE_REQUIRED_DOCUMENTS: 'INCOMPLETE_REQUIRED_DOCUMENTS',
  DOCUMENT_LOCKED_APPROVED: 'DOCUMENT_LOCKED_APPROVED',
  ALREADY_CONVERTED_TO_PROJECT: 'ALREADY_CONVERTED_TO_PROJECT',
  USER_INACTIVE: 'USER_INACTIVE',
  MISSING_ORIGIN_CERTIFICATE: 'MISSING_ORIGIN_CERTIFICATE',
  MISSING_NCTM_COMMITMENT: 'MISSING_NCTM_COMMITMENT',
  INVALID_SPLIT_QTY: 'INVALID_SPLIT_QTY',
  INSTALLATION_NOT_REQUIRED: 'INSTALLATION_NOT_REQUIRED',
  CONSTRUCTION_NOT_COMPLETED: 'CONSTRUCTION_NOT_COMPLETED',
  ACCEPTANCE_DOCS_NOT_APPROVED: 'ACCEPTANCE_DOCS_NOT_APPROVED',
  INVALID_CONSTRUCTION_STATUS: 'INVALID_CONSTRUCTION_STATUS',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN'
});

export class DomainError extends Error {
  /**
   * @param {string} code
   * @param {number} status
   * @param {string} message
   */
  constructor(code, status, message) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    this.status = status;
  }
}

/**
 * Validate a required non-empty string field.
 * @param {unknown} value
 * @param {string} fieldLabel
 * @returns {string}
 */
export function requireNonEmptyString(value, fieldLabel) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new DomainError(
      ERROR_CODES.INVALID_INPUT,
      400,
      `${fieldLabel} không được để trống và phải là chuỗi hợp lệ.`
    );
  }
  return value.trim();
}

/**
 * Validate an optional string field (returns trimmed string or empty string).
 * @param {unknown} value
 * @param {string} fieldLabel
 * @returns {string}
 */
export function optionalString(value, fieldLabel) {
  if (value === undefined || value === null) {
    return '';
  }
  if (typeof value !== 'string') {
    throw new DomainError(
      ERROR_CODES.INVALID_INPUT,
      400,
      `${fieldLabel} phải là chuỗi ký tự.`
    );
  }
  return value.trim();
}

/**
 * Ensure input is a plain object.
 * @param {unknown} payload
 * @param {string} entityLabel
 * @returns {Record<string, any>}
 */
export function requireObject(payload, entityLabel) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new DomainError(
      ERROR_CODES.INVALID_INPUT,
      400,
      `Dữ liệu ${entityLabel} không hợp lệ.`
    );
  }
  return payload;
}

/**
 * Ensure numeric value is finite and meets minimum constraint.
 * @param {unknown} value
 * @param {string} fieldLabel
 * @param {number} min
 * @param {boolean} allowZero
 * @returns {number}
 */
export function requireNumber(value, fieldLabel, min = 0, allowZero = true) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new DomainError(
      ERROR_CODES.INVALID_INPUT,
      400,
      `${fieldLabel} phải là số hợp lệ.`
    );
  }
  if (allowZero ? value < min : value <= min) {
    const comparator = allowZero ? `>= ${min}` : `> ${min}`;
    throw new DomainError(
      ERROR_CODES.INVALID_INPUT,
      400,
      `${fieldLabel} phải ${comparator}.`
    );
  }
  return value;
}

/**
 * Validate date string (YYYY-MM-DD or ISO) and optional range check.
 * @param {unknown} startDate
 * @param {unknown} dueDate
 * @returns {{ startDate: string | null, dueDate: string | null }}
 */
export function validateDateRange(startDate, dueDate) {
  const normalizedStart = normalizeOptionalDate(startDate, 'Ngày bắt đầu');
  const normalizedDue = normalizeOptionalDate(dueDate, 'Hạn hoàn thành');

  if (normalizedStart && normalizedDue && normalizedDue < normalizedStart) {
    throw new DomainError(
      ERROR_CODES.INVALID_DATE_RANGE,
      400,
      'Hạn hoàn thành không được nhỏ hơn ngày bắt đầu.'
    );
  }
  return { startDate: normalizedStart, dueDate: normalizedDue };
}

function normalizeOptionalDate(value, label) {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) {
    throw new DomainError(
      ERROR_CODES.INVALID_INPUT,
      400,
      `${label} không đúng định dạng ngày hợp lệ.`
    );
  }
  return value.trim();
}
