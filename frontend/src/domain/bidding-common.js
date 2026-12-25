import {
  DomainError,
  ERROR_CODES,
  optionalString,
  requireNonEmptyString,
  requireNumber,
  requireObject
} from './errors.js';

export const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024;
export const VN_UTC_OFFSET_HOURS = 7;
export const MS_PER_HOUR = 3_600_000;
export const MS_PER_DAY = 24 * MS_PER_HOUR;

export const FORBIDDEN_FILE_EXTENSIONS = Object.freeze(['.exe', '.bat', '.sh', '.js']);

export const STEP_ALLOWED_EXTENSIONS = Object.freeze({
  STEP1: Object.freeze(['.doc', '.docx', '.pdf', '.xlsx']),
  STEP2: Object.freeze(['.xlsx', '.xls', '.pdf', '.doc', '.docx']),
  STEP3: Object.freeze(['.pdf', '.doc', '.docx', '.xlsx', '.xls', '.png', '.jpg', '.jpeg', '.zip']),
  STEP4: Object.freeze(['.pdf', '.doc', '.docx']),
  FULFILLMENT: Object.freeze(['.pdf', '.doc', '.docx', '.xlsx', '.xls', '.png', '.jpg', '.jpeg', '.zip'])
});

export const OVERALL_BID_STATUSES = Object.freeze({
  STEP1_QUOTING: 'step1_quoting',
  STEP1_REJECTED: 'step1_rejected',
  STEP2_ESTIMATING: 'step2_estimating',
  STEP3_BIDDING: 'step3_bidding',
  STEP3_REJECTED: 'step3_rejected',
  STEP4_CONTRACTING: 'step4_contracting',
  WON_CONTRACT_SIGNED: 'won_contract_signed'
});

/**
 * Verify a referenced user exists and is currently active.
 * @param {unknown} userId
 * @param {Array<Record<string, any>>} users
 * @param {string} fieldLabel
 * @returns {Record<string, any>}
 */
export function assertActiveUser(userId, users = [], fieldLabel = 'Nhân sự') {
  const targetId = requireNonEmptyString(userId, fieldLabel);
  if (!Array.isArray(users)) {
    throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, 'Danh sách nhân sự không hợp lệ.');
  }
  const found = users.find((user) => user && user.id === targetId);
  if (!found) {
    throw new DomainError(
      ERROR_CODES.ENTITY_NOT_FOUND,
      404,
      `${fieldLabel} "${targetId}" không tồn tại.`
    );
  }
  if (found.active === false) {
    throw new DomainError(
      ERROR_CODES.USER_INACTIVE,
      409,
      `${fieldLabel} "${found.fullName || targetId}" đã ngừng hoạt động.`
    );
  }
  return found;
}

/**
 * Validate a required ISO date/timestamp string and return milliseconds since epoch.
 * @param {unknown} value
 * @param {string} fieldLabel
 * @returns {number}
 */
export function parseTimestampMs(value, fieldLabel) {
  const normalized = requireNonEmptyString(value, fieldLabel);
  const ms = Date.parse(normalized);
  if (Number.isNaN(ms)) {
    throw new DomainError(
      ERROR_CODES.INVALID_INPUT,
      400,
      `${fieldLabel} không đúng định dạng ngày/giờ hợp lệ.`
    );
  }
  return ms;
}

/**
 * Validate a required ISO date/timestamp string.
 * @param {unknown} value
 * @param {string} fieldLabel
 * @returns {string}
 */
export function requireValidIsoTimestamp(value, fieldLabel) {
  const normalized = requireNonEmptyString(value, fieldLabel);
  parseTimestampMs(normalized, fieldLabel);
  return normalized;
}

/**
 * Validate an optional ISO date/timestamp string (returns trimmed string or null).
 * @param {unknown} value
 * @param {string} fieldLabel
 * @returns {string | null}
 */
export function optionalIsoTimestamp(value, fieldLabel) {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  return requireValidIsoTimestamp(value, fieldLabel);
}

/**
 * Validate that a value belongs to an allowed enum map/array.
 * @param {unknown} value
 * @param {readonly string[]} allowedValues
 * @param {string} fieldLabel
 * @returns {string}
 */
export function assertEnumValue(value, allowedValues, fieldLabel) {
  const normalized = requireNonEmptyString(value, fieldLabel);
  if (!allowedValues.includes(normalized)) {
    throw new DomainError(
      ERROR_CODES.INVALID_ENUM_VALUE,
      400,
      `${fieldLabel} "${normalized}" không hợp lệ.`
    );
  }
  return normalized;
}

/**
 * Compute MM/YYYY period string in Vietnam timezone (UTC+7).
 * @param {unknown} createdAt
 * @returns {string}
 */
export function formatFolderPeriodVn(createdAt) {
  const utcMs = parseTimestampMs(createdAt, 'Thời điểm tạo gói thầu');
  const vnDate = new Date(utcMs + VN_UTC_OFFSET_HOURS * MS_PER_HOUR);
  const month = String(vnDate.getUTCMonth() + 1).padStart(2, '0');
  const year = vnDate.getUTCFullYear();
  return `${month}/${year}`;
}

/**
 * Build standardized bid package display name without duplicating trailing MM/YYYY.
 * @param {unknown} baseName
 * @param {string} folderPeriod
 * @returns {string}
 */
export function buildBidDisplayName(baseName, folderPeriod) {
  const cleanedName = requireNonEmptyString(baseName, 'Tên gói thầu');
  const period = requireNonEmptyString(folderPeriod, 'Tháng/năm thư mục');
  const escapedPeriod = period.replace('/', '\\/');
  const trailingPeriodPattern = new RegExp(`\\s*[–-]\\s*${escapedPeriod}$`);
  const stripped = cleanedName.replace(trailingPeriodPattern, '').trim();
  const rootName = stripped.length > 0 ? stripped : cleanedName;
  return `${rootName} – ${period}`;
}

function extractFileExtension(fileName) {
  const dotIndex = fileName.lastIndexOf('.');
  if (dotIndex <= 0 || dotIndex === fileName.length - 1) {
    return '';
  }
  return fileName.slice(dotIndex).toLowerCase();
}

/**
 * Validate and build a versioned DocumentAttachment metadata record.
 * @param {unknown} input
 * @param {{ step: 'STEP1' | 'STEP2' | 'STEP3' | 'STEP4', existingFiles?: Array<Record<string, any>>, users?: Array<Record<string, any>>, now?: string }} options
 * @returns {Record<string, any>}
 */
export function validateDocumentAttachment(
  input,
  { step, existingFiles = [], users = [], now = new Date().toISOString() } = {}
) {
  const data = requireObject(input, 'tài liệu đính kèm');
  const isHardCopy = data.fileType === 'HARD_COPY' || data.storageRef === 'hardcopy://physical';
  const fileName = requireNonEmptyString(data.fileName, 'Tên file');
  const extension = isHardCopy ? '' : extractFileExtension(fileName);

  if (!isHardCopy) {
    if (!extension || FORBIDDEN_FILE_EXTENSIONS.includes(extension)) {
      throw new DomainError(
        ERROR_CODES.INVALID_FILE_TYPE,
        400,
        `Định dạng file "${extension || 'không xác định'}" không được phép tải lên.`
      );
    }

    const allowedExtensions = STEP_ALLOWED_EXTENSIONS[step];
    if (!allowedExtensions || !allowedExtensions.includes(extension)) {
      throw new DomainError(
        ERROR_CODES.INVALID_FILE_TYPE,
        400,
        `Định dạng file "${extension}" không hợp lệ cho ${step}.`
      );
    }
  }

  const sizeBytes = isHardCopy ? 0 : requireNumber(data.sizeBytes, 'Dung lượng file', 0, false);
  if (!isHardCopy && sizeBytes > MAX_FILE_SIZE_BYTES) {
    throw new DomainError(
      ERROR_CODES.FILE_TOO_LARGE,
      400,
      `Dung lượng file vượt quá giới hạn ${MAX_FILE_SIZE_BYTES / (1024 * 1024)}MB.`
    );
  }

  let uploadedBy = null;
  if (data.uploadedBy !== undefined && data.uploadedBy !== null && data.uploadedBy !== '') {
    uploadedBy = assertActiveUser(data.uploadedBy, users, 'Người tải file').id;
  }

  const uploadedAt = optionalIsoTimestamp(data.uploadedAt, 'Thời điểm tải file') || requireValidIsoTimestamp(now, 'Thời điểm hiện tại');
  const currentMaxVersion = existingFiles.reduce(
    (max, item) => (typeof item.version === 'number' && item.version > max ? item.version : max),
    0
  );

  const rawRelPath = typeof data.relativePath === 'string' ? data.relativePath : '';
  const sanitizedRelPath = rawRelPath
    .replace(/\\/g, '/')
    .split('/')
    .map((part) => part.trim())
    .filter((part) => part && part !== '.' && part !== '..')
    .join('/');

  return {
    id: data.id ? requireNonEmptyString(data.id, 'ID file') : `file-${Date.now()}-${existingFiles.length + 1}`,
    fileName,
    ...(isHardCopy ? { fileType: 'HARD_COPY' } : {}),
    relativePath: sanitizedRelPath,
    extension,
    mimeType: optionalString(data.mimeType, 'MIME type') || 'application/octet-stream',
    sizeBytes,
    version: currentMaxVersion + 1,
    uploadedAt,
    uploadedBy,
    note: optionalString(data.note, 'Ghi chú file'),
    storageRef: optionalString(data.storageRef, 'Đường dẫn lưu trữ'),
    fileId: typeof data.fileId === 'string' ? data.fileId : undefined,
    fileUrl: typeof data.fileUrl === 'string' ? data.fileUrl : undefined,
    dataUrl: typeof data.dataUrl === 'string' ? data.dataUrl : '',
    blobKey: typeof data.blobKey === 'string' ? data.blobKey : ''
  };
}
