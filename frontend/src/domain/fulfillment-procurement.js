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
import { PARTNER_TYPES, assertValidPartnerReference, isLeafLocation } from './partners-locations.js';
import { ORIGIN_TYPES, validateOriginType } from './products.js';
import { formatDateDdMmYyyy } from '../utils/dateTimeDefaults.js';

const MAX_FULL_TITLE_ITEMS = 3;
const COMPACT_TITLE_LEAD_COUNT = 2;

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
  GTCNXX: 'GTCNXX',
  CO: 'CO',
  CQ: 'CQ',
  BAO_HANH: 'BAO_HANH',
  KHAC: 'KHAC'
});

export const PROCUREMENT_TAX_TYPES = Object.freeze({
  VAT: 'VAT',
  TRUC_TIEP: 'TRUC_TIEP',
  KHONG_CO: 'KHONG_CO'
});

export const ORIGIN_SCOPES = Object.freeze({
  IMPORTED: 'IMPORTED',
  DOMESTIC_VN: 'DOMESTIC_VN',
  MIXED: 'MIXED'
});

export const DELIVERY_DESTINATION_TYPES = Object.freeze({
  DIRECT_TO_SITE: 'DIRECT_TO_SITE',
  COMPANY_WAREHOUSE: 'COMPANY_WAREHOUSE',
  OTHER_HUB: 'OTHER_HUB'
});

const VALID_PROCUREMENT_ROLES = Object.values(PROCUREMENT_ROLES);
const VALID_PROCUREMENT_STATUSES = Object.values(PROCUREMENT_STATUSES);
const VALID_PROCUREMENT_DOC_TYPES = Object.values(PROCUREMENT_DOC_TYPES);
const VALID_TAX_TYPES = Object.values(PROCUREMENT_TAX_TYPES);
const VALID_ORIGIN_SCOPES = Object.values(ORIGIN_SCOPES);
const VALID_DESTINATION_TYPES = Object.values(DELIVERY_DESTINATION_TYPES);
const DEFAULT_COMPANY_WAREHOUSE_LABEL = 'Kho chính Công ty';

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

function validateOptionalProcurementItems(items, projectId, allocations = [], products = []) {
  if (items === undefined || items === null) {
    return [];
  }
  if (!Array.isArray(items)) {
    throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, 'Danh sách mặt hàng nhập mua phải là mảng.');
  }
  if (items.length === 0) {
    return [];
  }

  const productMap = new Map((Array.isArray(products) ? products : []).map((p) => [p.id, p]));
  const allocList = Array.isArray(allocations) ? allocations : [];

  return items.map((entry) => {
    const item = requireObject(entry, 'hàng hóa nhập mua');
    const rawAllocId = item.allocationId !== undefined && item.allocationId !== null
      ? String(item.allocationId).trim()
      : '';
    const rawProdId = item.productId !== undefined && item.productId !== null
      ? String(item.productId).trim()
      : '';

    let allocation = null;
    if (rawAllocId) {
      allocation = allocList.find((alloc) => alloc && alloc.id === rawAllocId && alloc.projectId === projectId) || null;
      if (!allocation && !rawProdId) {
        throw new DomainError(
          ERROR_CODES.ENTITY_NOT_FOUND,
          404,
          `Không tìm thấy hạng mục phân bổ "${rawAllocId}" trong dự án.`
        );
      }
    }

    const resolvedProductId = rawProdId || allocation?.productId || '';
    const product = resolvedProductId ? productMap.get(resolvedProductId) || null : null;
    if (!allocation && !resolvedProductId) {
      throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, 'Mỗi dòng hàng phải gắn với Sản phẩm hoặc Hạng mục phân bổ.');
    }
    if (rawProdId && productMap.size > 0 && !product) {
      throw new DomainError(ERROR_CODES.ENTITY_NOT_FOUND, 404, `Không tìm thấy sản phẩm "${rawProdId}" trong danh mục.`);
    }

    const qty = requireNumber(item.qty, 'Số lượng đặt mua', 0, false);
    const rawPrice = item.unitPrice !== undefined && item.unitPrice !== null && item.unitPrice !== ''
      ? item.unitPrice
      : (product?.unitPriceVat ?? allocation?.unitPriceVat ?? 0);
    const unitPrice = requireNumber(rawPrice, 'Đơn giá nhập mua', 0, true);
    const lineTotal = Math.round(qty * unitPrice * 100) / 100;

    const originType = item.originType !== undefined && item.originType !== null && item.originType !== ''
      ? validateOriginType(item.originType)
      : (allocation?.originType || product?.originType || ORIGIN_TYPES.DOMESTIC_VN);
    const requiresInstallation = item.requiresInstallation !== undefined && item.requiresInstallation !== null
      ? Boolean(item.requiresInstallation)
      : (allocation ? allocation.requiresInstallation !== false : (product ? product.defaultRequiresInstallation !== false : true));
    const itemTaxType = item.taxType !== undefined && item.taxType !== null && item.taxType !== ''
      ? assertEnumValue(String(item.taxType).toUpperCase(), VALID_TAX_TYPES, 'Loại thuế NCC sản phẩm')
      : PROCUREMENT_TAX_TYPES.VAT;
    const itemExpectedDocTypes = Array.isArray(item.expectedDocTypes)
      ? Array.from(new Set(item.expectedDocTypes.map((d) => String(d || '').trim().toUpperCase()).filter((d) => VALID_PROCUREMENT_DOC_TYPES.includes(d))))
      : [];
    const itemHasWarranty = Boolean(item.hasWarranty);

    return {
      allocationId: allocation ? allocation.id : (rawAllocId || null),
      productId: resolvedProductId || null,
      sku: optionalString(item.sku, 'Mã SP') || product?.sku || '',
      productName: optionalString(item.productName, 'Tên SP') || product?.name || '',
      unit: optionalString(item.unit, 'ĐVT') || product?.unit || 'Chiếc',
      qty,
      unitPrice,
      lineTotal,
      originType,
      requiresInstallation,
      taxType: itemTaxType,
      expectedDocTypes: itemExpectedDocTypes,
      hasWarranty: itemHasWarranty,
      note: optionalString(item.note, 'Ghi chú sản phẩm')
    };
  });
}

function sumProcurementTotalAmount(items = []) {
  return (Array.isArray(items) ? items : []).reduce(
    (sum, it) => sum + (Number(it?.lineTotal) || 0),
    0
  );
}

function resolveDeliveryDestination(data, projectId, locations = [], current = null) {
  const hasExplicitType = data.deliveryDestinationType !== undefined && data.deliveryDestinationType !== null && data.deliveryDestinationType !== '';
  const deliveryDestinationType = hasExplicitType
    ? assertEnumValue(data.deliveryDestinationType, VALID_DESTINATION_TYPES, 'Hình thức địa điểm NCC bàn giao')
    : (current?.deliveryDestinationType || DELIVERY_DESTINATION_TYPES.OTHER_HUB);

  let destinationLocationNodeId = data.destinationLocationNodeId !== undefined
    ? (data.destinationLocationNodeId ? String(data.destinationLocationNodeId).trim() : null)
    : (current?.destinationLocationNodeId || null);

  let hubLocationNote = data.hubLocationNote !== undefined
    ? optionalString(data.hubLocationNote, 'Địa điểm bàn giao / tập kết')
    : (current?.hubLocationNote || '');

  let destinationContactName = data.destinationContactName !== undefined
    ? optionalString(data.destinationContactName, 'Người nhận tại địa điểm bàn giao')
    : (current?.destinationContactName || '');

  let destinationContactPhone = data.destinationContactPhone !== undefined
    ? optionalString(data.destinationContactPhone, 'SĐT người nhận bàn giao')
    : (current?.destinationContactPhone || '');

  if (deliveryDestinationType === DELIVERY_DESTINATION_TYPES.DIRECT_TO_SITE) {
    const locId = requireNonEmptyString(destinationLocationNodeId, 'Điểm lắp đặt nhận hàng (TH1)');
    const safeLocations = Array.isArray(locations) ? locations : [];
    const locNode = safeLocations.find((l) => l && l.id === locId && l.projectId === projectId && l.active !== false);
    if (!locNode) {
      throw new DomainError(ERROR_CODES.ENTITY_NOT_FOUND, 404, `Không tìm thấy điểm lắp đặt "${locId}" trong cây địa điểm dự án.`);
    }
    if (!isLeafLocation(locNode.id, safeLocations)) {
      throw new DomainError(ERROR_CODES.NON_LEAF_LOCATION, 400, `Địa điểm "${locNode.name}" không phải là nút lá (điểm nhận hàng cuối).`);
    }
    destinationLocationNodeId = locNode.id;
    if (!hubLocationNote) {
      hubLocationNote = locNode.name;
    }
    const locContact = Array.isArray(locNode.contacts) && locNode.contacts.length > 0 ? locNode.contacts[0] : null;
    if (!destinationContactName && locContact?.contactName) {
      destinationContactName = locContact.contactName;
    }
    if (!destinationContactPhone && locContact?.phone) {
      destinationContactPhone = locContact.phone;
    }
  } else if (deliveryDestinationType === DELIVERY_DESTINATION_TYPES.COMPANY_WAREHOUSE) {
    destinationLocationNodeId = null;
    if (!hubLocationNote) {
      hubLocationNote = DEFAULT_COMPANY_WAREHOUSE_LABEL;
    }
  } else {
    destinationLocationNodeId = null;
    if (hasExplicitType && !hubLocationNote) {
      throw new DomainError(
        ERROR_CODES.INVALID_INPUT,
        400,
        'Vui lòng nhập tên / địa chỉ điểm tập kết khác (TH3).'
      );
    }
  }

  return {
    deliveryDestinationType,
    destinationLocationNodeId,
    hubLocationNote,
    destinationContactName,
    destinationContactPhone
  };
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
  { users = [], partners = [], allocations = [], products = [], locations = [], existingBatches = [] } = {}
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

  const items = validateOptionalProcurementItems(data.items, projectId, allocations, products);
  const totalAmount = sumProcurementTotalAmount(items);
  const destination = resolveDeliveryDestination(data, projectId, locations, null);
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
  const taxType = data.taxType !== undefined && data.taxType !== null && data.taxType !== ''
    ? assertEnumValue(String(data.taxType).toUpperCase(), VALID_TAX_TYPES, 'Loại thuế NCC')
    : PROCUREMENT_TAX_TYPES.VAT;
  const expectedDocTypes = Array.isArray(data.expectedDocTypes)
    ? Array.from(new Set(data.expectedDocTypes.map((d) => String(d || '').trim().toUpperCase()).filter((d) => VALID_PROCUREMENT_DOC_TYPES.includes(d))))
    : [];
  const status = data.status !== undefined && data.status !== null && data.status !== ''
    ? assertEnumValue(data.status, VALID_PROCUREMENT_STATUSES, 'Trạng thái nhập mua')
    : PROCUREMENT_STATUSES.ORDERED;

  if (status === PROCUREMENT_STATUSES.RECEIVED) {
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
    deliveryDestinationType: destination.deliveryDestinationType,
    destinationLocationNodeId: destination.destinationLocationNodeId,
    hubLocationNote: destination.hubLocationNote,
    destinationContactName: destination.destinationContactName,
    destinationContactPhone: destination.destinationContactPhone,
    routeNote: optionalString(data.routeNote, 'Lộ trình từ NCC'),
    orderedAt,
    supplierPromisedAt,
    receivedAt,
    items,
    totalAmount,
    documents,
    taxType,
    expectedDocTypes,
    hasWarranty: Boolean(data.hasWarranty),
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
export function updateProcurementBatch(
  batch,
  patch,
  { users = [], partners = [], allocations = [], products = [], locations = [] } = {}
) {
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
    ? validateOptionalProcurementItems(updates.items, current.projectId, allocations, products)
    : (current.items || []);
  const totalAmount = updates.items !== undefined
    ? sumProcurementTotalAmount(items)
    : (current.totalAmount !== undefined ? Number(current.totalAmount) : sumProcurementTotalAmount(items));
  const destination = resolveDeliveryDestination(updates, current.projectId, locations, current);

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
  const taxType = updates.taxType !== undefined && updates.taxType !== null && updates.taxType !== ''
    ? assertEnumValue(String(updates.taxType).toUpperCase(), VALID_TAX_TYPES, 'Loại thuế NCC')
    : (current.taxType || PROCUREMENT_TAX_TYPES.VAT);
  const expectedDocTypes = updates.expectedDocTypes !== undefined
    ? (Array.isArray(updates.expectedDocTypes)
      ? Array.from(new Set(updates.expectedDocTypes.map((d) => String(d || '').trim().toUpperCase()).filter((d) => VALID_PROCUREMENT_DOC_TYPES.includes(d))))
      : [])
    : (current.expectedDocTypes || []);
  const status = updates.status !== undefined
    ? assertEnumValue(updates.status, VALID_PROCUREMENT_STATUSES, 'Trạng thái nhập mua')
    : current.status;

  if (status === PROCUREMENT_STATUSES.RECEIVED) {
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
    deliveryDestinationType: destination.deliveryDestinationType,
    destinationLocationNodeId: destination.destinationLocationNodeId,
    hubLocationNote: destination.hubLocationNote,
    destinationContactName: destination.destinationContactName,
    destinationContactPhone: destination.destinationContactPhone,
    routeNote: updates.routeNote !== undefined ? optionalString(updates.routeNote, 'Lộ trình từ NCC') : current.routeNote,
    orderedAt,
    supplierPromisedAt,
    receivedAt,
    items,
    totalAmount,
    taxType,
    expectedDocTypes,
    hasWarranty: updates.hasWarranty !== undefined ? Boolean(updates.hasWarranty) : Boolean(current.hasWarranty),
    status,
    note: updates.note !== undefined ? optionalString(updates.note, 'Ghi chú nhập mua') : current.note
  };
}

/**
 * Format automatic Step 1 order title strictly from product names.
 * Examples:
 * - 1 item: "Đơn đặt Tivi 65 inch"
 * - 2-3 items: "Đơn đặt Tivi 65 inch, Tivi 85 inch, Giá treo tivi"
 * - >3 items: "Đơn đặt Bàn cho trẻ, Ghế cho trẻ & 2 mặt hàng khác"
 * @param {Array<{productName?: string, name?: string}>} items
 * @returns {string}
 */
function extractUniqueProductNames(items) {
  if (!Array.isArray(items) || items.length === 0) {
    return [];
  }
  const names = [];
  const seen = new Set();
  for (const item of items) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const raw = typeof item.productName === 'string'
      ? item.productName
      : (typeof item.name === 'string' ? item.name : '');
    const cleaned = raw.trim();
    if (!cleaned || seen.has(cleaned)) {
      continue;
    }
    seen.add(cleaned);
    names.push(cleaned);
  }
  return names;
}

function summarizeProductNames(names) {
  if (names.length === 0) {
    return '';
  }
  if (names.length <= MAX_FULL_TITLE_ITEMS) {
    return names.join(', ');
  }
  return `${names[0]}, ${names[1]} & ${names.length - COMPACT_TITLE_LEAD_COUNT} mặt hàng khác`;
}

/**
 * Tạo tiêu đề Đơn nhập mua (Bước 1) theo Tên hàng hóa và ngày đặt (không chèn số lượng).
 * @param {Array<{productName?: string, name?: string}>} items
 * @param {string} [orderedAt]
 * @returns {string}
 */
export function formatProcurementOrderTitle(items = [], orderedAt = '') {
  const summary = summarizeProductNames(extractUniqueProductNames(items));
  if (!summary) {
    return '';
  }
  const dateLabel = formatDateDdMmYyyy(orderedAt);
  return dateLabel ? `Đơn nhập mua ${summary} - ${dateLabel}` : `Đơn nhập mua ${summary}`;
}

/**
 * Tạo tiêu đề Đợt Giao nhận (Bước 2) gắn ngữ cảnh Đợt + Hàng hóa + Ngày đặt B1 + Người mua B1.
 * @param {{items?: Array, waveNumber?: number, orderedAt?: string, buyerName?: string}} [options]
 * @returns {string}
 */
export function formatDeliveryOrderTitle(options = {}) {
  if (!options || typeof options !== 'object') {
    return '';
  }
  const summary = summarizeProductNames(extractUniqueProductNames(options.items));
  if (!summary) {
    return '';
  }
  const wave = Number.isInteger(options.waveNumber) && options.waveNumber > 0
    ? options.waveNumber
    : 1;
  const parts = [`Đợt ${wave}`, `Giao nhận ${summary}`];
  const dateLabel = formatDateDdMmYyyy(options.orderedAt);
  if (dateLabel) {
    parts.push(`Đặt mua ngày ${dateLabel}`);
  }
  const buyer = typeof options.buyerName === 'string' ? options.buyerName.trim() : '';
  if (buyer) {
    parts.push(`Mua bởi: ${buyer}`);
  }
  return parts.join(' - ');
}

/**
 * Tạo tiêu đề Phiếu thi công lắp đặt (Bước 3) theo Tên hàng hóa và Điểm lắp đặt.
 * @param {{items?: Array, locationName?: string}} [options]
 * @returns {string}
 */
export function formatConstructionTaskTitle(options = {}) {
  if (!options || typeof options !== 'object') {
    return '';
  }
  const summary = summarizeProductNames(extractUniqueProductNames(options.items));
  if (!summary) {
    return '';
  }
  const location = typeof options.locationName === 'string' ? options.locationName.trim() : '';
  return location ? `Lắp đặt ${summary} tại ${location}` : `Lắp đặt ${summary}`;
}

function countProcurementItemMeta(batchItems = [], batch = {}, allocMap = new Map(), productMap = new Map()) {
  const counts = {
    VAT: 0,
    TRUC_TIEP: 0,
    KHONG_CO: 0,
    HD_VAO: 0,
    CO_CQ: 0,
    GTCNXX: 0,
    WARRANTY: 0,
    INSTALL: 0,
    NON_INSTALL: 0
  };
  if (!Array.isArray(batchItems) || batchItems.length === 0) {
    return counts;
  }
  for (const it of batchItems) {
    if (!it || typeof it !== 'object') continue;
    const tax = it.taxType || batch?.taxType || 'VAT';
    if (tax === 'TRUC_TIEP') counts.TRUC_TIEP += 1;
    else if (tax === 'KHONG_CO') counts.KHONG_CO += 1;
    else counts.VAT += 1;

    const rawDocs = Array.isArray(it.expectedDocTypes)
      ? it.expectedDocTypes
      : (Array.isArray(batch?.expectedDocTypes) ? batch.expectedDocTypes : []);
    const docSet = new Set(rawDocs.map((d) => (d === 'CO' || d === 'CQ' ? 'CO_CQ' : d)));
    if (docSet.has('HD_VAO')) counts.HD_VAO += 1;
    if (docSet.has('CO_CQ')) counts.CO_CQ += 1;
    if (docSet.has('GTCNXX')) counts.GTCNXX += 1;

    const w = it.hasWarranty !== undefined ? Boolean(it.hasWarranty) : Boolean(batch?.hasWarranty);
    if (w) counts.WARRANTY += 1;

    const alloc = it.allocationId ? allocMap.get(it.allocationId) : null;
    const prod = productMap.get(it.productId || alloc?.productId);
    const needsInstall = it.requiresInstallation !== undefined
      ? it.requiresInstallation !== false
      : (prod ? prod.defaultRequiresInstallation !== false : batch?.requiresInstallation !== false);
    if (needsInstall) counts.INSTALL += 1;
    else counts.NON_INSTALL += 1;
  }
  return counts;
}

/**
 * Tổng hợp các badge tóm tắt Thuế, Hồ sơ chứng từ và Bảo hành của 1 đơn nhập mua (không lẫn trạng thái lắp đặt).
 * @param {Array} batchItems
 * @param {object} [batch]
 * @param {Map} [allocMap]
 * @param {Map} [productMap]
 * @returns {Array<{label: string, cls: string}>}
 */
export function summarizeProcurementItemsMeta(
  batchItems = [],
  batch = {},
  allocMap = new Map(),
  productMap = new Map()
) {
  const counts = countProcurementItemMeta(batchItems, batch, allocMap, productMap);
  const parts = [];
  if (counts.VAT > 0) parts.push({ label: `${counts.VAT} VAT`, cls: 'bg-slate-100 text-slate-700 border-slate-200' });
  if (counts.TRUC_TIEP > 0) parts.push({ label: `${counts.TRUC_TIEP} Thu trực tiếp`, cls: 'bg-amber-50 text-amber-800 border-amber-200' });
  if (counts.KHONG_CO > 0) parts.push({ label: `${counts.KHONG_CO} Không thuế`, cls: 'bg-slate-50 text-slate-500 border-slate-200' });
  if (counts.HD_VAO > 0) parts.push({ label: `${counts.HD_VAO} HĐ vào`, cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' });
  if (counts.CO_CQ > 0) parts.push({ label: `${counts.CO_CQ} CO-CQ`, cls: 'bg-purple-50 text-purple-700 border-purple-200' });
  if (counts.GTCNXX > 0) parts.push({ label: `${counts.GTCNXX} CN xuất xưởng`, cls: 'bg-teal-50 text-teal-700 border-teal-200' });
  if (counts.WARRANTY > 0) parts.push({ label: `${counts.WARRANTY} Có BH`, cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' });
  return parts;
}

/**
 * Tổng hợp các badge trạng thái Có LĐ / Không LĐ của đơn nhập mua (tách riêng khỏi cụm chứng từ).
 * @param {Array} batchItems
 * @param {object} [batch]
 * @param {Map} [allocMap]
 * @param {Map} [productMap]
 * @returns {Array<{label: string, cls: string}>}
 */
export function summarizeProcurementInstallMeta(
  batchItems = [],
  batch = {},
  allocMap = new Map(),
  productMap = new Map()
) {
  const counts = countProcurementItemMeta(batchItems, batch, allocMap, productMap);
  const parts = [];
  if (counts.INSTALL > 0) parts.push({ label: `${counts.INSTALL} Có LĐ`, cls: 'bg-blue-50 text-blue-700 border-blue-200' });
  if (counts.NON_INSTALL > 0) parts.push({ label: `${counts.NON_INSTALL} Không LĐ`, cls: 'bg-slate-100 text-slate-600 border-slate-200' });
  return parts;
}
