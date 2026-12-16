import {
  DomainError,
  ERROR_CODES,
  optionalString,
  requireNonEmptyString,
  requireObject
} from './errors.js';
import {
  assertActiveUser,
  assertEnumValue,
  validateDocumentAttachment
} from './bidding-common.js';
import { FULFILLMENT_STATUSES } from './allocations.js';
import { BATCH_GATE_STATUSES, evaluateBatchClassificationGate } from './fulfillment-delivery.js';
import { CONSTRUCTION_STATUSES } from './fulfillment-construction.js';

export const ACCEPTANCE_APPROVAL_STATUSES = Object.freeze({
  CHUA_NOP: 'chua_nop',
  CHUA_DUOC_DUYET: 'chua_duoc_duyet',
  DA_DUOC_DUYET: 'da_duoc_duyet'
});

export const ACCEPTANCE_ROLES = Object.freeze({
  NGUOI_PHU_TRACH_DA: 'NGUOI_PHU_TRACH_DA',
  KE_TOAN: 'KE_TOAN'
});

export const ACCEPTANCE_DOC_TYPES = Object.freeze({
  HOP_DONG: 'HOP_DONG',
  BIEN_BAN_BAN_GIAO: 'BIEN_BAN_BAN_GIAO',
  BO_CHUNG_TU_CO_CQ: 'BO_CHUNG_TU_CO_CQ',
  CUSTOM: 'CUSTOM'
});

export const ACCEPTANCE_OVERALL_STATUSES = Object.freeze({
  NOT_STARTED: 'not_started',
  IN_PROGRESS: 'in_progress',
  COMPLETED: 'completed'
});

const VALID_APPROVAL_STATUSES = Object.values(ACCEPTANCE_APPROVAL_STATUSES);
const VALID_ACCEPTANCE_ROLES = Object.values(ACCEPTANCE_ROLES);

function buildDefaultAcceptanceDocuments(projectId, sourceBidPackage) {
  const inheritedFiles = Array.isArray(sourceBidPackage?.step4?.files)
    ? sourceBidPackage.step4.files.map((file) => ({ ...file }))
    : [];

  return [
    {
      id: `accdoc-${projectId}-hd`,
      docType: ACCEPTANCE_DOC_TYPES.HOP_DONG,
      name: 'Hợp đồng dự án (bản đã ký)',
      isRequired: true,
      approvalStatus: inheritedFiles.length > 0
        ? ACCEPTANCE_APPROVAL_STATUSES.CHUA_DUOC_DUYET
        : ACCEPTANCE_APPROVAL_STATUSES.CHUA_NOP,
      files: inheritedFiles,
      reviewerId: null,
      reviewedAt: null,
      note: inheritedFiles.length > 0 ? 'Kế thừa tự động từ Bước 4 Đấu thầu (SPEC-002).' : ''
    },
    {
      id: `accdoc-${projectId}-bbbg`,
      docType: ACCEPTANCE_DOC_TYPES.BIEN_BAN_BAN_GIAO,
      name: 'Biên bản bàn giao & nghiệm thu (đủ chữ ký các bên)',
      isRequired: true,
      approvalStatus: ACCEPTANCE_APPROVAL_STATUSES.CHUA_NOP,
      files: [],
      reviewerId: null,
      reviewedAt: null,
      note: ''
    },
    {
      id: `accdoc-${projectId}-cocq`,
      docType: ACCEPTANCE_DOC_TYPES.BO_CHUNG_TU_CO_CQ,
      name: 'Bộ chứng từ nguồn gốc (CO-CQ / GTCNXX & Hóa đơn đầu vào)',
      isRequired: true,
      approvalStatus: ACCEPTANCE_APPROVAL_STATUSES.CHUA_NOP,
      files: [],
      reviewerId: null,
      reviewedAt: null,
      note: ''
    }
  ];
}

/**
 * Initialize a Step 5 Acceptance Dossier (BGNThu) with a single assignee and 3 default required documents.
 * Automatically inherits signed contract files from SPEC-002 Step 4 if sourceBidPackage is linked.
 * @param {unknown} input
 * @param {{ users?: Array<Record<string, any>>, sourceBidPackage?: Record<string, any> | null }} context
 * @returns {Record<string, any>}
 */
export function initializeAcceptanceDossier(input, { users = [], sourceBidPackage = null } = {}) {
  const data = requireObject(input, 'hồ sơ bàn giao nghiệm thu');
  const projectId = requireNonEmptyString(data.projectId, 'Mã dự án');
  const assignee = assertActiveUser(data.assigneeId, users, 'Người đảm nhiệm BGNThu');
  const assigneeRole = data.assigneeRole !== undefined && data.assigneeRole !== null && data.assigneeRole !== ''
    ? assertEnumValue(data.assigneeRole, VALID_ACCEPTANCE_ROLES, 'Vai trò phụ trách BGNThu')
    : ACCEPTANCE_ROLES.NGUOI_PHU_TRACH_DA;

  const documents = Array.isArray(data.documents) && data.documents.length > 0
    ? data.documents.map((doc) => ({ ...doc }))
    : buildDefaultAcceptanceDocuments(projectId, sourceBidPackage);

  const hasAnyFile = documents.some((doc) => Array.isArray(doc.files) && doc.files.length > 0);
  const id = data.id
    ? requireNonEmptyString(data.id, 'ID hồ sơ nghiệm thu')
    : `acc-${projectId}`;

  return {
    id,
    projectId,
    assigneeId: assignee.id,
    assigneeRole,
    stakeholderNotes: optionalString(data.stakeholderNotes, 'Ghi chú đại diện các bên liên quan'),
    documents,
    acceptanceStatus: hasAnyFile
      ? ACCEPTANCE_OVERALL_STATUSES.IN_PROGRESS
      : ACCEPTANCE_OVERALL_STATUSES.NOT_STARTED,
    completedAt: null
  };
}

/**
 * Update assignee, role, or stakeholder notes on an Acceptance Dossier.
 * @param {Record<string, any>} dossier
 * @param {unknown} patch
 * @param {{ users?: Array<Record<string, any>> }} context
 * @returns {Record<string, any>}
 */
export function updateAcceptanceDossierMeta(dossier, patch, { users = [] } = {}) {
  const current = requireObject(dossier, 'hồ sơ bàn giao nghiệm thu');
  const updates = requireObject(patch, 'cập nhật hồ sơ nghiệm thu');

  const assigneeId = updates.assigneeId !== undefined
    ? assertActiveUser(updates.assigneeId, users, 'Người đảm nhiệm BGNThu').id
    : current.assigneeId;
  const assigneeRole = updates.assigneeRole !== undefined
    ? assertEnumValue(updates.assigneeRole, VALID_ACCEPTANCE_ROLES, 'Vai trò phụ trách BGNThu')
    : current.assigneeRole;

  return {
    ...current,
    assigneeId,
    assigneeRole,
    stakeholderNotes: updates.stakeholderNotes !== undefined
      ? optionalString(updates.stakeholderNotes, 'Ghi chú đại diện các bên liên quan')
      : current.stakeholderNotes
  };
}

/**
 * Add an additional custom acceptance document item to Step 5.
 * @param {Record<string, any>} dossier
 * @param {unknown} input
 * @returns {Record<string, any>}
 */
export function addAcceptanceDocument(dossier, input) {
  const current = requireObject(dossier, 'hồ sơ bàn giao nghiệm thu');
  const data = requireObject(input, 'hạng mục hồ sơ nghiệm thu');
  const name = requireNonEmptyString(data.name, 'Tên hồ sơ nghiệm thu');
  const existingDocs = Array.isArray(current.documents) ? current.documents : [];

  const docItem = {
    id: data.id ? requireNonEmptyString(data.id, 'ID hạng mục hồ sơ') : `accdoc-${Date.now()}-${existingDocs.length + 1}`,
    docType: ACCEPTANCE_DOC_TYPES.CUSTOM,
    name,
    isRequired: data.isRequired !== undefined ? Boolean(data.isRequired) : false,
    approvalStatus: ACCEPTANCE_APPROVAL_STATUSES.CHUA_NOP,
    files: [],
    reviewerId: null,
    reviewedAt: null,
    note: optionalString(data.note, 'Ghi chú hồ sơ')
  };

  return {
    ...current,
    documents: [...existingDocs, docItem]
  };
}

/**
 * Upload a file into an Acceptance Document item and transition chua_nop -> chua_duoc_duyet.
 * @param {Record<string, any>} dossier
 * @param {string} docId
 * @param {unknown} fileInput
 * @param {{ users?: Array<Record<string, any>>, now?: string }} context
 * @returns {Record<string, any>}
 */
export function uploadAcceptanceFile(dossier, docId, fileInput, { users = [], now = new Date().toISOString() } = {}) {
  const current = requireObject(dossier, 'hồ sơ bàn giao nghiệm thu');
  const targetDocId = requireNonEmptyString(docId, 'ID hạng mục hồ sơ');
  const docs = Array.isArray(current.documents) ? current.documents : [];
  const targetDoc = docs.find((doc) => doc && doc.id === targetDocId);

  if (!targetDoc) {
    throw new DomainError(
      ERROR_CODES.DOCUMENT_ITEM_NOT_FOUND,
      404,
      `Không tìm thấy hạng mục hồ sơ nghiệm thu "${targetDocId}".`
    );
  }

  const existingFiles = Array.isArray(targetDoc.files) ? targetDoc.files : [];
  const attachment = validateDocumentAttachment(fileInput, {
    step: 'FULFILLMENT',
    existingFiles,
    users,
    now
  });

  const nextStatus = targetDoc.approvalStatus === ACCEPTANCE_APPROVAL_STATUSES.CHUA_NOP
    ? ACCEPTANCE_APPROVAL_STATUSES.CHUA_DUOC_DUYET
    : targetDoc.approvalStatus;

  const nextDocs = docs.map((doc) => (
    doc.id === targetDocId
      ? { ...doc, files: [...existingFiles, attachment], approvalStatus: nextStatus }
      : doc
  ));

  return {
    ...current,
    documents: nextDocs,
    acceptanceStatus: current.acceptanceStatus === ACCEPTANCE_OVERALL_STATUSES.NOT_STARTED
      ? ACCEPTANCE_OVERALL_STATUSES.IN_PROGRESS
      : current.acceptanceStatus
  };
}

/**
 * Update the approval status of a Step 5 Acceptance Document item.
 * Blocks marking da_duoc_duyet if no file is attached.
 * @param {Record<string, any>} dossier
 * @param {string} docId
 * @param {unknown} patch
 * @param {{ users?: Array<Record<string, any>>, now?: string }} context
 * @returns {Record<string, any>}
 */
export function updateAcceptanceDocumentStatus(
  dossier,
  docId,
  patch,
  { users = [], now = new Date().toISOString() } = {}
) {
  const current = requireObject(dossier, 'hồ sơ bàn giao nghiệm thu');
  const targetDocId = requireNonEmptyString(docId, 'ID hạng mục hồ sơ');
  const updates = requireObject(patch, 'cập nhật trạng thái duyệt hồ sơ');
  const docs = Array.isArray(current.documents) ? current.documents : [];
  const targetDoc = docs.find((doc) => doc && doc.id === targetDocId);

  if (!targetDoc) {
    throw new DomainError(
      ERROR_CODES.DOCUMENT_ITEM_NOT_FOUND,
      404,
      `Không tìm thấy hạng mục hồ sơ nghiệm thu "${targetDocId}".`
    );
  }

  const approvalStatus = assertEnumValue(
    updates.approvalStatus,
    VALID_APPROVAL_STATUSES,
    'Trạng thái duyệt hồ sơ'
  );

  const files = Array.isArray(targetDoc.files) ? targetDoc.files : [];
  if (approvalStatus === ACCEPTANCE_APPROVAL_STATUSES.DA_DUOC_DUYET && files.length === 0) {
    throw new DomainError(
      ERROR_CODES.MISSING_REQUIRED_FILE,
      400,
      `Không thể đánh dấu "Đã được duyệt" cho "${targetDoc.name}" khi chưa có file đính kèm.`
    );
  }

  let reviewerId = targetDoc.reviewerId;
  if (updates.reviewerId !== undefined && updates.reviewerId !== null && updates.reviewerId !== '') {
    reviewerId = assertActiveUser(updates.reviewerId, users, 'Người rà soát / duyệt').id;
  }

  const nextDocs = docs.map((doc) => (
    doc.id === targetDocId
      ? {
          ...doc,
          approvalStatus,
          reviewerId,
          reviewedAt: approvalStatus === ACCEPTANCE_APPROVAL_STATUSES.DA_DUOC_DUYET ? now : doc.reviewedAt,
          note: updates.note !== undefined ? optionalString(updates.note, 'Ghi chú duyệt') : doc.note
        }
      : doc
  ));

  return {
    ...current,
    documents: nextDocs,
    acceptanceStatus: current.acceptanceStatus === ACCEPTANCE_OVERALL_STATUSES.NOT_STARTED
      ? ACCEPTANCE_OVERALL_STATUSES.IN_PROGRESS
      : current.acceptanceStatus
  };
}

/**
 * Close Step 5 Acceptance Dossier after enforcing that all Có LĐ construction tasks are completed
 * and 100% of required acceptance documents are approved.
 * @param {Record<string, any>} dossier
 * @param {{ allocations?: Array<Record<string, any>>, constructions?: Array<Record<string, any>>, now?: string }} context
 * @returns {Record<string, any>}
 */
export function completeAcceptanceDossier(
  dossier,
  { allocations = [], procurements = [], deliveries = [], constructions = [], now = new Date().toISOString() } = {}
) {
  const current = requireObject(dossier, 'hồ sơ bàn giao nghiệm thu');
  const docs = Array.isArray(current.documents) ? current.documents : [];

  const unapprovedRequired = docs.filter(
    (doc) => doc && doc.isRequired && doc.approvalStatus !== ACCEPTANCE_APPROVAL_STATUSES.DA_DUOC_DUYET
  );
  if (unapprovedRequired.length > 0) {
    const names = unapprovedRequired.map((doc) => doc.name).join(', ');
    throw new DomainError(
      ERROR_CODES.ACCEPTANCE_DOCS_NOT_APPROVED,
      409,
      `Chưa thể hoàn tất nghiệm thu vì còn hồ sơ bắt buộc chưa được duyệt: ${names}.`
    );
  }

  const unfinishedConstruction = constructions.some(
    (task) =>
      task &&
      (task.constructionStatus !== CONSTRUCTION_STATUSES.DA_XONG || !task.handoverConfirmed)
  );
  const unfinishedInstallAlloc = allocations.some(
    (alloc) =>
      alloc &&
      alloc.requiresInstallation === true &&
      alloc.fulfillmentStatus !== FULFILLMENT_STATUSES.COMPLETED &&
      alloc.fulfillmentStatus !== FULFILLMENT_STATUSES.ACCEPTED
  );

  // Batch-First gate validation when procurements or deliveries are supplied
  const batchGate = (procurements.length > 0 || deliveries.length > 0)
    ? evaluateBatchClassificationGate(procurements, deliveries, constructions)
    : null;

  const unfinishedInstallBatch = batchGate
    ? batchGate.installBatches.some((batch) => batch.gateStatus !== BATCH_GATE_STATUSES.COMPLETED_INSTALLED)
    : false;

  if (unfinishedInstallAlloc || unfinishedConstruction || unfinishedInstallBatch) {
    throw new DomainError(
      ERROR_CODES.CONSTRUCTION_NOT_COMPLETED,
      409,
      'Chưa thể đóng nghiệm thu vì còn Lô Có lắp đặt / phiếu Bước 4 Thi công chưa hoàn thành và xác nhận bàn giao.'
    );
  }

  const unfinishedNonInstallAlloc = allocations.some(
    (alloc) =>
      alloc &&
      alloc.requiresInstallation === false &&
      alloc.fulfillmentStatus !== FULFILLMENT_STATUSES.COMPLETED &&
      alloc.fulfillmentStatus !== FULFILLMENT_STATUSES.ACCEPTED
  );
  const unfinishedNonInstallBatch = batchGate
    ? batchGate.nonInstallBatches.some((batch) => batch.gateStatus !== BATCH_GATE_STATUSES.COMPLETED_NO_INSTALL)
    : false;

  if (unfinishedNonInstallAlloc || unfinishedNonInstallBatch) {
    throw new DomainError(
      ERROR_CODES.STEP_PREREQUISITE_NOT_MET,
      409,
      'Chưa thể đóng nghiệm thu vì còn Lô Không lắp đặt chưa giao nhận hoàn tất ở Bước 2.'
    );
  }

  return {
    ...current,
    acceptanceStatus: ACCEPTANCE_OVERALL_STATUSES.COMPLETED,
    completedAt: now
  };
}
