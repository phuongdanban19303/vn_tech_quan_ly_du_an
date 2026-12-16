import test from 'node:test';
import assert from 'node:assert/strict';
import { ERROR_CODES } from '../src/domain/errors.js';
import {
  IMPORT_ENTITY_TYPES,
  buildEntityCsvTemplate,
  buildSmartEntityTemplateRows,
  parseEntityImportRows,
  parseEntityImportText
} from '../src/domain/excel-bulk-import.js';

const CONTEXT = {
  users: [
    { id: 'u1', fullName: 'Nguyễn Văn Minh', active: true },
    { id: 'u2', fullName: 'Trần Thị Hương', active: true }
  ],
  partners: [
    { id: 'sup-1', code: 'SS', name: 'Samsung Việt Nam', type: 'SUPPLIER', active: true },
    { id: 'ins-1', code: 'THO1', name: 'Đội lắp đặt Minh Đức', type: 'INSTALLER', active: true }
  ],
  locations: [
    { id: 'loc-leaf', projectId: 'proj-1', parentId: null, code: 'DIEM-A', name: 'Điểm A - MN Yên Bài', levelType: 'FACILITY', active: true }
  ],
  procurements: [
    { id: 'proc-1', projectId: 'proj-1', code: 'NM-01', batchName: 'Lô Smart TV 65 inch', requiresInstallation: true },
    { id: 'proc-2', projectId: 'proj-1', code: 'NM-02', batchName: 'Lô Chăn màn', requiresInstallation: false }
  ],
  deliveries: [
    { id: 'del-1', projectId: 'proj-1', code: 'GN-01', procurementBatchId: 'proc-1', batchName: 'Lô Smart TV 65 inch', requiresInstallation: true },
    { id: 'del-2', projectId: 'proj-1', code: 'GN-02', procurementBatchId: 'proc-2', batchName: 'Lô Chăn màn', requiresInstallation: false }
  ]
};

test('SPEC-007 F1: Sinh file CSV mẫu chuẩn UTF-8 BOM cho cả 6 thực thể và parse lại thành công', () => {
  for (const entityType of Object.values(IMPORT_ENTITY_TYPES)) {
    const csv = buildEntityCsvTemplate(entityType);
    assert.ok(csv.startsWith('\uFEFF'), `Template ${entityType} phải có UTF-8 BOM`);
    const parsed = parseEntityImportText(entityType, csv, CONTEXT);
    assert.ok(parsed.validRows.length >= 1, `Template ${entityType} phải có ít nhất 1 dòng mẫu hợp lệ`);
  }
});

test('SPEC-007 F1: Import B1 Nhập mua & B2 Giao nhận kiểm tra chặt chia % kho tạm và kế thừa Lô B1', () => {
  const procText = [
    'Mã lô\tTên lô hàng\tNguồn gốc\tPhân loại LĐ\tQuy mô\tNhà cung cấp\tNgười phụ trách\tVai trò\tNgày đặt mua\tNgày NCC hứa giao\tLộ trình',
    'NM-IMP-1\tLô TV 65 inch\tNhập khẩu\tCó LĐ\t30 chiếc\tSS\tTrần Thị Hương\tKế toán mua hàng\t2026-12-01\t2026-12-10\tBắc Ninh -> Ba Vì'
  ].join('\n');
  const pRes = parseEntityImportText(IMPORT_ENTITY_TYPES.PROCUREMENT, procText, CONTEXT);
  assert.equal(pRes.validRows.length, 1);
  assert.equal(pRes.validRows[0].supplierId, 'sup-1');
  assert.equal(pRes.validRows[0].assigneeId, 'u2');
  assert.equal(pRes.validRows[0].originScope, 'IMPORTED');
  assert.equal(pRes.validRows[0].requiresInstallation, true);

  // Delivery: 1 dòng hợp lệ (50/50 có ghi chú kho), 1 dòng lỗi (tổng % != 100), 1 dòng lỗi (gửi kho tạm thiếu ghi chú)
  const delText = [
    'Mã đợt\tMã lô B1\tTên lô hàng\tĐiểm nhận\tNgười phụ trách\t% Tại điểm\t% Gửi kho tạm\tGhi chú kho tạm\tCP Vận chuyển\tKhoản phát sinh\tSố tiền phát sinh',
    'GN-IMP-1\tNM-02\t\tDIEM-A\tNguyễn Văn Minh\t50\t50\tKho phụ Ba Vì\t3.000.000\tBốc xếp\t500.000',
    'GN-BAD-1\tNM-01\tLô lỗi %\tDIEM-A\tNguyễn Văn Minh\t60\t20\tKho phụ\t1000000\t\t0',
    'GN-BAD-2\tNM-01\tLô thiếu ghi chú kho\tDIEM-A\tNguyễn Văn Minh\t50\t50\t\t1000000\t\t0'
  ].join('\n');
  const dRes = parseEntityImportText(IMPORT_ENTITY_TYPES.DELIVERY, delText, CONTEXT);
  assert.equal(dRes.validRows.length, 1);
  assert.equal(dRes.errorRows.length, 2);
  assert.equal(dRes.validRows[0].batchName, 'Lô Chăn màn');
  assert.equal(dRes.validRows[0].requiresInstallation, false);
  assert.equal(dRes.validRows[0].shippingCost, 3000000);
  assert.equal(dRes.validRows[0].extraCosts.length, 1);
});

test('SPEC-007 F1: Import B4 Thi công chặn Lô Không LĐ & thiếu thợ NCTM; Import Địa điểm sắp cha trước con', () => {
  const conText = [
    'Mã phiếu\tMã lô\tTên hạng mục\tĐiểm thi công\tGiám sát\tĐối tác thi công\tDùng NCTM\tHọ tên thợ NCTM\tSĐT thợ NCTM\tCP Thi công',
    'TC-IMP-1\tGN-01\tLắp TV MN Yên Bài\tDIEM-A\tNguyễn Văn Minh\tTHO1\tCó\tNguyễn Văn Thợ\t0988111222\t8.000.000',
    'TC-BAD-KLD\tGN-02\tLắp Chăn màn\tDIEM-A\tNguyễn Văn Minh\tTHO1\tKhông\t\t\t1000000',
    'TC-BAD-NCTM\tGN-01\tThiếu SĐT thợ\tDIEM-A\tNguyễn Văn Minh\t\tCó\tAnh B\t\t1000000'
  ].join('\n');
  const cRes = parseEntityImportText(IMPORT_ENTITY_TYPES.CONSTRUCTION, conText, CONTEXT);
  assert.equal(cRes.validRows.length, 1);
  assert.equal(cRes.errorRows.length, 2);
  assert.equal(cRes.validRows[0].usesExternalWorkers, true);
  assert.equal(cRes.validRows[0].laborCost, 8000000);

  // Location: nhập con trước cha trong Excel -> tự sắp cha lên trước để dựng cây thành công
  const locText = [
    'Mã điểm\tTên điểm\tCấp địa điểm\tMã cấp cha\tĐịa chỉ\tNgười liên hệ\tSĐT',
    'DIEM-X\tĐiểm X\tFACILITY\tTR-X\tThôn 1\tAnh Bảo vệ\t0901234567',
    'TR-X\tTrường TH X\tSCHOOL\t\tXã Yên Bài\tHiệu trưởng\t0909888777'
  ].join('\n');
  const lRes = parseEntityImportText(IMPORT_ENTITY_TYPES.LOCATION, locText, CONTEXT);
  assert.equal(lRes.validRows.length, 2);
  assert.equal(lRes.validRows[0].code, 'TR-X');
  assert.equal(lRes.validRows[1].code, 'DIEM-X');
  assert.equal(lRes.validRows[1].parentCode, 'TR-X');

  assert.throws(
    () => parseEntityImportText('UNKNOWN_TYPE', 'a,b\n1,2', CONTEXT),
    (err) => err.code === ERROR_CODES.INVALID_ENUM_VALUE && err.status === 400
  );
});

test('SPEC-009: File mẫu Excel thông minh Bước 1 chứa sẵn Bảng kê & Import tự gom nhiều dòng cùng Mã lô thành 1 Lô tập kết', () => {
  const smartCtx = {
    ...CONTEXT,
    project: { id: 'proj-1', code: 'YB04', name: 'Yên Bài 04' },
    products: [
      { id: 'p-1', sku: 'TV65', name: 'Smart Tivi 65 inch', unit: 'Chiếc', originType: 'IMPORTED' },
      { id: 'p-2', sku: 'GT01', name: 'Giá treo Tivi', unit: 'Chiếc', originType: 'DOMESTIC_VN' },
      { id: 'p-3', sku: 'CM01', name: 'Chăn màn bán trú', unit: 'Bộ', originType: 'DOMESTIC_VN' }
    ],
    allocations: [
      { id: 'a-1', projectId: 'proj-1', productId: 'p-1', totalQty: 37, originType: 'IMPORTED', requiresInstallation: true },
      { id: 'a-2', projectId: 'proj-1', productId: 'p-2', totalQty: 40, originType: 'DOMESTIC_VN', requiresInstallation: true },
      { id: 'a-3', projectId: 'proj-1', productId: 'p-3', totalQty: 120, originType: 'DOMESTIC_VN', requiresInstallation: false }
    ],
    procurements: []
  };

  const rows = buildSmartEntityTemplateRows(IMPORT_ENTITY_TYPES.PROCUREMENT, smartCtx);
  assert.equal(rows.length, 4); // 1 header + 3 mặt hàng chưa mua từ Bảng kê

  // Người dùng chỉ cần chỉnh cột Mã lô (cột 0): 2 dòng đầu chung NM-YB04-01, dòng 3 sang NM-YB04-02
  rows[1][0] = 'NM-YB04-01';
  rows[2][0] = 'NM-YB04-01';
  rows[3][0] = 'NM-YB04-02';

  const parsed = parseEntityImportRows(IMPORT_ENTITY_TYPES.PROCUREMENT, rows, smartCtx);
  assert.equal(parsed.errorRows.length, 0);
  assert.equal(parsed.validRows.length, 2); // Gom 3 dòng thành đúng 2 lô!

  const batch1 = parsed.validRows.find((r) => r.code === 'NM-YB04-01');
  const batch2 = parsed.validRows.find((r) => r.code === 'NM-YB04-02');
  assert.equal(batch1.items.length, 2);
  assert.equal(batch1.originScope, 'MIXED');
  assert.equal(batch1.requiresInstallation, true);
  assert.ok(batch1.hubLocationNote.length > 0);
  assert.equal(batch2.items.length, 1);
  assert.equal(batch2.originScope, 'DOMESTIC_VN');
  assert.equal(batch2.requiresInstallation, false);
});

test('SPEC-009: File mẫu Excel thông minh Bước 2 điền sẵn từ Lô đã về tập kết & Import tự kế thừa danh sách hàng từ B1', () => {
  const smartCtx = {
    ...CONTEXT,
    project: { id: 'proj-1', code: 'YB04', name: 'Yên Bài 04' },
    procurements: [
      {
        id: 'proc-1',
        code: 'NM-YB04-01',
        batchName: 'Lô TV tập kết',
        status: 'received',
        requiresInstallation: true,
        assigneeId: 'u-1',
        items: [{ allocationId: 'a-1', qty: 20 }]
      }
    ],
    allocations: [
      { id: 'a-1', projectId: 'proj-1', productId: 'p-1', totalQty: 20, siteAllocations: [{ locationNodeId: 'loc-leaf', qty: 20 }] }
    ],
    deliveries: []
  };

  const rows = buildSmartEntityTemplateRows(IMPORT_ENTITY_TYPES.DELIVERY, smartCtx);
  assert.equal(rows.length, 2); // 1 header + 1 dòng phân phát gợi ý từ lô đã về tập kết

  const parsed = parseEntityImportRows(IMPORT_ENTITY_TYPES.DELIVERY, rows, smartCtx);
  assert.equal(parsed.errorRows.length, 0);
  assert.equal(parsed.validRows.length, 1);
  assert.equal(parsed.validRows[0].procurementBatchId, 'proc-1');
  assert.equal(parsed.validRows[0].siteReceivedPercent, 100);
  assert.equal(parsed.validRows[0].items.length, 1);
  assert.equal(parsed.validRows[0].items[0].totalDeliveredQty, 20);
});
