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
  validateDocumentAttachment
} from './bidding-common.js';
import { isLeafLocation } from './partners-locations.js';
import { FULFILLMENT_STATUSES } from './allocations.js';

export const DELIVERY_STATUSES = Object.freeze({
  SCHEDULED: 'scheduled',
  IN_DELIVERY: 'in_delivery',
  DELIVERED: 'delivered'
});

export const BATCH_GATE_STATUSES = Object.freeze({
  IN_PROCUREMENT: 'in_procurement',
  READY_FOR_DELIVERY: 'ready_for_delivery',
  COMPLETED_NO_INSTALL: 'completed_no_install',
  WAITING_INSTALLATION: 'waiting_installation',
  INSTALLING: 'installing',
  COMPLETED_INSTALLED: 'completed_installed',
  INSTALLATION_FAILED: 'installation_failed'
});

const VALID_DELIVERY_STATUSES = Object.values(DELIVERY_STATUSES);
const PERCENT_MIN = 0;
const PERCENT_MAX = 100;

function validateCostItems(costItems, label) {
  if (costItems === undefined || costItems === null) {
    return [];
  }
  if (!Array.isArray(costItems)) {
    throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, `${label} phải là mảng.`);
  }

  return costItems.map((entry, idx) => {
    const item = requireObject(entry, label);
    const name = requireNonEmptyString(item.name, `Tên khoản ${label}`);
    const amount = requireNumber(item.amount, `Số tiền ${label}`, 0, true);
    const id = item.id ? requireNonEmptyString(item.id, 'ID khoản chi phí') : `cost-${Date.now()}-${idx + 1}`;
    return {
      id,
      name,
      amount,
      note: optionalString(item.note, 'Ghi chú chi phí')
    };
  });
}

function computeTotalDeliveryCost(shippingCost, extraCosts) {
  const extraSum = extraCosts.reduce((sum, item) => sum + item.amount, 0);
  return shippingCost + extraSum;
}

function assertValidLeafLocation(locationNodeId, projectId, locations) {
  const targetId = requireNonEmptyString(locationNodeId, 'Điểm giao nhận');
  const projectNodes = locations.filter((node) => node && node.projectId === projectId && node.active !== false);
  const node = projectNodes.find((item) => item.id === targetId);
  if (!node) {
    throw new DomainError(
      ERROR_CODES.ENTITY_NOT_FOUND,
      404,
      `Điểm giao nhận "${targetId}" không tồn tại trong dự án.`
    );
  }
  if (!isLeafLocation(targetId, projectNodes)) {
    throw new DomainError(
      ERROR_CODES.ALLOCATION_NON_LEAF_NODE,
      400,
      `Chỉ được lập đợt giao nhận tại điểm nhận thực tế (nút lá), "${node.name}" đang có điểm con.`
    );
  }
  return node;
}

function validateOptionalDeliveryItems(items, projectId, allocations, incidentNote) {
  if (items === undefined || items === null) {
    return [];
  }
  if (!Array.isArray(items)) {
    throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, 'Danh sách mặt hàng giao nhận phải là mảng.');
  }
  if (items.length === 0) {
    return [];
  }

  return items.map((entry) => {
    const item = requireObject(entry, 'hàng hóa giao nhận');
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

    const totalDeliveredQty = requireNumber(item.totalDeliveredQty, 'Tổng số lượng giao', 0, false);
    const hasSplitFields = item.siteReceivedQty !== undefined || item.offsiteStoredQty !== undefined;
    const siteReceivedQty = hasSplitFields
      ? requireNumber(item.siteReceivedQty ?? 0, 'SL nhận tại điểm', 0, true)
      : totalDeliveredQty;
    const offsiteStoredQty = hasSplitFields
      ? requireNumber(item.offsiteStoredQty ?? 0, 'SL gửi kho tạm', 0, true)
      : 0;

    if (siteReceivedQty + offsiteStoredQty !== totalDeliveredQty) {
      throw new DomainError(
        ERROR_CODES.INVALID_SPLIT_QTY,
        400,
        `Số lượng nhận tại điểm (${siteReceivedQty}) + gửi kho tạm (${offsiteStoredQty}) phải bằng tổng giao (${totalDeliveredQty}).`
      );
    }

    const offsiteWarehouseNote = optionalString(item.offsiteWarehouseNote, 'Ghi chú kho tạm');
    if (offsiteStoredQty > 0 && !offsiteWarehouseNote && !incidentNote) {
      throw new DomainError(
        ERROR_CODES.INVALID_INPUT,
        400,
        'Khi có hàng gửi kho tạm (offsiteStoredQty > 0), bắt buộc ghi rõ kho tạm hoặc ghi chú phát sinh.'
      );
    }

    return {
      allocationId,
      totalDeliveredQty,
      siteReceivedQty,
      offsiteStoredQty,
      offsiteWarehouseNote
    };
  });
}

function validateSplitPercentages(siteRaw, offsiteRaw, offsiteWarehouseNote, incidentNote, legacyItems = []) {
  const hasExplicitPercent = siteRaw !== undefined || offsiteRaw !== undefined;
  let siteReceivedPercent = PERCENT_MAX;
  let offsiteStoredPercent = PERCENT_MIN;

  if (hasExplicitPercent) {
    if (siteRaw !== undefined && offsiteRaw !== undefined) {
      siteReceivedPercent = requireNumber(siteRaw, 'Tỷ lệ % nhận tại điểm', PERCENT_MIN, true);
      offsiteStoredPercent = requireNumber(offsiteRaw, 'Tỷ lệ % gửi kho tạm', PERCENT_MIN, true);
    } else if (siteRaw !== undefined) {
      siteReceivedPercent = requireNumber(siteRaw, 'Tỷ lệ % nhận tại điểm', PERCENT_MIN, true);
      offsiteStoredPercent = PERCENT_MAX - siteReceivedPercent;
    } else {
      offsiteStoredPercent = requireNumber(offsiteRaw, 'Tỷ lệ % gửi kho tạm', PERCENT_MIN, true);
      siteReceivedPercent = PERCENT_MAX - offsiteStoredPercent;
    }
  } else if (legacyItems.length > 0) {
    const totalQty = legacyItems.reduce((sum, item) => sum + (item.totalDeliveredQty || 0), 0);
    const offsiteQty = legacyItems.reduce((sum, item) => sum + (item.offsiteStoredQty || 0), 0);
    if (totalQty > 0 && offsiteQty > 0) {
      offsiteStoredPercent = Math.round((offsiteQty / totalQty) * PERCENT_MAX);
      siteReceivedPercent = PERCENT_MAX - offsiteStoredPercent;
    }
  }

  if (
    siteReceivedPercent < PERCENT_MIN ||
    siteReceivedPercent > PERCENT_MAX ||
    offsiteStoredPercent < PERCENT_MIN ||
    offsiteStoredPercent > PERCENT_MAX ||
    siteReceivedPercent + offsiteStoredPercent !== PERCENT_MAX
  ) {
    throw new DomainError(
      ERROR_CODES.INVALID_SPLIT_QTY,
      400,
      `Tỷ lệ nhận tại điểm (${siteReceivedPercent}%) + gửi kho tạm (${offsiteStoredPercent}%) phải nằm trong 0..100 và có tổng đúng bằng 100%.`
    );
  }

  if (offsiteStoredPercent > 0 && !offsiteWarehouseNote && !incidentNote) {
    throw new DomainError(
      ERROR_CODES.INVALID_INPUT,
      400,
      'Khi có hàng gửi kho tạm (> 0%), bắt buộc ghi rõ kho tạm hoặc ghi chú phát sinh.'
    );
  }

  return { siteReceivedPercent, offsiteStoredPercent };
}

function assertReceiptFilesPresent(handoverReceiptFiles) {
  if (!Array.isArray(handoverReceiptFiles) || handoverReceiptFiles.length === 0) {
    throw new DomainError(
      ERROR_CODES.MISSING_REQUIRED_FILE,
      400,
      'Bắt buộc đính kèm ít nhất 1 file Biên bản giao nhận trước khi chốt Đã giao nhận.'
    );
  }
}

/**
 * Create a Step 2 Delivery Batch (Batch-First: linked procurement batch or batchName + % offsite storage split).
 * @param {unknown} input
 * @param {{ users?: Array<Record<string, any>>, locations?: Array<Record<string, any>>, allocations?: Array<Record<string, any>>, procurements?: Array<Record<string, any>>, existingDeliveries?: Array<Record<string, any>> }} context
 * @returns {Record<string, any>}
 */
export function createDeliveryBatch(
  input,
  { users = [], locations = [], allocations = [], procurements = [], existingDeliveries = [] } = {}
) {
  const data = requireObject(input, 'đợt giao nhận');
  const projectId = requireNonEmptyString(data.projectId, 'Mã dự án');
  const code = requireNonEmptyString(data.code, 'Mã đợt giao nhận').toUpperCase();

  const duplicate = existingDeliveries.some(
    (item) => item && item.projectId === projectId && item.code.trim().toUpperCase() === code
  );
  if (duplicate) {
    throw new DomainError(ERROR_CODES.DUPLICATE_CODE, 409, `Mã đợt giao nhận "${code}" đã tồn tại.`);
  }

  const assignee = assertActiveUser(data.assigneeId, users, 'Người phụ trách giao nhận');
  const locationNode = assertValidLeafLocation(data.locationNodeId, projectId, locations);
  const primaryContact = Array.isArray(locationNode.contacts) && locationNode.contacts.length > 0
    ? locationNode.contacts[0]
    : null;

  const procurementBatchId = data.procurementBatchId
    ? requireNonEmptyString(data.procurementBatchId, 'Mã đợt nhập mua')
    : null;
  const linkedProcurement = procurementBatchId
    ? procurements.find((batch) => batch && batch.id === procurementBatchId && batch.projectId === projectId)
    : null;

  const incidentNote = optionalString(data.incidentNote, 'Ghi chú phát sinh tại điểm nhận');
  const items = validateOptionalDeliveryItems(data.items, projectId, allocations, incidentNote);

  const explicitBatchName = optionalString(data.batchName, 'Tên lô hàng giao nhận');
  const batchName = explicitBatchName ||
    (linkedProcurement ? linkedProcurement.batchName : '') ||
    (items.length > 0 ? `Lô giao nhận ${code}` : '');
  if (!batchName) {
    throw new DomainError(
      ERROR_CODES.INVALID_INPUT,
      400,
      'Tên lô hàng giao nhận (batchName) không được để trống.'
    );
  }

  const requiresInstallation = data.requiresInstallation !== undefined
    ? Boolean(data.requiresInstallation)
    : (linkedProcurement && linkedProcurement.requiresInstallation !== undefined
      ? Boolean(linkedProcurement.requiresInstallation)
      : true);

  const offsiteWarehouseNote = optionalString(data.offsiteWarehouseNote, 'Ghi chú kho tạm');
  const { siteReceivedPercent, offsiteStoredPercent } = validateSplitPercentages(
    data.siteReceivedPercent,
    data.offsiteStoredPercent,
    offsiteWarehouseNote,
    incidentNote,
    items
  );

  const shippingCost = data.shippingCost !== undefined
    ? requireNumber(data.shippingCost, 'Chi phí vận chuyển', 0, true)
    : 0;
  const forwardShippingCost = data.forwardShippingCost !== undefined
    ? requireNumber(data.forwardShippingCost, 'Chi phí vận chuyển Bước 2.1', 0, true)
    : 0;
  const extraCosts = validateCostItems(data.extraCosts, 'chi phí phát sinh giao nhận');
  const totalDeliveryCost = computeTotalDeliveryCost(shippingCost + forwardShippingCost, extraCosts);

  const handoverReceiptFiles = Array.isArray(data.handoverReceiptFiles) ? [...data.handoverReceiptFiles] : [];
  const status = data.status !== undefined && data.status !== null && data.status !== ''
    ? assertEnumValue(data.status, VALID_DELIVERY_STATUSES, 'Trạng thái giao nhận')
    : DELIVERY_STATUSES.SCHEDULED;

  const id = data.id
    ? requireNonEmptyString(data.id, 'ID đợt giao nhận')
    : `del-${Date.now()}-${existingDeliveries.length + 1}`;

  return {
    id,
    projectId,
    code,
    procurementBatchId,
    batchName,
    requiresInstallation,
    siteReceivedPercent,
    offsiteStoredPercent,
    offsiteWarehouseNote,
    assigneeId: assignee.id,
    locationNodeId: locationNode.id,
    senderContactName: optionalString(data.senderContactName, 'Người giao hàng'),
    senderContactPhone: optionalString(data.senderContactPhone, 'SĐT người giao hàng'),
    receiverContactName: optionalString(data.receiverContactName, 'Đầu mối nhận hàng') || (primaryContact ? primaryContact.contactName : ''),
    receiverContactPhone: optionalString(data.receiverContactPhone, 'SĐT đầu mối nhận hàng') || (primaryContact ? primaryContact.phone : ''),
    forwardCarrierId: data.forwardCarrierId || null,
    forwardCarrierName: optionalString(data.forwardCarrierName, 'Đơn vị vận chuyển Bước 2.1'),
    forwardCarrierPhone: optionalString(data.forwardCarrierPhone, 'SĐT vận chuyển Bước 2.1'),
    forwardAssigneeId: data.forwardAssigneeId || null,
    forwardLocationNodeId: data.forwardLocationNodeId || null,
    forwardShippingCost,
    forwardPlannedAt: optionalIsoTimestamp(data.forwardPlannedAt, 'Ngày chuyển tiếp Bước 2.1'),
    forwardStatus: data.forwardStatus || 'pending',
    forwardNote: optionalString(data.forwardNote, 'Ghi chú Bước 2.1'),
    plannedDeliveryAt: optionalIsoTimestamp(data.plannedDeliveryAt, 'Ngày dự kiến giao'),
    deliveredAt: optionalIsoTimestamp(data.deliveredAt, 'Ngày giao thực tế'),
    deliveryTermsNote: optionalString(data.deliveryTermsNote, 'Lưu ý giao nhận'),
    incidentNote,
    items,
    shippingCost,
    extraCosts,
    totalDeliveryCost,
    handoverReceiptFiles,
    status
  };
}

/**
 * Attach a signed Handover Receipt file (Biên bản giao nhận) to a Step 2 Delivery Batch.
 * @param {Record<string, any>} delivery
 * @param {unknown} fileInput
 * @param {{ users?: Array<Record<string, any>>, now?: string }} context
 * @returns {Record<string, any>}
 */
export function addDeliveryReceiptFile(delivery, fileInput, { users = [], now = new Date().toISOString() } = {}) {
  const current = requireObject(delivery, 'đợt giao nhận');
  const existingFiles = Array.isArray(current.handoverReceiptFiles) ? current.handoverReceiptFiles : [];
  const attachment = validateDocumentAttachment(fileInput, {
    step: 'FULFILLMENT',
    existingFiles,
    users,
    now
  });

  return {
    ...current,
    handoverReceiptFiles: [...existingFiles, attachment]
  };
}

/**
 * Update a Step 2 Delivery Batch, recompute totalDeliveryCost, and enforce handover receipt file on delivered.
 * @param {Record<string, any>} delivery
 * @param {unknown} patch
 * @param {{ users?: Array<Record<string, any>>, locations?: Array<Record<string, any>>, allocations?: Array<Record<string, any>> }} context
 * @returns {Record<string, any>}
 */
export function updateDeliveryBatch(delivery, patch, { users = [], locations = [], allocations = [] } = {}) {
  const current = requireObject(delivery, 'đợt giao nhận');
  const updates = requireObject(patch, 'cập nhật đợt giao nhận');

  const assigneeId = updates.assigneeId !== undefined
    ? assertActiveUser(updates.assigneeId, users, 'Người phụ trách giao nhận').id
    : current.assigneeId;

  const locationNodeId = updates.locationNodeId !== undefined
    ? assertValidLeafLocation(updates.locationNodeId, current.projectId, locations).id
    : current.locationNodeId;

  const incidentNote = updates.incidentNote !== undefined
    ? optionalString(updates.incidentNote, 'Ghi chú phát sinh tại điểm nhận')
    : current.incidentNote;

  const items = updates.items !== undefined
    ? validateOptionalDeliveryItems(updates.items, current.projectId, allocations, incidentNote)
    : (current.items || []);

  const batchName = updates.batchName !== undefined
    ? requireNonEmptyString(updates.batchName, 'Tên lô hàng giao nhận')
    : (current.batchName || `Lô giao nhận ${current.code}`);

  const requiresInstallation = updates.requiresInstallation !== undefined
    ? Boolean(updates.requiresInstallation)
    : (current.requiresInstallation !== undefined ? Boolean(current.requiresInstallation) : true);

  const offsiteWarehouseNote = updates.offsiteWarehouseNote !== undefined
    ? optionalString(updates.offsiteWarehouseNote, 'Ghi chú kho tạm')
    : (current.offsiteWarehouseNote || '');

  const splitChanged = updates.siteReceivedPercent !== undefined || updates.offsiteStoredPercent !== undefined;
  const { siteReceivedPercent, offsiteStoredPercent } = splitChanged
    ? validateSplitPercentages(
        updates.siteReceivedPercent,
        updates.offsiteStoredPercent,
        offsiteWarehouseNote,
        incidentNote,
        items
      )
    : {
        siteReceivedPercent: current.siteReceivedPercent ?? PERCENT_MAX,
        offsiteStoredPercent: current.offsiteStoredPercent ?? PERCENT_MIN
      };

  const shippingCost = updates.shippingCost !== undefined
    ? requireNumber(updates.shippingCost, 'Chi phí vận chuyển', 0, true)
    : current.shippingCost;
  const forwardShippingCost = updates.forwardShippingCost !== undefined
    ? requireNumber(updates.forwardShippingCost, 'Chi phí vận chuyển Bước 2.1', 0, true)
    : (Number(current.forwardShippingCost) || 0);
  const extraCosts = updates.extraCosts !== undefined
    ? validateCostItems(updates.extraCosts, 'chi phí phát sinh giao nhận')
    : (current.extraCosts || []);
  const totalDeliveryCost = computeTotalDeliveryCost(shippingCost + forwardShippingCost, extraCosts);

  const status = updates.status !== undefined
    ? assertEnumValue(updates.status, VALID_DELIVERY_STATUSES, 'Trạng thái giao nhận')
    : current.status;

  return {
    ...current,
    batchName,
    requiresInstallation,
    siteReceivedPercent,
    offsiteStoredPercent,
    offsiteWarehouseNote,
    assigneeId,
    locationNodeId,
    senderContactName: updates.senderContactName !== undefined
      ? optionalString(updates.senderContactName, 'Người giao hàng')
      : (current.senderContactName || ''),
    senderContactPhone: updates.senderContactPhone !== undefined
      ? optionalString(updates.senderContactPhone, 'SĐT người giao hàng')
      : (current.senderContactPhone || ''),
    receiverContactName: updates.receiverContactName !== undefined
      ? optionalString(updates.receiverContactName, 'Đầu mối nhận hàng')
      : current.receiverContactName,
    receiverContactPhone: updates.receiverContactPhone !== undefined
      ? optionalString(updates.receiverContactPhone, 'SĐT đầu mối nhận hàng')
      : current.receiverContactPhone,
    forwardCarrierId: updates.forwardCarrierId !== undefined ? (updates.forwardCarrierId || null) : (current.forwardCarrierId || null),
    forwardCarrierName: updates.forwardCarrierName !== undefined
      ? optionalString(updates.forwardCarrierName, 'Đơn vị vận chuyển Bước 2.1')
      : (current.forwardCarrierName || ''),
    forwardCarrierPhone: updates.forwardCarrierPhone !== undefined
      ? optionalString(updates.forwardCarrierPhone, 'SĐT vận chuyển Bước 2.1')
      : (current.forwardCarrierPhone || ''),
    forwardAssigneeId: updates.forwardAssigneeId !== undefined ? (updates.forwardAssigneeId || null) : (current.forwardAssigneeId || null),
    forwardLocationNodeId: updates.forwardLocationNodeId !== undefined ? (updates.forwardLocationNodeId || null) : (current.forwardLocationNodeId || null),
    forwardShippingCost,
    forwardPlannedAt: updates.forwardPlannedAt !== undefined
      ? optionalIsoTimestamp(updates.forwardPlannedAt, 'Ngày chuyển tiếp Bước 2.1')
      : (current.forwardPlannedAt || null),
    forwardStatus: updates.forwardStatus !== undefined ? (updates.forwardStatus || 'pending') : (current.forwardStatus || 'pending'),
    forwardNote: updates.forwardNote !== undefined
      ? optionalString(updates.forwardNote, 'Ghi chú Bước 2.1')
      : (current.forwardNote || ''),
    plannedDeliveryAt: updates.plannedDeliveryAt !== undefined
      ? optionalIsoTimestamp(updates.plannedDeliveryAt, 'Ngày dự kiến giao')
      : current.plannedDeliveryAt,
    deliveredAt: updates.deliveredAt !== undefined
      ? optionalIsoTimestamp(updates.deliveredAt, 'Ngày giao thực tế')
      : current.deliveredAt,
    deliveryTermsNote: updates.deliveryTermsNote !== undefined
      ? optionalString(updates.deliveryTermsNote, 'Lưu ý giao nhận')
      : current.deliveryTermsNote,
    incidentNote,
    items,
    shippingCost,
    extraCosts,
    totalDeliveryCost,
    status
  };
}

function resolveBatchGateStatus({ procurementStatus, deliveryStatus, requiresInstallation, relatedConstructions }) {
  if (deliveryStatus !== DELIVERY_STATUSES.DELIVERED) {
    return procurementStatus === 'received' || procurementStatus === 'standalone'
      ? BATCH_GATE_STATUSES.READY_FOR_DELIVERY
      : BATCH_GATE_STATUSES.IN_PROCUREMENT;
  }

  if (!requiresInstallation) {
    return BATCH_GATE_STATUSES.COMPLETED_NO_INSTALL;
  }

  if (relatedConstructions.some((task) => task.constructionStatus === 'khong_lam_duoc')) {
    return BATCH_GATE_STATUSES.INSTALLATION_FAILED;
  }

  if (
    relatedConstructions.length > 0 &&
    relatedConstructions.every((task) => task.constructionStatus === 'da_xong' && Boolean(task.handoverConfirmed))
  ) {
    return BATCH_GATE_STATUSES.COMPLETED_INSTALLED;
  }

  if (relatedConstructions.length > 0) {
    return BATCH_GATE_STATUSES.INSTALLING;
  }

  return BATCH_GATE_STATUSES.WAITING_INSTALLATION;
}

/**
 * Step 3 Batch-First Classification Gate: group logical project batches into Không LĐ vs Có LĐ
 * and derive automatic routing status across Step 1 -> Step 2 -> Step 4 -> Step 5.
 * @param {Array<Record<string, any>>} procurements
 * @param {Array<Record<string, any>>} deliveries
 * @param {Array<Record<string, any>>} constructions
 */
export function evaluateBatchClassificationGate(procurements = [], deliveries = [], constructions = []) {
  const safeProcs = Array.isArray(procurements) ? procurements.filter(Boolean) : [];
  const safeDels = Array.isArray(deliveries) ? deliveries.filter(Boolean) : [];
  const safeCons = Array.isArray(constructions) ? constructions.filter(Boolean) : [];

  const batches = [];
  const usedDeliveryIds = new Set();

  for (const proc of safeProcs) {
    const linkedDeliveries = safeDels.filter((d) => d.procurementBatchId === proc.id);
    linkedDeliveries.forEach((d) => usedDeliveryIds.add(d.id));

    const deliveredOne = linkedDeliveries.find((d) => d.status === DELIVERY_STATUSES.DELIVERED) || linkedDeliveries[0] || null;
    const deliveryStatus = linkedDeliveries.some((d) => d.status === DELIVERY_STATUSES.DELIVERED)
      ? DELIVERY_STATUSES.DELIVERED
      : (deliveredOne ? deliveredOne.status : 'not_delivered');

    const requiresInstallation = proc.requiresInstallation !== undefined
      ? Boolean(proc.requiresInstallation)
      : (deliveredOne && deliveredOne.requiresInstallation !== undefined ? Boolean(deliveredOne.requiresInstallation) : true);

    const linkedDelIds = new Set(linkedDeliveries.map((d) => d.id));
    const relatedConstructions = safeCons.filter(
      (task) =>
        task.procurementBatchId === proc.id ||
        (task.deliveryBatchId && linkedDelIds.has(task.deliveryBatchId))
    );

    const hasOffsite = linkedDeliveries.some(
      (d) => (Number(d.offsiteStoredPercent) || 0) > 0 || (d.items || []).some((it) => (Number(it.offsiteStoredQty) || 0) > 0)
    );

    const gateStatus = resolveBatchGateStatus({
      procurementStatus: proc.status,
      deliveryStatus,
      requiresInstallation,
      relatedConstructions
    });

    batches.push({
      id: proc.id,
      sourceType: 'PROCUREMENT',
      procurementBatchId: proc.id,
      deliveryBatchId: deliveredOne ? deliveredOne.id : null,
      code: proc.code,
      batchName: proc.batchName || `Lô nhập mua ${proc.code}`,
      originScope: proc.originScope || 'DOMESTIC_VN',
      quantitySummary: proc.quantitySummary || '',
      requiresInstallation,
      procurementStatus: proc.status,
      deliveryStatus,
      hasOffsiteStorage: hasOffsite,
      offsiteStoredPercent: deliveredOne ? (Number(deliveredOne.offsiteStoredPercent) || 0) : 0,
      offsiteWarehouseNote: deliveredOne ? (deliveredOne.offsiteWarehouseNote || deliveredOne.incidentNote || '') : '',
      constructionCount: relatedConstructions.length,
      gateStatus
    });
  }

  for (const del of safeDels) {
    if (usedDeliveryIds.has(del.id)) {
      continue;
    }
    const requiresInstallation = del.requiresInstallation !== undefined ? Boolean(del.requiresInstallation) : true;
    const relatedConstructions = safeCons.filter((task) => task.deliveryBatchId === del.id);
    const hasOffsite = (Number(del.offsiteStoredPercent) || 0) > 0 ||
      (del.items || []).some((it) => (Number(it.offsiteStoredQty) || 0) > 0);

    const gateStatus = resolveBatchGateStatus({
      procurementStatus: 'standalone',
      deliveryStatus: del.status,
      requiresInstallation,
      relatedConstructions
    });

    batches.push({
      id: del.id,
      sourceType: 'DELIVERY',
      procurementBatchId: null,
      deliveryBatchId: del.id,
      code: del.code,
      batchName: del.batchName || `Lô giao nhận ${del.code}`,
      originScope: 'DOMESTIC_VN',
      quantitySummary: '',
      requiresInstallation,
      procurementStatus: 'standalone',
      deliveryStatus: del.status,
      hasOffsiteStorage: hasOffsite,
      offsiteStoredPercent: Number(del.offsiteStoredPercent) || 0,
      offsiteWarehouseNote: del.offsiteWarehouseNote || del.incidentNote || '',
      constructionCount: relatedConstructions.length,
      gateStatus
    });
  }

  const nonInstallBatches = batches.filter((b) => !b.requiresInstallation);
  const installBatches = batches.filter((b) => b.requiresInstallation);

  return {
    batches,
    nonInstallBatches,
    installBatches,
    summary: {
      totalBatches: batches.length,
      deliveredBatches: batches.filter((b) => b.deliveryStatus === DELIVERY_STATUSES.DELIVERED).length,
      offsiteStoredBatches: batches.filter((b) => b.hasOffsiteStorage).length,
      nonInstallTotalBatches: nonInstallBatches.length,
      nonInstallDoneBatches: nonInstallBatches.filter((b) => b.gateStatus === BATCH_GATE_STATUSES.COMPLETED_NO_INSTALL).length,
      installTotalBatches: installBatches.length,
      installWaitingBatches: installBatches.filter((b) => b.gateStatus === BATCH_GATE_STATUSES.WAITING_INSTALLATION).length,
      installInProgressBatches: installBatches.filter((b) => b.gateStatus === BATCH_GATE_STATUSES.INSTALLING).length,
      installDoneBatches: installBatches.filter((b) => b.gateStatus === BATCH_GATE_STATUSES.COMPLETED_INSTALLED).length,
      installFailedBatches: installBatches.filter((b) => b.gateStatus === BATCH_GATE_STATUSES.INSTALLATION_FAILED).length
    }
  };
}

function resolveAllocationFulfillmentStatus(allocation, deliveredQty, relatedConstructions) {
  if (allocation.fulfillmentStatus === FULFILLMENT_STATUSES.ACCEPTED) {
    return { fulfillmentStatus: FULFILLMENT_STATUSES.ACCEPTED, installedQty: allocation.installedQty || 0 };
  }

  if (deliveredQty <= 0) {
    return {
      fulfillmentStatus: allocation.fulfillmentStatus || FULFILLMENT_STATUSES.PENDING_PURCHASE,
      installedQty: allocation.installedQty || 0
    };
  }

  if (!allocation.requiresInstallation) {
    const status = deliveredQty >= allocation.totalQty
      ? FULFILLMENT_STATUSES.COMPLETED
      : FULFILLMENT_STATUSES.DELIVERED;
    return { fulfillmentStatus: status, installedQty: 0 };
  }

  const installedQty = relatedConstructions
    .filter((task) => task.constructionStatus === 'da_xong' && task.handoverConfirmed)
    .reduce((sum, task) => sum + task.qty, 0);

  if (relatedConstructions.some((task) => task.constructionStatus === 'khong_lam_duoc')) {
    return { fulfillmentStatus: FULFILLMENT_STATUSES.INSTALLATION_FAILED, installedQty: Math.min(installedQty, deliveredQty) };
  }
  if (installedQty >= allocation.totalQty) {
    return { fulfillmentStatus: FULFILLMENT_STATUSES.COMPLETED, installedQty: allocation.totalQty };
  }
  if (relatedConstructions.some((task) => task.constructionStatus === 'dang_nhan_lam') || installedQty > 0) {
    return { fulfillmentStatus: FULFILLMENT_STATUSES.INSTALLING, installedQty: Math.min(installedQty, deliveredQty) };
  }
  return { fulfillmentStatus: FULFILLMENT_STATUSES.WAITING_INSTALLATION, installedQty: 0 };
}

/**
 * Legacy Step 3 helper: synchronize delivered quantities on allocations when allocations are present.
 * @param {Array<Record<string, any>>} allocations
 * @param {Array<Record<string, any>>} deliveries
 * @param {Array<Record<string, any>>} constructions
 * @returns {Array<Record<string, any>>}
 */
export function applyDeliveryAndClassifyAllocations(allocations = [], deliveries = [], constructions = []) {
  if (!Array.isArray(allocations) || !Array.isArray(deliveries)) {
    throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, 'Dữ liệu phân bổ hoặc đợt giao nhận không hợp lệ.');
  }

  const deliveredByAlloc = new Map();
  for (const delivery of deliveries) {
    if (!delivery || delivery.status !== DELIVERY_STATUSES.DELIVERED) {
      continue;
    }
    for (const item of delivery.items || []) {
      const prev = deliveredByAlloc.get(item.allocationId) || 0;
      deliveredByAlloc.set(item.allocationId, prev + (item.totalDeliveredQty || 0));
    }
  }

  const constructionsByAlloc = new Map();
  for (const task of constructions || []) {
    if (!task) {
      continue;
    }
    for (const item of task.items || []) {
      const list = constructionsByAlloc.get(item.allocationId) || [];
      list.push({
        constructionStatus: task.constructionStatus,
        handoverConfirmed: Boolean(task.handoverConfirmed),
        qty: item.qty || 0
      });
      constructionsByAlloc.set(item.allocationId, list);
    }
  }

  return allocations.map((allocation) => {
    const deliveredQty = deliveredByAlloc.get(allocation.id) || 0;
    const receivedQty = deliveredQty > 0 ? Math.min(allocation.totalQty, deliveredQty) : (allocation.receivedQty || 0);
    const relatedConstructions = constructionsByAlloc.get(allocation.id) || [];
    const { fulfillmentStatus, installedQty } = resolveAllocationFulfillmentStatus(
      allocation,
      receivedQty,
      relatedConstructions
    );

    return {
      ...allocation,
      receivedQty,
      installedQty,
      fulfillmentStatus
    };
  });
}

export const TEMP_TRANSFER_STATUSES = Object.freeze({
  NONE: 'NONE',
  IN_TEMP_WAREHOUSE: 'IN_TEMP_WAREHOUSE',
  TRANSFERRED_TO_SITE: 'TRANSFERRED_TO_SITE'
});

const VALID_TEMP_TRANSFER_STATUSES = Object.values(TEMP_TRANSFER_STATUSES);

export function normalizeItemSplitsFromItems(items = [], existingSplits = []) {
  if (!Array.isArray(items)) return [];
  const existingMap = new Map(
    (Array.isArray(existingSplits) ? existingSplits : [])
      .filter((s) => s && (s.productId || s.productName))
      .map((s) => [s.productId || s.productName, s])
  );

  return items
    .filter((item) => item && (item.productId || item.productName))
    .map((item) => {
      const key = item.productId || item.productName;
      const orderedQty = Math.max(0, Number(item.orderedQty ?? item.qty ?? 0) || 0);
      const prev = existingMap.get(key);
      if (prev) {
        const receivedQty = Math.min(orderedQty, Math.max(0, Number(prev.receivedQty ?? orderedQty) || 0));
        const tempWarehouseQty = Math.max(0, orderedQty - receivedQty);
        const tempTransferStatus =
          tempWarehouseQty === 0
            ? TEMP_TRANSFER_STATUSES.NONE
            : (VALID_TEMP_TRANSFER_STATUSES.includes(prev.tempTransferStatus) && prev.tempTransferStatus !== TEMP_TRANSFER_STATUSES.NONE
              ? prev.tempTransferStatus
              : TEMP_TRANSFER_STATUSES.IN_TEMP_WAREHOUSE);
        return {
          productId: item.productId || prev.productId || '',
          productName: item.productName || prev.productName || '',
          orderedQty,
          receivedQty,
          tempWarehouseQty,
          tempWarehouseNote: tempWarehouseQty > 0 ? String(prev.tempWarehouseNote || '').trim() : '',
          tempTransferStatus
        };
      }
      return {
        productId: item.productId || '',
        productName: item.productName || '',
        orderedQty,
        receivedQty: orderedQty,
        tempWarehouseQty: 0,
        tempWarehouseNote: '',
        tempTransferStatus: TEMP_TRANSFER_STATUSES.NONE
      };
    });
}

export function validateItemSplits(splits = []) {
  if (!Array.isArray(splits)) {
    throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, 'Danh sách số lượng giao nhận theo sản phẩm phải là mảng.');
  }
  return splits.map((entry, idx) => {
    const row = requireObject(entry, `dòng sản phẩm #${idx + 1}`);
    const orderedQty = requireNumber(row.orderedQty, 'Số lượng đặt mua', 0, true);
    const receivedQty = requireNumber(row.receivedQty, 'Số lượng nhận tại điểm', 0, true);
    const tempWarehouseQty = requireNumber(row.tempWarehouseQty, 'Số lượng gửi kho tạm', 0, true);
    if (receivedQty + tempWarehouseQty !== orderedQty) {
      throw new DomainError(
        ERROR_CODES.INVALID_INPUT,
        400,
        `Tổng SL nhận tại điểm và gửi kho tạm của "${row.productName || row.productId || `#${idx + 1}`}" phải bằng SL đặt (${orderedQty}).`
      );
    }
    const tempTransferStatus =
      tempWarehouseQty === 0
        ? TEMP_TRANSFER_STATUSES.NONE
        : (VALID_TEMP_TRANSFER_STATUSES.includes(row.tempTransferStatus) && row.tempTransferStatus !== TEMP_TRANSFER_STATUSES.NONE
          ? row.tempTransferStatus
          : TEMP_TRANSFER_STATUSES.IN_TEMP_WAREHOUSE);

    return {
      productId: row.productId || '',
      productName: row.productName || '',
      orderedQty,
      receivedQty,
      tempWarehouseQty,
      tempWarehouseNote: tempWarehouseQty > 0 ? String(row.tempWarehouseNote || '').trim() : '',
      tempTransferStatus
    };
  });
}

export function summarizeItemSplits(splits = []) {
  if (!Array.isArray(splits) || splits.length === 0) {
    return { totalOrderedQty: 0, totalReceivedAtSiteQty: 0, inTempWarehouseQty: 0, transferredQty: 0, allAtSite: true };
  }
  let totalOrderedQty = 0;
  let totalReceivedAtSiteQty = 0;
  let inTempWarehouseQty = 0;
  let transferredQty = 0;

  for (const row of splits) {
    if (!row) continue;
    const ordered = Number(row.orderedQty || 0);
    const received = Number(row.receivedQty || 0);
    const temp = Number(row.tempWarehouseQty || 0);
    totalOrderedQty += ordered;
    if (temp > 0 && row.tempTransferStatus === TEMP_TRANSFER_STATUSES.TRANSFERRED_TO_SITE) {
      totalReceivedAtSiteQty += received + temp;
      transferredQty += temp;
    } else {
      totalReceivedAtSiteQty += received;
      inTempWarehouseQty += temp;
    }
  }

  return {
    totalOrderedQty,
    totalReceivedAtSiteQty,
    inTempWarehouseQty,
    transferredQty,
    allAtSite: inTempWarehouseQty === 0
  };
}
