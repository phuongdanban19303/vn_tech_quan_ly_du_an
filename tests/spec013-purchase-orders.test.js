import test from 'node:test';
import assert from 'node:assert/strict';
import { ERROR_CODES } from '../src/domain/errors.js';
import {
  DELIVERY_DESTINATION_TYPES,
  createProcurementBatch,
  updateProcurementBatch
} from '../src/domain/fulfillment-procurement.js';
import {
  getReadyToDistributeBatches,
  summarizeProcurementByAssignee,
  summarizeProjectProcurementByProduct
} from '../src/domain/fulfillment-pull-through.js';
import {
  IMPORT_ENTITY_TYPES,
  buildEntityCsvTemplate,
  buildProcurementItemsTemplateRows,
  parseEntityImportText,
  parseProcurementItemsRows
} from '../src/domain/excel-bulk-import.js';

const USERS = [
  { id: 'u1', fullName: 'Nguyễn Văn Minh', active: true },
  { id: 'u2', fullName: 'Ông A', active: true },
  { id: 'u3', fullName: 'Ông B', active: true }
];

const PARTNERS = [
  { id: 'sup-1', code: 'SS', name: 'Samsung VN', type: 'SUPPLIER', active: true, contacts: [{ contactName: 'Anh Kiên', phone: '0901112222' }] }
];

const LOCATIONS = [
  { id: 'loc-school', projectId: 'proj-1', parentId: null, code: 'TR-A', name: 'Trường A', levelType: 'SCHOOL', active: true },
  { id: 'loc-leaf-a', projectId: 'proj-1', parentId: 'loc-school', code: 'DIEM-A', name: 'Điểm trường A', levelType: 'FACILITY', active: true }
];

const PRODUCTS = [
  { id: 'p-tv', sku: 'TV-65', name: 'Smart Tivi 65 inch', unit: 'Chiếc', unitPriceVat: 14500000, originType: 'IMPORTED', defaultRequiresInstallation: true, active: true },
  { id: 'p-bg', sku: 'BG-01', name: 'Bàn ghế học sinh', unit: 'Bộ', unitPriceVat: 1200000, originType: 'DOMESTIC_VN', defaultRequiresInstallation: true, active: true },
  { id: 'p-cm', sku: 'CM-01', name: 'Chăn màn bán trú', unit: 'Bộ', unitPriceVat: 350000, originType: 'DOMESTIC_VN', defaultRequiresInstallation: false, active: true }
];

const ALLOCATIONS = [
  { id: 'a-tv', projectId: 'proj-1', productId: 'p-tv', totalQty: 100, unitPriceVat: 14500000, originType: 'IMPORTED', requiresInstallation: true }
];

test('SPEC-013 F1: Tạo Đơn nhập mua từ danh mục sản phẩm (productId), tính lineTotal & totalAmount và validate 3 TH bàn giao', () => {
  // TH1: DIRECT_TO_SITE bắt buộc chọn nút lá hợp lệ
  assert.throws(
    () =>
      createProcurementBatch(
        {
          projectId: 'proj-1',
          code: 'NM-TH1-BAD',
          batchName: 'Đơn thiếu điểm trường',
          assigneeId: 'u1',
          supplierId: 'sup-1',
          orderedAt: '2026-12-17',
          deliveryDestinationType: DELIVERY_DESTINATION_TYPES.DIRECT_TO_SITE,
          items: [{ productId: 'p-tv', qty: 10, unitPrice: 14000000 }]
        },
        { users: USERS, partners: PARTNERS, products: PRODUCTS, locations: LOCATIONS }
      ),
    (err) => err.status === 400 || err.status === 404
  );

  // TH1 hợp lệ với nút lá loc-leaf-a
  const poTh1 = createProcurementBatch(
    {
      projectId: 'proj-1',
      code: 'NM-TH1-01',
      batchName: 'Đơn giao thẳng Điểm A',
      assigneeId: 'u1',
      supplierId: 'sup-1',
      orderedAt: '2026-12-17',
      supplierPromisedAt: '2026-12-22',
      deliveryDestinationType: DELIVERY_DESTINATION_TYPES.DIRECT_TO_SITE,
      destinationLocationNodeId: 'loc-leaf-a',
      items: [
        { productId: 'p-tv', qty: 80, unitPrice: 14000000 },
        { productId: 'p-bg', qty: 20, unitPrice: 1100000 }
      ]
    },
    { users: USERS, partners: PARTNERS, products: PRODUCTS, locations: LOCATIONS }
  );

  assert.equal(poTh1.deliveryDestinationType, DELIVERY_DESTINATION_TYPES.DIRECT_TO_SITE);
  assert.equal(poTh1.destinationLocationNodeId, 'loc-leaf-a');
  assert.equal(poTh1.items.length, 2);
  assert.equal(poTh1.items[0].sku, 'TV-65');
  assert.equal(poTh1.items[0].lineTotal, 80 * 14000000);
  assert.equal(poTh1.items[1].lineTotal, 20 * 1100000);
  assert.equal(poTh1.totalAmount, 80 * 14000000 + 20 * 1100000);
  assert.equal(poTh1.originScope, 'MIXED');

  // TH2: COMPANY_WAREHOUSE tự gắn nhãn Kho chính Công ty
  const poTh2 = createProcurementBatch(
    {
      projectId: 'proj-1',
      code: 'NM-TH2-01',
      batchName: 'Đơn về kho công ty',
      assigneeId: 'u2',
      supplierId: 'sup-1',
      orderedAt: '2026-12-17',
      deliveryDestinationType: DELIVERY_DESTINATION_TYPES.COMPANY_WAREHOUSE,
      items: [{ productId: 'p-tv', qty: 10, unitPrice: 14500000 }]
    },
    { users: USERS, partners: PARTNERS, products: PRODUCTS, locations: LOCATIONS }
  );
  assert.equal(poTh2.deliveryDestinationType, DELIVERY_DESTINATION_TYPES.COMPANY_WAREHOUSE);
  assert.ok(poTh2.hubLocationNote.includes('Kho'));

  // TH3: OTHER_HUB bắt buộc có hubLocationNote
  assert.throws(
    () =>
      createProcurementBatch(
        {
          projectId: 'proj-1',
          code: 'NM-TH3-BAD',
          batchName: 'Đơn thiếu địa chỉ tập kết',
          assigneeId: 'u3',
          supplierId: 'sup-1',
          orderedAt: '2026-12-17',
          deliveryDestinationType: DELIVERY_DESTINATION_TYPES.OTHER_HUB,
          hubLocationNote: '   ',
          items: [{ productId: 'p-tv', qty: 10, unitPrice: 14500000 }]
        },
        { users: USERS, partners: PARTNERS, products: PRODUCTS, locations: LOCATIONS }
      ),
    (err) => err.code === ERROR_CODES.INVALID_INPUT && err.status === 400
  );

  // Chặn unitPrice < 0
  assert.throws(
    () =>
      createProcurementBatch(
        {
          projectId: 'proj-1',
          code: 'NM-BAD-PRICE',
          batchName: 'Đơn giá âm',
          assigneeId: 'u3',
          supplierId: 'sup-1',
          orderedAt: '2026-12-17',
          deliveryDestinationType: DELIVERY_DESTINATION_TYPES.COMPANY_WAREHOUSE,
          items: [{ productId: 'p-tv', qty: 5, unitPrice: -100 }]
        },
        { users: USERS, partners: PARTNERS, products: PRODUCTS, locations: LOCATIONS }
      ),
    (err) => err.status === 400
  );

  // Update items tính lại totalAmount
  const updated = updateProcurementBatch(
    poTh2,
    { items: [{ productId: 'p-tv', qty: 15, unitPrice: 15000000 }] },
    { users: USERS, partners: PARTNERS, products: PRODUCTS, locations: LOCATIONS }
  );
  assert.equal(updated.totalAmount, 15 * 15000000);
});

test('SPEC-013 F1: TH1 (DIRECT_TO_SITE) dừng ở Bước 1 (không lên khung Hub B2) & Tổng hợp theo Mặt hàng + Người phụ trách', () => {
  const poDirect = {
    id: 'po-1',
    code: 'NM-01',
    projectId: 'proj-1',
    assigneeId: 'u1',
    supplierId: 'sup-1',
    status: 'received',
    deliveryDestinationType: DELIVERY_DESTINATION_TYPES.DIRECT_TO_SITE,
    destinationLocationNodeId: 'loc-leaf-a',
    totalAmount: 80 * 14000000,
    items: [{ productId: 'p-tv', sku: 'TV-65', productName: 'Smart Tivi 65 inch', unit: 'Chiếc', qty: 80, unitPrice: 14000000, lineTotal: 80 * 14000000 }]
  };
  const poWarehouse = {
    id: 'po-2',
    code: 'NM-02',
    projectId: 'proj-1',
    assigneeId: 'u2',
    supplierId: 'sup-1',
    status: 'received',
    deliveryDestinationType: DELIVERY_DESTINATION_TYPES.COMPANY_WAREHOUSE,
    hubLocationNote: 'Kho chính Công ty',
    totalAmount: 10 * 14500000,
    items: [{ productId: 'p-tv', sku: 'TV-65', productName: 'Smart Tivi 65 inch', unit: 'Chiếc', qty: 10, unitPrice: 14500000, lineTotal: 10 * 14500000 }]
  };

  // Chỉ poWarehouse xuất hiện ở khung Hub chờ phân phát Bước 2; poDirect (TH1) dừng ở B1
  const ready = getReadyToDistributeBatches([poDirect, poWarehouse], []);
  assert.equal(ready.length, 1);
  assert.equal(ready[0].batch.id, 'po-2');

  // Tổng hợp theo Mặt hàng đối soát với định mức 100 chiếc -> đã đặt 90 (Minh 80 + Ông A 10), còn thiếu 10
  const productSummary = summarizeProjectProcurementByProduct([poDirect, poWarehouse], PRODUCTS, ALLOCATIONS, USERS);
  assert.equal(productSummary.length, 1);
  assert.equal(productSummary[0].sku, 'TV-65');
  assert.equal(productSummary[0].requiredQty, 100);
  assert.equal(productSummary[0].orderedQty, 90);
  assert.equal(productSummary[0].shortageQty, 10);
  assert.equal(productSummary[0].totalAmount, 80 * 14000000 + 10 * 14500000);
  assert.equal(productSummary[0].assignments.length, 2);

  // Tổng hợp theo Người phụ trách
  const assigneeSummary = summarizeProcurementByAssignee([poDirect, poWarehouse], USERS);
  assert.equal(assigneeSummary.length, 2);
  const minhRow = assigneeSummary.find((r) => r.assigneeId === 'u1');
  assert.equal(minhRow.orderCount, 1);
  assert.equal(minhRow.totalUnits, 80);
  assert.equal(minhRow.totalAmount, 80 * 14000000);
});

test('SPEC-013 F2: Import Excel Danh mục Sản phẩm (PRODUCT) & Danh sách mặt hàng trong 1 Đơn nhập mua', () => {
  const csv = buildEntityCsvTemplate(IMPORT_ENTITY_TYPES.PRODUCT);
  assert.ok(csv.startsWith('\uFEFF'));
  const parsedCatalog = parseEntityImportText(IMPORT_ENTITY_TYPES.PRODUCT, csv, {});
  assert.ok(parsedCatalog.validRows.length >= 1);
  assert.ok(parsedCatalog.validRows[0].sku);

  const poRows = buildProcurementItemsTemplateRows(PRODUCTS);
  assert.equal(poRows.length, PRODUCTS.length + 1);
  // Điền SL = 12 cho TV-65 với giá 13.800.000, để trống các dòng khác
  poRows[1][3] = 12;
  poRows[1][4] = 13800000;
  const parsedPoItems = parseProcurementItemsRows(poRows, PRODUCTS);
  assert.equal(parsedPoItems.errorRows.length, 0);
  assert.equal(parsedPoItems.validItems.length, 1);
  assert.equal(parsedPoItems.validItems[0].productId, 'p-tv');
  assert.equal(parsedPoItems.validItems[0].qty, 12);
  assert.equal(parsedPoItems.validItems[0].unitPrice, 13800000);
  assert.equal(parsedPoItems.validItems[0].lineTotal, 12 * 13800000);
});
