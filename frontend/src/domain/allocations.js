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
  PARTNER_TYPES,
  assertValidPartnerReference,
  getDescendantIds,
  isLeafLocation
} from './partners-locations.js';
import { ORIGIN_TYPES, validateOriginType } from './products.js';

export const FULFILLMENT_STATUSES = Object.freeze({
  PENDING_PURCHASE: 'pending_purchase',
  PURCHASED: 'purchased',
  DELIVERED: 'delivered',
  WAITING_INSTALLATION: 'waiting_installation',
  INSTALLING: 'installing',
  INSTALLATION_FAILED: 'installation_failed',
  COMPLETED: 'completed',
  ACCEPTED: 'accepted'
});

const VALID_FULFILLMENT_STATUSES = Object.values(FULFILLMENT_STATUSES);

function validateFulfillmentStatus(status) {
  const normalized = requireNonEmptyString(status, 'Trạng thái cấp hàng');
  if (!VALID_FULFILLMENT_STATUSES.includes(normalized)) {
    throw new DomainError(
      ERROR_CODES.INVALID_ENUM_VALUE,
      400,
      `Trạng thái cấp hàng "${normalized}" không hợp lệ.`
    );
  }
  return normalized;
}

/**
 * Create a project referencing an active leader and valid contractor partners.
 * @param {unknown} input
 * @param {{ users: Array<Record<string, any>>, partners: Array<Record<string, any>>, existingProjects: Array<Record<string, any>> }} context
 * @returns {Record<string, any>}
 */
export function createProject(input, { users = [], partners = [], existingProjects = [] } = {}) {
  const data = requireObject(input, 'dự án');
  const code = requireNonEmptyString(data.code, 'Mã dự án').toUpperCase();
  const name = requireNonEmptyString(data.name, 'Tên dự án');
  const leaderId = requireNonEmptyString(data.leaderId, 'Leader quản lý dự án');

  const duplicate = existingProjects.some((proj) => proj.code.trim().toUpperCase() === code);
  if (duplicate) {
    throw new DomainError(ERROR_CODES.DUPLICATE_CODE, 409, `Mã dự án "${code}" đã tồn tại.`);
  }

  const leader = users.find((user) => user.id === leaderId && user.active !== false);
  if (!leader) {
    throw new DomainError(ERROR_CODES.ENTITY_NOT_FOUND, 404, `Leader "${leaderId}" không tồn tại hoặc đã khóa.`);
  }

  const contractorIds = Array.isArray(data.contractorIds) ? data.contractorIds : [];
  for (const contractorId of contractorIds) {
    assertValidPartnerReference(contractorId, PARTNER_TYPES.CONTRACTOR, partners, 'Nhà thầu liên danh');
  }

  const { startDate, dueDate } = validateDateRange(data.startDate, data.dueDate);
  const totalBudget = data.totalBudget !== undefined
    ? requireNumber(data.totalBudget, 'Tổng ngân sách', 0, true)
    : 0;
  const externalCostBudget = data.externalCostBudget !== undefined
    ? requireNumber(data.externalCostBudget, 'Định mức chi phí ngoài', 0, true)
    : 0;
  const sourceBidPackageId = data.sourceBidPackageId !== undefined && data.sourceBidPackageId !== null && data.sourceBidPackageId !== ''
    ? requireNonEmptyString(data.sourceBidPackageId, 'Mã gói thầu nguồn')
    : null;

  const id = data.id
    ? requireNonEmptyString(data.id, 'ID dự án')
    : `proj-${Date.now()}-${existingProjects.length + 1}`;

  const memberIds = Array.isArray(data.memberIds)
    ? [...new Set(data.memberIds.filter((item) => typeof item === 'string' && item.trim().length > 0))]
    : [];

  return {
    id,
    code,
    name,
    leaderId,
    memberIds,
    contractorIds: [...contractorIds],
    startDate,
    dueDate,
    totalBudget,
    externalCostBudget,
    sourceBidPackageId,
    recordType: data.recordType === 'contract' ? 'contract' : 'project',
    enabledSteps: Array.isArray(data.enabledSteps) ? [...data.enabledSteps] : null,
    status: optionalString(data.status, 'Trạng thái') || 'active',
    description: optionalString(data.description, 'Mô tả dự án')
  };
}

function validateContractorSplits(splits, totalQty, contractorIds) {
  if (splits === undefined || splits === null) {
    return [];
  }
  if (!Array.isArray(splits)) {
    throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, 'Phân chia khối lượng liên danh phải là mảng.');
  }

  let totalSplitQty = 0;
  const normalized = splits.map((split) => {
    const entry = requireObject(split, 'phân chia nhà thầu');
    const contractorId = requireNonEmptyString(entry.contractorId, 'Nhà thầu');
    if (contractorIds.length > 0 && !contractorIds.includes(contractorId)) {
      throw new DomainError(
        ERROR_CODES.INVALID_INPUT,
        400,
        `Nhà thầu "${contractorId}" chưa được gán vào dự án.`
      );
    }
    const qty = requireNumber(entry.qty, 'Số lượng chia nhà thầu', 0, true);
    totalSplitQty += qty;
    return { contractorId, qty };
  });

  if (totalSplitQty > totalQty) {
    throw new DomainError(
      ERROR_CODES.ALLOCATION_EXCEEDED,
      400,
      `Tổng khối lượng chia liên danh (${totalSplitQty}) vượt quá tổng khối lượng gói thầu (${totalQty}).`
    );
  }
  return normalized;
}

function validateSiteAllocations(siteAllocations, totalQty, projectId, locations) {
  if (siteAllocations === undefined || siteAllocations === null) {
    return [];
  }
  if (!Array.isArray(siteAllocations)) {
    throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, 'Phân bổ điểm triển khai phải là mảng.');
  }

  const projectNodes = locations.filter((node) => node.projectId === projectId && node.active !== false);
  let totalSiteQty = 0;

  const normalized = siteAllocations.map((allocation) => {
    const entry = requireObject(allocation, 'phân bổ cơ sở');
    const locationNodeId = requireNonEmptyString(entry.locationNodeId, 'Điểm triển khai');
    const node = projectNodes.find((item) => item.id === locationNodeId);
    if (!node) {
      throw new DomainError(
        ERROR_CODES.ENTITY_NOT_FOUND,
        404,
        `Điểm triển khai "${locationNodeId}" không tồn tại trong dự án.`
      );
    }
    if (!isLeafLocation(locationNodeId, projectNodes)) {
      throw new DomainError(
        ERROR_CODES.ALLOCATION_NON_LEAF_NODE,
        400,
        `Chỉ được gán thiết bị tại nút lá (cơ sở thực tế), "${node.name}" đang có các điểm con bên dưới.`
      );
    }
    const qty = requireNumber(entry.qty, 'Số lượng phân bổ tại điểm', 0, false);
    totalSiteQty += qty;
    return {
      locationNodeId,
      qty,
      note: optionalString(entry.note, 'Ghi chú phân bổ')
    };
  });

  if (totalSiteQty > totalQty) {
    throw new DomainError(
      ERROR_CODES.ALLOCATION_EXCEEDED,
      400,
      `Tổng phân bổ xuống các cơ sở (${totalSiteQty}) vượt quá tổng khối lượng (${totalQty}).`
    );
  }
  return normalized;
}

function assertDeliveryProgressBounds(receivedQty, installedQty, totalQty) {
  if (receivedQty > totalQty) {
    throw new DomainError(
      ERROR_CODES.ALLOCATION_EXCEEDED,
      400,
      `Số lượng đã nhận (${receivedQty}) không được vượt quá tổng khối lượng (${totalQty}).`
    );
  }
  if (installedQty > receivedQty) {
    throw new DomainError(
      ERROR_CODES.ALLOCATION_EXCEEDED,
      400,
      `Số lượng đã lắp đặt (${installedQty}) không được vượt quá số lượng đã nhận (${receivedQty}).`
    );
  }
}

/**
 * Assign a catalog product to a project and allocate quantities to contractors and leaf locations.
 * @param {unknown} input
 * @param {{ project: Record<string, any>, products: Array<Record<string, any>>, locations: Array<Record<string, any>>, existingAllocations: Array<Record<string, any>> }} context
 * @returns {Record<string, any>}
 */
export function createAllocation(input, { project, products = [], locations = [], existingAllocations = [] } = {}) {
  const data = requireObject(input, 'phân bổ thiết bị');
  const projectObj = requireObject(project, 'dự án');
  const productId = requireNonEmptyString(data.productId, 'Sản phẩm');

  const product = products.find((item) => item.id === productId);
  if (!product) {
    throw new DomainError(ERROR_CODES.ENTITY_NOT_FOUND, 404, `Không tìm thấy sản phẩm "${productId}".`);
  }
  if (!product.active) {
    throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, `Sản phẩm "${product.name}" đã ngừng sử dụng.`);
  }

  const totalQty = requireNumber(data.totalQty, 'Tổng khối lượng gói thầu', 0, false);
  const unitPriceVat = data.unitPriceVat !== undefined
    ? requireNumber(data.unitPriceVat, 'Đơn giá có VAT', 0, true)
    : product.unitPriceVat;

  const contractorSplits = validateContractorSplits(
    data.contractorSplits,
    totalQty,
    projectObj.contractorIds || []
  );
  const siteAllocations = validateSiteAllocations(
    data.siteAllocations,
    totalQty,
    projectObj.id,
    locations
  );

  const receivedQty = data.receivedQty !== undefined
    ? requireNumber(data.receivedQty, 'Số lượng đã nhận', 0, true)
    : 0;
  const installedQty = data.installedQty !== undefined
    ? requireNumber(data.installedQty, 'Số lượng đã lắp đặt', 0, true)
    : 0;
  assertDeliveryProgressBounds(receivedQty, installedQty, totalQty);

  const id = data.id
    ? requireNonEmptyString(data.id, 'ID phân bổ')
    : `alloc-${Date.now()}-${existingAllocations.length + 1}`;

  const inheritedOriginType = product.originType || ORIGIN_TYPES.DOMESTIC_VN;
  const originType = data.originType !== undefined && data.originType !== null && data.originType !== ''
    ? validateOriginType(data.originType)
    : inheritedOriginType;
  const inheritedRequiresInstallation = product.defaultRequiresInstallation !== undefined
    ? Boolean(product.defaultRequiresInstallation)
    : true;
  const requiresInstallation = data.requiresInstallation !== undefined
    ? Boolean(data.requiresInstallation)
    : inheritedRequiresInstallation;
  const fulfillmentStatus = data.fulfillmentStatus !== undefined
    ? validateFulfillmentStatus(data.fulfillmentStatus)
    : FULFILLMENT_STATUSES.PENDING_PURCHASE;

  return {
    id,
    projectId: projectObj.id,
    productId,
    totalQty,
    unitPriceVat,
    originType,
    requiresInstallation,
    fulfillmentStatus,
    contractorSplits,
    siteAllocations,
    receivedQty,
    inspected: Boolean(data.inspected),
    installedQty,
    note: optionalString(data.note, 'Ghi chú')
  };
}

/**
 * Update an existing project equipment allocation.
 * @param {string} allocationId
 * @param {unknown} patch
 * @param {{ locations: Array<Record<string, any>>, existingAllocations: Array<Record<string, any>>, project?: Record<string, any> }} context
 * @returns {Record<string, any>}
 */
export function updateAllocation(allocationId, patch, { locations = [], existingAllocations = [], project = null } = {}) {
  const targetId = requireNonEmptyString(allocationId, 'ID phân bổ');
  const updates = requireObject(patch, 'cập nhật phân bổ');
  const current = existingAllocations.find((item) => item.id === targetId);
  if (!current) {
    throw new DomainError(ERROR_CODES.ENTITY_NOT_FOUND, 404, `Không tìm thấy phân bổ "${targetId}".`);
  }

  const totalQty = updates.totalQty !== undefined
    ? requireNumber(updates.totalQty, 'Tổng khối lượng gói thầu', 0, false)
    : current.totalQty;

  const contractorSplits = updates.contractorSplits !== undefined
    ? validateContractorSplits(updates.contractorSplits, totalQty, project ? project.contractorIds || [] : [])
    : current.contractorSplits;

  const siteAllocations = updates.siteAllocations !== undefined
    ? validateSiteAllocations(updates.siteAllocations, totalQty, current.projectId, locations)
    : current.siteAllocations;

  const receivedQty = updates.receivedQty !== undefined
    ? requireNumber(updates.receivedQty, 'Số lượng đã nhận', 0, true)
    : current.receivedQty;
  const installedQty = updates.installedQty !== undefined
    ? requireNumber(updates.installedQty, 'Số lượng đã lắp đặt', 0, true)
    : current.installedQty;
  assertDeliveryProgressBounds(receivedQty, installedQty, totalQty);

  return {
    ...current,
    totalQty,
    originType: updates.originType !== undefined
      ? validateOriginType(updates.originType)
      : (current.originType || ORIGIN_TYPES.DOMESTIC_VN),
    requiresInstallation: updates.requiresInstallation !== undefined
      ? Boolean(updates.requiresInstallation)
      : (current.requiresInstallation !== undefined ? Boolean(current.requiresInstallation) : true),
    fulfillmentStatus: updates.fulfillmentStatus !== undefined
      ? validateFulfillmentStatus(updates.fulfillmentStatus)
      : (current.fulfillmentStatus || FULFILLMENT_STATUSES.PENDING_PURCHASE),
    contractorSplits,
    siteAllocations,
    receivedQty,
    inspected: updates.inspected !== undefined ? Boolean(updates.inspected) : current.inspected,
    installedQty,
    note: updates.note !== undefined ? optionalString(updates.note, 'Ghi chú') : current.note
  };
}

/**
 * Update Step 3 installation classification (Có LĐ / Không LĐ) and originType on an allocation.
 * @param {string} allocationId
 * @param {{ requiresInstallation?: boolean, originType?: string }} patch
 * @param {Array<Record<string, any>>} existingAllocations
 * @returns {Record<string, any>}
 */
export function updateAllocationClassification(allocationId, patch, existingAllocations = []) {
  const targetId = requireNonEmptyString(allocationId, 'ID phân bổ');
  const updates = requireObject(patch, 'cập nhật phân loại lắp đặt');
  if (!Array.isArray(existingAllocations)) {
    throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, 'Danh sách phân bổ không hợp lệ.');
  }

  const current = existingAllocations.find((item) => item && item.id === targetId);
  if (!current) {
    throw new DomainError(ERROR_CODES.ENTITY_NOT_FOUND, 404, `Không tìm thấy phân bổ "${targetId}".`);
  }

  let requiresInstallation = current.requiresInstallation !== undefined
    ? Boolean(current.requiresInstallation)
    : true;
  if (updates.requiresInstallation !== undefined) {
    if (typeof updates.requiresInstallation !== 'boolean') {
      throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, 'Phân loại Có LĐ / Không LĐ phải là giá trị boolean.');
    }
    requiresInstallation = updates.requiresInstallation;
  }

  const originType = updates.originType !== undefined
    ? validateOriginType(updates.originType)
    : (current.originType || ORIGIN_TYPES.DOMESTIC_VN);

  return {
    ...current,
    requiresInstallation,
    originType
  };
}

/**
 * Roll up assigned equipment quantities from leaf nodes to any ancestor node.
 * @param {string} nodeId
 * @param {Array<Record<string, any>>} nodes
 * @param {Array<Record<string, any>>} allocations
 * @param {Array<Record<string, any>>} products
 * @returns {{ nodeId: string, isDirect: boolean, leafCount: number, totalQty: number, items: Array<Record<string, any>> }}
 */
export function rollupEquipmentsByLocation(nodeId, nodes = [], allocations = [], products = []) {
  const targetId = requireNonEmptyString(nodeId, 'ID địa điểm');
  const targetNode = nodes.find((node) => node.id === targetId);
  if (!targetNode) {
    throw new DomainError(ERROR_CODES.ENTITY_NOT_FOUND, 404, `Không tìm thấy địa điểm "${targetId}".`);
  }

  const projectNodes = nodes.filter((node) => node.projectId === targetNode.projectId && node.active !== false);
  const directLeaf = isLeafLocation(targetId, projectNodes);
  const scopeLeafIds = directLeaf
    ? [targetId]
    : getDescendantIds(targetId, projectNodes).filter((id) => isLeafLocation(id, projectNodes));

  const leafSet = new Set(scopeLeafIds);
  const nodeMap = new Map(projectNodes.map((node) => [node.id, node]));
  const productMap = new Map(products.map((product) => [product.id, product]));
  const merged = new Map();

  for (const allocation of allocations) {
    if (allocation.projectId !== targetNode.projectId) {
      continue;
    }
    const product = productMap.get(allocation.productId);
    if (!product) {
      continue;
    }

    for (const site of allocation.siteAllocations || []) {
      if (!leafSet.has(site.locationNodeId)) {
        continue;
      }
      if (!merged.has(product.id)) {
        merged.set(product.id, {
          productId: product.id,
          sku: product.sku,
          name: product.name,
          category: product.category,
          unit: product.unit,
          unitPriceVat: allocation.unitPriceVat ?? product.unitPriceVat,
          qty: 0,
          amount: 0,
          sources: []
        });
      }
      const entry = merged.get(product.id);
      entry.qty += site.qty;
      entry.amount = entry.qty * entry.unitPriceVat;
      const leafNode = nodeMap.get(site.locationNodeId);
      entry.sources.push({
        locationNodeId: site.locationNodeId,
        locationName: leafNode ? leafNode.name : site.locationNodeId,
        qty: site.qty,
        note: site.note || ''
      });
    }
  }

  const items = Array.from(merged.values());
  const totalQty = items.reduce((sum, item) => sum + item.qty, 0);

  return {
    nodeId: targetId,
    isDirect: directLeaf,
    leafCount: scopeLeafIds.length,
    totalQty,
    items
  };
}
