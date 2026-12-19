import {
  DomainError,
  ERROR_CODES,
  requireNonEmptyString,
  requireObject
} from './errors.js';
import { ORIGIN_TYPES, PRODUCT_CATEGORIES } from './products.js';
import { FULFILLMENT_STATUSES } from './allocations.js';

export const BOM_IMPORT_MODES = Object.freeze({
  APPEND: 'append',
  REPLACE: 'replace'
});

const HEADER_SCAN_LIMIT = 10;
const DEFAULT_UNIT = 'Chiếc';
const VALID_IMPORT_MODES = Object.values(BOM_IMPORT_MODES);

const TOTAL_ROW_PREFIXES = ['tong cong', 'tong', 'cong', 'total', 'sub total', 'subtotal'];
const IMPORTED_KEYWORDS = [
  'nhap khau', 'imported', 'samsung', 'sony', 'lg', 'panasonic', 'daikin', 'epson',
  'casper', 'sharp', 'toshiba', 'mitsubishi', 'acer', 'asus', 'dell', 'hp', 'lenovo',
  'canon', 'brother', 'jbl', 'bosch', 'philips', 'hitachi', 'intel', 'apple'
];
const NON_INSTALL_KEYWORDS = [
  'chan', 'man', 'goi', 'ga', 'dem', 'tham', 'y te', 'bong bang', 'nhiet ke', 'can',
  'bat', 'dia', 'thia', 'coc', 'khay', 'xoong', 'noi', 'chao', 'dao', 'thot', 'dung cu',
  'do choi', 'sach', 'vo', 'but', 'phan', 'bong da', 'cau long', 'ao', 'quan', 'dep',
  'khau trang', 'xa phong', 'tui', 'thung rac', 'choi', 'cay lau'
];

/**
 * Normalize Vietnamese text to lowercase ASCII for resilient column & keyword matching.
 * @param {unknown} value
 * @returns {string}
 */
export function normalizeViText(value) {
  if (value === null || value === undefined) {
    return '';
  }
  return String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Infer product category from name.
 * @param {string} name
 * @returns {string}
 */
export function inferCategory(name) {
  const n = normalizeViText(name);
  if (n.includes('tivi') || n.includes('tv') || n.includes('man hinh')) return PRODUCT_CATEGORIES.TV;
  if (n.includes('dieu hoa') || n.includes('tu lanh') || n.includes('quat') || n.includes('may lanh')) return PRODUCT_CATEGORIES.DIEN_LANH;
  if (n.includes('bep') || n.includes('tu com') || n.includes('tu say') || n.includes('inox') || n.includes('noi') || n.includes('khay')) return PRODUCT_CATEGORIES.BEP;
  if (n.includes('may tinh') || n.includes('laptop') || n.includes('may in') || n.includes('may chieu') || n.includes('loa') || n.includes('micro')) return PRODUCT_CATEGORIES.CNTT;
  if (n.includes('y te') || n.includes('nhiet ke') || n.includes('tu thuoc') || n.includes('can suc khoe')) return PRODUCT_CATEGORIES.Y_TE;
  if (n.includes('ban') || n.includes('ghe') || n.includes('tu') || n.includes('gia') || n.includes('giuong') || n.includes('bang')) return PRODUCT_CATEGORIES.NOI_THAT;
  return PRODUCT_CATEGORIES.KHAC;
}

/**
 * Infer origin type (IMPORTED vs DOMESTIC_VN) from explicit column or product name.
 * @param {string} name
 * @param {string} originHint
 * @returns {string}
 */
export function inferOriginType(name, originHint = '') {
  const combined = `${normalizeViText(originHint)} ${normalizeViText(name)}`.trim();
  if (combined.includes('viet nam') || combined.includes('sx tai vn') || combined.includes('domestic_vn') || combined === 'vn') {
    return ORIGIN_TYPES.DOMESTIC_VN;
  }
  if (IMPORTED_KEYWORDS.some((kw) => combined.includes(kw))) {
    return ORIGIN_TYPES.IMPORTED;
  }
  return ORIGIN_TYPES.DOMESTIC_VN;
}

/**
 * Infer whether an item requires installation (Có LĐ) vs direct handover (Không LĐ).
 * @param {string} name
 * @param {string} installHint
 * @returns {boolean}
 */
export function inferRequiresInstallation(name, installHint = '') {
  const hint = normalizeViText(installHint);
  if (hint) {
    if (hint.includes('khong') || hint === 'no' || hint === 'false' || hint === '0' || hint === 'kld') {
      return false;
    }
    if (hint.includes('co') || hint === 'yes' || hint === 'true' || hint === '1' || hint === 'cld') {
      return true;
    }
  }
  const n = normalizeViText(name);
  if (NON_INSTALL_KEYWORDS.some((kw) => n.includes(kw))) {
    return false;
  }
  return true;
}

function parseFlexibleNumber(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw;
  }
  if (raw === null || raw === undefined) {
    return NaN;
  }
  const cleaned = String(raw).trim().replace(/[đd₫\s]/gi, '');
  if (!cleaned) {
    return NaN;
  }
  // Remove thousand separators like 1.200 or 1,200 when followed by 3 digits
  const noThousands = cleaned.replace(/[.,](?=\d{3}(?:[^\d]|$))/g, '').replace(',', '.');
  const num = Number(noThousands);
  return Number.isFinite(num) ? num : NaN;
}

function splitDelimitedLine(line, delimiter) {
  const cells = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  cells.push(current.trim());
  return cells;
}

function detectDelimiter(lines) {
  const sample = lines.slice(0, HEADER_SCAN_LIMIT).join('\n');
  const tabCount = (sample.match(/\t/g) || []).length;
  const semiCount = (sample.match(/;/g) || []).length;
  const commaCount = (sample.match(/,/g) || []).length;
  if (tabCount >= semiCount && tabCount >= commaCount && tabCount > 0) return '\t';
  if (semiCount > commaCount && semiCount > 0) return ';';
  return ',';
}

function matchColumnKey(headerCell) {
  const h = normalizeViText(headerCell);
  if (!h) return null;
  if (h.includes('ten') || h.includes('san pham') || h.includes('thiet bi') || h.includes('hang hoa') || h === 'name' || h === 'item') {
    return 'name';
  }
  if (h === 'ma' || h.includes('sku') || h.includes('ky ma hieu') || h.includes('ma hang') || h.includes('model') || h === 'code') {
    return 'sku';
  }
  if (h === 'dvt' || h.includes('don vi') || h === 'unit') {
    return 'unit';
  }
  if (h === 'sl' || h.includes('so luong') || h.includes('khoi luong') || h === 'qty' || h === 'quantity') {
    return 'qty';
  }
  if (h.includes('dia diem') || h.includes('truong') || h.includes('diem') || h.includes('noi giao') || h.includes('location')) {
    return 'location';
  }
  if (h.includes('nguon goc') || h.includes('xuat xu') || h.includes('origin')) {
    return 'origin';
  }
  if (h.includes('lap dat') || h.includes('phan loai ld') || h === 'ld' || h.includes('install')) {
    return 'install';
  }
  if (h.includes('ghi chu') || h === 'note') {
    return 'note';
  }
  return null;
}

function findHeaderRow(rows) {
  const limit = Math.min(rows.length, HEADER_SCAN_LIMIT);
  for (let r = 0; r < limit; r += 1) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;
    const mapping = {};
    row.forEach((cell, idx) => {
      const key = matchColumnKey(cell);
      if (key && mapping[key] === undefined) {
        mapping[key] = idx;
      }
    });
    if (mapping.name !== undefined && mapping.qty !== undefined) {
      return { headerIndex: r, mapping };
    }
  }
  return null;
}

function isTotalOrSummaryRow(cells) {
  const joined = normalizeViText(cells.slice(0, 3).join(' '));
  if (!joined) return true;
  return TOTAL_ROW_PREFIXES.some((prefix) => joined === prefix || joined.startsWith(`${prefix} `));
}

function resolveLocationNodeId(rawLocation, locations = []) {
  const normalized = normalizeViText(rawLocation);
  if (!normalized || !Array.isArray(locations) || locations.length === 0) {
    return null;
  }
  const exact = locations.find(
    (loc) =>
      loc &&
      (normalizeViText(loc.name) === normalized || normalizeViText(loc.code) === normalized)
  );
  if (exact) return exact.id;

  const partial = locations.find(
    (loc) =>
      loc &&
      (normalizeViText(loc.name).includes(normalized) || normalized.includes(normalizeViText(loc.name)))
  );
  return partial ? partial.id : null;
}

function buildAutoSku(name, index) {
  const words = normalizeViText(name)
    .replace(/[^a-z0-9\s]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .map((w) => w.slice(0, 3).toUpperCase());
  const prefix = words.length > 0 ? words.join('') : 'ITEM';
  return `${prefix}-${String(index + 1).padStart(3, '0')}`;
}

/**
 * Parse a 2D array of spreadsheet cells into validated Project BOM rows (progress-focused, no pricing required).
 * @param {Array<Array<unknown>>} rawRows
 * @param {{ locations?: Array<Record<string, any>> }} options
 */
export function parseProjectBomRows(rawRows, { locations = [] } = {}) {
  if (!Array.isArray(rawRows) || rawRows.length === 0) {
    throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, 'Dữ liệu bảng kê Excel trống hoặc không hợp lệ.');
  }

  const detected = findHeaderRow(rawRows);
  if (!detected) {
    throw new DomainError(
      ERROR_CODES.INVALID_INPUT,
      400,
      'Không tìm thấy dòng tiêu đề hợp lệ (cần tối thiểu cột "Tên hàng hóa" và cột "Số lượng").'
    );
  }

  const { headerIndex, mapping } = detected;
  const validRows = [];
  const errorRows = [];

  for (let i = headerIndex + 1; i < rawRows.length; i += 1) {
    const row = Array.isArray(rawRows[i]) ? rawRows[i] : [];
    const hasAnyValue = row.some((c) => c !== null && c !== undefined && String(c).trim() !== '');
    if (!hasAnyValue || isTotalOrSummaryRow(row)) {
      continue;
    }

    const rowNumber = i + 1;
    const name = String(row[mapping.name] ?? '').trim();
    const rawQty = row[mapping.qty];
    const qty = parseFlexibleNumber(rawQty);

    if (!name) {
      errorRows.push({ rowNumber, reason: 'Thiếu tên hàng hóa / thiết bị.' });
      continue;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      errorRows.push({ rowNumber, name, reason: `Số lượng "${rawQty ?? ''}" phải là số dương > 0.` });
      continue;
    }

    const rawSku = mapping.sku !== undefined ? String(row[mapping.sku] ?? '').trim() : '';
    const rawUnit = mapping.unit !== undefined ? String(row[mapping.unit] ?? '').trim() : '';
    const rawLoc = mapping.location !== undefined ? String(row[mapping.location] ?? '').trim() : '';
    const rawOrigin = mapping.origin !== undefined ? String(row[mapping.origin] ?? '').trim() : '';
    const rawInstall = mapping.install !== undefined ? String(row[mapping.install] ?? '').trim() : '';
    const note = mapping.note !== undefined ? String(row[mapping.note] ?? '').trim() : '';

    validRows.push({
      rowNumber,
      name,
      sku: (rawSku || buildAutoSku(name, validRows.length)).toUpperCase(),
      unit: rawUnit || DEFAULT_UNIT,
      qty: Math.round(qty),
      category: inferCategory(name),
      originType: inferOriginType(name, rawOrigin),
      requiresInstallation: inferRequiresInstallation(name, rawInstall),
      locationLabel: rawLoc,
      locationNodeId: resolveLocationNodeId(rawLoc, locations),
      note
    });
  }

  const totalQty = validRows.reduce((sum, r) => sum + r.qty, 0);
  const installCount = validRows.filter((r) => r.requiresInstallation).length;

  return {
    validRows,
    errorRows,
    summary: {
      totalRows: validRows.length,
      errorCount: errorRows.length,
      totalQty,
      installCount,
      nonInstallCount: validRows.length - installCount
    }
  };
}

/**
 * Parse CSV, TSV, or directly pasted Excel text into validated Project BOM rows.
 * @param {string} rawText
 * @param {{ locations?: Array<Record<string, any>> }} options
 */
export function parseProjectBomText(rawText, options = {}) {
  const text = requireNonEmptyString(rawText, 'Nội dung bảng kê Excel/CSV').replace(/^\uFEFF/, '');
  const lines = text.split(/\r?\n/);
  const delimiter = detectDelimiter(lines);
  const rows = lines.map((line) => splitDelimitedLine(line, delimiter));
  return parseProjectBomRows(rows, options);
}

/**
 * Build a ready-to-download UTF-8 BOM CSV template tailored for Excel in Vietnam.
 * Focused strictly on operational progress (no accounting price columns).
 * @returns {string}
 */
export function buildProjectBomCsvTemplate() {
  const header = 'STT,Tên hàng hóa,Ký mã hiệu,ĐVT,Số lượng,Điểm triển khai,Nguồn gốc,Phân loại LĐ,Ghi chú';
  const rows = [
    '1,Smart Tivi Samsung 65 inch,TV-SS65,Chiếc,10,Trường MN Yên Bài,Nhập khẩu,Có LĐ,Treo tường phòng học',
    '2,Chăn bông học sinh bán trú,CM-VN01,Bộ,50,Trường TH Vân Hòa,SX tại VN,Không LĐ,Giao trực tiếp điểm trường',
    '3,Tủ nấu cơm công nghiệp Inox 12 khay,BEP-TC12,Chiếc,2,Trường MN Yên Bài,SX tại VN,Có LĐ,Cần đấu điện 3 pha'
  ];
  return `\uFEFF${[header, ...rows].join('\r\n')}\r\n`;
}

/**
 * Apply parsed BOM rows into a project's products & allocations cleanly (pure function).
 * Sets unitPriceVat to 0 by default so operational tracking stays decoupled from accounting.
 * @param {{ products?: Array<any>, allocations?: Array<any>, locations?: Array<any> }} state
 * @param {string} projectId
 * @param {Array<Record<string, any>>} rows
 * @param {{ mode?: 'append' | 'replace' }} options
 */
export function applyProjectBomImport(state, projectId, rows, { mode = BOM_IMPORT_MODES.APPEND } = {}) {
  const data = requireObject(state, 'trạng thái dự án');
  const targetProjectId = requireNonEmptyString(projectId, 'Mã dự án');
  if (!VALID_IMPORT_MODES.includes(mode)) {
    throw new DomainError(ERROR_CODES.INVALID_ENUM_VALUE, 400, `Chế độ import "${mode}" không hợp lệ.`);
  }
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, 'Danh sách mặt hàng import phải có ít nhất 1 dòng hợp lệ.');
  }

  const nextProducts = Array.isArray(data.products) ? [...data.products] : [];
  const otherAllocations = Array.isArray(data.allocations)
    ? data.allocations.filter((a) => a && a.projectId !== targetProjectId)
    : [];
  const currentProjectAllocs = mode === BOM_IMPORT_MODES.REPLACE
    ? []
    : (Array.isArray(data.allocations) ? data.allocations.filter((a) => a && a.projectId === targetProjectId) : []);

  const projectLocations = (data.locations || []).filter((l) => l && l.projectId === targetProjectId && l.active !== false);
  const fallbackLeaf = projectLocations.find((l) => !projectLocations.some((child) => child.parentId === l.id)) || projectLocations[0] || null;

  const productBySku = new Map(nextProducts.map((p) => [String(p.sku || '').toUpperCase(), p]));
  const allocByProductId = new Map(currentProjectAllocs.map((a) => [a.productId, a]));

  let importedCount = 0;
  let updatedCount = 0;

  rows.forEach((row, idx) => {
    const name = requireNonEmptyString(row.name, 'Tên hàng hóa');
    const sku = (row.sku ? String(row.sku).trim() : buildAutoSku(name, idx)).toUpperCase();
    const qty = Number(row.qty);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, `Số lượng mặt hàng "${name}" phải > 0.`);
    }

    const originType = row.originType === ORIGIN_TYPES.IMPORTED ? ORIGIN_TYPES.IMPORTED : ORIGIN_TYPES.DOMESTIC_VN;
    const requiresInstallation = row.requiresInstallation !== undefined ? Boolean(row.requiresInstallation) : inferRequiresInstallation(name);
    const category = row.category || inferCategory(name);
    const unit = row.unit || DEFAULT_UNIT;
    const locationNodeId = row.locationNodeId || (fallbackLeaf ? fallbackLeaf.id : null);

    let product = productBySku.get(sku);
    if (!product) {
      product = {
        id: `prod-imp-${Date.now()}-${idx + 1}`,
        sku,
        name,
        category,
        unit,
        unitPriceVat: 0,
        originType,
        defaultRequiresInstallation: requiresInstallation,
        brand: '',
        specs: row.note || '',
        active: true
      };
      nextProducts.push(product);
      productBySku.set(sku, product);
    }

    const existingAlloc = allocByProductId.get(product.id);
    const siteAllocations = locationNodeId ? [{ locationNodeId, qty }] : [];

    if (existingAlloc) {
      const updated = {
        ...existingAlloc,
        totalQty: qty,
        originType,
        requiresInstallation,
        siteAllocations: siteAllocations.length > 0 ? siteAllocations : existingAlloc.siteAllocations
      };
      allocByProductId.set(product.id, updated);
      updatedCount += 1;
    } else {
      const created = {
        id: `alloc-imp-${Date.now()}-${idx + 1}`,
        projectId: targetProjectId,
        productId: product.id,
        totalQty: qty,
        receivedQty: 0,
        installedQty: 0,
        unitPriceVat: 0,
        originType,
        requiresInstallation,
        fulfillmentStatus: FULFILLMENT_STATUSES.PENDING_PURCHASE,
        siteAllocations
      };
      allocByProductId.set(product.id, created);
      importedCount += 1;
    }
  });

  const mergedProjectAllocs = Array.from(allocByProductId.values());
  return {
    products: nextProducts,
    allocations: [...otherAllocations, ...mergedProjectAllocs],
    importedCount,
    updatedCount
  };
}
