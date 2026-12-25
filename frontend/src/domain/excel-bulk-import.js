import { DomainError, ERROR_CODES, requireNonEmptyString } from './errors.js';
import { normalizeViText } from './project-bom-import.js';
import { ORIGIN_SCOPES, PROCUREMENT_ROLES } from './fulfillment-procurement.js';
import {
  buildDistributionDraftsFromBatch,
  deriveProcurementDefaultsFromItems,
  getReadyToDistributeBatches,
  getUnprocuredAllocations
} from './fulfillment-pull-through.js';
import { LOCATION_LEVELS, PARTNER_TYPES, isLeafLocation } from './partners-locations.js';

export const IMPORT_ENTITY_TYPES = Object.freeze({
  PRODUCT: 'PRODUCT',
  PROCUREMENT: 'PROCUREMENT',
  DELIVERY: 'DELIVERY',
  CONSTRUCTION: 'CONSTRUCTION',
  LOCATION: 'LOCATION',
  PARTNER: 'PARTNER',
  USER: 'USER'
});

const VALID_ENTITY_TYPES = Object.values(IMPORT_ENTITY_TYPES);
const HEADER_SCAN_LIMIT = 10;
const PERCENT_MIN = 0;
const PERCENT_MAX = 100;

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

function parseNumberOrZero(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (raw === null || raw === undefined) return 0;
  const cleaned = String(raw).trim().replace(/[đd₫%\s]/gi, '');
  if (!cleaned) return 0;
  const normalized = cleaned.replace(/[.,](?=\d{3}(?:[^\d]|$))/g, '').replace(',', '.');
  const num = Number(normalized);
  return Number.isFinite(num) ? num : NaN;
}

function parseBooleanVi(raw, defaultValue = true) {
  const n = normalizeViText(raw);
  if (!n) return defaultValue;
  if (n.includes('khong') || n === 'no' || n === 'false' || n === '0' || n === 'kld') return false;
  if (n.includes('co') || n === 'yes' || n === 'true' || n === '1' || n === 'cld') return true;
  return defaultValue;
}

function parseOriginScope(raw) {
  const n = normalizeViText(raw);
  if (n.includes('hon hop') || n === 'mixed') return ORIGIN_SCOPES.MIXED;
  if (n.includes('nhap khau') || n === 'imported') return ORIGIN_SCOPES.IMPORTED;
  return ORIGIN_SCOPES.DOMESTIC_VN;
}

function parseProcurementRole(raw) {
  const n = normalizeViText(raw);
  if (n.includes('ke toan') || n === 'ke_toan_mua_hang') return PROCUREMENT_ROLES.KE_TOAN_MUA_HANG;
  return PROCUREMENT_ROLES.NGUOI_MUA_HANG;
}

function parseTaxTypeVi(raw) {
  const n = normalizeViText(raw);
  if (!n || n.includes('khong') || n === 'khong_co') return 'KHONG_CO';
  if (n === '2' || n === 'tt' || n.includes('truc tiep') || n === 'truc_tiep') return 'TRUC_TIEP';
  if (n === '1' || n === 'vat' || n.includes('vat') || n.includes('co thue')) return 'VAT';
  return 'VAT';
}

function parseExcelCheckFlag(raw) {
  const n = normalizeViText(raw);
  if (!n) return false;
  return n === 'x' || n === '1' || n === 'co' || n === 'yes' || n === 'true';
}

function extractItemMetaFromMappedRow(row, mapping) {
  const taxType = parseTaxTypeVi(cellVal(row, mapping, 'taxType'));
  const expectedDocTypes = [];
  if (parseExcelCheckFlag(cellVal(row, mapping, 'docHdVao'))) expectedDocTypes.push('HD_VAO');
  if (
    parseExcelCheckFlag(cellVal(row, mapping, 'docCoCq')) ||
    parseExcelCheckFlag(cellVal(row, mapping, 'docCo')) ||
    parseExcelCheckFlag(cellVal(row, mapping, 'docCq'))
  ) {
    expectedDocTypes.push('CO_CQ');
  }
  if (parseExcelCheckFlag(cellVal(row, mapping, 'docGtcnxx'))) expectedDocTypes.push('GTCNXX');
  if (parseExcelCheckFlag(cellVal(row, mapping, 'docKhac'))) expectedDocTypes.push('KHAC');
  const hasWarranty = parseExcelCheckFlag(cellVal(row, mapping, 'hasWarranty'));
  return { taxType, expectedDocTypes, hasWarranty };
}

function parseLocationLevel(raw) {
  const n = normalizeViText(raw);
  if (n === 'area' || n.includes('xa') || n.includes('khu vuc')) return LOCATION_LEVELS.AREA;
  if (n === 'school' || n.includes('truong')) return LOCATION_LEVELS.SCHOOL;
  if (n === 'branch' || n.includes('phan hieu') || n.includes('nhanh')) return LOCATION_LEVELS.BRANCH;
  return LOCATION_LEVELS.FACILITY;
}

function parsePartnerType(raw) {
  const n = normalizeViText(raw);
  if (n === 'contractor' || n.includes('nha thau') || n.includes('lien danh')) return PARTNER_TYPES.CONTRACTOR;
  if (n === 'installer' || n.includes('tho') || n.includes('thi cong') || n.includes('lap dat')) return PARTNER_TYPES.INSTALLER;
  if (n === 'carrier' || n.includes('van chuyen') || n.includes('nha xe')) return PARTNER_TYPES.CARRIER;
  if (n === 'supplier' || n.includes('ncc') || n.includes('cung cap')) return PARTNER_TYPES.SUPPLIER;
  return null;
}

function findUser(raw, users = []) {
  const n = normalizeViText(raw);
  if (!n) return users[0] || null;
  return (
    users.find((u) => u && (normalizeViText(u.id) === n || normalizeViText(u.fullName) === n)) ||
    users.find((u) => u && normalizeViText(u.fullName).includes(n)) ||
    null
  );
}

function findPartnerByType(raw, type, partners = []) {
  const n = normalizeViText(raw);
  const scoped = partners.filter((p) => p && p.type === type && p.active !== false);
  if (!n) return null;
  return (
    scoped.find((p) => normalizeViText(p.code) === n || normalizeViText(p.name) === n || normalizeViText(p.id) === n) ||
    scoped.find((p) => normalizeViText(p.name).includes(n)) ||
    null
  );
}

function findLeafLocation(raw, locations = []) {
  const active = locations.filter((l) => l && l.active !== false);
  const leaves = active.filter((l) => isLeafLocation(l.id, active));
  const n = normalizeViText(raw);
  if (!n) return leaves[0] || null;
  return (
    leaves.find((l) => normalizeViText(l.code) === n || normalizeViText(l.name) === n || normalizeViText(l.id) === n) ||
    leaves.find((l) => normalizeViText(l.name).includes(n)) ||
    null
  );
}

const COLUMN_MATCHERS = {
  [IMPORT_ENTITY_TYPES.PROCUREMENT]: {
    required: ['code'],
    match(h) {
      if (h.includes('ma lo') || h === 'ma' || h === 'code') return 'code';
      if (h.includes('ten lo') || h === 'name') return 'batchName';
      if (h.includes('ma sp') || h.includes('allocation') || h === 'id sp') return 'allocationRef';
      if (h.includes('ten mat hang') || h.includes('ten san pham') || h.includes('ten hang')) return 'itemName';
      if (h.includes('sl dat') || h.includes('so luong dat') || h === 'sl') return 'itemQty';
      if (h.includes('diem tap ket') || h.includes('tap ket')) return 'hubLocationNote';
      if (h.includes('nguon goc') || h.includes('origin')) return 'originScope';
      if (h.includes('phan loai') || h.includes('lap dat') || h === 'ld' || h === 'co ld') return 'requiresInstallation';
      if (h.includes('quy mo') || h.includes('so luong')) return 'quantitySummary';
      if (h.includes('nha cung cap') || h.includes('ncc') || h === 'supplier') return 'supplier';
      if (h.includes('nguoi phu trach') || h.includes('dam nhiem') || h === 'assignee') return 'assignee';
      if (h.includes('vai tro') || h === 'role') return 'assigneeRole';
      if (h.includes('ngay dat') || h === 'orderedat') return 'orderedAt';
      if (h.includes('hua giao') || h.includes('promised')) return 'supplierPromisedAt';
      if (h.includes('thue') || h === 'tax') return 'taxType';
      if (h.includes('hoa don dau vao') || h.includes('hd vao') || h.includes('hd dau vao')) return 'docHdVao';
      if (h === 'co-cq' || h === 'co - cq' || h === 'cocq' || h === 'co/cq') return 'docCoCq';
      if (h === 'co') return 'docCo';
      if (h === 'cq') return 'docCq';
      if (h.includes('xuat xuong') || h.includes('cnxx') || h === 'gtcnxx') return 'docGtcnxx';
      if (h.includes('giay to khac') || h === 'khac') return 'docKhac';
      if (h.includes('bao hanh') || h === 'warranty') return 'hasWarranty';
      if (h.includes('lo trinh') || h === 'route') return 'routeNote';
      if (h.includes('ghi chu') || h === 'note') return 'note';
      return null;
    }
  },
  [IMPORT_ENTITY_TYPES.DELIVERY]: {
    required: ['code'],
    match(h) {
      if (h.includes('ma dot') || h === 'ma' || h === 'code') return 'code';
      if (h.includes('ma lo b1') || h.includes('lo nhap') || h.includes('procurement')) return 'procurementCode';
      if (h.includes('ten lo') || h.includes('ten hang')) return 'batchName';
      if (h.includes('phan loai') || h.includes('lap dat') || h === 'ld') return 'requiresInstallation';
      if (h.includes('diem nhan') || h.includes('diem nho') || h.includes('dia diem') || h.includes('truong')) return 'location';
      if (h.includes('nguoi phu trach') || h === 'assignee') return 'assignee';
      if (h.includes('ngay du kien') || h.includes('ngay giao')) return 'plannedDeliveryAt';
      if (h.includes('tai diem')) return 'siteReceivedPercent';
      if ((h.includes('gui kho tam') || h.includes('gui nho')) && !h.includes('ghi chu')) return 'offsiteStoredPercent';
      if (h.includes('ghi chu kho') || h.includes('ghi chu gui nho') || h.includes('phat sinh tai diem')) return 'offsiteWarehouseNote';
      if (h.includes('van chuyen') || h.includes('shipping')) return 'shippingCost';
      if (h.includes('khoan phat sinh') || h.includes('ten khoan')) return 'extraCostName';
      if (h.includes('so tien phat sinh') || h.includes('tien phat sinh')) return 'extraCostAmount';
      return null;
    }
  },
  [IMPORT_ENTITY_TYPES.CONSTRUCTION]: {
    required: ['code'],
    match(h) {
      if (h.includes('ma phieu') || h === 'ma' || h === 'code') return 'code';
      if (h.includes('ma lo') || h.includes('lo hang')) return 'batchCode';
      if (h.includes('ten hang muc') || h.includes('hang muc') || h.includes('ten lo')) return 'workTitle';
      if (h.includes('diem thi cong') || h.includes('dia diem') || h.includes('truong')) return 'location';
      if (h.includes('giam sat') || h.includes('phu trach')) return 'assignee';
      if (h.includes('doi tac') || h.includes('doi tho')) return 'installer';
      if (h.includes('cam ket') || h.includes('promised')) return 'promisedHandoverAt';
      if (h.includes('dung nctm') || h.includes('co nctm')) return 'usesExternalWorkers';
      if (h.includes('ho ten tho') || h.includes('ten tho')) return 'workerName';
      if (h.includes('sdt tho') || h.includes('dien thoai tho')) return 'workerPhone';
      if (h.includes('cp thi cong') || h.includes('chi phi thi cong') || h.includes('thue tho')) return 'laborCost';
      if (h.includes('khoan phu cap') || h.includes('ten phu cap')) return 'allowanceName';
      if (h.includes('so tien phu cap') || h.includes('tien phu cap')) return 'allowanceAmount';
      if (h.includes('ghi chu') || h === 'note') return 'note';
      return null;
    }
  },
  [IMPORT_ENTITY_TYPES.LOCATION]: {
    required: ['code', 'name'],
    match(h) {
      if (h.includes('ma cap cha') || h.includes('cap cha') || h === 'parentcode') return 'parentCode';
      if (h.includes('ma diem') || h === 'ma' || h === 'code') return 'code';
      if (h.includes('ten diem') || h.includes('ten dia diem') || h === 'ten' || h === 'name') return 'name';
      if (h.includes('cap dia diem') || h === 'cap' || h === 'level') return 'levelType';
      if (h.includes('dia chi') || h === 'address') return 'address';
      if (h.includes('nguoi lien he') || h.includes('dau moi')) return 'contactName';
      if (h.includes('sdt') || h.includes('dien thoai') || h === 'phone') return 'phone';
      return null;
    }
  },
  [IMPORT_ENTITY_TYPES.PARTNER]: {
    required: ['code', 'name'],
    match(h) {
      if (h.includes('ma doi tac') || h === 'ma' || h === 'code') return 'code';
      if (h.includes('ten doi tac') || h === 'ten' || h === 'name') return 'name';
      if (h.includes('loai') || h === 'type') return 'type';
      if (h.includes('nguoi lien he') || h.includes('dau moi')) return 'contactName';
      if (h.includes('vai tro') || h.includes('chuc vu')) return 'contactRole';
      if (h.includes('sdt') || h.includes('dien thoai') || h === 'phone') return 'phone';
      if (h.includes('ghi chu') || h === 'note') return 'note';
      return null;
    }
  },
  [IMPORT_ENTITY_TYPES.USER]: {
    required: ['fullName'],
    match(h) {
      if (h.includes('ho va ten') || h.includes('ho ten') || h === 'ten' || h === 'fullname') return 'fullName';
      if (h.includes('sdt') || h.includes('dien thoai') || h === 'phone') return 'phone';
      if (h.includes('email')) return 'email';
      if (h.includes('vai tro') || h.includes('chuc vu') || h === 'role') return 'defaultRole';
      if (h.includes('ghi chu') || h === 'note') return 'note';
      return null;
    }
  },
  [IMPORT_ENTITY_TYPES.PRODUCT]: {
    required: ['sku', 'name'],
    match(h) {
      if (h.includes('ma du an') || h === 'du an' || h === 'projectcode') return 'projectCode';
      if (h === 'sku' || h.includes('ma sp') || h.includes('ma san pham') || h.includes('ma hang') || h.includes('ky ma hieu')) return 'sku';
      if (h.includes('ten sp') || h.includes('ten san pham') || h.includes('ten hang') || h === 'ten' || h === 'name') return 'name';
      if (h === 'dvt' || h.includes('don vi')) return 'unit';
      if (h.includes('nhom') || h.includes('category') || h.includes('loai')) return 'category';
      if (h.includes('don gia') || h.includes('gia')) return 'unitPriceVat';
      if (h.includes('nguon goc') || h.includes('xuat xu') || h.includes('origin')) return 'originType';
      if (h.includes('lap dat') || h === 'co ld' || h === 'ld') return 'defaultRequiresInstallation';
      if (h.includes('hang') || h.includes('nhan hieu') || h.includes('brand')) return 'brand';
      if (h.includes('ghi chu') || h === 'note') return 'note';
      return null;
    }
  }
};

function findHeaderRow(entityType, rows) {
  const matcher = COLUMN_MATCHERS[entityType];
  const limit = Math.min(rows.length, HEADER_SCAN_LIMIT);
  for (let r = 0; r < limit; r += 1) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;
    const mapping = {};
    row.forEach((cell, idx) => {
      const key = matcher.match(normalizeViText(cell));
      if (key && mapping[key] === undefined) {
        mapping[key] = idx;
      }
    });
    const hasRequired = matcher.required.every((reqKey) => mapping[reqKey] !== undefined);
    if (hasRequired) {
      return { headerIndex: r, mapping };
    }
  }
  return null;
}

function cellVal(row, mapping, key) {
  if (mapping[key] === undefined) return '';
  return String(row[mapping[key]] ?? '').trim();
}

function orderLocationsParentFirst(rows) {
  const codeSet = new Set(rows.map((r) => r.code));
  const placed = new Set();
  const ordered = [];
  let remaining = [...rows];
  let guard = rows.length + 2;

  while (remaining.length > 0 && guard > 0) {
    guard -= 1;
    const nextRemaining = [];
    for (const row of remaining) {
      const needsLocalParent = row.parentCode && codeSet.has(row.parentCode);
      if (!needsLocalParent || placed.has(row.parentCode)) {
        ordered.push(row);
        placed.add(row.code);
      } else {
        nextRemaining.push(row);
      }
    }
    if (nextRemaining.length === remaining.length) {
      ordered.push(...nextRemaining);
      break;
    }
    remaining = nextRemaining;
  }
  return ordered;
}

/**
 * Generate a UTF-8 BOM CSV template with realistic sample rows for Excel testing.
 * @param {string} entityType
 * @returns {string}
 */
export function buildEntityCsvTemplate(entityType) {
  if (!VALID_ENTITY_TYPES.includes(entityType)) {
    throw new DomainError(ERROR_CODES.INVALID_ENUM_VALUE, 400, `Loại thực thể "${entityType}" không hợp lệ.`);
  }

  const templates = {
    [IMPORT_ENTITY_TYPES.PROCUREMENT]: [
      'Mã lô,Tên lô hàng,Nguồn gốc,Phân loại LĐ,Quy mô,Nhà cung cấp,Người phụ trách,Vai trò,Ngày đặt mua,Ngày NCC hứa giao,Thuế NCC,Hóa đơn đầu vào,CO,CQ,Giấy CN xuất xưởng,Giấy tờ khác,Có bảo hành,Lộ trình,Ghi chú',
      'NM-MAU-01,Lô Smart TV Samsung 65 inch,Nhập khẩu,Có LĐ,30 chiếc TV,Samsung,Trần Thị Hương,Kế toán mua hàng,2026-12-01,2026-12-10,VAT,x,x,x,,,x,Kho Bắc Ninh về Ba Vì,Đủ CO-CQ',
      'NM-MAU-02,Lô Chăn màn bán trú,SX tại VN,Không LĐ,200 bộ chăn màn,Samsung,Nguyễn Văn Minh,Người mua hàng,2026-12-02,2026-12-12,Không có thuế,,x,,,x,,Xưởng Chương Mỹ về trường,Giao thẳng điểm trường'
    ],
    [IMPORT_ENTITY_TYPES.DELIVERY]: [
      'Mã đợt,Mã lô B1,Tên lô hàng,Phân loại LĐ,Điểm nhận,Người phụ trách,Ngày dự kiến giao,% Tại điểm,% Gửi kho tạm,Ghi chú kho tạm,CP Vận chuyển,Khoản phát sinh,Số tiền phát sinh',
      'GN-MAU-01,,Lô Chăn màn bán trú,Không LĐ,,Nguyễn Văn Minh,2026-12-14,50,50,50% gửi tạm kho Ba Vì,3000000,Phí bốc xếp & kho phụ,1200000',
      'GN-MAU-02,,Lô Smart TV 65 inch,Có LĐ,,Nguyễn Văn Minh,2026-12-15,100,0,,2500000,,0'
    ],
    [IMPORT_ENTITY_TYPES.CONSTRUCTION]: [
      'Mã phiếu,Mã lô,Tên hạng mục thi công,Điểm thi công,Giám sát phụ trách,Đối tác thi công,Ngày thợ cam kết,Dùng NCTM,Họ tên thợ NCTM,SĐT thợ NCTM,CP Thi công,Khoản phụ cấp,Số tiền phụ cấp,Ghi chú',
      'TC-MAU-01,,Lắp đặt Lô Smart TV 65 inch,,Nguyễn Văn Minh,,2026-12-18,Có,Nguyễn Văn Thợ,0988777666,12000000,Phụ cấp đi lại vùng xa,1500000,Lắp 30 phòng học',
      'TC-MAU-02,,Lắp đặt Thiết bị Bếp Inox,,Nguyễn Văn Minh,,2026-12-20,Không,,,8000000,,0,Đấu điện 3 pha'
    ],
    [IMPORT_ENTITY_TYPES.LOCATION]: [
      'Địa điểm cấp 1,Địa điểm cấp 2,Địa điểm cấp 3,Người quản lý,SĐT,Người tiếp nhận bàn giao,SĐT',
      'Xã Ba vì,Trường Tiểu học Mẫu Ba Vì,phân hiệu 1,Thầy Hiệu trưởng,0981112233,Bác bảo vệ,09831212367',
      ',,phân hiệu 2,Thầy Hiệu trưởng,0981112233,Bác bảo vệ,09831212367',
      ',,phân hiệu 3,Thầy Hiệu trưởng,0981112233,Bác bảo vệ,09831212367',
      ',Trường cấp hai Mẫu Ba Vì,phân hiệu 1,Thầy Hiệu trưởng,0981112233,Bác bảo vệ,09831212367',
      ',,phân hiệu 2,Thầy Hiệu trưởng,0981112233,Bác bảo vệ,09831212367',
      ',,phân hiệu 3,Thầy Hiệu trưởng,0981112233,Bác bảo vệ,09831212367'
    ],
    [IMPORT_ENTITY_TYPES.PARTNER]: [
      'Mã đối tác,Tên đối tác,Loại,Người liên hệ,Vai trò liên hệ,SĐT,Ghi chú',
      'NCC-SONY,Công ty Điện tử Sony VN,SUPPLIER,Anh Nam,Kinh doanh DA,0904556677,Cấp TV & loa',
      'THO-BA-VI,Đội Thi công Điện nước Ba Vì,INSTALLER,Anh Hùng,Đội trưởng,0912667788,Thi công khu vực Ba Vì',
      'NT-HANOI,Công ty Liên danh Thiết bị Hà Nội,CONTRACTOR,Chị Lan,Giám đốc DA,0989112233,Liên danh gói thầu'
    ],
    [IMPORT_ENTITY_TYPES.USER]: [
      'Họ và tên,SĐT,Email,Vai trò mặc định,Ghi chú',
      'Ngô Quang Huy,0905123456,huy.nq@company.vn,Giám sát thi công,Phụ trách khu vực Ba Vì',
      'Đặng Thu Trang,0916789123,trang.dt@company.vn,Kế toán mua hàng,Kiểm soát chứng từ CO-CQ'
    ],
    [IMPORT_ENTITY_TYPES.PRODUCT]: [
      'Mã dự án,Mã SP (SKU),Tên sản phẩm,ĐVT,Đơn giá tham khảo,Nguồn gốc,Có lắp đặt,Hãng SX,Ghi chú',
      'DA-202612-001,TV-65-SS,Smart Tivi Samsung 65 inch 4K,Chiếc,14500000,Nhập khẩu,Có LĐ,Samsung,Lắp phòng học',
      'DA-202612-001,BG-HS-01,Bộ bàn ghế học sinh 2 chỗ,Bộ,1250000,SX tại VN,Có LĐ,Hòa Phát,Gỗ tự nhiên',
      'DA-202612-001,CM-BT-01,Bộ chăn màn bán trú,Bộ,350000,SX tại VN,Không LĐ,Sông Hồng,Không cần lắp đặt'
    ]
  };

  return `\uFEFF${templates[entityType].join('\r\n')}\r\n`;
}

/**
 * Build smart 2D rows for Excel (.xlsx) templates pre-populated with real project context:
 * - PROCUREMENT: pre-fills all unprocured BOM items so users just fill Mã lô + NCC in Excel (fast for 159+ items).
 * - DELIVERY: pre-fills all Step 1 batches that have arrived at the project hub for fast multi-site distribution.
 * - Other entities: falls back to standard template rows.
 * @param {string} entityType
 * @param {Record<string, any>} context
 * @returns {Array<Array<string | number>>}
 */
export function buildSmartEntityTemplateRows(entityType, context = {}) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const project = context.project || { code: 'DA', name: 'Dự án' };
  const users = Array.isArray(context.users) ? context.users : [];
  const partners = Array.isArray(context.partners) ? context.partners : [];
  const defaultAssignee = users.find((u) => u && u.active !== false)?.fullName || '';
  const defaultSupplier = partners.find((p) => p && p.type === PARTNER_TYPES.SUPPLIER)?.name || '';

  if (entityType === IMPORT_ENTITY_TYPES.PROCUREMENT) {
    const unprocured = getUnprocuredAllocations(
      context.allocations || [],
      context.procurements || [],
      context.products || []
    );
    if (unprocured.length > 0) {
      const nextIdx = (context.procurements || []).length + 1;
      const defaultBatchCode = `NM-${project.code || 'DA'}-${String(nextIdx).padStart(2, '0')}`;
      const defaultHub = `Điểm tập kết dự án ${project.name || project.code || ''}`.trim();
      const header = [
        'Mã lô',
        'Tên lô (để trống tự ghép)',
        'Mã SP / ID',
        'Tên mặt hàng (từ Bảng kê)',
        'SL đặt mua',
        'Nguồn gốc',
        'Có LĐ',
        'Nhà cung cấp',
        'Điểm tập kết',
        'Người phụ trách',
        'Ngày đặt mua',
        'Ngày NCC hứa giao',
        'Thuế NCC',
        'Hóa đơn đầu vào',
        'CO',
        'CQ',
        'Giấy CN xuất xưởng',
        'Giấy tờ khác',
        'Có bảo hành'
      ];
      const dataRows = unprocured.map((item) => [
        defaultBatchCode,
        '',
        item.allocationId,
        item.productName,
        item.remainingQty,
        item.originType === 'IMPORTED' ? 'Nhập khẩu' : 'SX VN',
        item.requiresInstallation ? 'Có LĐ' : 'Không LĐ',
        defaultSupplier,
        defaultHub,
        defaultAssignee,
        todayIso,
        '',
        'VAT',
        '',
        '',
        '',
        '',
        '',
        ''
      ]);
      return [header, ...dataRows];
    }
  }

  if (entityType === IMPORT_ENTITY_TYPES.DELIVERY) {
    const readyBatches = getReadyToDistributeBatches(context.procurements || [], context.deliveries || []);
    const projectLocs = (context.locations || []).filter((l) => l && l.active !== false);
    if (readyBatches.length > 0) {
      const userMap = new Map(users.map((u) => [u.id, u.fullName]));
      const header = [
        'Mã đợt',
        'Mã lô B1',
        'Tên lô hàng',
        'Điểm nhỏ nhận hàng',
        'Người phụ trách',
        'Ngày dự kiến giao',
        'CP vận chuyển',
        'Tỷ lệ gửi nhờ (%)',
        'Ghi chú gửi nhờ / kho tạm'
      ];
      const rows = [];
      let seq = (context.deliveries || []).length + 1;
      for (const { batch } of readyBatches) {
        const drafts = buildDistributionDraftsFromBatch(batch, context.allocations || [], projectLocs);
        for (const draft of drafts) {
          rows.push([
            `GN-${project.code || 'DA'}-${String(seq).padStart(2, '0')}`,
            batch.code,
            batch.batchName || `Lô ${batch.code}`,
            draft.locationName || projectLocs[0]?.name || '',
            userMap.get(batch.assigneeId) || defaultAssignee,
            todayIso,
            0,
            0,
            ''
          ]);
          seq += 1;
        }
      }
      if (rows.length > 0) {
        return [header, ...rows];
      }
    }
  }

  const rawCsv = buildEntityCsvTemplate(entityType).replace(/^\uFEFF/, '');
  return rawCsv
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0)
    .map((line) => splitDelimitedLine(line, ','));
}

/**
 * Parse a 2D array of spreadsheet cells for one of the 6 operational entities.
 * @param {string} entityType
 * @param {Array<Array<unknown>>} rawRows
 * @param {{ users?: Array<any>, partners?: Array<any>, locations?: Array<any>, procurements?: Array<any>, deliveries?: Array<any> }} context
 */
export function parseEntityImportRows(entityType, rawRows, context = {}) {
  if (!VALID_ENTITY_TYPES.includes(entityType)) {
    throw new DomainError(ERROR_CODES.INVALID_ENUM_VALUE, 400, `Loại thực thể "${entityType}" không hợp lệ.`);
  }
  if (!Array.isArray(rawRows) || rawRows.length === 0) {
    throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, 'Dữ liệu bảng Excel trống hoặc không hợp lệ.');
  }

  if (entityType === IMPORT_ENTITY_TYPES.LOCATION) {
    return parseHierarchicalLocationRows(rawRows, context);
  }

  const detected = findHeaderRow(entityType, rawRows);
  if (!detected) {
    throw new DomainError(
      ERROR_CODES.INVALID_INPUT,
      400,
      'Không tìm thấy dòng tiêu đề cột hợp lệ. Hãy tải File Excel mẫu để đối chiếu tên cột.'
    );
  }

  const { headerIndex, mapping } = detected;
  const { users = [], partners = [], locations = [], procurements = [], deliveries = [], allocations = [], products = [] } = context;
  const validRows = [];
  const errorRows = [];
  const todayIso = new Date().toISOString().slice(0, 10);
  const procurementGroupMap = new Map();
  const allocMap = new Map((allocations || []).map((a) => [a.id, a]));
  const productMap = new Map((products || []).map((p) => [p.id, p]));

  const resolveAllocationFromRow = (allocRef, itemName) => {
    if (allocRef && allocMap.has(allocRef)) {
      return allocMap.get(allocRef);
    }
    const normRef = normalizeViText(allocRef);
    const normName = normalizeViText(itemName);
    return (allocations || []).find((a) => {
      if (!a) return false;
      const prod = productMap.get(a.productId);
      if (normRef && (normalizeViText(a.id) === normRef || normalizeViText(prod?.sku) === normRef)) {
        return true;
      }
      return Boolean(normName && prod && normalizeViText(prod.name) === normName);
    }) || null;
  };

  for (let i = headerIndex + 1; i < rawRows.length; i += 1) {
    const row = Array.isArray(rawRows[i]) ? rawRows[i] : [];
    const hasAnyValue = row.some((c) => c !== null && c !== undefined && String(c).trim() !== '');
    if (!hasAnyValue) continue;
    const rowNumber = i + 1;

    if (entityType === IMPORT_ENTITY_TYPES.PROCUREMENT) {
      const code = cellVal(row, mapping, 'code').toUpperCase();
      const rawBatchName = cellVal(row, mapping, 'batchName');
      const allocRef = cellVal(row, mapping, 'allocationRef');
      const itemName = cellVal(row, mapping, 'itemName');
      const isItemizedRow = Boolean(allocRef || itemName);
      if (!code) {
        errorRows.push({ rowNumber, reason: 'Thiếu Mã lô nhập mua.' });
        continue;
      }
      if (!isItemizedRow && !rawBatchName) {
        errorRows.push({ rowNumber, reason: 'Thiếu Tên lô hàng (hoặc Tên mặt hàng từ Bảng kê).' });
        continue;
      }
      const supplierRaw = cellVal(row, mapping, 'supplier');
      const supplier = findPartnerByType(supplierRaw, PARTNER_TYPES.SUPPLIER, partners) ||
        partners.find((p) => p && p.type === PARTNER_TYPES.SUPPLIER);
      if (!supplier) {
        errorRows.push({ rowNumber, reason: `Không tìm thấy Nhà cung cấp "${supplierRaw}".` });
        continue;
      }
      const assignee = findUser(cellVal(row, mapping, 'assignee'), users);
      if (!assignee) {
        errorRows.push({ rowNumber, reason: 'Không tìm thấy Người phụ trách hợp lệ.' });
        continue;
      }

      const matchedAlloc = isItemizedRow ? resolveAllocationFromRow(allocRef, itemName) : null;
      const parsedItemQty = Math.max(1, parseNumberOrZero(cellVal(row, mapping, 'itemQty')) || matchedAlloc?.totalQty || 1);
      const itemMeta = extractItemMetaFromMappedRow(row, mapping);
      const itemObj = matchedAlloc
        ? {
            allocationId: matchedAlloc.id,
            qty: parsedItemQty,
            originType: matchedAlloc.originType,
            ...itemMeta
          }
        : null;

      if (isItemizedRow && procurementGroupMap.has(code)) {
        const existingGroup = procurementGroupMap.get(code);
        if (itemObj) {
          const dupItem = existingGroup.items.find((it) => it.allocationId === itemObj.allocationId);
          if (dupItem) {
            dupItem.qty += itemObj.qty;
          } else {
            existingGroup.items.push(itemObj);
          }
        }
        continue;
      }

      const entry = {
        rowNumber,
        code,
        batchName: rawBatchName || (itemName ? `Lô ${itemName}` : `Lô ${code}`),
        hasCustomBatchName: Boolean(rawBatchName),
        originScope: parseOriginScope(cellVal(row, mapping, 'originScope')),
        requiresInstallation: parseBooleanVi(cellVal(row, mapping, 'requiresInstallation'), true),
        quantitySummary: cellVal(row, mapping, 'quantitySummary'),
        supplierId: supplier.id,
        supplierLabel: supplier.name,
        assigneeId: assignee.id,
        assigneeLabel: assignee.fullName,
        assigneeRole: parseProcurementRole(cellVal(row, mapping, 'assigneeRole')),
        orderedAt: cellVal(row, mapping, 'orderedAt') || todayIso,
        supplierPromisedAt: cellVal(row, mapping, 'supplierPromisedAt') || null,
        hubLocationNote: cellVal(row, mapping, 'hubLocationNote'),
        routeNote: cellVal(row, mapping, 'routeNote'),
        items: itemObj ? [itemObj] : [],
        note: cellVal(row, mapping, 'note')
      };

      if (isItemizedRow) {
        procurementGroupMap.set(code, entry);
      }
      validRows.push(entry);
      continue;
    }

    if (entityType === IMPORT_ENTITY_TYPES.DELIVERY) {
      const code = cellVal(row, mapping, 'code').toUpperCase();
      if (!code) {
        errorRows.push({ rowNumber, reason: 'Thiếu Mã đợt giao nhận.' });
        continue;
      }
      const procCode = cellVal(row, mapping, 'procurementCode').toUpperCase();
      const linkedProc = procCode
        ? procurements.find((p) => p && p.code.toUpperCase() === procCode)
        : null;
      const batchName = cellVal(row, mapping, 'batchName') || (linkedProc ? linkedProc.batchName : '');
      if (!batchName) {
        errorRows.push({ rowNumber, reason: 'Thiếu Tên lô hàng (hoặc Mã lô B1 không tồn tại).' });
        continue;
      }
      const loc = findLeafLocation(cellVal(row, mapping, 'location'), locations);
      if (!loc) {
        errorRows.push({ rowNumber, reason: 'Không tìm thấy Điểm nhận (nút lá) hợp lệ.' });
        continue;
      }
      const assignee = findUser(cellVal(row, mapping, 'assignee'), users);
      if (!assignee) {
        errorRows.push({ rowNumber, reason: 'Không tìm thấy Người phụ trách hợp lệ.' });
        continue;
      }
      const rawSite = cellVal(row, mapping, 'siteReceivedPercent');
      const rawOff = cellVal(row, mapping, 'offsiteStoredPercent');
      const sitePct = rawSite !== '' ? parseNumberOrZero(rawSite) : (rawOff !== '' ? PERCENT_MAX - parseNumberOrZero(rawOff) : PERCENT_MAX);
      const offPct = rawOff !== '' ? parseNumberOrZero(rawOff) : PERCENT_MAX - sitePct;
      if (
        !Number.isFinite(sitePct) ||
        !Number.isFinite(offPct) ||
        sitePct < PERCENT_MIN ||
        offPct < PERCENT_MIN ||
        sitePct + offPct !== PERCENT_MAX
      ) {
        errorRows.push({ rowNumber, reason: `Tỷ lệ % tại điểm (${sitePct}%) + gửi kho tạm (${offPct}%) phải bằng 100%.` });
        continue;
      }
      const offsiteWarehouseNote = cellVal(row, mapping, 'offsiteWarehouseNote');
      if (offPct > 0 && !offsiteWarehouseNote) {
        errorRows.push({ rowNumber, reason: 'Có gửi kho tạm (> 0%) nhưng thiếu Ghi chú kho tạm.' });
        continue;
      }
      const shippingCost = Math.max(0, parseNumberOrZero(cellVal(row, mapping, 'shippingCost')) || 0);
      const extraName = cellVal(row, mapping, 'extraCostName');
      const extraAmount = Math.max(0, parseNumberOrZero(cellVal(row, mapping, 'extraCostAmount')) || 0);
      const requiresInstallation = cellVal(row, mapping, 'requiresInstallation')
        ? parseBooleanVi(cellVal(row, mapping, 'requiresInstallation'), true)
        : (linkedProc ? linkedProc.requiresInstallation !== false : true);

      const inheritedItems = linkedProc && Array.isArray(linkedProc.items)
        ? linkedProc.items.map((it) => {
            const total = Math.max(1, Number(it.qty) || 1);
            const offQty = Math.round((total * offPct) / 100);
            return {
              allocationId: it.allocationId,
              totalDeliveredQty: total,
              siteReceivedQty: total - offQty,
              offsiteStoredQty: offQty,
              offsiteWarehouseNote: offQty > 0 ? offsiteWarehouseNote : ''
            };
          })
        : [];

      validRows.push({
        rowNumber,
        code,
        procurementBatchId: linkedProc ? linkedProc.id : null,
        batchName,
        requiresInstallation,
        locationNodeId: loc.id,
        locationLabel: loc.name,
        assigneeId: assignee.id,
        assigneeLabel: assignee.fullName,
        plannedDeliveryAt: cellVal(row, mapping, 'plannedDeliveryAt') || todayIso,
        siteReceivedPercent: sitePct,
        offsiteStoredPercent: offPct,
        offsiteWarehouseNote,
        shippingCost,
        extraCosts: extraName ? [{ name: extraName, amount: extraAmount }] : [],
        items: inheritedItems
      });
      continue;
    }

    if (entityType === IMPORT_ENTITY_TYPES.CONSTRUCTION) {
      const code = cellVal(row, mapping, 'code').toUpperCase();
      if (!code) {
        errorRows.push({ rowNumber, reason: 'Thiếu Mã phiếu thi công.' });
        continue;
      }
      const batchCode = cellVal(row, mapping, 'batchCode').toUpperCase();
      const linkedDel = batchCode ? deliveries.find((d) => d && d.code.toUpperCase() === batchCode) : null;
      const linkedProc = !linkedDel && batchCode ? procurements.find((p) => p && p.code.toUpperCase() === batchCode) : null;
      if ((linkedDel && linkedDel.requiresInstallation === false) || (linkedProc && linkedProc.requiresInstallation === false)) {
        errorRows.push({ rowNumber, reason: `Lô "${batchCode}" thuộc nhóm Không lắp đặt (Không LĐ), không được lập phiếu Bước 4.` });
        continue;
      }
      const workTitle = cellVal(row, mapping, 'workTitle') || linkedDel?.batchName || linkedProc?.batchName || '';
      if (!workTitle) {
        errorRows.push({ rowNumber, reason: 'Thiếu Tên hạng mục thi công.' });
        continue;
      }
      const loc = findLeafLocation(cellVal(row, mapping, 'location'), locations);
      if (!loc) {
        errorRows.push({ rowNumber, reason: 'Không tìm thấy Điểm thi công (nút lá) hợp lệ.' });
        continue;
      }
      const assignee = findUser(cellVal(row, mapping, 'assignee'), users);
      if (!assignee) {
        errorRows.push({ rowNumber, reason: 'Không tìm thấy Giám sát phụ trách hợp lệ.' });
        continue;
      }
      const installerRaw = cellVal(row, mapping, 'installer');
      const installer = installerRaw ? findPartnerByType(installerRaw, PARTNER_TYPES.INSTALLER, partners) : null;
      const usesExternalWorkers = parseBooleanVi(cellVal(row, mapping, 'usesExternalWorkers'), false);
      const workerName = cellVal(row, mapping, 'workerName');
      const workerPhone = cellVal(row, mapping, 'workerPhone');
      if (usesExternalWorkers && (!workerName || !workerPhone)) {
        errorRows.push({ rowNumber, reason: 'Chọn Dùng NCTM = Có nhưng thiếu Họ tên hoặc SĐT thợ NCTM.' });
        continue;
      }
      const laborCost = Math.max(0, parseNumberOrZero(cellVal(row, mapping, 'laborCost')) || 0);
      const allowName = cellVal(row, mapping, 'allowanceName');
      const allowAmount = Math.max(0, parseNumberOrZero(cellVal(row, mapping, 'allowanceAmount')) || 0);

      validRows.push({
        rowNumber,
        code,
        deliveryBatchId: linkedDel ? linkedDel.id : null,
        procurementBatchId: linkedProc ? linkedProc.id : (linkedDel?.procurementBatchId || null),
        workTitle,
        locationNodeId: loc.id,
        locationLabel: loc.name,
        assigneeId: assignee.id,
        assigneeLabel: assignee.fullName,
        installerId: installer ? installer.id : null,
        promisedHandoverAt: cellVal(row, mapping, 'promisedHandoverAt') || null,
        usesExternalWorkers,
        externalWorkers: usesExternalWorkers ? [{ fullName: workerName, phone: workerPhone }] : [],
        laborCost,
        allowanceExtraCosts: allowName ? [{ name: allowName, amount: allowAmount }] : [],
        note: cellVal(row, mapping, 'note')
      });
      continue;
    }

    if (entityType === IMPORT_ENTITY_TYPES.LOCATION) {
      const code = cellVal(row, mapping, 'code').toUpperCase();
      const name = cellVal(row, mapping, 'name');
      if (!code || !name) {
        errorRows.push({ rowNumber, reason: 'Thiếu Mã điểm hoặc Tên điểm.' });
        continue;
      }
      const contactName = cellVal(row, mapping, 'contactName');
      const phone = cellVal(row, mapping, 'phone');
      validRows.push({
        rowNumber,
        code,
        name,
        levelType: parseLocationLevel(cellVal(row, mapping, 'levelType')),
        parentCode: cellVal(row, mapping, 'parentCode').toUpperCase() || null,
        address: cellVal(row, mapping, 'address'),
        contacts: contactName ? [{ contactName, contactRole: 'Đầu mối', phone }] : []
      });
      continue;
    }

    if (entityType === IMPORT_ENTITY_TYPES.PARTNER) {
      const code = cellVal(row, mapping, 'code').toUpperCase();
      const name = cellVal(row, mapping, 'name');
      const type = parsePartnerType(cellVal(row, mapping, 'type'));
      if (!code || !name || !type) {
        errorRows.push({ rowNumber, reason: 'Thiếu Mã, Tên hoặc Loại đối tác không hợp lệ (CONTRACTOR/SUPPLIER/INSTALLER/CARRIER).' });
        continue;
      }
      const contactName = cellVal(row, mapping, 'contactName');
      const contactRole = cellVal(row, mapping, 'contactRole') || 'Đầu mối';
      const phone = cellVal(row, mapping, 'phone');
      validRows.push({
        rowNumber,
        code,
        name,
        type,
        contacts: contactName ? [{ contactName, contactRole, phone }] : [],
        note: cellVal(row, mapping, 'note')
      });
      continue;
    }

    if (entityType === IMPORT_ENTITY_TYPES.USER) {
      const fullName = cellVal(row, mapping, 'fullName');
      if (!fullName) {
        errorRows.push({ rowNumber, reason: 'Thiếu Họ và tên nhân sự.' });
        continue;
      }
      validRows.push({
        rowNumber,
        fullName,
        phone: cellVal(row, mapping, 'phone'),
        email: cellVal(row, mapping, 'email'),
        defaultRole: cellVal(row, mapping, 'defaultRole'),
        note: cellVal(row, mapping, 'note')
      });
      continue;
    }

    if (entityType === IMPORT_ENTITY_TYPES.PRODUCT) {
      const sku = cellVal(row, mapping, 'sku').toUpperCase();
      const name = cellVal(row, mapping, 'name');
      const unit = cellVal(row, mapping, 'unit') || 'Chiếc';
      if (!sku || !name) {
        errorRows.push({ rowNumber, reason: 'Thiếu Mã SP (SKU) hoặc Tên sản phẩm.' });
        continue;
      }
      const rawProjectRef = cellVal(row, mapping, 'projectCode');
      const projectList = Array.isArray(context.projects) ? context.projects : [];
      let projectId = context.activeProjectId || null;
      let projectCode = '';
      if (rawProjectRef) {
        const normRef = normalizeViText(rawProjectRef);
        const matchedProject = projectList.find(
          (pr) =>
            pr &&
            (normalizeViText(pr.code) === normRef ||
              normalizeViText(pr.id) === normRef ||
              normalizeViText(pr.name) === normRef)
        );
        if (!matchedProject) {
          errorRows.push({ rowNumber, reason: `Không tìm thấy Dự án "${rawProjectRef}".` });
          continue;
        }
        projectId = matchedProject.id;
        projectCode = matchedProject.code || rawProjectRef;
      } else if (projectId) {
        const activeProj = projectList.find((pr) => pr && pr.id === projectId);
        projectCode = activeProj?.code || '';
      }
      const rawPrice = parseNumberOrZero(cellVal(row, mapping, 'unitPriceVat'));
      if (Number.isNaN(rawPrice) || rawPrice < 0) {
        errorRows.push({ rowNumber, reason: 'Đơn giá tham khảo không hợp lệ (phải >= 0).' });
        continue;
      }
      const originRaw = normalizeViText(cellVal(row, mapping, 'originType'));
      const originType = originRaw.includes('nhap khau') || originRaw === 'imported' ? 'IMPORTED' : 'DOMESTIC_VN';
      const rawCat = cellVal(row, mapping, 'category').toUpperCase();
      const validCats = new Set(['DIEN_TU_CNTT', 'NOI_THAT', 'DIEN_LANH', 'BEP_INOX', 'HOC_CU', 'KHAC']);
      const category = validCats.has(rawCat) ? rawCat : 'KHAC';

      validRows.push({
        rowNumber,
        projectId,
        projectCode,
        sku,
        name,
        unit,
        category,
        unitPriceVat: rawPrice,
        originType,
        defaultRequiresInstallation: parseBooleanVi(cellVal(row, mapping, 'defaultRequiresInstallation'), true),
        brand: cellVal(row, mapping, 'brand'),
        note: cellVal(row, mapping, 'note')
      });
    }
  }

  if (entityType === IMPORT_ENTITY_TYPES.PROCUREMENT && procurementGroupMap.size > 0) {
    for (const group of procurementGroupMap.values()) {
      if (group.items.length > 0) {
        const derived = deriveProcurementDefaultsFromItems(group.items, allocations, products);
        if (!group.hasCustomBatchName && derived.batchName) {
          group.batchName = derived.batchName;
        }
        group.originScope = derived.originScope;
        group.requiresInstallation = derived.requiresInstallation;
        if (!group.quantitySummary) {
          group.quantitySummary = derived.quantitySummary;
        }
      }
      delete group.hasCustomBatchName;
    }
  }

  const finalRows = entityType === IMPORT_ENTITY_TYPES.LOCATION
    ? orderLocationsParentFirst(validRows)
    : validRows;

  return {
    validRows: finalRows,
    errorRows,
    summary: {
      totalRows: finalRows.length,
      errorCount: errorRows.length
    }
  };
}

function parseHierarchicalLocationRows(rawRows, context = {}) {
  const limit = Math.min(rawRows.length, HEADER_SCAN_LIMIT);
  let headerIndex = -1;
  let levelCols = [];
  let managerNameCol = -1;
  let managerPhoneCol = -1;
  let receiverNameCol = -1;
  let receiverPhoneCol = -1;

  for (let r = 0; r < limit; r += 1) {
    const row = rawRows[r];
    if (!Array.isArray(row)) continue;
    const foundLevels = [];
    let mgrCol = -1;
    let mgrPhone = -1;
    let recCol = -1;
    let recPhone = -1;

    row.forEach((cell, idx) => {
      const h = normalizeViText(cell);
      const levelMatch = h.match(/(?:dia diem\s*)?cap\s*(\d+)/);
      if (levelMatch) {
        foundLevels.push({ level: Number(levelMatch[1]), idx });
        return;
      }
      if (h.includes('nguoi quan ly') || h.includes('quan ly')) {
        mgrCol = idx;
        return;
      }
      if (h.includes('nguoi tiep nhan') || h.includes('tiep nhan') || h.includes('nguoi nhan')) {
        recCol = idx;
        return;
      }
      if (h.includes('sdt') || h.includes('dien thoai') || h === 'phone') {
        if (recCol !== -1 && idx > recCol && recPhone === -1) {
          recPhone = idx;
        } else if (mgrCol !== -1 && idx > mgrCol && mgrPhone === -1) {
          mgrPhone = idx;
        }
      }
    });

    if (foundLevels.length > 0) {
      headerIndex = r;
      levelCols = foundLevels.sort((a, b) => a.level - b.level);
      managerNameCol = mgrCol;
      managerPhoneCol = mgrPhone;
      receiverNameCol = recCol;
      receiverPhoneCol = recPhone;
      break;
    }
  }

  if (headerIndex === -1) {
    throw new DomainError(
      ERROR_CODES.INVALID_INPUT,
      400,
      'Không tìm thấy cột "Địa điểm cấp 1", "Địa điểm cấp 2"... Hãy tải File Excel mẫu để đối chiếu.'
    );
  }

  const existingLocations = Array.isArray(context.locations) ? context.locations : [];
  const usedCodes = new Set(existingLocations.map((l) => String(l?.code || '').toUpperCase()).filter(Boolean));
  let codeSeq = existingLocations.length + 1;
  const nextAutoCode = () => {
    let code = `DD-${String(codeSeq).padStart(2, '0')}`;
    while (usedCodes.has(code)) {
      codeSeq += 1;
      code = `DD-${String(codeSeq).padStart(2, '0')}`;
    }
    usedCodes.add(code);
    codeSeq += 1;
    return code;
  };

  const levelToType = (depth) => {
    if (depth === 0) return LOCATION_LEVELS.AREA;
    if (depth === 1) return LOCATION_LEVELS.SCHOOL;
    if (depth === 2) return LOCATION_LEVELS.BRANCH;
    return LOCATION_LEVELS.FACILITY;
  };

  const prevValues = new Array(levelCols.length).fill('');
  const nodeByPathKey = new Map();
  const validRows = [];
  const errorRows = [];

  for (let r = headerIndex + 1; r < rawRows.length; r += 1) {
    const row = rawRows[r];
    if (!Array.isArray(row) || row.every((c) => String(c ?? '').trim() === '')) continue;

    const rowNumber = r + 1;
    const rawLevelNames = levelCols.map((lc) => String(row[lc.idx] ?? '').trim());

    let higherChanged = false;
    const effectiveNames = [];
    for (let i = 0; i < levelCols.length; i += 1) {
      if (rawLevelNames[i]) {
        if (prevValues[i] !== rawLevelNames[i]) {
          higherChanged = true;
        }
        prevValues[i] = rawLevelNames[i];
        effectiveNames.push(rawLevelNames[i]);
      } else if (!higherChanged && prevValues[i]) {
        effectiveNames.push(prevValues[i]);
      } else {
        prevValues[i] = '';
        effectiveNames.push('');
      }
    }

    let deepestIdx = -1;
    for (let i = effectiveNames.length - 1; i >= 0; i -= 1) {
      if (effectiveNames[i]) {
        deepestIdx = i;
        break;
      }
    }
    if (deepestIdx === -1) {
      errorRows.push({ rowNumber, reason: 'Dòng không có tên địa điểm hợp lệ.' });
      continue;
    }

    let parentCode = null;
    let deepestNode = null;
    const pathParts = [];

    for (let i = 0; i <= deepestIdx; i += 1) {
      const name = effectiveNames[i];
      if (!name) continue;
      pathParts.push(normalizeViText(name));
      const pathKey = pathParts.join('::');
      let node = nodeByPathKey.get(pathKey);
      if (!node) {
        node = {
          rowNumber,
          code: nextAutoCode(),
          name,
          levelType: levelToType(i),
          parentCode,
          address: '',
          contacts: []
        };
        nodeByPathKey.set(pathKey, node);
        validRows.push(node);
      }
      parentCode = node.code;
      deepestNode = node;
    }

    if (deepestNode) {
      const mgrName = managerNameCol !== -1 ? String(row[managerNameCol] ?? '').trim() : '';
      const mgrPhone = managerPhoneCol !== -1 ? String(row[managerPhoneCol] ?? '').trim() : '';
      const recName = receiverNameCol !== -1 ? String(row[receiverNameCol] ?? '').trim() : '';
      const recPhone = receiverPhoneCol !== -1 ? String(row[receiverPhoneCol] ?? '').trim() : '';
      if (mgrName && !deepestNode.contacts.some((c) => c.contactRole === 'MANAGER' && c.contactName === mgrName && c.phone === mgrPhone)) {
        deepestNode.contacts.push({ contactName: mgrName, contactRole: 'MANAGER', phone: mgrPhone });
      }
      if (recName && !deepestNode.contacts.some((c) => c.contactRole === 'RECEIVER' && c.contactName === recName && c.phone === recPhone)) {
        deepestNode.contacts.push({ contactName: recName, contactRole: 'RECEIVER', phone: recPhone });
      }
    }
  }

  return {
    validRows,
    errorRows,
    summary: {
      totalRows: validRows.length,
      errorCount: errorRows.length
    }
  };
}

/**
 * Parse CSV / TSV / directly pasted Excel text for one of the 6 operational entities.
 * @param {string} entityType
 * @param {string} rawText
 * @param {Record<string, any>} context
 */
export function parseEntityImportText(entityType, rawText, context = {}) {
  if (!VALID_ENTITY_TYPES.includes(entityType)) {
    throw new DomainError(ERROR_CODES.INVALID_ENUM_VALUE, 400, `Loại thực thể "${entityType}" không hợp lệ.`);
  }
  const text = requireNonEmptyString(rawText, 'Nội dung bảng Excel/CSV').replace(/^\uFEFF/, '');
  const lines = text.split(/\r?\n/);
  const delimiter = detectDelimiter(lines);
  const rows = lines.map((line) => splitDelimitedLine(line, delimiter));
  return parseEntityImportRows(entityType, rows, context);
}

/**
 * Build an Excel (.xlsx) template containing all catalog products so user fills Số lượng & Đơn giá
 * for items to include inside a single Step 1 Purchase Order (Đơn nhập mua).
 * @param {Array<Record<string, any>>} products
 * @returns {Array<Array<string | number>>}
 */
export function buildProcurementItemsTemplateRows(products = []) {
  const header = [
    'Mã SP (SKU)',
    'Tên sản phẩm',
    'ĐVT',
    'Số lượng đặt mua',
    'Đơn giá nhập (đ)',
    'Thuế NCC (VAT / TT)',
    'Hóa đơn đầu vào',
    'CO-CQ',
    'Giấy CN xuất xưởng',
    'Giấy tờ khác',
    'Có bảo hành'
  ];
  const activeProds = (Array.isArray(products) ? products : []).filter((p) => p && p.active !== false);
  if (activeProds.length === 0) {
    return [header, ['TV-65-SS', 'Smart Tivi Samsung 65 inch', 'Chiếc', 10, 14500000, 'VAT', 'x', 'x', '', '', 'x']];
  }
  return [
    header,
    ...activeProds.map((p) => [
      p.sku || p.id,
      p.name || '',
      p.unit || 'Chiếc',
      '',
      Number(p.unitPriceVat || 0),
      '',
      '',
      '',
      '',
      '',
      ''
    ])
  ];
}

/**
 * Parse 2D Excel rows for a single Step 1 Purchase Order's item list.
 * Blank/zero quantity rows are silently skipped so users can upload the full 159-row template with only needed items filled.
 * @param {Array<Array<unknown>>} rows
 * @param {Array<Record<string, any>>} products
 * @param {Array<Record<string, any>>} allocations
 * @returns {{ validItems: Array<Record<string, any>>, errorRows: Array<{ rowNumber: number, reason: string }> }}
 */
export function parseProcurementItemsRows(rows, products = [], allocations = []) {
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new DomainError(ERROR_CODES.INVALID_INPUT, 400, 'File danh sách mặt hàng không có dữ liệu.');
  }

  let headerIdx = -1;
  let mapping = {};
  const scanLimit = Math.min(rows.length, HEADER_SCAN_LIMIT);
  for (let r = 0; r < scanLimit; r += 1) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;
    const m = {};
    row.forEach((cell, idx) => {
      const h = normalizeViText(cell);
      if ((h === 'sku' || h.includes('ma sp') || h.includes('ma san pham') || h.includes('ma hang') || h.includes('ky ma hieu')) && m.sku === undefined) {
        m.sku = idx;
      } else if ((h.includes('ten sp') || h.includes('ten san pham') || h.includes('ten hang')) && m.name === undefined) {
        m.name = idx;
      } else if ((h.includes('so luong') || h === 'sl' || h.includes('sl dat') || h.includes('kl goi thau')) && m.qty === undefined) {
        m.qty = idx;
      } else if ((h.includes('don gia') || h.includes('gia nhap') || h === 'gia') && m.unitPrice === undefined) {
        m.unitPrice = idx;
      } else if ((h.includes('thue') || h === 'tax') && m.taxType === undefined) {
        m.taxType = idx;
      } else if ((h.includes('hoa don dau vao') || h.includes('hd vao') || h.includes('hd dau vao')) && m.docHdVao === undefined) {
        m.docHdVao = idx;
      } else if ((h === 'co-cq' || h === 'co - cq' || h === 'cocq' || h === 'co/cq') && m.docCoCq === undefined) {
        m.docCoCq = idx;
      } else if (h === 'co' && m.docCo === undefined) {
        m.docCo = idx;
      } else if (h === 'cq' && m.docCq === undefined) {
        m.docCq = idx;
      } else if ((h.includes('xuat xuong') || h.includes('cnxx') || h === 'gtcnxx') && m.docGtcnxx === undefined) {
        m.docGtcnxx = idx;
      } else if ((h.includes('giay to khac') || h === 'khac') && m.docKhac === undefined) {
        m.docKhac = idx;
      } else if ((h.includes('bao hanh') || h === 'warranty') && m.hasWarranty === undefined) {
        m.hasWarranty = idx;
      }
    });
    if ((m.sku !== undefined || m.name !== undefined) && m.qty !== undefined) {
      headerIdx = r;
      mapping = m;
      break;
    }
  }

  if (headerIdx < 0) {
    throw new DomainError(
      ERROR_CODES.INVALID_INPUT,
      400,
      'Không tìm thấy dòng tiêu đề hợp lệ (cần tối thiểu cột "Mã SP (SKU)" và "Số lượng đặt mua").'
    );
  }

  const safeProds = Array.isArray(products) ? products : [];
  const safeAllocs = Array.isArray(allocations) ? allocations : [];
  const bySku = new Map(safeProds.map((p) => [normalizeViText(p.sku), p]));
  const byName = new Map(safeProds.map((p) => [normalizeViText(p.name), p]));
  const allocByProd = new Map(safeAllocs.map((a) => [a.productId, a]));

  const validItems = [];
  const errorRows = [];

  for (let i = headerIdx + 1; i < rows.length; i += 1) {
    const row = rows[i];
    const rowNumber = i + 1;
    if (!Array.isArray(row) || row.every((c) => !String(c ?? '').trim())) continue;

    const rawQtyStr = cellVal(row, mapping, 'qty');
    if (!rawQtyStr) continue; // Skip unfilled rows in 159-item template

    const qty = parseNumberOrZero(rawQtyStr);
    if (Number.isNaN(qty) || qty <= 0) {
      errorRows.push({ rowNumber, reason: `Số lượng đặt mua "${rawQtyStr}" phải lớn hơn 0.` });
      continue;
    }

    const rawSku = cellVal(row, mapping, 'sku');
    const rawName = cellVal(row, mapping, 'name');
    const prod = (rawSku && bySku.get(normalizeViText(rawSku))) || (rawName && byName.get(normalizeViText(rawName))) || null;
    if (!prod) {
      errorRows.push({ rowNumber, reason: `Không tìm thấy sản phẩm "${rawSku || rawName}" trong Danh mục Sản phẩm.` });
      continue;
    }

    const rawPriceStr = cellVal(row, mapping, 'unitPrice');
    const unitPrice = rawPriceStr ? parseNumberOrZero(rawPriceStr) : Number(prod.unitPriceVat || 0);
    if (Number.isNaN(unitPrice) || unitPrice < 0) {
      errorRows.push({ rowNumber, reason: `Đơn giá "${rawPriceStr}" không hợp lệ (phải >= 0).` });
      continue;
    }

    const alloc = allocByProd.get(prod.id) || null;
    const itemMeta = extractItemMetaFromMappedRow(row, mapping);
    validItems.push({
      productId: prod.id,
      allocationId: alloc?.id || null,
      sku: prod.sku,
      productName: prod.name,
      unit: prod.unit || 'Chiếc',
      qty,
      unitPrice,
      lineTotal: Math.round(qty * unitPrice * 100) / 100,
      originType: prod.originType || 'DOMESTIC_VN',
      requiresInstallation: prod.defaultRequiresInstallation !== false,
      ...itemMeta
    });
  }

  return { validItems, errorRows };
}
