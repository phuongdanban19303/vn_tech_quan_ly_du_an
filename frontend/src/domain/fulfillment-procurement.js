import {
  DomainError,
  ERROR_CODES,
  optionalString,
  requireNonEmptyString,
  requireNumber,
  requireObject
} from './errors.js';
import {
  assertActiveUser,
  assertEnumValue,
  optionalIsoTimestamp,
  parseTimestampMs,
  requireValidIsoTimestamp,
  validateDocumentAttachment
} from './bidding-common.js';
import { PARTNER_TYPES, assertValidPartnerReference } from './partners-locations.js';
import { ORIGIN_TYPES, validateOriginType } from './products.js';

export const PROCUREMENT_ROLES = Object.freeze({
  NGUOI_MUA_HANG: 'NGUOI_MUA_HANG',
  KE_TOAN_MUA_HANG: 'KE_TOAN_MUA_HANG'
});

export const PROCUREMENT_STATUSES = Object.freeze({
  ORDERED: 'ordered',
  IN_TRANSIT: 'in_transit',
  RECEIVED: 'received'
});

export const PROCUREMENT_DOC_TYPES = Object.freeze({
  HD_VAO: 'HD_VAO',
  CO_CQ: 'CO_CQ',
  GTCNXX: 'GTCNXX'
});

export const ORIGIN_SCOPES = Object.freeze({
  IMPORTED: 'IMPORTED',
  DOMESTIC_VN: 'DOMESTIC_VN',
  MIXED: 'MIXED'
});

const VALID_PROCUREMENT_ROLES = Object.values(PROCUREMENT_ROLES);
const VALID_PROCUREMENT_STATUSES = Object.values(PROCUREMENT_STATUSES);
const VALID_PROCUREMENT_DOC_TYPES = Object.values(PROCUREMENT_DOC_TYPES);
const VALID_ORIGIN_SCOPES = Object.values(ORIGIN_SCOPES);

const DOC_TYPE_LABELS = Object.freeze({
  HD_VAO: 'Hóa đơn đầu vào',
  CO_CQ: 'CO - CQ (hàng nhập khẩu)',
  GTCNXX: 'Giấy chứng nhận xuất xưởng (hàng SX tại VN)'
});

function inferOriginScopeFromItems(items = []) {
  const hasImported = items.some((item) => item && item.originType === ORIGIN_TYPES.IMPORTED);
  const hasDomestic = items.some((item) => item && item.originType === ORIGIN_TYPES.DOMESTIC_VN);
  if (hasImported && hasDomestic) {
    return ORIGIN_SCOPES.MIXED;
  }
  if (hasImported) {
    return ORIGIN_SCOPES.IMPORTED;
  }
  return ORIGIN_SCOPES.DOMESTIC_VN;
}

/**
 * Determine mandatory procurement documents based on originScope (Batch-First) or legacy items.
 * @param {Array<Record<string, any>>} items
 * @param {string | null} originScope
 * @returns {string[]}
 */
export function getRequiredProcurementDocTypes(items = [], originScope = null) {
  const required = [PROCUREMENT_DOC_TYPES.HD_VAO];
  const resolvedScope = originScope && VALID_ORIGIN_SCOPES.includes(originScope)
    ? originScope
    : (Array.isArray(items) && items.length > 0 ? inferOriginScopeFromItems(items) : ORIGIN_SCOPES.DOMESTIC_VN);

  if (resolvedScope === ORIGIN_SCOPES.IMPORTED || resolvedScope === ORIGIN_SCOPES.MIXED) {
    required.push(PROCUREMENT_DOC_TYPES.CO_CQ);
  }
  if (resolvedScope === ORIGIN_SCOPES.DOMESTIC_VN || resolvedScope === ORIGIN_SCOPES.MIXED) {
    required.push(PROCUREMENT_DOC_TYPES.GTCNXX);
  }
  return required;
}

function validateProcurementDates(orderedAt, supplierPromisedAt, receivedAt) {
  const orderedMs = parseTimestampMs(orderedAt, 'Ngày đặt mua');

  if (supplierPromisedAt) {
    const promisedMs = parseTimestampMs(supplierPromisedAt, 'Ngày NCC hứa giao');
    if (promisedMs < orderedMs) {
      throw new DomainError(
        ERROR_CODES.INVALID_DATE_RANGE,
        400,
        'Ngày NCC hứa bàn giao không được nhỏ hơn ngày đặt mua.'
      );
    }
  }

  if (receivedAt) {
    const receivedMs = parseTimestampMs(receivedAt, 'Ngày nhập hàng thực tế');
    if (receivedMs < orderedMs) {
      throw new DomainError(
        ERROR_CODES.INVALID_DATE_RANGE,
        400,
        'Ngày nhập hàng thực tế không được nhỏ hơn ngày đặt mua.'
      );
    }
  }
}

function validateOptionalProcurementItems(items, projectId, allocations) {
  if (items === undefined || items === null) {
    return [];
  }
  if (!Array.isArray(items)) {
    throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, 'Danh sách mặt hàng nhập mua phải là mảng.');
  }
  if (items.length === 0) {
    return [];
  }

  return items.map((entry) => {
    const item = requireObject(entry, 'hàng hóa nhập mua');
    const allocationId = requireNonEmptyString(item.allocationId, 'Hạng mục phân bổ');
    const allocation = allocations.find(
      (alloc) => alloc && alloc.id === allocationId && alloc.projectId === projectId
    );
    if (!allocation) {
      throw new DomainError(
        ERROR_CODES.ENTITY_NOT_FOUND,
        404,
        `Không tìm thấy hạng mục phân bổ "${allocationId}" trong dự án.`
      );
    }

    const qty = requireNumber(item.qty, 'Số lượng đặt mua', 0, false);
    const originType = item.originType !== undefined && item.originType !== null && item.originType !== ''
      ? validateOriginType(item.originType)
      : (allocation.originType || ORIGIN_TYPES.DOMESTIC_VN);

    return { allocationId, qty, originType };
  });
}

function assertReceivedDocumentsComplete(items, originScope, documents) {
  const requiredTypes = getRequiredProcurementDocTypes(items, originScope);
  const uploadedTypes = new Set((documents || []).map((doc) => doc.docType));
  const missingTypes = requiredTypes.filter((docType) => !uploadedTypes.has(docType));

  if (missingTypes.length > 0) {
    const missingLabels = missingTypes.map((code) => DOC_TYPE_LABELS[code] || code).join(', ');
    throw new DomainError(
      ERROR_CODES.MISSING_ORIGIN_CERTIFICATE,
      400,
      `Chưa đủ chứng từ bắt buộc để chốt nhập hàng (thiếu: ${missingLabels}).`
    );
  }
}

function normalizeOptionalItemListFile(file) {
  if (file === undefined || file === null || file === '') {
    return null;
  }
  const obj = requireObject(file, 'file bảng kê chi tiết lô hàng');
  return {
    fileName: requireNonEmptyString(obj.fileName, 'Tên file bảng kê'),
    sizeBytes: obj.sizeBytes !== undefined ? requireNumber(obj.sizeBytes, 'Dung lượng file', 0, true) : 0,
    uploadedAt: obj.uploadedAt || new Date().toISOString(),
    uploadedBy: optionalString(obj.uploadedBy, 'Người tải file')
  };
}

/**
 * Create a Step 1 Procurement Batch (Batch-First: batchName + originScope + requiresInstallation).
 * @param {unknown} input
 * @param {{ users?: Array<Record<string, any>>, partners?: Array<Record<string, any>>, allocations?: Array<Record<string, any>>, existingBatches?: Array<Record<string, any>> }} context
 * @returns {Record<string, any>}
 */
export function createProcurementBatch(
  input,
  { users = [], partners = [], allocations = [], existingBatches = [] } = {}
) {
  const data = requireObject(input, 'đợt nhập mua');
  const projectId = requireNonEmptyString(data.projectId, 'Mã dự án');
  const code = requireNonEmptyString(data.code, 'Mã đợt nhập mua').toUpperCase();

  const duplicate = existingBatches.some(
    (batch) => batch && batch.projectId === projectId && batch.code.trim().toUpperCase() === code
  );
  if (duplicate) {
    throw new DomainError(ERROR_CODES.DUPLICATE_CODE, 409, `Mã đợt nhập mua "${code}" đã tồn tại.`);
  }

  const assignee = assertActiveUser(data.assigneeId, users, 'Người đảm nhiệm nhập mua');
  const assigneeRole = data.assigneeRole !== undefined && data.assigneeRole !== null && data.assigneeRole !== ''
    ? assertEnumValue(data.assigneeRole, VALID_PROCUREMENT_ROLES, 'Vai trò phụ trách nhập mua')
    : PROCUREMENT_ROLES.NGUOI_MUA_HANG;

  const supplier = assertValidPartnerReference(
    data.supplierId,
    PARTNER_TYPES.SUPPLIER,
    partners,
    'Nhà cung cấp'
  );
  const primaryContact = Array.isArray(supplier.contacts) && supplier.contacts.length > 0
    ? supplier.contacts[0]
    : null;

  const orderedAt = requireValidIsoTimestamp(data.orderedAt, 'Ngày đặt mua');
  const supplierPromisedAt = optionalIsoTimestamp(data.supplierPromisedAt, 'Ngày NCC hứa giao');
  const receivedAt = optionalIsoTimestamp(data.receivedAt, 'Ngày nhập hàng thực tế');
  validateProcurementDates(orderedAt, supplierPromisedAt, receivedAt);

  const items = validateOptionalProcurementItems(data.items, projectId, allocations);
  const rawBatchName = optionalString(data.batchName, 'Tên lô hàng nhập mua');
  if (!rawBatchName && items.length === 0) {
    throw new DomainError(
      ERROR_CODES.INVALID_INPUT,
      400,
      'Tên lô hàng nhập mua (batchName) không được để trống.'
    );
  }
  const batchName = rawBatchName || `Lô nhập mua ${code}`;

  const originScope = data.originScope !== undefined && data.originScope !== null && data.originScope !== ''
    ? assertEnumValue(data.originScope, VALID_ORIGIN_SCOPES, 'Phạm vi nguồn gốc lô hàng')
    : inferOriginScopeFromItems(items);

  const requiresInstallation = data.requiresInstallation !== undefined
    ? Boolean(data.requiresInstallation)
    : true;
  const quantitySummary = optionalString(data.quantitySummary, 'Quy mô / mô tả số lượng lô');
  const itemListFile = normalizeOptionalItemListFile(data.itemListFile);

  const documents = Array.isArray(data.documents) ? [...data.documents] : [];
  const status = data.status !== undefined && data.status !== null && data.status !== ''
    ? assertEnumValue(data.status, VALID_PROCUREMENT_STATUSES, 'Trạng thái nhập mua')
    : PROCUREMENT_STATUSES.ORDERED;

  if (status === PROCUREMENT_STATUSES.RECEIVED) {
    assertReceivedDocumentsComplete(items, originScope, documents);
    requireValidIsoTimestamp(receivedAt, 'Ngày nhập hàng thực tế');
  }

  const id = data.id
    ? requireNonEmptyString(data.id, 'ID đợt nhập mua')
    : `proc-${Date.now()}-${existingBatches.length + 1}`;

  return {
    id,
    projectId,
    code,
    batchName,
    originScope,
    requiresInstallation,
    quantitySummary,
    itemListFile,
    assigneeId: assignee.id,
    assigneeRole,
    supplierId: supplier.id,
    supplierContactName: optionalString(data.supplierContactName, 'Đầu mối NCC') || (primaryContact ? primaryContact.contactName : ''),
    supplierContactPhone: optionalString(data.supplierContactPhone, 'SĐT đầu mối NCC') || (primaryContact ? primaryContact.phone : ''),
    hubLocationNote: optionalString(data.hubLocationNote, 'Điểm tập kết dự án'),
    routeNote: optionalString(data.routeNote, 'Lộ trình từ NCC'),
    orderedAt,
    supplierPromisedAt,
    receivedAt,
    items,
    documents,
    status,
    note: optionalString(data.note, 'Ghi chú nhập mua')
  };
}

/**
 * Attach an input invoice (HD_VAO), CO-CQ, or domestic factory certificate (GTCNXX) to a procurement batch.
 * @param {Record<string, any>} batch
 * @param {unknown} docInput
 * @param {{ users?: Array<Record<string, any>>, now?: string }} context
 * @returns {Record<string, any>}
 */
export function addProcurementDocument(batch, docInput, { users = [], now = new Date().toISOString() } = {}) {
  const current = requireObject(batch, 'đợt nhập mua');
  const data = requireObject(docInput, 'chứng từ nhập mua');
  const docType = assertEnumValue(data.docType, VALID_PROCUREMENT_DOC_TYPES, 'Loại chứng từ nhập mua');
  const existingDocs = Array.isArray(current.documents) ? current.documents : [];

  const attachment = validateDocumentAttachment(data, {
    step: 'FULFILLMENT',
    existingFiles: existingDocs,
    users,
    now
  });

  return {
    ...current,
    documents: [...existingDocs, { ...attachment, docType }]
  };
}

/**
 * Update a Step 1 Procurement Batch and enforce required certificates before marking as received.
 * @param {Record<string, any>} batch
 * @param {unknown} patch
 * @param {{ users?: Array<Record<string, any>>, partners?: Array<Record<string, any>>, allocations?: Array<Record<string, any>> }} context
 * @returns {Record<string, any>}
 */
export function updateProcurementBatch(batch, patch, { users = [], partners = [], allocations = [] } = {}) {
  const current = requireObject(batch, 'đợt nhập mua');
  const updates = requireObject(patch, 'cập nhật đợt nhập mua');

  const assigneeId = updates.assigneeId !== undefined
    ? assertActiveUser(updates.assigneeId, users, 'Người đảm nhiệm nhập mua').id
    : current.assigneeId;
  const assigneeRole = updates.assigneeRole !== undefined
    ? assertEnumValue(updates.assigneeRole, VALID_PROCUREMENT_ROLES, 'Vai trò phụ trách nhập mua')
    : current.assigneeRole;

  let supplierId = current.supplierId;
  if (updates.supplierId !== undefined) {
    supplierId = assertValidPartnerReference(
      updates.supplierId,
      PARTNER_TYPES.SUPPLIER,
      partners,
      'Nhà cung cấp'
    ).id;
  }

  const orderedAt = updates.orderedAt !== undefined
    ? requireValidIsoTimestamp(updates.orderedAt, 'Ngày đặt mua')
    : current.orderedAt;
  const supplierPromisedAt = updates.supplierPromisedAt !== undefined
    ? optionalIsoTimestamp(updates.supplierPromisedAt, 'Ngày NCC hứa giao')
    : current.supplierPromisedAt;
  const receivedAt = updates.receivedAt !== undefined
    ? optionalIsoTimestamp(updates.receivedAt, 'Ngày nhập hàng thực tế')
    : current.receivedAt;
  validateProcurementDates(orderedAt, supplierPromisedAt, receivedAt);

  const items = updates.items !== undefined
    ? validateOptionalProcurementItems(updates.items, current.projectId, allocations)
    : (current.items || []);

  const batchName = updates.batchName !== undefined
    ? requireNonEmptyString(updates.batchName, 'Tên lô hàng nhập mua')
    : (current.batchName || `Lô nhập mua ${current.code}`);

  const originScope = updates.originScope !== undefined
    ? assertEnumValue(updates.originScope, VALID_ORIGIN_SCOPES, 'Phạm vi nguồn gốc lô hàng')
    : (current.originScope || inferOriginScopeFromItems(items));

  const requiresInstallation = updates.requiresInstallation !== undefined
    ? Boolean(updates.requiresInstallation)
    : (current.requiresInstallation !== undefined ? Boolean(current.requiresInstallation) : true);

  const quantitySummary = updates.quantitySummary !== undefined
    ? optionalString(updates.quantitySummary, 'Quy mô / mô tả số lượng lô')
    : (current.quantitySummary || '');

  const itemListFile = updates.itemListFile !== undefined
    ? normalizeOptionalItemListFile(updates.itemListFile)
    : (current.itemListFile || null);

  const documents = Array.isArray(current.documents) ? current.documents : [];
  const status = updates.status !== undefined
    ? assertEnumValue(updates.status, VALID_PROCUREMENT_STATUSES, 'Trạng thái nhập mua')
    : current.status;

  if (status === PROCUREMENT_STATUSES.RECEIVED) {
    assertReceivedDocumentsComplete(items, originScope, documents);
    requireValidIsoTimestamp(receivedAt, 'Ngày nhập hàng thực tế');
  }

  return {
    ...current,
    batchName,
    originScope,
    requiresInstallation,
    quantitySummary,
    itemListFile,
    assigneeId,
    assigneeRole,
    supplierId,
    supplierContactName: updates.supplierContactName !== undefined
      ? optionalString(updates.supplierContactName, 'Đầu mối NCC')
      : current.supplierContactName,
    supplierContactPhone: updates.supplierContactPhone !== undefined
      ? optionalString(updates.supplierContactPhone, 'SĐT đầu mối NCC')
      : current.supplierContactPhone,
    hubLocationNote: updates.hubLocationNote !== undefined ? optionalString(updates.hubLocationNote, 'Điểm tập kết dự án') : (current.hubLocationNote || ''),
    routeNote: updates.routeNote !== undefined ? optionalString(updates.routeNote, 'Lộ trình từ NCC') : current.routeNote,
    orderedAt,
    supplierPromisedAt,
    receivedAt,
    items,
    status,
    note: updates.note !== undefined ? optionalString(updates.note, 'Ghi chú nhập mua') : current.note
  };
}
