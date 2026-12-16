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

  if (usesExternalWorkers && (!Array.isArray(paymentCommitmentFiles) || paymentCommitmentFiles.length === 0)) {
    throw new DomainError(
      ERROR_CODES.MISSING_NCTM_COMMITMENT,
      400,
      'Phiếu sử dụng Nhân công thuê ngoài (NCTM) bắt buộc đính kèm file Văn bản Cam kết thanh toán trước khi chốt Đã xong.'
    );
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
