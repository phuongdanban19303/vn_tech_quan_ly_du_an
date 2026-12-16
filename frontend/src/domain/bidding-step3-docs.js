import {
  DomainError,
  ERROR_CODES,
  optionalString,
  requireNonEmptyString,
  requireObject
} from './errors.js';
import {
  MS_PER_DAY,
  MS_PER_HOUR,
  OVERALL_BID_STATUSES,
  VN_UTC_OFFSET_HOURS,
  assertActiveUser,
  assertEnumValue,
  parseTimestampMs,
  requireValidIsoTimestamp,
  validateDocumentAttachment
} from './bidding-common.js';
import { DEFAULT_BIDDING_DOCS } from './bidding-packages.js';
import {
  SLA_RATINGS,
  SLA_THRESHOLDS_HOURS,
  classifySlaRating,
  computeFirstCompleteAt,
  evaluateDocumentDeadline
} from './bidding-step3-sla.js';

export const DOC_REVIEW_STATUSES = Object.freeze(['missing', 'uploaded', 'revision_needed', 'approved']);
export const STEP3_STATUSES = Object.freeze(['not_started', 'in_progress', 'reviewing', 'submitted', 'completed']);
export const STEP3_RESULTS = Object.freeze(['pending', 'duyet', 'bi_tu_choi']);

function assertStep2Completed(pkg) {
  if (pkg?.step2?.status !== 'completed') {
    throw new DomainError(
      ERROR_CODES.STEP_PREREQUISITE_NOT_MET,
      409,
      'Bước 2 (Lập dự toán) phải hoàn thành trước khi thực hiện Bước 3.'
    );
  }
}

function assertDocumentNotApproved(doc) {
  if (doc?.status === 'approved') {
    throw new DomainError(
      ERROR_CODES.DOCUMENT_LOCKED_APPROVED,
      409,
      `Hồ sơ "${doc.name}" đã được duyệt và khóa chỉnh sửa. Muốn sửa phải báo lại Leader mở khóa.`
    );
  }
}

function validateBiddingDurationDays(value) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
    throw new DomainError(
      ERROR_CODES.INVALID_BIDDING_DURATION,
      400,
      'Số ngày chuẩn bị đấu thầu phải là số nguyên dương >= 1.'
    );
  }
  return value;
}

function computeDefaultDeadlineIso(biddingStartAt, durationDays) {
  const startMs = parseTimestampMs(biddingStartAt, 'Thời điểm bắt đầu đấu thầu');
  const vnTarget = new Date(startMs + VN_UTC_OFFSET_HOURS * MS_PER_HOUR + durationDays * MS_PER_DAY);
  const yyyy = vnTarget.getUTCFullYear();
  const mm = String(vnTarget.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(vnTarget.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T17:00:00+07:00`;
}

function toVnIso(utcMs) {
  const vn = new Date(utcMs + VN_UTC_OFFSET_HOURS * MS_PER_HOUR);
  return `${vn.toISOString().slice(0, 19)}+07:00`;
}

function computeDefaultDocDueAt(biddingStartAt, submissionDeadline, durationDays) {
  const startMs = parseTimestampMs(biddingStartAt, 'Thời điểm bắt đầu đấu thầu');
  const deadlineMs = parseTimestampMs(submissionDeadline, 'Hạn nộp thầu');
  if (durationDays <= 2) {
    return toVnIso(Math.floor(startMs + (deadlineMs - startMs) * 0.5));
  }
  const bufferMs = deadlineMs - SLA_THRESHOLDS_HOURS.TWO_DAY_BUFFER * MS_PER_HOUR;
  if (bufferMs > startMs) {
    return toVnIso(bufferMs);
  }
  return toVnIso(Math.floor(startMs + (deadlineMs - startMs) * 0.5));
}

function resolveDocTargetDueAt({ biddingStartAt, submissionDeadline, biddingDurationDays, targetDueAt, targetDurationDays }) {
  const startMs = parseTimestampMs(biddingStartAt, 'Thời điểm bắt đầu đấu thầu');
  const deadlineMs = parseTimestampMs(submissionDeadline, 'Hạn nộp thầu');

  if (targetDurationDays !== undefined && targetDurationDays !== null) {
    if (typeof targetDurationDays !== 'number' || !Number.isInteger(targetDurationDays) || targetDurationDays < 1) {
      throw new DomainError(
        ERROR_CODES.INVALID_DOC_DEADLINE,
        400,
        'Số ngày hoàn thành nội bộ phải là số nguyên >= 1.'
      );
    }
    if (biddingDurationDays >= 2 && targetDurationDays >= biddingDurationDays) {
      throw new DomainError(
        ERROR_CODES.INVALID_DOC_DEADLINE,
        400,
        `Số ngày hoàn thành nội bộ (${targetDurationDays}) phải ngắn hơn hạn gói thầu (${biddingDurationDays} ngày).`
      );
    }
    const candidateMs = Math.min(startMs + targetDurationDays * MS_PER_DAY, deadlineMs - MS_PER_HOUR);
    if (candidateMs <= startMs || candidateMs >= deadlineMs) {
      throw new DomainError(
        ERROR_CODES.INVALID_DOC_DEADLINE,
        400,
        'Thời hạn nội bộ phải nằm giữa thời điểm bắt đầu và ngắn hơn hạn nộp thầu.'
      );
    }
    return { targetDueAt: toVnIso(candidateMs), targetDurationDays };
  }

  const normalizedDueAt = requireValidIsoTimestamp(targetDueAt, 'Hạn hoàn thành nội bộ hồ sơ');
  const dueMs = parseTimestampMs(normalizedDueAt, 'Hạn hoàn thành nội bộ hồ sơ');
  if (dueMs <= startMs || dueMs >= deadlineMs) {
    throw new DomainError(
      ERROR_CODES.INVALID_DOC_DEADLINE,
      400,
      'Hạn hoàn thành nội bộ của hồ sơ phải lớn hơn thời điểm bắt đầu và ngắn hơn hẳn hạn nộp thầu.'
    );
  }
  const computedDays = Math.max(1, Math.round((dueMs - startMs) / MS_PER_DAY));
  return { targetDueAt: normalizedDueAt, targetDurationDays: computedDays };
}

function syncStep3DerivedFields(step3, now) {
  const docs = step3.requiredDocuments.map((doc) => {
    const evalDoc = evaluateDocumentDeadline(doc, now);
    return {
      ...doc,
      docDeadlineStatus: evalDoc.docDeadlineStatus,
      lateHours: evalDoc.lateHours
    };
  });

  const firstCompleteAt = computeFirstCompleteAt(docs);
  let slaRating = SLA_RATINGS.CHUA_HOAN_THANH;
  if (firstCompleteAt && step3.submissionDeadline) {
    slaRating = classifySlaRating(firstCompleteAt, step3.submissionDeadline);
  }

  let stepStatus = step3.stepStatus;
  if (stepStatus !== 'submitted' && stepStatus !== 'completed') {
    stepStatus = firstCompleteAt ? 'reviewing' : 'in_progress';
  }

  return {
    ...step3,
    requiredDocuments: docs,
    firstCompleteAt,
    slaRating,
    stepStatus
  };
}

/**
 * Initialize Step 3 (Bidding Execution) with 6 mandatory documents and strict internal deadlines.
 * @param {Record<string, any>} pkg
 * @param {unknown} input
 * @param {{ users?: Array<Record<string, any>>, now?: string }} context
 * @returns {Record<string, any>}
 */
export function initializeStep3Bidding(pkg, input, { users = [], now = new Date().toISOString() } = {}) {
  const current = requireObject(pkg, 'gói thầu');
  assertStep2Completed(current);
  const data = requireObject(input, 'khởi tạo Bước 3');

  const assignee = assertActiveUser(data.assigneeId, users, 'Người đấu thầu');
  const biddingStartAt = requireValidIsoTimestamp(data.biddingStartAt, 'Thời điểm bắt đầu đấu thầu');
  const biddingDurationDays = validateBiddingDurationDays(data.biddingDurationDays);
  const submissionDeadline = data.submissionDeadline
    ? requireValidIsoTimestamp(data.submissionDeadline, 'Hạn nộp thầu')
    : computeDefaultDeadlineIso(biddingStartAt, biddingDurationDays);

  if (parseTimestampMs(submissionDeadline, 'Hạn nộp thầu') <= parseTimestampMs(biddingStartAt, 'Thời điểm bắt đầu')) {
    throw new DomainError(
      ERROR_CODES.INVALID_DATE_RANGE,
      400,
      'Hạn nộp thầu phải lớn hơn thời điểm bắt đầu đấu thầu.'
    );
  }

  const defaultDueAt = computeDefaultDocDueAt(biddingStartAt, submissionDeadline, biddingDurationDays);
  const defaultDays = Math.max(
    1,
    Math.min(
      biddingDurationDays > 1 ? biddingDurationDays - 1 : 1,
      Math.round((Date.parse(defaultDueAt) - Date.parse(biddingStartAt)) / MS_PER_DAY) || 1
    )
  );

  const existingDocs = Array.isArray(current.step3?.requiredDocuments) && current.step3.requiredDocuments.length > 0
    ? current.step3.requiredDocuments
    : DEFAULT_BIDDING_DOCS.map((spec, idx) => ({
        id: `${current.id}-doc-${idx + 1}`,
        docType: spec.docType,
        name: spec.name,
        isRequired: spec.isRequired,
        ownerId: assignee.id,
        status: 'missing',
        firstUploadedAt: null,
        files: [],
        reviewNote: '',
        unlockRequest: null,
        unlockedHistory: []
      }));

  const requiredDocuments = existingDocs.map((doc) => ({
    ...doc,
    ownerId: doc.ownerId || assignee.id,
    targetDueAt: doc.targetDueAt && Date.parse(doc.targetDueAt) < Date.parse(submissionDeadline)
      ? doc.targetDueAt
      : defaultDueAt,
    targetDurationDays: doc.targetDurationDays || defaultDays,
    unlockRequest: doc.unlockRequest || null,
    unlockedHistory: Array.isArray(doc.unlockedHistory) ? doc.unlockedHistory : []
  }));

  const nextStep3 = syncStep3DerivedFields(
    {
      ...current.step3,
      assigneeId: assignee.id,
      biddingStartAt,
      biddingDurationDays,
      submissionDeadline,
      requiredDocuments,
      stepStatus: 'in_progress'
    },
    now
  );

  return {
    ...current,
    overallStatus: OVERALL_BID_STATUSES.STEP3_BIDDING,
    step3: nextStep3
  };
}

/**
 * Update Step 3 configuration and protect existing internal document deadlines.
 * @param {Record<string, any>} pkg
 * @param {unknown} patch
 * @param {{ users?: Array<Record<string, any>>, now?: string }} context
 * @returns {Record<string, any>}
 */
export function updateStep3Config(pkg, patch, { users = [], now = new Date().toISOString() } = {}) {
  const current = requireObject(pkg, 'gói thầu');
  assertStep2Completed(current);
  const updates = requireObject(patch, 'cập nhật Bước 3');
  const prev = current.step3;

  const assigneeId = updates.assigneeId !== undefined
    ? assertActiveUser(updates.assigneeId, users, 'Người đấu thầu').id
    : prev.assigneeId;

  const biddingStartAt = updates.biddingStartAt !== undefined
    ? requireValidIsoTimestamp(updates.biddingStartAt, 'Thời điểm bắt đầu đấu thầu')
    : prev.biddingStartAt;
  const biddingDurationDays = updates.biddingDurationDays !== undefined
    ? validateBiddingDurationDays(updates.biddingDurationDays)
    : prev.biddingDurationDays;
  const submissionDeadline = updates.submissionDeadline !== undefined
    ? requireValidIsoTimestamp(updates.submissionDeadline, 'Hạn nộp thầu')
    : prev.submissionDeadline;

  const startMs = parseTimestampMs(biddingStartAt, 'Thời điểm bắt đầu');
  const deadlineMs = parseTimestampMs(submissionDeadline, 'Hạn nộp thầu');
  if (deadlineMs <= startMs) {
    throw new DomainError(ERROR_CODES.INVALID_DATE_RANGE, 400, 'Hạn nộp thầu phải sau thời điểm bắt đầu.');
  }

  for (const doc of prev.requiredDocuments) {
    if (!doc.targetDueAt) {
      continue;
    }
    const docDueMs = Date.parse(doc.targetDueAt);
    if (docDueMs <= startMs || docDueMs >= deadlineMs) {
      throw new DomainError(
        ERROR_CODES.INVALID_DOC_DEADLINE,
        400,
        `Hạn nội bộ của hồ sơ "${doc.name}" (${doc.targetDueAt}) không còn ngắn hơn hạn nộp thầu mới.`
      );
    }
  }

  const stepStatus = updates.stepStatus !== undefined
    ? assertEnumValue(updates.stepStatus, STEP3_STATUSES, 'Trạng thái Bước 3')
    : prev.stepStatus;

  const nextStep3 = syncStep3DerivedFields(
    {
      ...prev,
      assigneeId,
      biddingStartAt,
      biddingDurationDays,
      submissionDeadline,
      stepStatus,
      submittedAt: stepStatus === 'submitted' ? (updates.submittedAt || prev.submittedAt || now) : prev.submittedAt
    },
    now
  );

  return { ...current, step3: nextStep3 };
}

/**
 * Configure owner and strict internal deadline for a Step 3 document item (blocked if approved).
 * @param {Record<string, any>} pkg
 * @param {string} docId
 * @param {unknown} patch
 * @param {{ users?: Array<Record<string, any>>, now?: string }} context
 * @returns {Record<string, any>}
 */
export function updateBidDocumentConfig(pkg, docId, patch, { users = [], now = new Date().toISOString() } = {}) {
  const current = requireObject(pkg, 'gói thầu');
  assertStep2Completed(current);
  const targetDocId = requireNonEmptyString(docId, 'ID hồ sơ');
  const updates = requireObject(patch, 'cấu hình hồ sơ');
  const step3 = current.step3;

  const index = step3.requiredDocuments.findIndex((doc) => doc.id === targetDocId);
  if (index < 0) {
    throw new DomainError(ERROR_CODES.DOCUMENT_ITEM_NOT_FOUND, 404, `Không tìm thấy hồ sơ "${targetDocId}".`);
  }

  const existing = step3.requiredDocuments[index];
  assertDocumentNotApproved(existing);

  const ownerId = updates.ownerId !== undefined
    ? assertActiveUser(updates.ownerId, users, 'Người phụ trách hồ sơ').id
    : existing.ownerId;

  let targetDueAt = existing.targetDueAt;
  let targetDurationDays = existing.targetDurationDays;
  if (updates.targetDueAt !== undefined || updates.targetDurationDays !== undefined) {
    const resolved = resolveDocTargetDueAt({
      biddingStartAt: step3.biddingStartAt,
      submissionDeadline: step3.submissionDeadline,
      biddingDurationDays: step3.biddingDurationDays,
      targetDueAt: updates.targetDueAt,
      targetDurationDays: updates.targetDurationDays
    });
    targetDueAt = resolved.targetDueAt;
    targetDurationDays = resolved.targetDurationDays;
  }

  const nextDocs = [...step3.requiredDocuments];
  nextDocs[index] = {
    ...existing,
    ownerId,
    targetDueAt,
    targetDurationDays
  };

  return {
    ...current,
    step3: syncStep3DerivedFields({ ...step3, requiredDocuments: nextDocs }, now)
  };
}

/**
 * Add an extra custom document item to Step 3 checklist.
 * @param {Record<string, any>} pkg
 * @param {unknown} input
 * @param {{ users?: Array<Record<string, any>>, now?: string }} context
 * @returns {Record<string, any>}
 */
export function addCustomBidDocument(pkg, input, { users = [], now = new Date().toISOString() } = {}) {
  const current = requireObject(pkg, 'gói thầu');
  assertStep2Completed(current);
  const data = requireObject(input, 'hồ sơ bổ sung');
  const step3 = current.step3;

  const name = requireNonEmptyString(data.name, 'Tên hồ sơ bổ sung');
  const ownerId = data.ownerId
    ? assertActiveUser(data.ownerId, users, 'Người phụ trách').id
    : step3.assigneeId;

  const resolvedDue = resolveDocTargetDueAt({
    biddingStartAt: step3.biddingStartAt,
    submissionDeadline: step3.submissionDeadline,
    biddingDurationDays: step3.biddingDurationDays,
    targetDueAt: data.targetDueAt || computeDefaultDocDueAt(step3.biddingStartAt, step3.submissionDeadline, step3.biddingDurationDays),
    targetDurationDays: data.targetDurationDays
  });

  const newDoc = {
    id: data.id ? requireNonEmptyString(data.id, 'ID hồ sơ') : `${current.id}-doc-${step3.requiredDocuments.length + 1}`,
    docType: 'CUSTOM',
    name,
    isRequired: Boolean(data.isRequired),
    ownerId,
    targetDueAt: resolvedDue.targetDueAt,
    targetDurationDays: resolvedDue.targetDurationDays,
    docDeadlineStatus: 'on_track',
    lateHours: 0,
    status: 'missing',
    firstUploadedAt: null,
    files: [],
    reviewNote: '',
    unlockRequest: null,
    unlockedHistory: []
  };

  return {
    ...current,
    step3: syncStep3DerivedFields(
      { ...step3, requiredDocuments: [...step3.requiredDocuments, newDoc] },
      now
    )
  };
}

/**
 * Upload a file (v1 or revised v2+) to a Step 3 document item (blocked if approved).
 * @param {Record<string, any>} pkg
 * @param {string} docId
 * @param {unknown} fileInput
 * @param {{ users?: Array<Record<string, any>>, now?: string }} context
 * @returns {Record<string, any>}
 */
export function uploadBidDocumentFile(pkg, docId, fileInput, { users = [], now = new Date().toISOString() } = {}) {
  const current = requireObject(pkg, 'gói thầu');
  assertStep2Completed(current);
  const targetDocId = requireNonEmptyString(docId, 'ID hồ sơ');
  const step3 = current.step3;

  const index = step3.requiredDocuments.findIndex((doc) => doc.id === targetDocId);
  if (index < 0) {
    throw new DomainError(ERROR_CODES.DOCUMENT_ITEM_NOT_FOUND, 404, `Không tìm thấy hồ sơ "${targetDocId}".`);
  }

  const existing = step3.requiredDocuments[index];
  assertDocumentNotApproved(existing);

  const attachment = validateDocumentAttachment(fileInput, {
    step: 'STEP3',
    existingFiles: existing.files,
    users,
    now
  });

  const nextDocs = [...step3.requiredDocuments];
  nextDocs[index] = {
    ...existing,
    status: 'uploaded',
    firstUploadedAt: existing.firstUploadedAt || attachment.uploadedAt,
    files: [...existing.files, attachment]
  };

  return {
    ...current,
    step3: syncStep3DerivedFields({ ...step3, requiredDocuments: nextDocs }, attachment.uploadedAt)
  };
}

/**
 * Remove a file from a Step 3 document item (blocked if approved).
 * @param {Record<string, any>} pkg
 * @param {string} docId
 * @param {string} fileId
 * @param {{ now?: string }} context
 * @returns {Record<string, any>}
 */
export function removeBidDocumentFile(pkg, docId, fileId, { now = new Date().toISOString() } = {}) {
  const current = requireObject(pkg, 'gói thầu');
  assertStep2Completed(current);
  const targetDocId = requireNonEmptyString(docId, 'ID hồ sơ');
  const targetFileId = requireNonEmptyString(fileId, 'ID file');
  const step3 = current.step3;

  const index = step3.requiredDocuments.findIndex((doc) => doc.id === targetDocId);
  if (index < 0) {
    throw new DomainError(ERROR_CODES.DOCUMENT_ITEM_NOT_FOUND, 404, `Không tìm thấy hồ sơ "${targetDocId}".`);
  }

  const existing = step3.requiredDocuments[index];
  assertDocumentNotApproved(existing);

  const remainingFiles = existing.files.filter((file) => file.id !== targetFileId);
  if (remainingFiles.length === existing.files.length) {
    throw new DomainError(ERROR_CODES.ENTITY_NOT_FOUND, 404, `Không tìm thấy file "${targetFileId}".`);
  }

  const nextDocs = [...step3.requiredDocuments];
  nextDocs[index] = {
    ...existing,
    files: remainingFiles,
    status: remainingFiles.length === 0 ? 'missing' : existing.status,
    firstUploadedAt: remainingFiles.length === 0 ? null : existing.firstUploadedAt
  };

  const resetStepStatus = remainingFiles.length === 0 && existing.isRequired ? 'in_progress' : step3.stepStatus;
  return {
    ...current,
    step3: syncStep3DerivedFields(
      { ...step3, stepStatus: resetStepStatus, requiredDocuments: nextDocs },
      now
    )
  };
}

/**
 * Update review status (approved / revision_needed) for a Step 3 document item.
 * @param {Record<string, any>} pkg
 * @param {string} docId
 * @param {unknown} input
 * @returns {Record<string, any>}
 */
export function reviewBidDocument(pkg, docId, input) {
  const current = requireObject(pkg, 'gói thầu');
  assertStep2Completed(current);
  const targetDocId = requireNonEmptyString(docId, 'ID hồ sơ');
  const data = requireObject(input, 'duyệt hồ sơ');
  const step3 = current.step3;

  const index = step3.requiredDocuments.findIndex((doc) => doc.id === targetDocId);
  if (index < 0) {
    throw new DomainError(ERROR_CODES.DOCUMENT_ITEM_NOT_FOUND, 404, `Không tìm thấy hồ sơ "${targetDocId}".`);
  }

  const existing = step3.requiredDocuments[index];
  assertDocumentNotApproved(existing);

  const nextStatus = assertEnumValue(data.status, ['approved', 'revision_needed'], 'Trạng thái rà soát');
  if (existing.files.length === 0) {
    throw new DomainError(
      ERROR_CODES.MISSING_REQUIRED_FILE,
      400,
      'Chưa có file đính kèm để rà soát hồ sơ này.'
    );
  }

  const nextDocs = [...step3.requiredDocuments];
  nextDocs[index] = {
    ...existing,
    status: nextStatus,
    reviewNote: data.reviewNote !== undefined
      ? optionalString(data.reviewNote, 'Ghi chú rà soát')
      : existing.reviewNote
  };

  return {
    ...current,
    step3: { ...step3, requiredDocuments: nextDocs }
  };
}

/**
 * Submit a request to Leader to unlock an already approved document.
 * @param {Record<string, any>} pkg
 * @param {string} docId
 * @param {unknown} input
 * @param {{ users?: Array<Record<string, any>>, now?: string }} context
 * @returns {Record<string, any>}
 */
export function requestUnlockBidDocument(pkg, docId, input, { users = [], now = new Date().toISOString() } = {}) {
  const current = requireObject(pkg, 'gói thầu');
  assertStep2Completed(current);
  const targetDocId = requireNonEmptyString(docId, 'ID hồ sơ');
  const data = requireObject(input, 'yêu cầu mở khóa hồ sơ');
  const step3 = current.step3;

  const index = step3.requiredDocuments.findIndex((doc) => doc.id === targetDocId);
  if (index < 0) {
    throw new DomainError(ERROR_CODES.DOCUMENT_ITEM_NOT_FOUND, 404, `Không tìm thấy hồ sơ "${targetDocId}".`);
  }

  const existing = step3.requiredDocuments[index];
  if (existing.status !== 'approved') {
    throw new DomainError(
      ERROR_CODES.INVALID_STATE_TRANSITION,
      409,
      'Chỉ cần gửi yêu cầu mở khóa khi hồ sơ đang ở trạng thái Đã duyệt.'
    );
  }

  const requestedBy = assertActiveUser(data.requestedBy, users, 'Người yêu cầu mở khóa').id;
  const reason = requireNonEmptyString(data.reason, 'Lý do xin mở khóa');

  const nextDocs = [...step3.requiredDocuments];
  nextDocs[index] = {
    ...existing,
    unlockRequest: {
      requestedBy,
      requestedAt: now,
      reason,
      status: 'pending'
    }
  };

  return {
    ...current,
    step3: { ...step3, requiredDocuments: nextDocs }
  };
}

/**
 * Leader unlocks an approved document back to revision_needed and records unlock history.
 * @param {Record<string, any>} pkg
 * @param {string} docId
 * @param {unknown} input
 * @param {{ users?: Array<Record<string, any>>, now?: string }} context
 * @returns {Record<string, any>}
 */
export function unlockApprovedBidDocument(pkg, docId, input, { users = [], now = new Date().toISOString() } = {}) {
  const current = requireObject(pkg, 'gói thầu');
  assertStep2Completed(current);
  const targetDocId = requireNonEmptyString(docId, 'ID hồ sơ');
  const data = requireObject(input, 'mở khóa hồ sơ');
  const step3 = current.step3;

  const index = step3.requiredDocuments.findIndex((doc) => doc.id === targetDocId);
  if (index < 0) {
    throw new DomainError(ERROR_CODES.DOCUMENT_ITEM_NOT_FOUND, 404, `Không tìm thấy hồ sơ "${targetDocId}".`);
  }

  const existing = step3.requiredDocuments[index];
  if (existing.status !== 'approved') {
    throw new DomainError(
      ERROR_CODES.INVALID_STATE_TRANSITION,
      409,
      'Hồ sơ chưa ở trạng thái Đã duyệt để mở khóa.'
    );
  }

  const leaderId = assertActiveUser(data.leaderId, users, 'Leader mở khóa').id;
  const reason = optionalString(data.reason, 'Lý do mở khóa') || existing.unlockRequest?.reason || 'Leader mở khóa để chỉnh sửa';
  const historyEntry = {
    leaderId,
    unlockedAt: now,
    reason,
    requestedBy: existing.unlockRequest?.requestedBy || null
  };

  const nextDocs = [...step3.requiredDocuments];
  nextDocs[index] = {
    ...existing,
    status: 'revision_needed',
    reviewNote: `Leader mở khóa chỉnh sửa: ${reason}`,
    unlockRequest: null,
    unlockedHistory: [...(Array.isArray(existing.unlockedHistory) ? existing.unlockedHistory : []), historyEntry]
  };

  return {
    ...current,
    step3: { ...step3, requiredDocuments: nextDocs }
  };
}

/**
 * Finalize Step 3 bidding result (Gate 3 -> 4).
 * @param {Record<string, any>} pkg
 * @param {unknown} input
 * @param {{ now?: string }} context
 * @returns {Record<string, any>}
 */
export function finalizeStep3Result(pkg, input, { now = new Date().toISOString() } = {}) {
  const current = requireObject(pkg, 'gói thầu');
  assertStep2Completed(current);
  const data = requireObject(input, 'kết quả Bước 3');
  const step3 = current.step3;

  const result = assertEnumValue(data.result, STEP3_RESULTS, 'Kết quả đấu thầu');
  const resultNote = data.resultNote !== undefined
    ? optionalString(data.resultNote, 'Ghi chú kết quả đấu thầu')
    : step3.resultNote;

  if (result === 'duyet') {
    const missingRequired = step3.requiredDocuments.filter(
      (doc) => doc.isRequired !== false && doc.files.length === 0
    );
    if (missingRequired.length > 0) {
      throw new DomainError(
        ERROR_CODES.INCOMPLETE_REQUIRED_DOCUMENTS,
        409,
        `Chưa đủ hồ sơ bắt buộc để duyệt: còn thiếu ${missingRequired.map((d) => d.name).join(', ')}.`
      );
    }
  }

  let nextOverallStatus = current.overallStatus;
  let nextStepStatus = step3.stepStatus;
  if (result === 'duyet') {
    nextOverallStatus = OVERALL_BID_STATUSES.STEP4_CONTRACTING;
    nextStepStatus = 'completed';
  } else if (result === 'bi_tu_choi') {
    nextOverallStatus = OVERALL_BID_STATUSES.STEP3_REJECTED;
    nextStepStatus = 'completed';
  }

  const nextStep3 = syncStep3DerivedFields(
    {
      ...step3,
      result,
      resultNote,
      stepStatus: nextStepStatus,
      submittedAt: step3.submittedAt || now
    },
    now
  );

  return {
    ...current,
    overallStatus: nextOverallStatus,
    step3: nextStep3
  };
}
