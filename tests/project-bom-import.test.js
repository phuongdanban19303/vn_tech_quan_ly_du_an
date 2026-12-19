import test from 'node:test';
import assert from 'node:assert/strict';
import { ERROR_CODES } from '../src/domain/errors.js';
import {
  applyProjectBomImport,
  buildProjectBomCsvTemplate,
  parseProjectBomText
} from '../src/domain/project-bom-import.js';

const LEAF_LOCATIONS = [
  { id: 'loc-mn', projectId: 'proj-1', parentId: null, code: 'MN-YB', name: 'Trường MN Yên Bài', levelType: 'FACILITY', active: true },
  { id: 'loc-th', projectId: 'proj-1', parentId: null, code: 'TH-VH', name: 'Trường TH Vân Hòa', levelType: 'FACILITY', active: true }
];

test('SPEC-006 F1: parseProjectBomText đọc bảng dán từ Excel / CSV không cần đơn giá, tự tìm header, bỏ dòng Tổng cộng và suy diễn Có LĐ / Nguồn gốc', () => {
  // Input rỗng -> 400 INVALID_INPUT
  assert.throws(
    () => parseProjectBomText('   '),
    (err) => err.code === ERROR_CODES.INVALID_INPUT && err.status === 400
  );

  // Mô phỏng bảng dán từ Excel (Tab-separated) có 2 dòng tiêu đề gói thầu phía trên + dòng Tổng cộng ở cuối + 1 dòng lỗi SL = 0
  const pasted = [
    'BẢNG KÊ THIẾT BỊ GÓI THẦU YÊN BÀI',
    '',
    'STT\tTên hàng hóa\tKý mã hiệu\tĐVT\tSố lượng\tĐiểm triển khai',
    '1\tSmart Tivi Samsung 65 inch\tTV-SS65\tChiếc\t37\tTrường MN Yên Bài',
    '2\tChăn bông học sinh bán trú\t\tBộ\t112\tTH-VH',
    '3\tMón lỗi số lượng\tERR-01\tChiếc\t0\tMN-YB',
    'Tổng cộng\t\t\t\t149\t'
  ].join('\n');

  const parsed = parseProjectBomText(pasted, { locations: LEAF_LOCATIONS });
  assert.equal(parsed.validRows.length, 2);
  assert.equal(parsed.errorRows.length, 1);
  assert.equal(parsed.errorRows[0].rowNumber, 6);

  const tv = parsed.validRows[0];
  assert.equal(tv.name, 'Smart Tivi Samsung 65 inch');
  assert.equal(tv.sku, 'TV-SS65');
  assert.equal(tv.qty, 37);
  assert.equal(tv.originType, 'IMPORTED');
  assert.equal(tv.requiresInstallation, true);
  assert.equal(tv.locationNodeId, 'loc-mn');

  const chan = parsed.validRows[1];
  assert.equal(chan.name, 'Chăn bông học sinh bán trú');
  assert.ok(chan.sku.length > 0);
  assert.equal(chan.qty, 112);
  assert.equal(chan.originType, 'DOMESTIC_VN');
  assert.equal(chan.requiresInstallation, false);
  assert.equal(chan.locationNodeId, 'loc-th');

  assert.equal(parsed.summary.totalRows, 2);
  assert.equal(parsed.summary.totalQty, 149);
  assert.equal(parsed.summary.installCount, 1);
  assert.equal(parsed.summary.nonInstallCount, 1);
});

test('SPEC-006 F1: buildProjectBomCsvTemplate mở lại được bằng parseProjectBomText và applyProjectBomImport hỗ trợ append / replace', () => {
  const csv = buildProjectBomCsvTemplate();
  assert.ok(csv.startsWith('\uFEFF'));
  const parsed = parseProjectBomText(csv, { locations: LEAF_LOCATIONS });
  assert.ok(parsed.validRows.length >= 2);

  const initialState = {
    projects: [{ id: 'proj-1', code: 'YB05', name: 'Dự án mới' }],
    products: [],
    allocations: [],
    locations: LEAF_LOCATIONS
  };

  const first = applyProjectBomImport(initialState, 'proj-1', parsed.validRows, { mode: 'append' });
  assert.equal(first.importedCount, parsed.validRows.length);
  assert.equal(first.allocations.length, parsed.validRows.length);
  assert.equal(first.products.length, parsed.validRows.length);
  // Không nặng kế toán -> unitPriceVat mặc định 0
  assert.equal(first.allocations[0].unitPriceVat, 0);

  // Import lại cùng SKU ở mode append -> cập nhật thay vì nhân đôi
  const second = applyProjectBomImport(
    { ...initialState, products: first.products, allocations: first.allocations },
    'proj-1',
    [{ ...parsed.validRows[0], qty: 50 }],
    { mode: 'append' }
  );
  assert.equal(second.updatedCount, 1);
  assert.equal(second.allocations.length, parsed.validRows.length);
  assert.equal(second.allocations[0].totalQty, 50);

  // Mode replace -> thay toàn bộ bảng kê dự án
  const replaced = applyProjectBomImport(
    { ...initialState, products: second.products, allocations: second.allocations },
    'proj-1',
    [{ name: 'Điều hòa Daikin 18000BTU', sku: 'DH-DK18', unit: 'Bộ', qty: 8, originType: 'IMPORTED', requiresInstallation: true, locationNodeId: 'loc-mn' }],
    { mode: 'replace' }
  );
  assert.equal(replaced.allocations.length, 1);
  assert.equal(replaced.allocations[0].totalQty, 8);
});
