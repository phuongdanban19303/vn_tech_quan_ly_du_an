import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { DYNAMIC_ROLES } from '../domain/users-roles.js';
import { LOCATION_LEVELS, PARTNER_TYPES } from '../domain/partners-locations.js';
import { PRODUCT_CATEGORIES } from '../domain/products.js';
import { STEP_STATUSES } from '../domain/workflow-dag.js';
import { PAYMENT_STATUSES } from '../domain/step-assignments-payment.js';

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_FILE_SIGNATURE = 0x02014b50;
const LOCAL_FILE_SIGNATURE = 0x04034b50;
const DEFLATE_METHOD = 8;
const STORED_METHOD = 0;

function decodeXmlEntities(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function readZipEntries(buffer) {
  let eocdOffset = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65557); i -= 1) {
    if (buffer.readUInt32LE(i) === EOCD_SIGNATURE) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('Không tìm thấy cấu trúc ZIP hợp lệ trong file Excel.');
  }

  const centralDirSize = buffer.readUInt32LE(eocdOffset + 12);
  const centralDirOffset = buffer.readUInt32LE(eocdOffset + 16);
  const entries = new Map();
  let offset = centralDirOffset;
  const end = centralDirOffset + centralDirSize;

  while (offset < end) {
    if (buffer.readUInt32LE(offset) !== CENTRAL_FILE_SIGNATURE) {
      break;
    }
    const compressionMethod = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const fileNameLen = buffer.readUInt16LE(offset + 28);
    const extraLen = buffer.readUInt16LE(offset + 30);
    const commentLen = buffer.readUInt16LE(offset + 32);
    const localHeaderOffset = buffer.readUInt32LE(offset + 42);
    const name = buffer.toString('utf8', offset + 46, offset + 46 + fileNameLen);

    offset += 46 + fileNameLen + extraLen + commentLen;

    if (buffer.readUInt32LE(localHeaderOffset) !== LOCAL_FILE_SIGNATURE) {
      continue;
    }
    const localNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const rawData = buffer.subarray(dataStart, dataStart + compressedSize);

    let contentBuffer;
    if (compressionMethod === STORED_METHOD) {
      contentBuffer = rawData;
    } else if (compressionMethod === DEFLATE_METHOD) {
      contentBuffer = zlib.inflateRawSync(rawData);
    } else {
      continue;
    }
    entries.set(name, contentBuffer.toString('utf8'));
  }

  return entries;
}

function parseSharedStrings(xmlText) {
  if (!xmlText) {
    return [];
  }
  const strings = [];
  const siRegex = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  let siMatch;
  while ((siMatch = siRegex.exec(xmlText)) !== null) {
    const inner = siMatch[1];
    const tRegex = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
    let combined = '';
    let tMatch;
    while ((tMatch = tRegex.exec(inner)) !== null) {
      combined += decodeXmlEntities(tMatch[1]);
    }
    strings.push(combined);
  }
  return strings;
}

function parseWorkbookSheets(workbookXml, relsXml) {
  const relMap = new Map();
  const relRegex = /<Relationship\b[^>]*\bId="([^"]+)"[^>]*\bTarget="([^"]+)"/g;
  let relMatch;
  while ((relMatch = relRegex.exec(relsXml)) !== null) {
    const target = relMatch[2].replace(/^\/+/, '');
    relMap.set(relMatch[1], target.startsWith('xl/') ? target : `xl/${target}`);
  }

  const sheets = new Map();
  const sheetRegex = /<sheet\b[^>]*\bname="([^"]+)"[^>]*\br:id="([^"]+)"/g;
  let sheetMatch;
  while ((sheetMatch = sheetRegex.exec(workbookXml)) !== null) {
    const name = decodeXmlEntities(sheetMatch[1]);
    const target = relMap.get(sheetMatch[2]);
    if (target) {
      sheets.set(name, target);
    }
  }
  return sheets;
}

function parseSheetRows(sheetXml, sharedStrings) {
  const rows = [];
  const rowRegex = /<row\b[^>]*\br="(\d+)"[^>]*>([\s\S]*?)<\/row>/g;
  let rowMatch;
  while ((rowMatch = rowRegex.exec(sheetXml)) !== null) {
    const rowNumber = Number(rowMatch[1]);
    const rowContent = rowMatch[2];
    const cells = {};

    const cellRegex = /<c\b([^>]*)>([\s\S]*?)<\/c>/g;
    let cellMatch;
    while ((cellMatch = cellRegex.exec(rowContent)) !== null) {
      const attrs = cellMatch[1];
      const body = cellMatch[2];
      const refMatch = /\br="([A-Z]+)\d+"/.exec(attrs);
      if (!refMatch) {
        continue;
      }
      const col = refMatch[1];
      const typeMatch = /\bt="([^"]+)"/.exec(attrs);
      const cellType = typeMatch ? typeMatch[1] : '';

      let value = '';
      if (cellType === 'inlineStr') {
        const tMatch = /<t\b[^>]*>([\s\S]*?)<\/t>/.exec(body);
        value = tMatch ? decodeXmlEntities(tMatch[1]) : '';
      } else {
        const vMatch = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(body);
        if (vMatch) {
          const rawVal = decodeXmlEntities(vMatch[1]);
          value = cellType === 's' ? (sharedStrings[Number(rawVal)] ?? '') : rawVal;
        }
      }
      cells[col] = typeof value === 'string' ? value.trim() : value;
    }

    rows.push({ rowNumber, cells });
  }
  return rows;
}

function inferCategory(name, rawCategory) {
  const normalized = (rawCategory || '').trim().toUpperCase();
  if (Object.prototype.hasOwnProperty.call(PRODUCT_CATEGORIES, normalized)) {
    return normalized;
  }
  const lower = name.toLowerCase();
  if (lower.includes('tivi') || lower.includes('giá treo')) return 'TV';
  if (lower.includes('loa') || lower.includes('âm thanh') || lower.includes('micro')) return 'AT';
  if (lower.includes('bàn') || lower.includes('ghế') || lower.includes('bảng')) return 'G-B';
  if (lower.includes('điều hòa') || lower.includes('tủ lạnh') || lower.includes('cây nước') || lower.includes('lọc nước')) return 'ĐL';
  if (lower.includes('bếp') || lower.includes('inox') || lower.includes('nấu cơm') || lower.includes('sấy bát') || lower.includes('hấp khăn') || lower.includes('tủ inox') || lower.includes('kệ inox')) return 'BEP';
  if (lower.includes('tủ đựng') || lower.includes('tủ sắt') || lower.includes('giá giày')) return 'SAT';
  if (lower.includes('máy tính') || lower.includes('máy in') || lower.includes('laptop') || lower.includes('microsoft')) return 'MT';
  if (lower.includes('y tế') || lower.includes('thuốc')) return 'YTE';
  return 'KHAC';
}

function slugCode(prefix, index) {
  return `${prefix}-${String(index).padStart(2, '0')}`;
}

function buildStaticCatalogs() {
  const users = [
    { id: 'user-1', fullName: 'Nguyễn Văn Minh', phone: '0912345001', email: 'minh.nv@vntech.vn', department: 'Ban Điều hành Dự án', active: true },
    { id: 'user-2', fullName: 'Trần Thị Hương', phone: '0912345002', email: 'huong.tt@vntech.vn', department: 'Phòng Kế toán', active: true },
    { id: 'user-3', fullName: 'Lê Hoàng Nam', phone: '0912345003', email: 'nam.lh@haison.vn', department: 'Kho vận & Kiểm kê', active: true },
    { id: 'user-4', fullName: 'Phạm Quốc Tuấn', phone: '0912345004', email: 'tuan.pq@vntech.vn', department: 'Phòng Kỹ thuật Triển khai', active: true },
    { id: 'user-5', fullName: 'Hoàng Thị Lan', phone: '0912345005', email: 'lan.ht@haison.vn', department: 'Vận hành & Hồ sơ', active: true },
    { id: 'user-6', fullName: 'Vũ Đức Hùng', phone: '0912345006', email: 'hung.vd@vntech.vn', department: 'Giám sát Chất lượng', active: true }
  ];

  const contractors = [
    {
      id: 'par-con-vnt',
      code: 'VNT',
      name: 'Công ty TNHH Phát triển VN Tech',
      type: PARTNER_TYPES.CONTRACTOR,
      contacts: [{ contactName: 'Nguyễn Văn Minh', contactRole: 'Đại diện liên danh', phone: '0912345001' }],
      paymentAccount: 'Vietcombank CN Hà Nội - 0011001928374',
      address: 'Hà Nội',
      note: 'Thành viên đứng đầu liên danh gói thầu 04 Yên Bài',
      active: true
    },
    {
      id: 'par-con-hs',
      code: 'HS',
      name: 'Công ty TNHH Tổng hợp Hải Sơn',
      type: PARTNER_TYPES.CONTRACTOR,
      contacts: [{ contactName: 'Trần Hải Sơn', contactRole: 'Giám đốc', phone: '0904333444' }],
      paymentAccount: 'BIDV CN Tây Hồ - 1201000849201',
      address: 'Hà Nội',
      note: 'Thành viên liên danh gói thầu 04 Yên Bài',
      active: true
    }
  ];

  const installers = [
    {
      id: 'par-ins-1',
      code: 'THO-DL',
      name: 'Đội thi công Điện lạnh – Tivi (Anh Dũng)',
      type: PARTNER_TYPES.INSTALLER,
      contacts: [{ contactName: 'Phạm Anh Dũng', contactRole: 'Đội trưởng điện lạnh', phone: '0983111222' }],
      paymentAccount: 'TPBank - 03849201922',
      address: 'Ba Vì, Hà Nội',
      note: 'Lắp đặt điều hòa, tivi, cây nước nóng lạnh, máy lọc nước',
      active: true
    },
    {
      id: 'par-ins-2',
      code: 'THO-NT',
      name: 'Đội lắp đặt Bàn ghế – Tủ sắt – Bảng (Anh Thắng)',
      type: PARTNER_TYPES.INSTALLER,
      contacts: [{ contactName: 'Nguyễn Văn Thắng', contactRole: 'Tổ trưởng nội thất', phone: '0983333444' }],
      paymentAccount: 'MBBank - 0983333444',
      address: 'Sơn Tây, Hà Nội',
      note: 'Lắp đặt bàn ghế học sinh, bàn ghế bán trú, bảng trượt',
      active: true
    },
    {
      id: 'par-ins-3',
      code: 'THO-BEP',
      name: 'Đội thi công Thiết bị Bếp Inox (Anh Long)',
      type: PARTNER_TYPES.INSTALLER,
      contacts: [{ contactName: 'Đỗ Hoàng Long', contactRole: 'Kỹ thuật trưởng bếp', phone: '0983555666' }],
      paymentAccount: 'Techcombank - 190382910293',
      address: 'Hoài Đức, Hà Nội',
      note: 'Lắp đặt tủ cơm, bếp từ, tủ sấy bát, hệ thống inox',
      active: true
    },
    {
      id: 'par-ins-4',
      code: 'THO-CNTT',
      name: 'Đội cấu hình Âm thanh – CNTT (Anh Phong)',
      type: PARTNER_TYPES.INSTALLER,
      contacts: [{ contactName: 'Lê Thanh Phong', contactRole: 'Kỹ thuật CNTT', phone: '0983777888' }],
      paymentAccount: 'ACB - 201928374',
      address: 'Cầu Giấy, Hà Nội',
      note: 'Cài đặt máy tính, âm thanh, thiết bị trình chiếu',
      active: true
    }
  ];

  return { users, contractors, installers };
}

function buildLocations(ybProjectId, bvProjectId) {
  return [
    {
      id: 'loc-area-vh',
      projectId: ybProjectId,
      parentId: null,
      code: 'XA-VH',
      name: 'Xã Vân Hòa',
      levelType: LOCATION_LEVELS.AREA,
      contacts: [{ contactName: 'Đầu mối điều phối cụm Vân Hòa', contactRole: 'Điều phối', phone: '0988373071' }],
      address: 'Xã Vân Hòa, Ba Vì, Hà Nội',
      note: 'Cụm trường Mầm non & Tiểu học Vân Hòa',
      active: true
    },
    {
      id: 'loc-sch-mn-vh',
      projectId: ybProjectId,
      parentId: 'loc-area-vh',
      code: 'MN-VH',
      name: 'Trường Mầm non Vân Hòa',
      levelType: LOCATION_LEVELS.SCHOOL,
      contacts: [{ contactName: 'Ban Giám hiệu MN Vân Hòa', contactRole: 'Chủ đầu tư thụ hưởng', phone: '0988373071' }],
      address: 'Xã Vân Hòa, Ba Vì',
      note: 'Đơn vị ký nghiệm thu cấp trường',
      active: true
    },
    {
      id: 'loc-br-mn-vh-ph2',
      projectId: ybProjectId,
      parentId: 'loc-sch-mn-vh',
      code: 'MN-VH-PH2',
      name: 'Phân hiệu 2 – MN Vân Hòa',
      levelType: LOCATION_LEVELS.BRANCH,
      contacts: [{ contactName: 'Chị Hồng', contactRole: 'Phụ trách điểm trường', phone: '0988373071' }],
      address: 'Phân hiệu 2, MN Vân Hòa',
      note: 'Nút triển khai trực tiếp thiết bị mầm non Vân Hòa',
      active: true
    },
    {
      id: 'loc-sch-th-vh',
      projectId: ybProjectId,
      parentId: 'loc-area-vh',
      code: 'TH-VH',
      name: 'Trường Tiểu học Vân Hòa',
      levelType: LOCATION_LEVELS.SCHOOL,
      contacts: [{ contactName: 'Hiệu trưởng TH Vân Hòa', contactRole: 'Chủ đầu tư thụ hưởng', phone: '0387151517' }],
      address: 'Xã Vân Hòa, Ba Vì',
      note: 'Quản lý Phân hiệu 2 (Điểm A & Điểm B)',
      active: true
    },
    {
      id: 'loc-br-th-vh-ph2',
      projectId: ybProjectId,
      parentId: 'loc-sch-th-vh',
      code: 'TH-VH-PH2',
      name: 'Phân hiệu 2 – TH Vân Hòa',
      levelType: LOCATION_LEVELS.BRANCH,
      contacts: [{ contactName: 'Anh Hải', contactRole: 'Hiệu phó phụ trách PH2', phone: '0387151517' }],
      address: 'Phân hiệu 2, TH Vân Hòa',
      note: 'Tự động cộng gộp Điểm A và Điểm B',
      active: true
    },
    {
      id: 'loc-fac-th-vh-a',
      projectId: ybProjectId,
      parentId: 'loc-br-th-vh-ph2',
      code: 'TH-VH-A',
      name: 'Điểm A (4 phòng)',
      levelType: LOCATION_LEVELS.FACILITY,
      contacts: [{ contactName: 'Bảo vệ Điểm A', contactRole: 'Mở cửa & nhận hàng', phone: '0384501622' }],
      address: 'Điểm A, PH2 TH Vân Hòa',
      note: 'Chia làm 4 phòng học',
      active: true
    },
    {
      id: 'loc-fac-th-vh-b',
      projectId: ybProjectId,
      parentId: 'loc-br-th-vh-ph2',
      code: 'TH-VH-B',
      name: 'Điểm B (4 phòng)',
      levelType: LOCATION_LEVELS.FACILITY,
      contacts: [{ contactName: 'Bảo vệ Điểm B', contactRole: 'Mở cửa & nhận hàng', phone: '038792428' }],
      address: 'Điểm B, PH2 TH Vân Hòa',
      note: 'Chia làm 4 phòng học',
      active: true
    },
    {
      id: 'loc-area-yb',
      projectId: ybProjectId,
      parentId: null,
      code: 'XA-YB',
      name: 'Xã Yên Bài',
      levelType: LOCATION_LEVELS.AREA,
      contacts: [{ contactName: 'Đầu mối điều phối cụm Yên Bài', contactRole: 'Điều phối', phone: '0978237887' }],
      address: 'Xã Yên Bài, Ba Vì, Hà Nội',
      note: 'Cụm trường Mầm non & Tiểu học Yên Bài',
      active: true
    },
    {
      id: 'loc-sch-mn-yb',
      projectId: ybProjectId,
      parentId: 'loc-area-yb',
      code: 'MN-YB',
      name: 'Trường Mầm non Yên Bài',
      levelType: LOCATION_LEVELS.SCHOOL,
      contacts: [{ contactName: 'Cô Nhàn', contactRole: 'Phụ trách trường MN Yên Bài', phone: '0978237887' }],
      address: 'Xã Yên Bài, Ba Vì',
      note: 'Gồm Điểm trường chính (Điểm 1, 2) và Phân hiệu 2',
      active: true
    },
    {
      id: 'loc-fac-mn-yb-chinh',
      projectId: ybProjectId,
      parentId: 'loc-sch-mn-yb',
      code: 'MN-YB-CHINH',
      name: 'Điểm trường chính – MN Yên Bài',
      levelType: LOCATION_LEVELS.FACILITY,
      contacts: [{ contactName: 'Cô Nhàn', contactRole: 'Phụ trách nhận hàng', phone: '0978237887' }],
      address: 'Điểm trường chính (Điểm 1 & Điểm 2), MN Yên Bài',
      note: 'Triển khai Tivi, Loa, Điều hòa, Tủ đồ dùng cá nhân',
      active: true
    },
    {
      id: 'loc-br-mn-yb-ph2',
      projectId: ybProjectId,
      parentId: 'loc-sch-mn-yb',
      code: 'MN-YB-PH2',
      name: 'Phân hiệu 2 – MN Yên Bài',
      levelType: LOCATION_LEVELS.BRANCH,
      contacts: [{ contactName: 'Cô Nhàn', contactRole: 'Phụ trách phân hiệu', phone: '0978237887' }],
      address: 'Phân hiệu 2, MN Yên Bài',
      note: 'Triển khai thiết bị tại phân hiệu 2',
      active: true
    },
    {
      id: 'loc-sch-th-yb',
      projectId: ybProjectId,
      parentId: 'loc-area-yb',
      code: 'TH-YB',
      name: 'Trường Tiểu học Yên Bài',
      levelType: LOCATION_LEVELS.SCHOOL,
      contacts: [{ contactName: 'Ban Giám hiệu TH Yên Bài', contactRole: 'Chủ đầu tư thụ hưởng', phone: '0392527780' }],
      address: 'Xã Yên Bài, Ba Vì',
      note: 'Quản lý các phân hiệu Tiểu học Yên Bài',
      active: true
    },
    {
      id: 'loc-br-th-yb-ph1',
      projectId: ybProjectId,
      parentId: 'loc-sch-th-yb',
      code: 'TH-YB-PH1',
      name: 'Phân hiệu 1 – TH Yên Bài',
      levelType: LOCATION_LEVELS.BRANCH,
      contacts: [{ contactName: 'Cô Thu', contactRole: 'Phụ trách phân hiệu 1', phone: '0392527780' }],
      address: 'Phân hiệu 1, TH Yên Bài',
      note: 'Triển khai bảng trượt chống lóa và thiết bị lớp học',
      active: true
    },
    {
      id: 'loc-fac-yb-khac',
      projectId: ybProjectId,
      parentId: 'loc-area-yb',
      code: 'YB-CHUNG',
      name: 'Kho điều phối & Các điểm còn lại Yên Bài',
      levelType: LOCATION_LEVELS.FACILITY,
      contacts: [{ contactName: 'Lê Hoàng Nam', contactRole: 'Thủ kho điều phối', phone: '0912345003' }],
      address: 'Kho tập kết Yên Bài',
      note: 'Phần khối lượng chờ chốt điểm lẻ trên bảng bố trí vị trí triển khai',
      active: true
    },
    {
      id: 'loc-bv-sch',
      projectId: bvProjectId,
      parentId: null,
      code: 'TH-BV',
      name: 'Trường THCS Ba Vì',
      levelType: LOCATION_LEVELS.SCHOOL,
      contacts: [{ contactName: 'Thầy Tùng', contactRole: 'Hiệu trưởng', phone: '0977111222' }],
      address: 'Ba Vì, Hà Nội',
      note: 'Dự án mở rộng 2026',
      active: true
    },
    {
      id: 'loc-bv-fac',
      projectId: bvProjectId,
      parentId: 'loc-bv-sch',
      code: 'TH-BV-CS1',
      name: 'Cơ sở 1 – Phòng học bộ môn',
      levelType: LOCATION_LEVELS.FACILITY,
      contacts: [{ contactName: 'Cô Mai', contactRole: 'Giáo vụ', phone: '0977333444' }],
      address: 'Khu A, THCS Ba Vì',
      note: 'Phòng chức năng',
      active: true
    }
  ];
}

const KNOWN_SITE_DEPLOYMENTS = {
  UA65U8500H: [
    { locationNodeId: 'loc-br-mn-vh-ph2', qty: 14, note: '14/19 chiếc tại PH2 MN Vân Hòa' },
    { locationNodeId: 'loc-fac-mn-yb-chinh', qty: 5, note: '5 chiếc điểm trường chính MN Yên Bài' }
  ],
  'ZX-315I PRO': [
    { locationNodeId: 'loc-fac-mn-yb-chinh', qty: 1, note: 'Điểm trường chính MN Yên Bài' },
    { locationNodeId: 'loc-br-mn-yb-ph2', qty: 1, note: 'Phân hiệu 2 MN Yên Bài' },
    { locationNodeId: 'loc-br-mn-vh-ph2', qty: 1, note: 'MN Vân Hòa PH2' }
  ],
  BTEBS01: [{ locationNodeId: 'loc-br-mn-vh-ph2', qty: 115, note: '115/120 bàn PH2 MN Vân Hòa' }],
  GTEBS01: [{ locationNodeId: 'loc-br-mn-vh-ph2', qty: 215, note: '215/240 ghế PH2 MN Vân Hòa' }],
  KGWD03BT1D: [{ locationNodeId: 'loc-br-mn-vh-ph2', qty: 7, note: '7/14 chiếc tại PH2 MN Vân Hòa' }],
  'AH-XP18DBW': [{ locationNodeId: 'loc-fac-mn-yb-chinh', qty: 24, note: 'Điểm 1 & Điểm 2 MN Yên Bài' }],
  C15: [{ locationNodeId: 'loc-br-mn-vh-ph2', qty: 1, note: 'Phòng y tế PH2 MN Vân Hòa' }],
  'EUM0930AD-VN': [{ locationNodeId: 'loc-br-mn-vh-ph2', qty: 1, note: 'PH2 MN Vân Hòa' }],
  TUBS02: [{ locationNodeId: 'loc-br-mn-vh-ph2', qty: 27, note: '27/28 tủ tại PH2 MN Vân Hòa' }],
  TUBS01: [{ locationNodeId: 'loc-fac-mn-yb-chinh', qty: 19, note: 'Điểm trường chính MN Yên Bài' }],
  'KT-KB80': [{ locationNodeId: 'loc-br-mn-vh-ph2', qty: 2, note: 'PH2 MN Vân Hòa' }],
  BANGBS01: [{ locationNodeId: 'loc-br-th-yb-ph1', qty: 13, note: '13/20 bảng tại PH1 TH Yên Bài' }],
  BANBS01: [
    { locationNodeId: 'loc-fac-th-vh-a', qty: 66, note: 'Điểm A (4 phòng)' },
    { locationNodeId: 'loc-fac-th-vh-b', qty: 39, note: 'Điểm B (4 phòng)' }
  ],
  BANBS02: [
    { locationNodeId: 'loc-fac-th-vh-a', qty: 180, note: 'Điểm A (4 phòng)' },
    { locationNodeId: 'loc-fac-th-vh-b', qty: 120, note: 'Điểm B (4 phòng)' }
  ]
};

function buildSiteAllocationsForSku(sku, totalQty) {
  const presets = KNOWN_SITE_DEPLOYMENTS[sku] || [];
  const list = [];
  let assigned = 0;

  for (const preset of presets) {
    if (assigned + preset.qty <= totalQty) {
      list.push({ ...preset });
      assigned += preset.qty;
    }
  }

  const remaining = totalQty - assigned;
  if (remaining > 0) {
    list.push({
      locationNodeId: 'loc-fac-yb-khac',
      qty: remaining,
      note: assigned > 0 ? 'Phần còn lại chờ phân bổ thêm điểm trường' : 'Tập kết kho điều phối Yên Bài'
    });
  }
  return list;
}

function buildSteps(ybProjectId, bvProjectId, supplierMap) {
  const baoSonId = supplierMap.get('Công ty TNHH Thiết bị GD&ĐC Bảo Sơn') || null;
  const tienThoId = supplierMap.get('Công ty TNHH Inox Tiến Thọ') || null;
  const sharpId = supplierMap.get('Sharp') || null;

  const ybSteps = [
    {
      id: 'step-yb-01',
      projectId: ybProjectId,
      order: 1,
      code: 'B1',
      name: 'Khảo sát & Chốt danh mục điểm triển khai',
      dependsOn: [],
      startDate: '2026-11-01',
      dueDate: '2026-11-10',
      completedAt: '2026-11-09',
      status: STEP_STATUSES.COMPLETED,
      progressPercent: 100,
      assigneeId: 'user-1',
      roleCode: 'LEADER',
      managerId: 'user-6',
      howToDo: 'Rà soát 4 trường, xác nhận phòng lớp, SĐT bảo vệ và hiệu phó phụ trách từng phân hiệu.',
      supplierId: null,
      contractorId: 'par-con-vnt',
      installerId: null,
      locationNodeId: 'loc-area-yb',
      payment: { plannedAmount: 0, paidAmount: 0, status: PAYMENT_STATUSES.UNPAID, accountingUserId: 'user-2', contactNote: 'Không phát sinh thanh toán' },
      tasks: [
        { id: 'task-yb-1a', stepId: 'step-yb-01', name: 'Chốt sơ đồ Điểm A/B TH Vân Hòa với anh Hải', startDate: '2026-11-01', dueDate: '2026-11-05', completedAt: '2026-11-05', status: STEP_STATUSES.COMPLETED, progressPercent: 100, assigneeId: 'user-4', roleCode: 'TRIEN_KHAI', managerId: 'user-1', howToDo: 'Xác nhận số phòng học và cổng xe tải vào', supplierId: null, contractorId: 'par-con-vnt', installerId: null, locationNodeId: 'loc-br-th-vh-ph2', payment: { plannedAmount: 0, paidAmount: 0, status: PAYMENT_STATUSES.UNPAID, accountingUserId: null, contactNote: '' } },
        { id: 'task-yb-1b', stepId: 'step-yb-01', name: 'Chốt điểm MN Vân Hòa & MN Yên Bài với chị Hồng, cô Nhàn', startDate: '2026-11-05', dueDate: '2026-11-10', completedAt: '2026-11-09', status: STEP_STATUSES.COMPLETED, progressPercent: 100, assigneeId: 'user-5', roleCode: 'VAN_HANH', managerId: 'user-1', howToDo: 'Chốt vị trí đặt tivi, cây nước và điều hòa', supplierId: null, contractorId: 'par-con-hs', installerId: null, locationNodeId: 'loc-br-mn-vh-ph2', payment: { plannedAmount: 0, paidAmount: 0, status: PAYMENT_STATUSES.UNPAID, accountingUserId: null, contactNote: '' } }
      ]
    },
    {
      id: 'step-yb-02',
      projectId: ybProjectId,
      order: 2,
      code: 'B2',
      name: 'Chốt hợp đồng & đặt hàng nhà cung cấp',
      dependsOn: ['step-yb-01'],
      startDate: '2026-11-11',
      dueDate: '2026-11-20',
      completedAt: '2026-11-19',
      status: STEP_STATUSES.COMPLETED,
      progressPercent: 100,
      assigneeId: 'user-1',
      roleCode: 'LEADER',
      managerId: 'user-6',
      howToDo: 'Chốt màu bàn ghế với Bảo Sơn, chốt tiến độ giao hàng 15 hãng sản xuất theo phân chia VN Tech & Hải Sơn.',
      supplierId: baoSonId,
      contractorId: 'par-con-vnt',
      installerId: null,
      locationNodeId: 'loc-fac-yb-khac',
      payment: { plannedAmount: 0, paidAmount: 0, status: PAYMENT_STATUSES.UNPAID, accountingUserId: 'user-2', contactNote: 'Ký phụ lục hợp đồng khung' },
      tasks: [
        { id: 'task-yb-2a', stepId: 'step-yb-02', name: 'Chốt màu đặt hàng Bàn cho trẻ & Ghế cho trẻ Bảo Sơn', startDate: '2026-11-11', dueDate: '2026-11-15', completedAt: '2026-11-15', status: STEP_STATUSES.COMPLETED, progressPercent: 100, assigneeId: 'user-5', roleCode: 'VAN_HANH', managerId: 'user-1', howToDo: 'Xác nhận bảng màu với hiệu trưởng MN Vân Hòa trước khi sản xuất', supplierId: baoSonId, contractorId: 'par-con-vnt', installerId: null, locationNodeId: 'loc-br-mn-vh-ph2', payment: { plannedAmount: 0, paidAmount: 0, status: PAYMENT_STATUSES.UNPAID, accountingUserId: null, contactNote: '' } }
      ]
    },
    {
      id: 'step-yb-03',
      projectId: ybProjectId,
      order: 3,
      code: 'B3',
      name: 'Tạm ứng & đối tiền đợt 1 với nhà cung cấp',
      dependsOn: ['step-yb-02'],
      startDate: '2026-11-21',
      dueDate: '2026-12-01',
      completedAt: null,
      status: STEP_STATUSES.IN_PROGRESS,
      progressPercent: 70,
      assigneeId: 'user-2',
      roleCode: 'KE_TOAN',
      managerId: 'user-1',
      howToDo: 'Đối chiếu đơn giá trúng thầu, tạm ứng 50% cho Bảo Sơn và Inox Tiến Thọ, lưu ủy nhiệm chi.',
      supplierId: baoSonId,
      contractorId: 'par-con-vnt',
      installerId: null,
      locationNodeId: null,
      payment: { plannedAmount: 2400000000, paidAmount: 1650000000, status: PAYMENT_STATUSES.PARTIAL, accountingUserId: 'user-2', contactNote: 'Đã CK Bảo Sơn & Tiến Thọ, chờ chứng từ đợt tiếp' },
      tasks: [
        { id: 'task-yb-3a', stepId: 'step-yb-03', name: 'Chuyển tạm ứng Bảo Sơn đợt 1', startDate: '2026-11-21', dueDate: '2026-11-26', completedAt: '2026-11-25', status: STEP_STATUSES.COMPLETED, progressPercent: 100, assigneeId: 'user-2', roleCode: 'KE_TOAN', managerId: 'user-1', howToDo: 'Đối chiếu số TK Bảo Sơn trên hợp đồng', supplierId: baoSonId, contractorId: 'par-con-vnt', installerId: null, locationNodeId: null, payment: { plannedAmount: 1400000000, paidAmount: 1400000000, status: PAYMENT_STATUSES.PAID, accountingUserId: 'user-2', contactNote: 'UNC #0142' } },
        { id: 'task-yb-3b', stepId: 'step-yb-03', name: 'Đối tiền hợp đồng Inox Tiến Thọ', startDate: '2026-11-26', dueDate: '2026-12-01', completedAt: null, status: STEP_STATUSES.IN_PROGRESS, progressPercent: 40, assigneeId: 'user-1', roleCode: 'KE_TOAN', managerId: 'user-2', howToDo: 'Kiểm tra phụ lục thiết bị bếp trước khi giải ngân', supplierId: tienThoId, contractorId: 'par-con-hs', installerId: null, locationNodeId: null, payment: { plannedAmount: 1000000000, paidAmount: 250000000, status: PAYMENT_STATUSES.PARTIAL, accountingUserId: 'user-2', contactNote: 'Đang chờ hóa đơn VAT' } }
      ]
    },
    {
      id: 'step-yb-04',
      projectId: ybProjectId,
      order: 4,
      code: 'B4',
      name: 'Nhập kho & kiểm kê thiết bị VN Tech (song song)',
      dependsOn: ['step-yb-02'],
      startDate: '2026-11-22',
      dueDate: '2026-12-10',
      completedAt: '2026-12-09',
      status: STEP_STATUSES.COMPLETED,
      progressPercent: 100,
      assigneeId: 'user-3',
      roleCode: 'KIEM_KE',
      managerId: 'user-6',
      howToDo: 'Kiểm đếm đủ 2.641 sản phẩm thuộc phần VN Tech (3.022.518.100 đ), đánh dấu cột Đã nhận & Đã kiểm tra.',
      supplierId: sharpId,
      contractorId: 'par-con-vnt',
      installerId: null,
      locationNodeId: 'loc-fac-yb-khac',
      payment: { plannedAmount: 3022518100, paidAmount: 2200000000, status: PAYMENT_STATUSES.PARTIAL, accountingUserId: 'user-2', contactNote: 'Đối chiếu phiếu nhập kho VN Tech' },
      tasks: []
    },
    {
      id: 'step-yb-05',
      projectId: ybProjectId,
      order: 5,
      code: 'B5',
      name: 'Nhập kho & kiểm kê thiết bị Hải Sơn (song song)',
      dependsOn: ['step-yb-02'],
      startDate: '2026-11-22',
      dueDate: '2026-12-12',
      completedAt: '2026-12-11',
      status: STEP_STATUSES.COMPLETED,
      progressPercent: 100,
      assigneeId: 'user-3',
      roleCode: 'KIEM_KE',
      managerId: 'user-6',
      howToDo: 'Kiểm đếm đủ 2.713 sản phẩm thuộc phần Hải Sơn (3.024.281.900 đ), đối chiếu tem nhãn CO/CQ.',
      supplierId: tienThoId,
      contractorId: 'par-con-hs',
      installerId: null,
      locationNodeId: 'loc-fac-yb-khac',
      payment: { plannedAmount: 3024281900, paidAmount: 1900000000, status: PAYMENT_STATUSES.PARTIAL, accountingUserId: 'user-2', contactNote: 'Đang đối tiền lô bếp Tiến Thọ' },
      tasks: []
    },
    {
      id: 'step-yb-06',
      projectId: ybProjectId,
      order: 6,
      code: 'B6',
      name: 'Phân loại & điều phối vận chuyển đến điểm trường',
      dependsOn: ['step-yb-04', 'step-yb-05'],
      startDate: '2026-12-11',
      dueDate: '2026-12-16',
      completedAt: '2026-12-14',
      status: STEP_STATUSES.COMPLETED,
      progressPercent: 100,
      assigneeId: 'user-5',
      roleCode: 'VAN_HANH',
      managerId: 'user-1',
      howToDo: 'Chia xe chở hàng đúng số lượng về MN Vân Hòa PH2, MN Yên Bài, TH Yên Bài PH1, Điểm A & Điểm B TH Vân Hòa.',
      supplierId: null,
      contractorId: 'par-con-vnt',
      installerId: null,
      locationNodeId: 'loc-area-vh',
      payment: { plannedAmount: 45000000, paidAmount: 45000000, status: PAYMENT_STATUSES.PAID, accountingUserId: 'user-2', contactNote: 'Đã thanh toán cước vận tải' },
      tasks: []
    },
    {
      id: 'step-yb-07',
      projectId: ybProjectId,
      order: 7,
      code: 'B7',
      name: 'Thi công lắp đặt điện tử & điện lạnh (song song)',
      dependsOn: ['step-yb-06'],
      startDate: '2026-12-14',
      dueDate: '2026-12-20',
      completedAt: null,
      status: STEP_STATUSES.IN_PROGRESS,
      progressPercent: 60,
      assigneeId: 'user-4',
      roleCode: 'TRIEN_KHAI',
      managerId: 'user-6',
      howToDo: 'Treo 37 Tivi 65 inch, lắp 24 Điều hòa Sharp tại MN Yên Bài điểm chính và test chạy thử cây nước.',
      supplierId: sharpId,
      contractorId: 'par-con-vnt',
      installerId: 'par-ins-1',
      locationNodeId: 'loc-fac-mn-yb-chinh',
      payment: { plannedAmount: 85000000, paidAmount: 40000000, status: PAYMENT_STATUSES.PARTIAL, accountingUserId: 'user-2', contactNote: 'Tạm ứng nhân công đội Anh Dũng' },
      tasks: [
        { id: 'task-yb-7a', stepId: 'step-yb-07', name: 'Lắp 24 bộ Điều hòa điểm chính MN Yên Bài', startDate: '2026-12-14', dueDate: '2026-12-18', completedAt: null, status: STEP_STATUSES.IN_PROGRESS, progressPercent: 70, assigneeId: 'user-4', roleCode: 'TRIEN_KHAI', managerId: 'user-6', howToDo: 'Điểm 1: 16 bộ, Điểm 2: 8 bộ; liên hệ Cô Nhàn trước khi vào trường', supplierId: sharpId, contractorId: 'par-con-vnt', installerId: 'par-ins-1', locationNodeId: 'loc-fac-mn-yb-chinh', payment: { plannedAmount: 60000000, paidAmount: 40000000, status: PAYMENT_STATUSES.PARTIAL, accountingUserId: 'user-2', contactNote: '' } },
        { id: 'task-yb-7b', stepId: 'step-yb-07', name: 'Treo Tivi 65 inch & kiểm tra nguồn PH2 MN Vân Hòa', startDate: '2026-12-15', dueDate: '2026-12-20', completedAt: null, status: STEP_STATUSES.IN_PROGRESS, progressPercent: 50, assigneeId: 'user-4', roleCode: 'TRIEN_KHAI', managerId: 'user-6', howToDo: 'Treo 14 chiếc tại PH2 MN Vân Hòa', supplierId: null, contractorId: 'par-con-hs', installerId: 'par-ins-1', locationNodeId: 'loc-br-mn-vh-ph2', payment: { plannedAmount: 25000000, paidAmount: 0, status: PAYMENT_STATUSES.UNPAID, accountingUserId: 'user-2', contactNote: '' } }
      ]
    },
    {
      id: 'step-yb-08',
      projectId: ybProjectId,
      order: 8,
      code: 'B8',
      name: 'Lắp đặt bàn ghế, tủ inox & thiết bị bếp (song song)',
      dependsOn: ['step-yb-06'],
      startDate: '2026-12-14',
      dueDate: '2026-12-19',
      completedAt: null,
      status: STEP_STATUSES.IN_PROGRESS,
      progressPercent: 75,
      assigneeId: 'user-4',
      roleCode: 'TRIEN_KHAI',
      managerId: 'user-6',
      howToDo: 'Sắp xếp 105 bộ bàn ghế bán trú + 300 bộ bàn ghế HS vào 4 phòng Điểm A & 4 phòng Điểm B TH Vân Hòa; lắp bảng trượt PH1 TH Yên Bài.',
      supplierId: baoSonId,
      contractorId: 'par-con-hs',
      installerId: 'par-ins-2',
      locationNodeId: 'loc-br-th-vh-ph2',
      payment: { plannedAmount: 65000000, paidAmount: 35000000, status: PAYMENT_STATUSES.PARTIAL, accountingUserId: 'user-2', contactNote: 'Đội Anh Thắng thi công Điểm A, B' },
      tasks: [
        { id: 'task-yb-8a', stepId: 'step-yb-08', name: 'Lắp 66 bộ bán trú + 180 bộ HS tại Điểm A', startDate: '2026-12-14', dueDate: '2026-12-16', completedAt: '2026-12-15', status: STEP_STATUSES.COMPLETED, progressPercent: 100, assigneeId: 'user-4', roleCode: 'TRIEN_KHAI', managerId: 'user-6', howToDo: 'Gọi bảo vệ Điểm A (0384501622)', supplierId: baoSonId, contractorId: 'par-con-vnt', installerId: 'par-ins-2', locationNodeId: 'loc-fac-th-vh-a', payment: { plannedAmount: 35000000, paidAmount: 35000000, status: PAYMENT_STATUSES.PAID, accountingUserId: 'user-2', contactNote: '' } },
        { id: 'task-yb-8b', stepId: 'step-yb-08', name: 'Lắp 39 bộ bán trú + 120 bộ HS tại Điểm B', startDate: '2026-12-16', dueDate: '2026-12-19', completedAt: null, status: STEP_STATUSES.IN_PROGRESS, progressPercent: 50, assigneeId: 'user-4', roleCode: 'TRIEN_KHAI', managerId: 'user-6', howToDo: 'Gọi bảo vệ Điểm B (038792428)', supplierId: baoSonId, contractorId: 'par-con-hs', installerId: 'par-ins-2', locationNodeId: 'loc-fac-th-vh-b', payment: { plannedAmount: 30000000, paidAmount: 0, status: PAYMENT_STATUSES.UNPAID, accountingUserId: 'user-2', contactNote: '' } }
      ]
    },
    {
      id: 'step-yb-09',
      projectId: ybProjectId,
      order: 9,
      code: 'B9',
      name: 'Nghiệm thu, bàn giao & ký hồ sơ từng cấp trường',
      dependsOn: ['step-yb-07', 'step-yb-08'],
      startDate: '2026-12-21',
      dueDate: '2026-12-26',
      completedAt: null,
      status: STEP_STATUSES.NOT_STARTED,
      progressPercent: 0,
      assigneeId: 'user-5',
      roleCode: 'VAN_HANH',
      managerId: 'user-1',
      howToDo: 'Sinh biên bản giao nhận cấp Cơ sở và biên bản nghiệm thu gộp cấp Trường, ký đầy đủ 3 bên.',
      supplierId: null,
      contractorId: 'par-con-vnt',
      installerId: null,
      locationNodeId: 'loc-sch-th-vh',
      payment: { plannedAmount: 0, paidAmount: 0, status: PAYMENT_STATUSES.UNPAID, accountingUserId: 'user-2', contactNote: 'Chờ hoàn thiện lắp đặt B7, B8' },
      tasks: []
    },
    {
      id: 'step-yb-10',
      projectId: ybProjectId,
      order: 10,
      code: 'B10',
      name: 'Quyết toán, đối tiền hoàn công & đóng dự án',
      dependsOn: ['step-yb-03', 'step-yb-09'],
      startDate: '2026-12-27',
      dueDate: '2026-12-30',
      completedAt: null,
      status: STEP_STATUSES.NOT_STARTED,
      progressPercent: 0,
      assigneeId: 'user-2',
      roleCode: 'KE_TOAN',
      managerId: 'user-1',
      howToDo: 'Đối chiếu đủ hóa đơn VAT đầu vào/đầu ra 6.046.800.000 đ, tất toán công nợ NCC và thợ.',
      supplierId: null,
      contractorId: 'par-con-vnt',
      installerId: null,
      locationNodeId: null,
      payment: { plannedAmount: 6046800000, paidAmount: 0, status: PAYMENT_STATUSES.UNPAID, accountingUserId: 'user-2', contactNote: 'Chốt nghiệm thu toàn gói thầu' },
      tasks: []
    }
  ];

  const bvSteps = [
    {
      id: 'step-bv-01',
      projectId: bvProjectId,
      order: 1,
      code: 'B1',
      name: 'Khảo sát phòng học bộ môn Ba Vì',
      dependsOn: [],
      startDate: '2026-12-01',
      dueDate: '2026-12-10',
      completedAt: '2026-12-08',
      status: STEP_STATUSES.COMPLETED,
      progressPercent: 100,
      assigneeId: 'user-4',
      roleCode: 'LEADER',
      managerId: 'user-6',
      howToDo: 'Khảo sát mặt bằng phòng bộ môn THCS Ba Vì.',
      supplierId: null,
      contractorId: 'par-con-vnt',
      installerId: null,
      locationNodeId: 'loc-bv-fac',
      payment: { plannedAmount: 0, paidAmount: 0, status: PAYMENT_STATUSES.UNPAID, accountingUserId: 'user-2', contactNote: '' },
      tasks: []
    },
    {
      id: 'step-bv-02',
      projectId: bvProjectId,
      order: 2,
      code: 'B2',
      name: 'Kiểm kê thiết bị nhập kho dự án Ba Vì',
      dependsOn: ['step-bv-01'],
      startDate: '2026-12-11',
      dueDate: '2026-12-22',
      completedAt: null,
      status: STEP_STATUSES.IN_PROGRESS,
      progressPercent: 50,
      assigneeId: 'user-1',
      roleCode: 'KIEM_KE',
      managerId: 'user-4',
      howToDo: 'Nhân sự Minh chuyển sang vai trò Kiểm kê ở dự án Ba Vì để chứng minh phân quyền động.',
      supplierId: sharpId,
      contractorId: 'par-con-vnt',
      installerId: null,
      locationNodeId: 'loc-bv-fac',
      payment: { plannedAmount: 650000000, paidAmount: 300000000, status: PAYMENT_STATUSES.PARTIAL, accountingUserId: 'user-2', contactNote: 'Đã tạm ứng 300tr' },
      tasks: []
    },
    {
      id: 'step-bv-03',
      projectId: bvProjectId,
      order: 3,
      code: 'B3',
      name: 'Lắp đặt & bàn giao phòng bộ môn Ba Vì',
      dependsOn: ['step-bv-02'],
      startDate: '2026-12-23',
      dueDate: '2027-01-15',
      completedAt: null,
      status: STEP_STATUSES.NOT_STARTED,
      progressPercent: 0,
      assigneeId: 'user-1',
      roleCode: 'TRIEN_KHAI',
      managerId: 'user-4',
      howToDo: 'Lắp đặt hoàn chỉnh và ký biên bản nghiệm thu.',
      supplierId: null,
      contractorId: 'par-con-vnt',
      installerId: 'par-ins-4',
      locationNodeId: 'loc-bv-fac',
      payment: { plannedAmount: 600000000, paidAmount: 0, status: PAYMENT_STATUSES.UNPAID, accountingUserId: 'user-2', contactNote: '' },
      tasks: []
    }
  ];

  return [...ybSteps, ...bvSteps];
}

/**
 * Parse the Yên Bài 04 Excel file (read-only) and return a full validated JSON seed payload.
 * @param {string} excelPath
 * @returns {Record<string, any>}
 */
export function buildYenBaiSeed(excelPath) {
  const fileBuffer = fs.readFileSync(excelPath);
  const entries = readZipEntries(fileBuffer);
  const sharedStrings = parseSharedStrings(entries.get('xl/sharedStrings.xml'));
  const sheets = parseWorkbookSheets(
    entries.get('xl/workbook.xml'),
    entries.get('xl/_rels/workbook.xml.rels')
  );

  const mergedTarget = sheets.get('Tổng hợp gộp');
  const vntTarget = sheets.get('VN Tech nhập hàng');
  if (!mergedTarget || !vntTarget) {
    throw new Error('File Excel thiếu sheet "Tổng hợp gộp" hoặc "VN Tech nhập hàng".');
  }

  const mergedRows = parseSheetRows(entries.get(mergedTarget), sharedStrings);
  const vntRows = parseSheetRows(entries.get(vntTarget), sharedStrings);

  // Build SKU -> category map from "VN Tech nhập hàng"
  const skuCategoryMap = new Map();
  for (const row of vntRows) {
    if (row.rowNumber < 5) continue;
    const sku = (row.cells.D || '').trim().toUpperCase();
    const cat = (row.cells.C || '').trim().toUpperCase();
    if (sku && cat) {
      skuCategoryMap.set(sku, cat);
    }
  }

  const supplierMap = new Map();
  const suppliers = [];
  const products = [];
  const ybProjectId = 'proj-yb04';
  const bvProjectId = 'proj-bv26';
  const allocations = [];

  for (const row of mergedRows) {
    if (row.rowNumber < 5) continue;
    const stt = row.cells.A || '';
    if (!/^\d+$/.test(stt)) continue;

    const name = row.cells.B || '';
    const sku = (row.cells.C || '').trim().toUpperCase();
    if (!name || !sku) continue;
    const brand = row.cells.D || '';
    const manufacturerName = (row.cells.E || '').trim();
    const origin = row.cells.F || '';
    const unit = row.cells.G || 'Chiếc';
    const unitPriceVat = Number(row.cells.H || 0);
    const totalQty = Number(row.cells.I || 0);
    const vntQty = Number(row.cells.J || 0);
    const hsQty = Number(row.cells.K || 0);
    const note = row.cells.T || '';

    let manufacturerId = null;
    if (manufacturerName) {
      if (!supplierMap.has(manufacturerName)) {
        const idx = suppliers.length + 1;
        const supId = `par-sup-${String(idx).padStart(2, '0')}`;
        supplierMap.set(manufacturerName, supId);
        suppliers.push({
          id: supId,
          code: slugCode('NCC', idx),
          name: manufacturerName,
          type: PARTNER_TYPES.SUPPLIER,
          contacts: [],
          paymentAccount: '',
          address: origin || 'Việt Nam',
          note: 'Trích từ danh sách hãng sản xuất gói thầu Yên Bài 04',
          active: true
        });
      }
      manufacturerId = supplierMap.get(manufacturerName);
    }

    const productId = `prd-yb-${stt.padStart(2, '0')}`;
    const category = inferCategory(name, skuCategoryMap.get(sku));
    products.push({
      id: productId,
      sku,
      name,
      category,
      brand,
      manufacturerId,
      origin,
      unit,
      unitPriceVat,
      note,
      active: true
    });

    const siteAllocations = buildSiteAllocationsForSku(sku, totalQty);
    const receivedQty = Number(stt) <= 20 ? totalQty : Math.floor(totalQty * 0.5);
    const installedQty = Number(stt) <= 15 ? Math.floor(receivedQty * 0.6) : 0;

    allocations.push({
      id: `alloc-yb-${stt.padStart(2, '0')}`,
      projectId: ybProjectId,
      productId,
      totalQty,
      unitPriceVat,
      contractorSplits: [
        { contractorId: 'par-con-vnt', qty: vntQty },
        { contractorId: 'par-con-hs', qty: hsQty }
      ],
      siteAllocations,
      receivedQty,
      inspected: Number(stt) <= 20,
      installedQty,
      note
    });
  }

  const { users, contractors, installers } = buildStaticCatalogs();
  const partners = [...contractors, ...suppliers, ...installers];
  const locations = buildLocations(ybProjectId, bvProjectId);
  const projects = [
    {
      id: ybProjectId,
      code: 'YB04',
      name: 'Gói thầu 04 Yên Bài',
      leaderId: 'user-1',
      contractorIds: ['par-con-vnt', 'par-con-hs'],
      startDate: '2026-11-01',
      dueDate: '2026-12-30',
      totalBudget: 6046800000,
      status: 'active',
      description: 'Liên danh VN Tech – Hải Sơn: cung cấp và lắp đặt 86 mặt hàng (5.354 đơn vị) cho các trường Mầm non & Tiểu học cụm Yên Bài – Vân Hòa.'
    },
    {
      id: bvProjectId,
      code: 'BV26',
      name: 'Dự án Thiết bị Trường học Ba Vì 2026',
      leaderId: 'user-4',
      contractorIds: ['par-con-vnt'],
      startDate: '2026-12-01',
      dueDate: '2027-01-31',
      totalBudget: 1250000000,
      status: 'active',
      description: 'Dự án minh họa phân quyền vai trò động linh hoạt giữa các dự án.'
    }
  ];

  // Add 2 sample allocations for BV26 using existing catalog products
  if (products.length >= 2) {
    allocations.push(
      {
        id: 'alloc-bv-01',
        projectId: bvProjectId,
        productId: products[0].id,
        totalQty: 4,
        unitPriceVat: products[0].unitPriceVat,
        contractorSplits: [{ contractorId: 'par-con-vnt', qty: 4 }],
        siteAllocations: [{ locationNodeId: 'loc-bv-fac', qty: 4, note: 'Phòng bộ môn' }],
        receivedQty: 4,
        inspected: true,
        installedQty: 0,
        note: ''
      },
      {
        id: 'alloc-bv-02',
        projectId: bvProjectId,
        productId: products[2].id,
        totalQty: 2,
        unitPriceVat: products[2].unitPriceVat,
        contractorSplits: [{ contractorId: 'par-con-vnt', qty: 2 }],
        siteAllocations: [{ locationNodeId: 'loc-bv-fac', qty: 2, note: 'Phòng bộ môn' }],
        receivedQty: 2,
        inspected: true,
        installedQty: 0,
        note: ''
      }
    );
  }

  const steps = buildSteps(ybProjectId, bvProjectId, supplierMap);

  return {
    meta: {
      sourceFile: path.basename(excelPath),
      generatedAt: '2026-12-15',
      dynamicRoles: DYNAMIC_ROLES,
      productCategories: PRODUCT_CATEGORIES
    },
    users,
    partners,
    products,
    projects,
    locations,
    allocations,
    steps
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const excelPath = path.resolve('Document/15.12 Thông tin theo dõi quản lý dự án Yên Bài 04.xlsx');
  const outPath = path.resolve('data/yenbai04-seed.json');
  const seed = buildYenBaiSeed(excelPath);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(seed, null, 2), 'utf8');
  console.log(`Generated ${outPath}: ${seed.products.length} products, ${seed.partners.length} partners, ${seed.locations.length} locations, ${seed.steps.length} steps.`);
}
