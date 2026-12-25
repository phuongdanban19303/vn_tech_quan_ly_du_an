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
  optionalIsoTimestamp,
  validateDocumentAttachment
} from './bidding-common.js';
import { PARTNER_TYPES, assertValidPartnerReference, isLeafLocation } from './partners-locations.js';

export const CONSTRUCTION_STATUSES = Object.freeze({
  DANG_NHAN_LAM: 'dang_nhan_lam',
  DA_XONG: 'da_xong',
  KHONG_LAM_DUOC: 'khong_lam_duoc'
});

const VALID_CONSTRUCTION_STATUSES = Object.values(CONSTRUCTION_STATUSES);

function validateConstructionStatus(status) {
  const normalized = requireNonEmptyString(status, 'Trạng thái thi công');
  if (!VALID_CONSTRUCTION_STATUSES.includes(normalized)) {
    throw new DomainError(
      ERROR_CODES.INVALID_CONSTRUCTION_STATUS,
      400,
      `Trạng thái thi công "${normalized}" không hợp lệ (chỉ chấp nhận dang_nhan_lam, da_xong, khong_lam_duoc).`
    );
  }
  return normalized;
}

function validateAllowanceExtraCosts(items) {
  if (items === undefined || items === null) {
    return [];
  }
  if (!Array.isArray(items)) {
    throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, 'Danh sách phụ cấp / phát sinh thi công phải là mảng.');
  }

  return items.map((entry, idx) => {
    const item = requireObject(entry, 'khoản phụ cấp thi công');
    const name = requireNonEmptyString(item.name, 'Tên khoản phụ cấp/phát sinh');
    const amount = requireNumber(item.amount, 'Số tiền phụ cấp/phát sinh', 0, true);
    const id = item.id ? requireNonEmptyString(item.id, 'ID khoản phụ cấp') : `allow-${Date.now()}-${idx + 1}`;
    return {
      id,
      name,
      amount,
      note: optionalString(item.note, 'Ghi chú phụ cấp')
    };
  });
}

function validateExternalWorkers(usesExternalWorkers, workers) {
  if (!usesExternalWorkers) {
    return [];
  }
  if (!Array.isArray(workers) || workers.length === 0) {
    throw new DomainError(
      ERROR_CODES.INVALID_INPUT,
      400,
      'Khi sử dụng Nhân công thuê ngoài (NCTM), bắt buộc nhập ít nhất 1 thợ với đầy đủ Họ tên và SĐT.'
    );
  }

  return workers.map((entry) => {
    const worker = requireObject(entry, 'nhân công thuê ngoài');
    return {
      fullName: requireNonEmptyString(worker.fullName, 'Họ tên thợ NCTM'),
      phone: requireNonEmptyString(worker.phone, 'SĐT thợ NCTM')
    };
  });
}

function assertValidConstructionLocation(locationNodeId, projectId, locations) {
  const targetId = requireNonEmptyString(locationNodeId, 'Điểm thi công');
  const projectNodes = locations.filter((node) => node && node.projectId === projectId && node.active !== false);
  const node = projectNodes.find((item) => item.id === targetId);
  if (!node) {
    throw new DomainError(
      ERROR_CODES.ENTITY_NOT_FOUND,
      404,
      `Điểm thi công "${targetId}" không tồn tại trong dự án.`
    );
  }
  if (!isLeafLocation(targetId, projectNodes)) {
    throw new DomainError(
      ERROR_CODES.ALLOCATION_NON_LEAF_NODE,
      400,
      `Chỉ được lập phiếu thi công tại điểm lắp đặt thực tế (nút lá), "${node.name}" đang có điểm con.`
    );
  }
  return node;
}

function validateOptionalConstructionItems(items, projectId, allocations) {
  if (items === undefined || items === null) {
    return [];
  }
  if (!Array.isArray(items)) {
    throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, 'Danh sách hạng mục thi công phải là mảng.');
  }
  if (items.length === 0) {
    return [];
  }

  return items.map((entry) => {
    const item = requireObject(entry, 'hạng mục thi công');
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
    if (allocation.requiresInstallation === false) {
      throw new DomainError(
        ERROR_CODES.INSTALLATION_NOT_REQUIRED,
        409,
        `Hạng mục "${allocationId}" thuộc nhóm Không lắp đặt (Không LĐ), không được tạo phiếu Bước 4 Thi công.`
      );
    }
    const qty = requireNumber(item.qty, 'Số lượng lắp đặt', 0, false);
    return { allocationId, qty };
  });
}

function resolveLinkedBatch({ deliveryBatchId, procurementBatchId, projectId, deliveries = [], procurements = [] }) {
  let linkedDelivery = null;
  if (deliveryBatchId) {
    linkedDelivery = deliveries.find((d) => d && d.id === deliveryBatchId && d.projectId === projectId) || null;
    if (linkedDelivery && linkedDelivery.requiresInstallation === false) {
      throw new DomainError(
        ERROR_CODES.INSTALLATION_NOT_REQUIRED,
        409,
        `Lô giao nhận "${linkedDelivery.batchName || linkedDelivery.code}" thuộc nhóm Không lắp đặt (Không LĐ), không được tạo phiếu Bước 4 Thi công.`
      );
    }
  }

  let linkedProcurement = null;
  const resolvedProcId = procurementBatchId || (linkedDelivery ? linkedDelivery.procurementBatchId : null);
  if (resolvedProcId) {
    linkedProcurement = procurements.find((p) => p && p.id === resolvedProcId && p.projectId === projectId) || null;
    if (linkedProcurement && linkedProcurement.requiresInstallation === false) {
      throw new DomainError(
        ERROR_CODES.INSTALLATION_NOT_REQUIRED,
        409,
        `Lô nhập mua "${linkedProcurement.batchName || linkedProcurement.code}" thuộc nhóm Không lắp đặt (Không LĐ), không được tạo phiếu Bước 4 Thi công.`
      );
    }
  }

  return {
    deliveryBatchId: deliveryBatchId || null,
    procurementBatchId: resolvedProcId || null,
    inheritedTitle: (linkedDelivery && linkedDelivery.batchName) || (linkedProcurement && linkedProcurement.batchName) || ''
  };
}

function assertStatusTransitionRules({ constructionStatus, usesExternalWorkers, paymentCommitmentFiles, completedAt, handoverConfirmed, issueReason }) {
  if (constructionStatus === CONSTRUCTION_STATUSES.KHONG_LAM_DUOC && !issueReason) {
    throw new DomainError(
      ERROR_CODES.INVALID_INPUT,
      400,
      'Khi chọn trạng thái "Không làm được", bắt buộc nhập lý do vướng mắc (issueReason) để Leader điều phối.'
    );
  }

  if (constructionStatus !== CONSTRUCTION_STATUSES.DA_XONG) {
    return;
  }

  if (!completedAt || !handoverConfirmed) {
    throw new DomainError(
      ERROR_CODES.INVALID_INPUT,
      400,
      'Chốt trạng thái "Đã xong" bắt buộc có ngày hoàn thành thực tế (completedAt) và xác nhận nghiệm thu lắp đặt (handoverConfirmed).'
    );
  }
}

function computeTotalConstructionCost(laborCost, allowanceExtraCosts) {
  const allowanceSum = allowanceExtraCosts.reduce((sum, item) => sum + item.amount, 0);
  return laborCost + allowanceSum;
}

/**
 * Create a Step 4 Construction / Installation Task (Batch-First: workTitle + linked Có LĐ batch).
 * @param {unknown} input
 * @param {{ users?: Array<Record<string, any>>, partners?: Array<Record<string, any>>, locations?: Array<Record<string, any>>, allocations?: Array<Record<string, any>>, procurements?: Array<Record<string, any>>, deliveries?: Array<Record<string, any>>, existingTasks?: Array<Record<string, any>> }} context
 * @returns {Record<string, any>}
 */
export function createConstructionTask(
  input,
  { users = [], partners = [], locations = [], allocations = [], procurements = [], deliveries = [], existingTasks = [] } = {}
) {
  const data = requireObject(input, 'phiếu thi công');
  const projectId = requireNonEmptyString(data.projectId, 'Mã dự án');
  const code = requireNonEmptyString(data.code, 'Mã phiếu thi công').toUpperCase();

  const duplicate = existingTasks.some(
    (task) => task && task.projectId === projectId && task.code.trim().toUpperCase() === code
  );
  if (duplicate) {
    throw new DomainError(ERROR_CODES.DUPLICATE_CODE, 409, `Mã phiếu thi công "${code}" đã tồn tại.`);
  }

  const assignee = assertActiveUser(data.assigneeId, users, 'Người phụ trách giám sát thi công');
  const locationNode = assertValidConstructionLocation(data.locationNodeId, projectId, locations);

  let installerId = null;
  if (data.installerId !== undefined && data.installerId !== null && data.installerId !== '') {
    installerId = assertValidPartnerReference(
      data.installerId,
      PARTNER_TYPES.INSTALLER,
      partners,
      'Đối tác thi công'
    ).id;
  }

  const items = validateOptionalConstructionItems(data.items, projectId, allocations);
  const linked = resolveLinkedBatch({
    deliveryBatchId: optionalString(data.deliveryBatchId, 'Mã lô giao nhận') || null,
    procurementBatchId: optionalString(data.procurementBatchId, 'Mã lô nhập mua') || null,
    projectId,
    deliveries,
    procurements
  });

  const explicitTitle = optionalString(data.workTitle, 'Tên hạng mục / lô thi công');
  const workTitle = explicitTitle || linked.inheritedTitle || (items.length > 0 ? `Thi công ${code}` : '');
  if (!workTitle) {
    throw new DomainError(
      ERROR_CODES.INVALID_INPUT,
      400,
      'Tên hạng mục / lô thi công (workTitle) không được để trống.'
    );
  }

  const usesExternalWorkers = Boolean(data.usesExternalWorkers);
  const externalWorkers = validateExternalWorkers(usesExternalWorkers, data.externalWorkers);
  const paymentCommitmentFiles = Array.isArray(data.paymentCommitmentFiles)
    ? [...data.paymentCommitmentFiles]
    : [];

  const constructionStatus = data.constructionStatus !== undefined && data.constructionStatus !== null && data.constructionStatus !== ''
    ? validateConstructionStatus(data.constructionStatus)
    : CONSTRUCTION_STATUSES.DANG_NHAN_LAM;

  const promisedHandoverAt = optionalIsoTimestamp(data.promisedHandoverAt, 'Ngày thợ cam kết bàn giao');
  const completedAt = optionalIsoTimestamp(data.completedAt, 'Ngày hoàn thành thi công');
  const handoverConfirmed = Boolean(data.handoverConfirmed);
  const issueReason = optionalString(data.issueReason, 'Lý do không làm được');

  assertStatusTransitionRules({
    constructionStatus,
    usesExternalWorkers,
    paymentCommitmentFiles,
    completedAt,
    handoverConfirmed,
    issueReason
  });

  const laborCost = data.laborCost !== undefined
    ? requireNumber(data.laborCost, 'Chi phí thi công / thuê thợ', 0, true)
    : 0;
  const allowanceExtraCosts = validateAllowanceExtraCosts(data.allowanceExtraCosts);
  const totalConstructionCost = computeTotalConstructionCost(laborCost, allowanceExtraCosts);

  const id = data.id
    ? requireNonEmptyString(data.id, 'ID phiếu thi công')
    : `con-${Date.now()}-${existingTasks.length + 1}`;

  return {
    id,
    projectId,
    code,
    deliveryBatchId: linked.deliveryBatchId,
    procurementBatchId: linked.procurementBatchId,
    workTitle,
    assigneeId: assignee.id,
    locationNodeId: locationNode.id,
    installerId,
    usesExternalWorkers,
    externalWorkers,
    paymentCommitmentFiles,
    promisedHandoverAt,
    completedAt,
    handoverConfirmed,
    items,
    constructionStatus,
    issueReason,
    laborCost,
    allowanceExtraCosts,
    totalConstructionCost,
    note: optionalString(data.note, 'Ghi chú thi công')
  };
}

/**
 * Attach a payment commitment agreement file for external workers (NCTM).
 * @param {Record<string, any>} task
 * @param {unknown} fileInput
 * @param {{ users?: Array<Record<string, any>>, now?: string }} context
 * @returns {Record<string, any>}
 */
export function addConstructionCommitmentFile(task, fileInput, { users = [], now = new Date().toISOString() } = {}) {
  const current = requireObject(task, 'phiếu thi công');
  const existingFiles = Array.isArray(current.paymentCommitmentFiles) ? current.paymentCommitmentFiles : [];
  const attachment = validateDocumentAttachment(fileInput, {
    step: 'FULFILLMENT',
    existingFiles,
    users,
    now
  });

  return {
    ...current,
    paymentCommitmentFiles: [...existingFiles, attachment]
  };
}

/**
 * Update a Step 4 Construction Task and enforce the 3 statuses, NCTM commitment, and cost rollup.
 * @param {Record<string, any>} task
 * @param {unknown} patch
 * @param {{ users?: Array<Record<string, any>>, partners?: Array<Record<string, any>>, locations?: Array<Record<string, any>>, allocations?: Array<Record<string, any>>, procurements?: Array<Record<string, any>>, deliveries?: Array<Record<string, any>> }} context
 * @returns {Record<string, any>}
 */
export function updateConstructionTask(
  task,
  patch,
  { users = [], partners = [], locations = [], allocations = [], procurements = [], deliveries = [] } = {}
) {
  const current = requireObject(task, 'phiếu thi công');
  const updates = requireObject(patch, 'cập nhật phiếu thi công');

  const assigneeId = updates.assigneeId !== undefined
    ? assertActiveUser(updates.assigneeId, users, 'Người phụ trách giám sát thi công').id
    : current.assigneeId;

  const locationNodeId = updates.locationNodeId !== undefined
    ? assertValidConstructionLocation(updates.locationNodeId, current.projectId, locations).id
    : current.locationNodeId;

  let installerId = current.installerId;
  if (updates.installerId !== undefined) {
    installerId = updates.installerId
      ? assertValidPartnerReference(updates.installerId, PARTNER_TYPES.INSTALLER, partners, 'Đối tác thi công').id
      : null;
  }

  const items = updates.items !== undefined
    ? validateOptionalConstructionItems(updates.items, current.projectId, allocations)
    : (current.items || []);

  const linked = (updates.deliveryBatchId !== undefined || updates.procurementBatchId !== undefined)
    ? resolveLinkedBatch({
        deliveryBatchId: updates.deliveryBatchId !== undefined ? (optionalString(updates.deliveryBatchId, 'Mã lô giao nhận') || null) : current.deliveryBatchId,
        procurementBatchId: updates.procurementBatchId !== undefined ? (optionalString(updates.procurementBatchId, 'Mã lô nhập mua') || null) : current.procurementBatchId,
        projectId: current.projectId,
        deliveries,
        procurements
      })
    : {
        deliveryBatchId: current.deliveryBatchId || null,
        procurementBatchId: current.procurementBatchId || null,
        inheritedTitle: ''
      };

  const workTitle = updates.workTitle !== undefined
    ? requireNonEmptyString(updates.workTitle, 'Tên hạng mục / lô thi công')
    : (current.workTitle || linked.inheritedTitle || `Thi công ${current.code}`);

  const usesExternalWorkers = updates.usesExternalWorkers !== undefined
    ? Boolean(updates.usesExternalWorkers)
    : Boolean(current.usesExternalWorkers);

  const externalWorkers = updates.externalWorkers !== undefined || updates.usesExternalWorkers !== undefined
    ? validateExternalWorkers(usesExternalWorkers, updates.externalWorkers !== undefined ? updates.externalWorkers : current.externalWorkers)
    : (current.externalWorkers || []);

  const constructionStatus = updates.constructionStatus !== undefined
    ? validateConstructionStatus(updates.constructionStatus)
    : current.constructionStatus;

  const promisedHandoverAt = updates.promisedHandoverAt !== undefined
    ? optionalIsoTimestamp(updates.promisedHandoverAt, 'Ngày thợ cam kết bàn giao')
    : current.promisedHandoverAt;
  const completedAt = updates.completedAt !== undefined
    ? optionalIsoTimestamp(updates.completedAt, 'Ngày hoàn thành thi công')
    : current.completedAt;
  const handoverConfirmed = updates.handoverConfirmed !== undefined
    ? Boolean(updates.handoverConfirmed)
    : Boolean(current.handoverConfirmed);
  const issueReason = updates.issueReason !== undefined
    ? optionalString(updates.issueReason, 'Lý do không làm được')
    : current.issueReason;

  assertStatusTransitionRules({
    constructionStatus,
    usesExternalWorkers,
    paymentCommitmentFiles: current.paymentCommitmentFiles || [],
    completedAt,
    handoverConfirmed,
    issueReason
  });

  const laborCost = updates.laborCost !== undefined
    ? requireNumber(updates.laborCost, 'Chi phí thi công / thuê thợ', 0, true)
    : current.laborCost;
  const allowanceExtraCosts = updates.allowanceExtraCosts !== undefined
    ? validateAllowanceExtraCosts(updates.allowanceExtraCosts)
    : (current.allowanceExtraCosts || []);
  const totalConstructionCost = computeTotalConstructionCost(laborCost, allowanceExtraCosts);

  return {
    ...current,
    deliveryBatchId: linked.deliveryBatchId,
    procurementBatchId: linked.procurementBatchId,
    workTitle,
    assigneeId,
    locationNodeId,
    installerId,
    usesExternalWorkers,
    externalWorkers,
    promisedHandoverAt,
    completedAt,
    handoverConfirmed,
    items,
    constructionStatus,
    issueReason,
    laborCost,
    allowanceExtraCosts,
    totalConstructionCost,
    note: updates.note !== undefined ? optionalString(updates.note, 'Ghi chú thi công') : current.note
  };
}

function resolveInstallableFlag({ item, alloc, product, fallbackFlag = true }) {
  if (typeof item?.requiresInstallation === 'boolean') return item.requiresInstallation;
  if (typeof alloc?.requiresInstallation === 'boolean') return alloc.requiresInstallation;
  if (typeof product?.requiresInstallation === 'boolean') return product.requiresInstallation;
  return fallbackFlag !== false;
}

function resolveDemandKey(item, alloc) {
  return String(item?.productId || alloc?.productId || item?.allocationId || item?.productName || '').trim();
}

export function computeItemAtSiteQty(delivery, item) {
  if (!delivery || !item || delivery.status !== 'delivered') {
    return 0;
  }
  const totalQty = Math.max(0, Number(item.totalDeliveredQty ?? item.qty ?? 0) || 0);
  if (totalQty <= 0) return 0;

  const isHub = delivery.deliveryDestinationType === 'COMPANY_WAREHOUSE'
    || delivery.deliveryDestinationType === 'OTHER_HUB';
  if (isHub) {
    return delivery.forwardStatus === 'delivered' ? totalQty : 0;
  }

  if (delivery.forwardStatus === 'delivered' || item.tempTransferStatus === 'TRANSFERRED_TO_SITE') {
    return totalQty;
  }
  if (item.siteReceivedQty !== undefined && item.siteReceivedQty !== null) {
    return Math.max(0, Math.min(totalQty, Number(item.siteReceivedQty) || 0));
  }
  const offQty = Math.max(0, Number(item.offsiteStoredQty || 0) || 0);
  return Math.max(0, totalQty - offQty);
}

export function summarizeStep2DeliveryQuantities(procurements = [], deliveries = []) {
  let totalPurchasedQty = 0;
  for (const proc of procurements || []) {
    if (!proc || !Array.isArray(proc.items)) continue;
    for (const it of proc.items) {
      totalPurchasedQty += Math.max(0, Number(it?.qty || 0) || 0);
    }
  }

  let totalReceivedQty = 0;
  let totalAtSiteQty = 0;
  for (const del of deliveries || []) {
    if (!del || del.status !== 'delivered') continue;
    for (const it of del.items || []) {
      const qty = Math.max(0, Number(it?.totalDeliveredQty ?? it?.qty ?? 0) || 0);
      totalReceivedQty += qty;
      totalAtSiteQty += computeItemAtSiteQty(del, it);
    }
  }

  return {
    totalPurchasedQty,
    totalReceivedQty,
    totalAtSiteQty,
    totalNotAtSiteQty: Math.max(0, totalPurchasedQty - totalAtSiteQty)
  };
}

export function summarizeStep4AcceptanceGoods({
  procurements = [],
  deliveries = [],
  constructions = [],
  allocations = [],
  products = []
} = {}) {
  const productMap = new Map((products || []).filter(Boolean).map((p) => [p.id, p]));
  const allocMap = new Map((allocations || []).filter(Boolean).map((a) => [a.id, a]));
  const itemMap = new Map();

  const ensureEntry = ({ key, sku, productName, unit, requiresInstallation }) => {
    if (!key) return null;
    let entry = itemMap.get(key);
    if (!entry) {
      entry = {
        key,
        sku: sku || '—',
        productName: productName || key,
        unit: unit || 'Chiếc',
        requiresInstallation: requiresInstallation !== false,
        orderedQty: 0,
        deliveredAtSiteQty: 0,
        installedQty: 0,
        handedOverQty: 0,
        shortageQty: 0
      };
      itemMap.set(key, entry);
    } else if (entry.sku === '—' && sku) {
      entry.sku = sku;
    }
    return entry;
  };

  const procCoveredKeys = new Set();
  for (const proc of procurements || []) {
    if (!proc || !Array.isArray(proc.items)) continue;
    for (const it of proc.items) {
      if (!it) continue;
      const alloc = it.allocationId ? allocMap.get(it.allocationId) : null;
      const prod = productMap.get(it.productId || alloc?.productId);
      const key = resolveDemandKey(it, alloc);
      if (!key) continue;
      const qty = Math.max(0, Number(it.qty || 0) || 0);
      if (qty <= 0) continue;
      procCoveredKeys.add(key);
      const entry = ensureEntry({
        key,
        sku: it.sku || prod?.sku || '—',
        productName: it.productName || prod?.name || it.allocationId || key,
        unit: it.unit || prod?.unit || 'Chiếc',
        requiresInstallation: resolveInstallableFlag({ item: it, alloc, product: prod, fallbackFlag: proc.requiresInstallation !== false })
      });
      if (entry) entry.orderedQty += qty;
    }
  }

  if ((procurements || []).length === 0) {
    for (const alloc of allocations || []) {
      if (!alloc || !alloc.productId) continue;
      const prod = productMap.get(alloc.productId);
      const key = String(alloc.productId);
      const qty = Math.max(0, Number(alloc.totalQty || 0) || 0);
      if (qty <= 0) continue;
      const entry = ensureEntry({
        key,
        sku: prod?.sku || '—',
        productName: prod?.name || key,
        unit: prod?.unit || 'Chiếc',
        requiresInstallation: resolveInstallableFlag({ item: null, alloc, product: prod, fallbackFlag: true })
      });
      if (entry) entry.orderedQty += qty;
    }
  }

  for (const del of deliveries || []) {
    if (!del || !Array.isArray(del.items)) continue;
    for (const it of del.items) {
      if (!it) continue;
      const alloc = it.allocationId ? allocMap.get(it.allocationId) : null;
      const prod = productMap.get(it.productId || alloc?.productId);
      const key = resolveDemandKey(it, alloc);
      if (!key) continue;
      const entry = ensureEntry({
        key,
        sku: it.sku || prod?.sku || '—',
        productName: it.productName || prod?.name || it.allocationId || key,
        unit: it.unit || prod?.unit || 'Chiếc',
        requiresInstallation: resolveInstallableFlag({ item: it, alloc, product: prod, fallbackFlag: del.requiresInstallation !== false })
      });
      if (!entry) continue;
      if (!del.procurementBatchId && !procCoveredKeys.has(key)) {
        entry.orderedQty += Math.max(0, Number(it.totalDeliveredQty ?? it.qty ?? 0) || 0);
      }
      entry.deliveredAtSiteQty += computeItemAtSiteQty(del, it);
    }
  }

  for (const task of constructions || []) {
    if (!task || !Array.isArray(task.items)) continue;
    const isDone = task.constructionStatus === CONSTRUCTION_STATUSES.DA_XONG;
    for (const it of task.items) {
      if (!it) continue;
      const alloc = it.allocationId ? allocMap.get(it.allocationId) : null;
      const key = resolveDemandKey(it, alloc);
      const entry = key ? itemMap.get(key) : null;
      if (!entry) continue;
      const qty = Math.max(0, Number(it.qty || 0) || 0);
      const rawCompleted = it.completedQty !== undefined && it.completedQty !== null
        ? Number(it.completedQty)
        : (isDone ? qty : 0);
      const completed = isDone
        ? Math.max(qty, Number.isFinite(rawCompleted) ? rawCompleted : 0)
        : Math.min(qty, Math.max(0, Number.isFinite(rawCompleted) ? rawCompleted : 0));
      entry.installedQty += completed;
    }
  }

  let totalOrderedQty = 0;
  let totalDeliveredAtSiteQty = 0;
  let totalInstalledQty = 0;
  let totalNonInstallHandedOverQty = 0;
  let totalHandedOverQty = 0;

  const items = Array.from(itemMap.values()).map((entry) => {
    const installedBounded = entry.requiresInstallation
      ? Math.min(entry.installedQty, Math.max(entry.deliveredAtSiteQty, entry.orderedQty))
      : 0;
    const handedOverQty = entry.requiresInstallation
      ? installedBounded
      : entry.deliveredAtSiteQty;
    const shortageQty = Math.max(0, entry.orderedQty - handedOverQty);

    totalOrderedQty += entry.orderedQty;
    totalDeliveredAtSiteQty += entry.deliveredAtSiteQty;
    if (entry.requiresInstallation) {
      totalInstalledQty += installedBounded;
    } else {
      totalNonInstallHandedOverQty += entry.deliveredAtSiteQty;
    }
    totalHandedOverQty += handedOverQty;

    return {
      ...entry,
      installedQty: installedBounded,
      handedOverQty,
      shortageQty
    };
  });

  return {
    items,
    totals: {
      totalOrderedQty,
      totalDeliveredAtSiteQty,
      totalInstalledQty,
      totalNonInstallHandedOverQty,
      totalHandedOverQty
    }
  };
}

export function buildConstructionDemandSummary({
  deliveries = [],
  procurements = [],
  constructions = [],
  allocations = [],
  products = [],
  partners = []
} = {}) {
  const allocMap = new Map((allocations || []).filter(Boolean).map((a) => [a.id, a]));
  const productMap = new Map((products || []).filter(Boolean).map((p) => [p.id, p]));
  const installerMap = new Map((partners || []).filter((p) => p && p.type === 'INSTALLER').map((p) => [p.id, p]));

  const coveredProcIds = new Set(
    (deliveries || [])
      .filter((d) => d && d.procurementBatchId)
      .map((d) => d.procurementBatchId)
  );

  const groupMap = new Map();
  const demandMap = new Map();
  const firstRowByProduct = new Map();

  const ensureGroup = ({ orderKey, deliveryBatchId, procurementBatchId, orderCode, orderName, locationNodeId, sourceLabel }) => {
    let group = groupMap.get(orderKey);
    if (!group) {
      group = {
        orderKey,
        deliveryBatchId: deliveryBatchId || null,
        procurementBatchId: procurementBatchId || null,
        orderCode: orderCode || '',
        orderName: orderName || orderCode || 'Đơn hàng',
        locationNodeId: locationNodeId || '',
        sourceLabel: sourceLabel || 'B2',
        itemMap: new Map()
      };
      groupMap.set(orderKey, group);
    }
    return group;
  };

  const upsertDemand = ({ group, productKey, allocationId, productId, productName, unit, qty, locationNodeId }) => {
    if (!productKey || qty <= 0) return;
    const compositeKey = `${group.orderKey}::${productKey}`;
    const existing = group.itemMap.get(productKey);
    if (!existing) {
      const row = {
        key: compositeKey,
        orderKey: group.orderKey,
        orderCode: group.orderCode,
        orderName: group.orderName,
        deliveryBatchId: group.deliveryBatchId,
        procurementBatchId: group.procurementBatchId,
        allocationId: allocationId || '',
        productId: productId || '',
        productKey,
        productName: productName || productKey,
        unit: unit || '',
        requiredQty: qty,
        assignedQty: 0,
        unassignedQty: qty,
        completedQty: 0,
        remainingQty: qty,
        progressPct: 0,
        locationNodeIds: locationNodeId ? [locationNodeId] : [],
        sourceCodes: group.orderCode ? [`${group.sourceLabel}:${group.orderCode}`] : [],
        assignments: []
      };
      group.itemMap.set(productKey, row);
      demandMap.set(compositeKey, row);
      if (!firstRowByProduct.has(productKey)) {
        firstRowByProduct.set(productKey, row);
      }
      return;
    }
    existing.requiredQty += qty;
    if (!existing.allocationId && allocationId) existing.allocationId = allocationId;
    if (locationNodeId && !existing.locationNodeIds.includes(locationNodeId)) {
      existing.locationNodeIds.push(locationNodeId);
    }
  };

  for (const del of deliveries || []) {
    if (!del || del.requiresInstallation === false) continue;
    if (del.status !== 'delivered') continue;
    const isHub = del.deliveryDestinationType === 'COMPANY_WAREHOUSE'
      || del.deliveryDestinationType === 'OTHER_HUB';
    const resolvedDelLoc = isHub
      ? (del.forwardLocationNodeId || del.locationNodeId || '')
      : (del.locationNodeId || del.forwardLocationNodeId || '');
    const group = ensureGroup({
      orderKey: `del:${del.id}`,
      deliveryBatchId: del.id,
      procurementBatchId: del.procurementBatchId || null,
      orderCode: del.code || del.id,
      orderName: del.batchName || del.code || 'Đơn hàng',
      locationNodeId: resolvedDelLoc,
      sourceLabel: 'B2'
    });
    for (const item of del.items || []) {
      if (!item) continue;
      const alloc = item.allocationId ? allocMap.get(item.allocationId) : null;
      const prod = (item.productId || alloc?.productId) ? productMap.get(item.productId || alloc?.productId) : null;
      if (!resolveInstallableFlag({ item, alloc, product: prod, fallbackFlag: del.requiresInstallation !== false })) {
        continue;
      }
      const qty = computeItemAtSiteQty(del, item);
      if (qty <= 0) continue;
      const productKey = resolveDemandKey(item, alloc);
      upsertDemand({
        group,
        productKey,
        allocationId: item.allocationId || alloc?.id || '',
        productId: item.productId || alloc?.productId || prod?.id || '',
        productName: item.productName || prod?.name || item.allocationId || productKey,
        unit: prod?.unit || item.unit || '',
        qty,
        locationNodeId: resolvedDelLoc || alloc?.locationNodeId || ''
      });
    }
  }

  const findTargetRow = (task, productKey) => {
    if (task.deliveryBatchId) {
      const grp = groupMap.get(`del:${task.deliveryBatchId}`);
      if (grp?.itemMap.has(productKey)) return grp.itemMap.get(productKey);
    }
    if (task.procurementBatchId) {
      const procGrp = groupMap.get(`proc:${task.procurementBatchId}`);
      if (procGrp?.itemMap.has(productKey)) return procGrp.itemMap.get(productKey);
      for (const grp of groupMap.values()) {
        if (grp.procurementBatchId === task.procurementBatchId && grp.itemMap.has(productKey)) {
          return grp.itemMap.get(productKey);
        }
      }
    }
    return firstRowByProduct.get(productKey) || null;
  };

  for (const task of constructions || []) {
    if (!task || !Array.isArray(task.items) || task.items.length === 0) continue;
    const status = task.constructionStatus || CONSTRUCTION_STATUSES.DANG_NHAN_LAM;
    const installerName = task.usesExternalWorkers
      ? `NCTM (${(task.externalWorkers || []).length} thợ)`
      : (installerMap.get(task.installerId)?.name || 'Chưa chọn đội thợ');

    for (const item of task.items) {
      if (!item) continue;
      const alloc = item.allocationId ? allocMap.get(item.allocationId) : null;
      const productKey = resolveDemandKey(item, alloc);
      const entry = findTargetRow(task, productKey);
      if (!entry) continue;

      const qty = Math.max(0, Number(item.qty || 0) || 0);
      const rawCompleted = item.completedQty !== undefined && item.completedQty !== null
        ? Number(item.completedQty)
        : (status === CONSTRUCTION_STATUSES.DA_XONG ? qty : 0);
      const completedQty = Math.min(qty, Math.max(0, Number.isFinite(rawCompleted) ? rawCompleted : 0));

      const effectiveAssigned = status === CONSTRUCTION_STATUSES.KHONG_LAM_DUOC
        ? completedQty
        : (status === CONSTRUCTION_STATUSES.DA_XONG ? Math.max(completedQty, qty) : qty);
      const effectiveCompleted = status === CONSTRUCTION_STATUSES.DA_XONG ? Math.max(completedQty, qty) : completedQty;

      entry.assignedQty += effectiveAssigned;
      entry.completedQty += effectiveCompleted;
      entry.assignments.push({
        taskId: task.id,
        code: task.code,
        workTitle: task.workTitle || task.code,
        installerName,
        locationNodeId: task.locationNodeId || '',
        qty,
        completedQty: effectiveCompleted,
        constructionStatus: status,
        issueReason: task.issueReason || ''
      });
    }
  }

  let totalRequiredQty = 0;
  let totalAssignedQty = 0;
  let totalCompletedQty = 0;
  const rows = [];
  const groups = [];

  for (const grp of groupMap.values()) {
    if (grp.itemMap.size === 0) continue;
    let grpReq = 0;
    let grpAssigned = 0;
    let grpCompleted = 0;
    const grpItems = Array.from(grp.itemMap.values()).map((row) => {
      const unassignedQty = Math.max(0, row.requiredQty - row.assignedQty);
      const remainingQty = Math.max(0, row.requiredQty - row.completedQty);
      const progressPct = row.requiredQty > 0 ? Math.min(100, Math.round((row.completedQty * 100) / row.requiredQty)) : 0;

      grpReq += row.requiredQty;
      grpAssigned += Math.min(row.requiredQty, row.assignedQty);
      grpCompleted += Math.min(row.requiredQty, row.completedQty);

      totalRequiredQty += row.requiredQty;
      totalAssignedQty += Math.min(row.requiredQty, row.assignedQty);
      totalCompletedQty += Math.min(row.requiredQty, row.completedQty);

      const finalized = { ...row, unassignedQty, remainingQty, progressPct };
      rows.push(finalized);
      demandMap.set(finalized.key, finalized);
      if (!demandMap.has(finalized.productKey)) {
        demandMap.set(finalized.productKey, finalized);
      }
      return finalized;
    });

    groups.push({
      orderKey: grp.orderKey,
      deliveryBatchId: grp.deliveryBatchId,
      procurementBatchId: grp.procurementBatchId,
      orderCode: grp.orderCode,
      orderName: grp.orderName,
      locationNodeId: grp.locationNodeId,
      sourceLabel: grp.sourceLabel,
      items: grpItems,
      totalRequiredQty: grpReq,
      totalAssignedQty: grpAssigned,
      totalUnassignedQty: Math.max(0, grpReq - grpAssigned),
      totalCompletedQty: grpCompleted,
      progressPct: grpReq > 0 ? Math.min(100, Math.round((grpCompleted * 100) / grpReq)) : 0
    });
  }

  const totalUnassignedQty = Math.max(0, totalRequiredQty - totalAssignedQty);
  const overallProgressPct = totalRequiredQty > 0 ? Math.min(100, Math.round((totalCompletedQty * 100) / totalRequiredQty)) : 0;

  // Merged view across all installable orders by productKey
  const mergedMap = new Map();
  for (const row of rows) {
    const existing = mergedMap.get(row.productKey);
    if (!existing) {
      mergedMap.set(row.productKey, {
        key: `merged::${row.productKey}`,
        productKey: row.productKey,
        allocationId: row.allocationId || '',
        productId: row.productId || '',
        productName: row.productName,
        unit: row.unit || '',
        requiredQty: row.requiredQty,
        assignedQty: row.assignedQty,
        completedQty: row.completedQty,
        locationNodeIds: [...(row.locationNodeIds || [])],
        orderCodes: row.orderCode ? [row.orderCode] : [],
        assignments: [...(row.assignments || [])]
      });
    } else {
      existing.requiredQty += row.requiredQty;
      existing.assignedQty += row.assignedQty;
      existing.completedQty += row.completedQty;
      if (!existing.allocationId && row.allocationId) existing.allocationId = row.allocationId;
      for (const locId of row.locationNodeIds || []) {
        if (!existing.locationNodeIds.includes(locId)) existing.locationNodeIds.push(locId);
      }
      if (row.orderCode && !existing.orderCodes.includes(row.orderCode)) {
        existing.orderCodes.push(row.orderCode);
      }
      for (const a of row.assignments || []) {
        if (!existing.assignments.some((x) => x.taskId === a.taskId)) {
          existing.assignments.push(a);
        }
      }
    }
  }

  // Also include any construction items that weren't matched to an order row
  for (const task of constructions || []) {
    if (!task || !Array.isArray(task.items)) continue;
    const status = task.constructionStatus || CONSTRUCTION_STATUSES.DANG_NHAN_LAM;
    const installerName = task.usesExternalWorkers
      ? `NCTM (${(task.externalWorkers || []).length} thợ)`
      : (installerMap.get(task.installerId)?.name || 'Chưa chọn đội thợ');
    for (const item of task.items) {
      if (!item) continue;
      const alloc = item.allocationId ? allocMap.get(item.allocationId) : null;
      const productKey = resolveDemandKey(item, alloc);
      const merged = mergedMap.get(productKey);
      if (!merged) continue;
      if (merged.assignments.some((a) => a.taskId === task.id)) continue;
      const qty = Math.max(0, Number(item.qty || 0) || 0);
      const rawCompleted = item.completedQty !== undefined && item.completedQty !== null
        ? Number(item.completedQty)
        : (status === CONSTRUCTION_STATUSES.DA_XONG ? qty : 0);
      const completedQty = Math.min(qty, Math.max(0, Number.isFinite(rawCompleted) ? rawCompleted : 0));
      const effectiveAssigned = status === CONSTRUCTION_STATUSES.KHONG_LAM_DUOC
        ? completedQty
        : (status === CONSTRUCTION_STATUSES.DA_XONG ? Math.max(completedQty, qty) : qty);
      const effectiveCompleted = status === CONSTRUCTION_STATUSES.DA_XONG ? Math.max(completedQty, qty) : completedQty;
      merged.assignedQty += effectiveAssigned;
      merged.completedQty += effectiveCompleted;
      merged.assignments.push({
        taskId: task.id,
        code: task.code,
        workTitle: task.workTitle || task.code,
        installerName,
        locationNodeId: task.locationNodeId || '',
        qty,
        completedQty: effectiveCompleted,
        constructionStatus: status,
        issueReason: task.issueReason || ''
      });
    }
  }

  const mergedProducts = Array.from(mergedMap.values()).map((m) => {
    const assigned = Math.min(m.requiredQty, m.assignedQty);
    const completed = Math.min(m.requiredQty, m.completedQty);
    const unassignedQty = Math.max(0, m.requiredQty - assigned);
    const remainingQty = Math.max(0, m.requiredQty - completed);
    const progressPct = m.requiredQty > 0 ? Math.min(100, Math.round((completed * 100) / m.requiredQty)) : 0;
    const finalized = {
      ...m,
      assignedQty: assigned,
      completedQty: completed,
      unassignedQty,
      remainingQty,
      progressPct
    };
    demandMap.set(finalized.key, finalized);
    demandMap.set(finalized.productKey, finalized);
    return finalized;
  });

  return {
    groups,
    rows,
    mergedProducts,
    demandMap,
    totals: {
      totalRequiredQty,
      totalAssignedQty,
      totalUnassignedQty,
      totalCompletedQty,
      overallProgressPct
    }
  };
}

export function validateConstructionItemAssignments(items = [], demandMap = new Map()) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, 'Vui lòng chọn ít nhất 1 dòng sản phẩm và nhập SL giao đội thợ.');
  }

  return items.map((entry, idx) => {
    const row = requireObject(entry, `dòng sản phẩm thi công #${idx + 1}`);
    const qty = requireNumber(row.qty, 'SL giao thi công', 1, true);
    const completedQty = row.completedQty !== undefined && row.completedQty !== null
      ? requireNumber(row.completedQty, 'SL đã lắp xong', 0, true)
      : 0;
    if (completedQty > qty) {
      throw new DomainError(
        ERROR_CODES.INVALID_INPUT,
        400,
        `SL đã lắp xong (${completedQty}) của "${row.productName || row.productId || `#${idx + 1}`}" không được vượt quá SL giao (${qty}).`
      );
    }

    const fallbackKey = String(row.productId || row.allocationId || row.productName || '').trim();
    const compositeKey = row.key || (row.orderKey ? `${row.orderKey}::${fallbackKey}` : fallbackKey);
    const demand = demandMap instanceof Map
      ? (demandMap.get(compositeKey) || demandMap.get(fallbackKey))
      : null;
    if (demand && qty > demand.unassignedQty) {
      throw new DomainError(
        ERROR_CODES.INVALID_INPUT,
        400,
        `SL giao (${qty}) của "${row.productName || demand.productName}" vượt quá SL chưa giao (${demand.unassignedQty}).`
      );
    }

    return {
      allocationId: row.allocationId || demand?.allocationId || '',
      productId: row.productId || demand?.productId || '',
      productName: row.productName || demand?.productName || fallbackKey,
      qty,
      completedQty
    };
  });
}

export function applyPartialFailureToItems(items = [], completedByKey = {}) {
  if (!Array.isArray(items)) return [];
  const mapObj = completedByKey && typeof completedByKey === 'object' ? completedByKey : {};
  return items.map((item) => {
    if (!item) return item;
    const qty = Math.max(0, Number(item.qty || 0) || 0);
    const key = item.allocationId || item.productId || item.productName;
    const raw = Object.prototype.hasOwnProperty.call(mapObj, key)
      ? Number(mapObj[key])
      : (item.productId && Object.prototype.hasOwnProperty.call(mapObj, item.productId)
        ? Number(mapObj[item.productId])
        : Number(item.completedQty || 0));
    const completedQty = Math.min(qty, Math.max(0, Number.isFinite(raw) ? raw : 0));
    return {
      ...item,
      qty,
      completedQty
    };
  });
}
