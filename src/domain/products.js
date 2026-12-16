import {
  DomainError,
  ERROR_CODES,
  optionalString,
  requireNonEmptyString,
  requireNumber,
  requireObject
} from './errors.js';
import { PARTNER_TYPES, assertValidPartnerReference } from './partners-locations.js';

export const PRODUCT_CATEGORIES = Object.freeze({
  TV: 'Tivi & Màn hình',
  AT: 'Âm thanh',
  'G-B': 'Bàn ghế & Nội thất',
  'ĐL': 'Điện lạnh & Gia dụng',
  BEP: 'Thiết bị Bếp Inox',
  SAT: 'Tủ sắt & Giá kệ',
  MT: 'Máy tính & CNTT',
  YTE: 'Thiết bị Y tế',
  KHAC: 'Hàng hóa khác'
});

export const ORIGIN_TYPES = Object.freeze({
  IMPORTED: 'IMPORTED',
  DOMESTIC_VN: 'DOMESTIC_VN'
});

const VALID_ORIGIN_TYPES = Object.values(ORIGIN_TYPES);

export function validateOriginType(originType) {
  const normalized = requireNonEmptyString(originType, 'Nguồn gốc hàng hóa').toUpperCase();
  if (!VALID_ORIGIN_TYPES.includes(normalized)) {
    throw new DomainError(
      ERROR_CODES.INVALID_ENUM_VALUE,
      400,
      `Nguồn gốc hàng hóa "${normalized}" không hợp lệ (chỉ chấp nhận IMPORTED hoặc DOMESTIC_VN).`
    );
  }
  return normalized;
}

function validateCategory(category) {
  const normalized = requireNonEmptyString(category, 'Nhóm hàng').toUpperCase();
  if (!Object.prototype.hasOwnProperty.call(PRODUCT_CATEGORIES, normalized)) {
    throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, `Nhóm hàng "${normalized}" không hợp lệ.`);
  }
  return normalized;
}

/**
 * Create a standardized catalog product aligned with the Excel template.
 * @param {unknown} input
 * @param {Array<Record<string, any>>} existingProducts
 * @param {Array<Record<string, any>>} partners
 * @returns {Record<string, any>}
 */
export function createProduct(input, existingProducts = [], partners = []) {
  const data = requireObject(input, 'sản phẩm');
  const sku = requireNonEmptyString(data.sku, 'Ký mã hiệu (SKU)').toUpperCase();
  const name = requireNonEmptyString(data.name, 'Tên hàng hóa');
  const category = validateCategory(data.category);
  const unit = requireNonEmptyString(data.unit, 'Đơn vị tính');
  const unitPriceVat = requireNumber(data.unitPriceVat, 'Đơn giá có VAT', 0, true);

  const duplicate = existingProducts.some((item) => item.sku.trim().toUpperCase() === sku);
  if (duplicate) {
    throw new DomainError(ERROR_CODES.DUPLICATE_CODE, 409, `Ký mã hiệu "${sku}" đã tồn tại.`);
  }

  let manufacturerId = null;
  if (data.manufacturerId) {
    const supplier = assertValidPartnerReference(
      data.manufacturerId,
      PARTNER_TYPES.SUPPLIER,
      partners,
      'Hãng sản xuất / NCC'
    );
    manufacturerId = supplier.id;
  }

  const id = data.id
    ? requireNonEmptyString(data.id, 'ID sản phẩm')
    : `prd-${Date.now()}-${existingProducts.length + 1}`;

  const originType = data.originType !== undefined && data.originType !== null && data.originType !== ''
    ? validateOriginType(data.originType)
    : ORIGIN_TYPES.DOMESTIC_VN;
  const defaultRequiresInstallation = data.defaultRequiresInstallation === undefined
    ? true
    : Boolean(data.defaultRequiresInstallation);

  return {
    id,
    sku,
    name,
    category,
    brand: optionalString(data.brand, 'Nhãn hiệu'),
    manufacturerId,
    origin: optionalString(data.origin, 'Xuất xứ'),
    originType,
    defaultRequiresInstallation,
    unit,
    unitPriceVat,
    note: optionalString(data.note, 'Ghi chú'),
    active: data.active === undefined ? true : Boolean(data.active)
  };
}

/**
 * Update an existing product record.
 * @param {string} productId
 * @param {unknown} patch
 * @param {Array<Record<string, any>>} existingProducts
 * @param {Array<Record<string, any>>} partners
 * @returns {Record<string, any>}
 */
export function updateProduct(productId, patch, existingProducts = [], partners = []) {
  const targetId = requireNonEmptyString(productId, 'ID sản phẩm');
  const updates = requireObject(patch, 'cập nhật sản phẩm');
  const current = existingProducts.find((item) => item.id === targetId);
  if (!current) {
    throw new DomainError(ERROR_CODES.ENTITY_NOT_FOUND, 404, `Không tìm thấy sản phẩm "${targetId}".`);
  }

  const nextSku = updates.sku !== undefined
    ? requireNonEmptyString(updates.sku, 'Ký mã hiệu (SKU)').toUpperCase()
    : current.sku;

  const duplicate = existingProducts.some(
    (item) => item.id !== targetId && item.sku.trim().toUpperCase() === nextSku
  );
  if (duplicate) {
    throw new DomainError(ERROR_CODES.DUPLICATE_CODE, 409, `Ký mã hiệu "${nextSku}" đã tồn tại.`);
  }

  let manufacturerId = current.manufacturerId;
  if (updates.manufacturerId !== undefined) {
    if (!updates.manufacturerId) {
      manufacturerId = null;
    } else {
      const supplier = assertValidPartnerReference(
        updates.manufacturerId,
        PARTNER_TYPES.SUPPLIER,
        partners,
        'Hãng sản xuất / NCC'
      );
      manufacturerId = supplier.id;
    }
  }

  const currentOriginType = current.originType || ORIGIN_TYPES.DOMESTIC_VN;
  const currentDefaultInstall = current.defaultRequiresInstallation !== undefined
    ? Boolean(current.defaultRequiresInstallation)
    : true;

  return {
    ...current,
    sku: nextSku,
    name: updates.name !== undefined ? requireNonEmptyString(updates.name, 'Tên hàng hóa') : current.name,
    category: updates.category !== undefined ? validateCategory(updates.category) : current.category,
    brand: updates.brand !== undefined ? optionalString(updates.brand, 'Nhãn hiệu') : current.brand,
    manufacturerId,
    origin: updates.origin !== undefined ? optionalString(updates.origin, 'Xuất xứ') : current.origin,
    originType: updates.originType !== undefined ? validateOriginType(updates.originType) : currentOriginType,
    defaultRequiresInstallation: updates.defaultRequiresInstallation !== undefined
      ? Boolean(updates.defaultRequiresInstallation)
      : currentDefaultInstall,
    unit: updates.unit !== undefined ? requireNonEmptyString(updates.unit, 'Đơn vị tính') : current.unit,
    unitPriceVat: updates.unitPriceVat !== undefined
      ? requireNumber(updates.unitPriceVat, 'Đơn giá có VAT', 0, true)
      : current.unitPriceVat,
    note: updates.note !== undefined ? optionalString(updates.note, 'Ghi chú') : current.note,
    active: updates.active !== undefined ? Boolean(updates.active) : current.active
  };
}

/**
 * Filter products by category, keyword, manufacturer, or active flag.
 * @param {Array<Record<string, any>>} products
 * @param {{ category?: string, keyword?: string, manufacturerId?: string, activeOnly?: boolean }} criteria
 * @returns {Array<Record<string, any>>}
 */
export function filterProducts(products = [], criteria = {}) {
  const normalizedKeyword = typeof criteria.keyword === 'string'
    ? criteria.keyword.trim().toLowerCase()
    : '';

  return products.filter((item) => {
    if (criteria.activeOnly && !item.active) {
      return false;
    }
    if (criteria.category && item.category !== criteria.category) {
      return false;
    }
    if (criteria.manufacturerId && item.manufacturerId !== criteria.manufacturerId) {
      return false;
    }
    if (normalizedKeyword) {
      const haystack = `${item.name} ${item.sku} ${item.brand || ''}`.toLowerCase();
      if (!haystack.includes(normalizedKeyword)) {
        return false;
      }
    }
    return true;
  });
}
