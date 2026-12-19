import test from 'node:test';
import assert from 'node:assert/strict';
import { ERROR_CODES } from '../src/domain/errors.js';
import {
  addDeliveryReceiptFile,
  applyDeliveryAndClassifyAllocations,
  createDeliveryBatch,
  evaluateBatchClassificationGate,
  updateDeliveryBatch
} from '../src/domain/fulfillment-delivery.js';

const USERS = [{ id: 'user-1', fullName: 'Nguyễn Văn Minh', active: true }];
const LOCATIONS = [
  { id: 'loc-school', projectId: 'proj-1', parentId: null, name: 'Trường TH Vân Hòa', levelType: 'SCHOOL', active: true },
  { id: 'loc-a', projectId: 'proj-1', parentId: 'loc-school', name: 'Điểm A', levelType: 'FACILITY', contacts: [{ contactName: 'Bảo vệ A', phone: '0384501622' }], active: true }
];
const ALLOCATIONS = [
  { id: 'al-cm', projectId: 'proj-1', productId: 'p-cm', totalQty: 100, receivedQty: 0, installedQty: 0, requiresInstallation: false, fulfillmentStatus: 'purchased' },
  { id: 'al-tv', projectId: 'proj-1', productId: 'p-tv', totalQty: 10, receivedQty: 0, installedQty: 0, requiresInstallation: true, fulfillmentStatus: 'purchased' }
];

test('T3: Bước 2 Giao nhận kiểm tra chia kho tạm (50%/50%), bắt ghi chú kho, tự cộng chi phí giao nhận và bắt Biên bản', () => {
  // Chia số lượng sai tổng -> 400 INVALID_SPLIT_QTY
  assert.throws(
    () =>
      createDeliveryBatch(
        {
          projectId: 'proj-1',
          code: 'GN-01',
          assigneeId: 'user-1',
          locationNodeId: 'loc-a',
          shippingCost: 2000000,
          items: [{ allocationId: 'al-cm', totalDeliveredQty: 100, siteReceivedQty: 50, offsiteStoredQty: 30 }]
        },
        { users: USERS, locations: LOCATIONS, allocations: ALLOCATIONS }
      ),
    (err) => err.code === ERROR_CODES.INVALID_SPLIT_QTY && err.status === 400
  );

  // Gửi kho tạm > 0 nhưng thiếu ghi chú kho -> 400 INVALID_INPUT
  assert.throws(
    () =>
      createDeliveryBatch(
        {
          projectId: 'proj-1',
          code: 'GN-02',
          assigneeId: 'user-1',
          locationNodeId: 'loc-a',
          shippingCost: 2000000,
          items: [{ allocationId: 'al-cm', totalDeliveredQty: 100, siteReceivedQty: 50, offsiteStoredQty: 50 }]
        },
        { users: USERS, locations: LOCATIONS, allocations: ALLOCATIONS }
      ),
    (err) => err.code === ERROR_CODES.INVALID_INPUT && err.status === 400
  );

  let delivery = createDeliveryBatch(
    {
      id: 'del-1',
      projectId: 'proj-1',
      code: 'GN-01',
      assigneeId: 'user-1',
      locationNodeId: 'loc-a',
      incidentNote: 'Điểm A chỉ chứa được 50% chăn màn, gửi 50% tại kho Ba Vì',
      shippingCost: 3500000,
      extraCosts: [
        { name: 'Phí gửi kho tạm Ba Vì', amount: 1200000, note: 'Gửi 5 ngày' },
        { name: 'Bốc xếp tăng cường', amount: 800000 }
      ],
      items: [
        { allocationId: 'al-cm', totalDeliveredQty: 100, siteReceivedQty: 50, offsiteStoredQty: 50, offsiteWarehouseNote: 'Kho Ba Vì' },
        { allocationId: 'al-tv', totalDeliveredQty: 10, siteReceivedQty: 10, offsiteStoredQty: 0 }
      ]
    },
    { users: USERS, locations: LOCATIONS, allocations: ALLOCATIONS }
  );

  assert.equal(delivery.receiverContactName, 'Bảo vệ A');
  assert.equal(delivery.totalDeliveryCost, 5500000);

  // Chưa có Biên bản giao nhận -> chặn chuyển delivered
  assert.throws(
    () => updateDeliveryBatch(delivery, { status: 'delivered', deliveredAt: '2026-12-12' }, { users: USERS }),
    (err) => err.code === ERROR_CODES.MISSING_REQUIRED_FILE && err.status === 400
  );

  delivery = addDeliveryReceiptFile(
    delivery,
    { fileName: 'BB-Giao-Nhan-Diem-A.pdf', sizeBytes: 3000, uploadedBy: 'user-1' },
    { users: USERS }
  );
  delivery = updateDeliveryBatch(delivery, { status: 'delivered', deliveredAt: '2026-12-12' }, { users: USERS });
  assert.equal(delivery.status, 'delivered');

  // Bước 3 rẽ nhánh tự động: Không LĐ (al-cm) -> completed ngay; Có LĐ (al-tv) -> waiting_installation
  const nextAllocs = applyDeliveryAndClassifyAllocations(ALLOCATIONS, [delivery]);
  const cm = nextAllocs.find((a) => a.id === 'al-cm');
  const tv = nextAllocs.find((a) => a.id === 'al-tv');
  assert.equal(cm.fulfillmentStatus, 'completed');
  assert.equal(cm.receivedQty, 100);
  assert.equal(tv.fulfillmentStatus, 'waiting_installation');
  assert.equal(tv.receivedQty, 10);
});

test('SPEC-005 F2 & F3: Giao nhận theo Lô, chia kho tạm theo % (50/50) và Cổng Bước 3 rẽ nhánh tự động theo Lô hàng', () => {
  const procurements = [
    {
      id: 'proc-cm',
      projectId: 'proj-1',
      code: 'NM-CM',
      batchName: 'Lô Chăn màn & Thảm nỉ',
      originScope: 'DOMESTIC_VN',
      requiresInstallation: false,
      status: 'received'
    },
    {
      id: 'proc-tv',
      projectId: 'proj-1',
      code: 'NM-TV',
      batchName: 'Lô Smart TV 65 inch',
      originScope: 'IMPORTED',
      requiresInstallation: true,
      status: 'received'
    }
  ];

  // Tổng % != 100 -> 400 INVALID_SPLIT_QTY
  assert.throws(
    () =>
      createDeliveryBatch(
        {
          projectId: 'proj-1',
          code: 'GN-BAD-PCT',
          procurementBatchId: 'proc-cm',
          assigneeId: 'user-1',
          locationNodeId: 'loc-a',
          siteReceivedPercent: 60,
          offsiteStoredPercent: 30
        },
        { users: USERS, locations: LOCATIONS, procurements }
      ),
    (err) => err.code === ERROR_CODES.INVALID_SPLIT_QTY && err.status === 400
  );

  // Gửi kho tạm > 0% nhưng thiếu ghi chú kho -> 400 INVALID_INPUT
  assert.throws(
    () =>
      createDeliveryBatch(
        {
          projectId: 'proj-1',
          code: 'GN-NO-NOTE',
          procurementBatchId: 'proc-cm',
          assigneeId: 'user-1',
          locationNodeId: 'loc-a',
          siteReceivedPercent: 50,
          offsiteStoredPercent: 50
        },
        { users: USERS, locations: LOCATIONS, procurements }
      ),
    (err) => err.code === ERROR_CODES.INVALID_INPUT && err.status === 400
  );

  let delCm = createDeliveryBatch(
    {
      id: 'del-cm',
      projectId: 'proj-1',
      code: 'GN-CM',
      procurementBatchId: 'proc-cm',
      assigneeId: 'user-1',
      locationNodeId: 'loc-a',
      siteReceivedPercent: 50,
      offsiteStoredPercent: 50,
      offsiteWarehouseNote: '50% gửi tạm kho Ba Vì',
      shippingCost: 2000000
    },
    { users: USERS, locations: LOCATIONS, procurements }
  );

  // Tự kế thừa tên lô và requiresInstallation từ Bước 1
  assert.equal(delCm.batchName, 'Lô Chăn màn & Thảm nỉ');
  assert.equal(delCm.requiresInstallation, false);
  assert.equal(delCm.siteReceivedPercent, 50);
  assert.equal(delCm.offsiteStoredPercent, 50);

  delCm = addDeliveryReceiptFile(delCm, { fileName: 'BB-CM.pdf', sizeBytes: 1024, uploadedBy: 'user-1' }, { users: USERS });
  delCm = updateDeliveryBatch(delCm, { status: 'delivered', deliveredAt: '2026-12-12' }, { users: USERS });

  let delTv = createDeliveryBatch(
    {
      id: 'del-tv',
      projectId: 'proj-1',
      code: 'GN-TV',
      procurementBatchId: 'proc-tv',
      assigneeId: 'user-1',
      locationNodeId: 'loc-a'
    },
    { users: USERS, locations: LOCATIONS, procurements }
  );
  delTv = addDeliveryReceiptFile(delTv, { fileName: 'BB-TV.pdf', sizeBytes: 1024, uploadedBy: 'user-1' }, { users: USERS });
  delTv = updateDeliveryBatch(delTv, { status: 'delivered', deliveredAt: '2026-12-12' }, { users: USERS });

  const gate = evaluateBatchClassificationGate(procurements, [delCm, delTv], []);
  assert.equal(gate.nonInstallBatches.length, 1);
  assert.equal(gate.nonInstallBatches[0].gateStatus, 'completed_no_install');
  assert.equal(gate.installBatches.length, 1);
  assert.equal(gate.installBatches[0].gateStatus, 'waiting_installation');
});
