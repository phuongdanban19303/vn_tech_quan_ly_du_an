import test from 'node:test';
import assert from 'node:assert/strict';
import { ERROR_CODES } from '../src/domain/errors.js';
import {
  IMPORT_ENTITY_TYPES,
  buildEntityCsvTemplate,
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
