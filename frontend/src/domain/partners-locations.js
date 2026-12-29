import {
  DomainError,
  ERROR_CODES,
  optionalString,
  requireNonEmptyString,
  requireObject
} from './errors.js';

export const PARTNER_TYPES = Object.freeze({
  CONTRACTOR: 'CONTRACTOR',
  SUPPLIER: 'SUPPLIER',
  INSTALLER: 'INSTALLER',
  CARRIER: 'CARRIER'
});

export const PARTNER_CONTACT_TYPES = Object.freeze({
  MANAGER: 'MANAGER',
  DRIVER: 'DRIVER',
  CO_CQ: 'CO_CQ'
});

export const LOCATION_CONTACT_TYPES = Object.freeze({
  MANAGER: 'MANAGER',
  RECEIVER: 'RECEIVER'
});

export function splitPartnerContacts(contacts = []) {
  const safe = Array.isArray(contacts) ? contacts.filter(Boolean) : [];
  const managers = [];
  const drivers = [];
  const coCqs = [];
  for (const c of safe) {
    const role = String(c.contactRole || '').toUpperCase();
    const entry = { contactName: c.contactName || '', phone: c.phone || '' };
    if (role === PARTNER_CONTACT_TYPES.DRIVER) {
      drivers.push(entry);
    } else if (role === PARTNER_CONTACT_TYPES.CO_CQ) {
      coCqs.push(entry);
    } else {
      managers.push(entry);
    }
  }
  return { managers, drivers, coCqs };
}

export function formatPartnerCoCqContacts(partner) {
  if (!partner || !Array.isArray(partner.contacts)) return '';
  const { coCqs } = splitPartnerContacts(partner.contacts);
  return coCqs
    .map((c) => {
      const name = String(c.contactName || '').trim();
      const phone = String(c.phone || '').trim();
      if (!name && !phone) return '';
      if (name === 'Phụ trách CO, CQ' && phone) return phone;
      if (name && phone) return `${name} (${phone})`;
      return name || phone;
    })
    .filter(Boolean)
    .join(', ');
}

export function splitLocationContacts(contacts = []) {
  const safe = Array.isArray(contacts) ? contacts.filter(Boolean) : [];
  const managers = [];
  const receivers = [];
  for (const c of safe) {
    const role = String(c.contactRole || '').toUpperCase();
    if (role === LOCATION_CONTACT_TYPES.MANAGER || role.includes('QUẢN LÝ') || role.includes('HIỆU TRƯỞNG')) {
      managers.push({ contactName: c.contactName || '', phone: c.phone || '' });
    } else {
      receivers.push({ contactName: c.contactName || '', phone: c.phone || '' });
    }
  }
  return { managers, receivers };
}

export const LOCATION_LEVELS = Object.freeze({
  AREA: 'AREA',
  SCHOOL: 'SCHOOL',
  BRANCH: 'BRANCH',
  FACILITY: 'FACILITY',
  ROOM: 'ROOM'
});

function normalizeContacts(contacts) {
  if (contacts === undefined || contacts === null) {
    return [];
  }
  if (!Array.isArray(contacts)) {
    throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, 'Danh sách người liên hệ phải là mảng.');
  }
  return contacts.map((contact) => {
    const entry = requireObject(contact, 'người liên hệ');
    return {
      contactName: requireNonEmptyString(entry.contactName, 'Tên người liên hệ'),
      contactRole: optionalString(entry.contactRole, 'Chức vụ người liên hệ'),
      phone: optionalString(entry.phone, 'Số điện thoại liên hệ')
    };
  });
}

/**
 * Create a catalog partner (Contractor, Supplier, or Installer).
 * @param {unknown} input
 * @param {Array<Record<string, any>>} existingPartners
 * @returns {Record<string, any>}
 */
export function createPartner(input, existingPartners = []) {
  const data = requireObject(input, 'đối tác');
  const type = requireNonEmptyString(data.type, 'Loại đối tác').toUpperCase();
  if (!Object.prototype.hasOwnProperty.call(PARTNER_TYPES, type)) {
    throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, `Loại đối tác "${type}" không hợp lệ.`);
  }

  const code = requireNonEmptyString(data.code, 'Mã đối tác').toUpperCase();
  const name = requireNonEmptyString(data.name, 'Tên đối tác');
  const duplicate = existingPartners.some(
    (partner) => partner.type === type && partner.code.trim().toUpperCase() === code
  );
  if (duplicate) {
    throw new DomainError(
      ERROR_CODES.DUPLICATE_CODE,
      409,
      `Mã đối tác "${code}" đã tồn tại trong nhóm ${type}.`
    );
  }

  const id = data.id
    ? requireNonEmptyString(data.id, 'ID đối tác')
    : `par-${Date.now()}-${existingPartners.length + 1}`;

  return {
    id,
    code,
    name,
    type,
    contacts: normalizeContacts(data.contacts),
    paymentAccount: optionalString(data.paymentAccount, 'Tài khoản đối tiền'),
    address: optionalString(data.address, 'Địa chỉ'),
    note: optionalString(data.note, 'Ghi chú'),
    active: data.active === undefined ? true : Boolean(data.active)
  };
}

/**
 * Update an existing partner record.
 * @param {string} partnerId
 * @param {unknown} patch
 * @param {Array<Record<string, any>>} existingPartners
 * @returns {Record<string, any>}
 */
export function updatePartner(partnerId, patch, existingPartners = []) {
  const targetId = requireNonEmptyString(partnerId, 'ID đối tác');
  const updates = requireObject(patch, 'cập nhật đối tác');
  const current = existingPartners.find((partner) => partner.id === targetId);
  if (!current) {
    throw new DomainError(ERROR_CODES.ENTITY_NOT_FOUND, 404, `Không tìm thấy đối tác "${targetId}".`);
  }

  const nextCode = updates.code !== undefined
    ? requireNonEmptyString(updates.code, 'Mã đối tác').toUpperCase()
    : current.code;

  const duplicate = existingPartners.some(
    (partner) =>
      partner.id !== targetId &&
      partner.type === current.type &&
      partner.code.trim().toUpperCase() === nextCode
  );
  if (duplicate) {
    throw new DomainError(ERROR_CODES.DUPLICATE_CODE, 409, `Mã đối tác "${nextCode}" đã tồn tại.`);
  }

  return {
    ...current,
    code: nextCode,
    name: updates.name !== undefined ? requireNonEmptyString(updates.name, 'Tên đối tác') : current.name,
    contacts: updates.contacts !== undefined ? normalizeContacts(updates.contacts) : current.contacts,
    paymentAccount: updates.paymentAccount !== undefined
      ? optionalString(updates.paymentAccount, 'Tài khoản đối tiền')
      : current.paymentAccount,
    address: updates.address !== undefined ? optionalString(updates.address, 'Địa chỉ') : current.address,
    note: updates.note !== undefined ? optionalString(updates.note, 'Ghi chú') : current.note,
    active: updates.active !== undefined ? Boolean(updates.active) : current.active
  };
}

/**
 * Validate that a referenced partner exists, is active, and matches the expected type.
 * @param {string} partnerId
 * @param {string} expectedType
 * @param {Array<Record<string, any>>} partners
 * @param {string} fieldLabel
 * @returns {Record<string, any>}
 */
export function assertValidPartnerReference(partnerId, expectedType, partners = [], fieldLabel = 'Đối tác') {
  const id = requireNonEmptyString(partnerId, fieldLabel);
  const partner = partners.find((item) => item.id === id);
  if (!partner) {
    throw new DomainError(ERROR_CODES.ENTITY_NOT_FOUND, 404, `${fieldLabel} "${id}" không tồn tại trong danh mục.`);
  }
  if (!partner.active) {
    throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, `${fieldLabel} "${partner.name}" đang bị vô hiệu hóa.`);
  }
  if (partner.type !== expectedType) {
    throw new DomainError(
      ERROR_CODES.PARTNER_TYPE_MISMATCH,
      409,
      `${fieldLabel} "${partner.name}" thuộc loại ${partner.type}, không đúng loại ${expectedType}.`
    );
  }
  return partner;
}

function assertNoLocationCycle(nodeId, parentId, nodes) {
  if (!parentId) {
    return;
  }
  if (parentId === nodeId) {
    throw new DomainError(
      ERROR_CODES.LOCATION_CYCLE_DETECTED,
      400,
      'Địa điểm không thể chọn chính nó làm cấp cha.'
    );
  }
  const nodeMap = new Map(nodes.map((node) => [node.id, node]));
  const visited = new Set([nodeId]);
  let cursor = parentId;

  while (cursor) {
    if (visited.has(cursor)) {
      throw new DomainError(
        ERROR_CODES.LOCATION_CYCLE_DETECTED,
        400,
        'Cấu hình cấp cha tạo thành vòng lặp trên cây địa điểm.'
      );
    }
    visited.add(cursor);
    const parent = nodeMap.get(cursor);
    cursor = parent ? parent.parentId : null;
  }
}

/**
 * Create a hierarchical LocationNode inside a project.
 * @param {unknown} input
 * @param {Array<Record<string, any>>} existingNodes
 * @returns {Record<string, any>}
 */
export function createLocationNode(input, existingNodes = []) {
  const data = requireObject(input, 'địa điểm triển khai');
  const projectId = requireNonEmptyString(data.projectId, 'Mã dự án');
  const name = requireNonEmptyString(data.name, 'Tên địa điểm');
  const code = requireNonEmptyString(data.code, 'Mã địa điểm').toUpperCase();
  const levelType = requireNonEmptyString(data.levelType, 'Cấp địa điểm').toUpperCase();

  if (!Object.prototype.hasOwnProperty.call(LOCATION_LEVELS, levelType)) {
    throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, `Cấp địa điểm "${levelType}" không hợp lệ.`);
  }

  const duplicate = existingNodes.some(
    (node) => node.projectId === projectId && node.code.trim().toUpperCase() === code
  );
  if (duplicate) {
    throw new DomainError(
      ERROR_CODES.DUPLICATE_CODE,
      409,
      `Mã địa điểm "${code}" đã tồn tại trong dự án.`
    );
  }

  const parentId = data.parentId ? requireNonEmptyString(data.parentId, 'Cấp cha') : null;
  if (parentId) {
    const parent = existingNodes.find((node) => node.id === parentId && node.projectId === projectId);
    if (!parent) {
      throw new DomainError(ERROR_CODES.ENTITY_NOT_FOUND, 404, `Không tìm thấy cấp cha "${parentId}".`);
    }
  }

  const id = data.id
    ? requireNonEmptyString(data.id, 'ID địa điểm')
    : `loc-${Date.now()}-${existingNodes.length + 1}`;
  assertNoLocationCycle(id, parentId, existingNodes);

  return {
    id,
    projectId,
    parentId,
    code,
    name,
    levelType,
    contacts: normalizeContacts(data.contacts),
    address: optionalString(data.address, 'Địa chỉ'),
    note: optionalString(data.note, 'Ghi chú'),
    active: data.active === undefined ? true : Boolean(data.active)
  };
}

/**
 * Update an existing LocationNode and validate tree acyclicity.
 * @param {string} nodeId
 * @param {unknown} patch
 * @param {Array<Record<string, any>>} existingNodes
 * @returns {Record<string, any>}
 */
export function updateLocationNode(nodeId, patch, existingNodes = []) {
  const targetId = requireNonEmptyString(nodeId, 'ID địa điểm');
  const updates = requireObject(patch, 'cập nhật địa điểm');
  const current = existingNodes.find((node) => node.id === targetId);
  if (!current) {
    throw new DomainError(ERROR_CODES.ENTITY_NOT_FOUND, 404, `Không tìm thấy địa điểm "${targetId}".`);
  }

  const nextParentId = updates.parentId !== undefined
    ? (updates.parentId ? requireNonEmptyString(updates.parentId, 'Cấp cha') : null)
    : current.parentId;

  if (nextParentId) {
    const parentExists = existingNodes.some(
      (node) => node.id === nextParentId && node.projectId === current.projectId
    );
    if (!parentExists) {
      throw new DomainError(ERROR_CODES.ENTITY_NOT_FOUND, 404, `Không tìm thấy cấp cha "${nextParentId}".`);
    }
  }
  assertNoLocationCycle(targetId, nextParentId, existingNodes);

  const nextCode = updates.code !== undefined
    ? requireNonEmptyString(updates.code, 'Mã địa điểm').toUpperCase()
    : current.code;

  const duplicate = existingNodes.some(
    (node) =>
      node.id !== targetId &&
      node.projectId === current.projectId &&
      node.code.trim().toUpperCase() === nextCode
  );
  if (duplicate) {
    throw new DomainError(ERROR_CODES.DUPLICATE_CODE, 409, `Mã địa điểm "${nextCode}" đã tồn tại.`);
  }

  return {
    ...current,
    parentId: nextParentId,
    code: nextCode,
    name: updates.name !== undefined ? requireNonEmptyString(updates.name, 'Tên địa điểm') : current.name,
    contacts: updates.contacts !== undefined ? normalizeContacts(updates.contacts) : current.contacts,
    address: updates.address !== undefined ? optionalString(updates.address, 'Địa chỉ') : current.address,
    note: updates.note !== undefined ? optionalString(updates.note, 'Ghi chú') : current.note,
    active: updates.active !== undefined ? Boolean(updates.active) : current.active
  };
}

/**
 * Return ordered ancestor-to-node path for breadcrumbs.
 * @param {string} nodeId
 * @param {Array<Record<string, any>>} nodes
 * @returns {Array<Record<string, any>>}
 */
export function getLocationPath(nodeId, nodes = []) {
  const id = requireNonEmptyString(nodeId, 'ID địa điểm');
  const nodeMap = new Map(nodes.map((node) => [node.id, node]));
  const path = [];
  const visited = new Set();
  let cursor = nodeMap.get(id);

  while (cursor && !visited.has(cursor.id)) {
    visited.add(cursor.id);
    path.unshift(cursor);
    cursor = cursor.parentId ? nodeMap.get(cursor.parentId) : null;
  }
  return path;
}

/**
 * Collect all descendant node IDs under a given nodeId.
 * @param {string} nodeId
 * @param {Array<Record<string, any>>} nodes
 * @returns {string[]}
 */
export function getDescendantIds(nodeId, nodes = []) {
  const id = requireNonEmptyString(nodeId, 'ID địa điểm');
  const childrenByParent = new Map();
  for (const node of nodes) {
    if (!node.parentId) {
      continue;
    }
    if (!childrenByParent.has(node.parentId)) {
      childrenByParent.set(node.parentId, []);
    }
    childrenByParent.get(node.parentId).push(node.id);
  }

  const descendants = [];
  const queue = [...(childrenByParent.get(id) || [])];
  while (queue.length > 0) {
    const childId = queue.shift();
    descendants.push(childId);
    const grandChildren = childrenByParent.get(childId) || [];
    queue.push(...grandChildren);
  }
  return descendants;
}

/**
 * Check whether a location node has no active child nodes.
 * @param {string} nodeId
 * @param {Array<Record<string, any>>} nodes
 * @returns {boolean}
 */
export function isLeafLocation(nodeId, nodes = []) {
  return !nodes.some((node) => node.parentId === nodeId && node.active !== false);
}

/**
 * List all leaf location nodes within a project.
 * @param {string} projectId
 * @param {Array<Record<string, any>>} nodes
 * @returns {Array<Record<string, any>>}
 */
export function getLeafLocations(projectId, nodes = []) {
  const targetProjectId = requireNonEmptyString(projectId, 'Mã dự án');
  const projectNodes = nodes.filter((node) => node.projectId === targetProjectId && node.active !== false);
  return projectNodes.filter((node) => isLeafLocation(node.id, projectNodes));
}
