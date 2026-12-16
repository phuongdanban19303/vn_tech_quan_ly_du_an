import test from 'node:test';
import assert from 'node:assert/strict';
import { ERROR_CODES } from '../src/domain/errors.js';
import {
  PROCUREMENT_ROLES,
  addProcurementDocument,
  createProcurementBatch,
  updateProcurementBatch
} from '../src/domain/fulfillment-procurement.js';

const USERS = [
  { id: 'user-1', fullName: 'Nguyễn Văn Minh', active: true },
  { id: 'user-2', fullName: 'Trần Thị Hương', active: true }
];
const PARTNERS = [
  { id: 'sup-1', code: 'SS', name: 'Samsung VN', type: 'SUPPLIER', contacts: [{ contactName: 'Anh A', phone: '0901112222' }], active: true },
  { id: 'con-1', code: 'VNT', name: 'VN Tech', type: 'CONTRACTOR', active: true }
];
const ALLOCATIONS = [
  { id: 'al-imp', projectId: 'proj-1', productId: 'p1', totalQty: 10, originType: 'IMPORTED', requiresInstallation: true },
  { id: 'al-vn', projectId: 'proj-1', productId: 'p2', totalQty: 20, originType: 'DOMESTIC_VN', requiresInstallation: false }
];

test('T2: Bước 1 Nhập mua chỉ cần 1 assigneeId (Người mua hàng hoặc Kế toán) và kiểm tra đúng loại SUPPLIER', () => {
  const batch = createProcurementBatch(
    {
      id: 'proc-1',
      projectId: 'proj-1',
      code: 'NM-001',
      assigneeId: 'user-2',
      assigneeRole: PROCUREMENT_ROLES.KE_TOAN_MUA_HANG,
      supplierId: 'sup-1',
      orderedAt: '2026-12-01',
      supplierPromisedAt: '2026-12-10',
      routeNote: 'Giao từ kho Bắc Ninh về kho trung tâm',
      items: [{ allocationId: 'al-imp', qty: 10 }]
    },
    { users: USERS, partners: PARTNERS, allocations: ALLOCATIONS, existingBatches: [] }
  );

  assert.equal(batch.assigneeId, 'user-2');
  assert.equal(batch.assigneeRole, 'KE_TOAN_MUA_HANG');
  assert.equal(batch.supplierContactName, 'Anh A');
  assert.equal(batch.items[0].originType, 'IMPORTED');

  // Sai loại đối tác -> 409 PARTNER_TYPE_MISMATCH
  assert.throws(
    () =>
      createProcurementBatch(
        {
          projectId: 'proj-1',
          code: 'NM-002',
          assigneeId: 'user-1',
          supplierId: 'con-1',
          orderedAt: '2026-12-01',
          items: [{ allocationId: 'al-imp', qty: 5 }]
        },
        { users: USERS, partners: PARTNERS, allocations: ALLOCATIONS, existingBatches: [batch] }
      ),
    (err) => err.code === ERROR_CODES.PARTNER_TYPE_MISMATCH && err.status === 409
  );
});

test('T2: Chốt nhập hàng (received) tự động yêu cầu HD_VAO + CO_CQ (hàng nhập khẩu) và GTCNXX (hàng SX tại VN)', () => {
  // Lô hỗn hợp gồm cả IMPORTED và DOMESTIC_VN -> bắt đủ HD_VAO + CO_CQ + GTCNXX
  let batch = createProcurementBatch(
    {
      id: 'proc-mix',
      projectId: 'proj-1',
      code: 'NM-MIX',
      assigneeId: 'user-1',
      supplierId: 'sup-1',
      orderedAt: '2026-12-01',
      supplierPromisedAt: '2026-12-10',
      items: [
        { allocationId: 'al-imp', qty: 5 },
        { allocationId: 'al-vn', qty: 10 }
      ]
    },
    { users: USERS, partners: PARTNERS, allocations: ALLOCATIONS, existingBatches: [] }
  );

  // Thiếu chứng từ -> 400 MISSING_ORIGIN_CERTIFICATE
  assert.throws(
    () => updateProcurementBatch(batch, { status: 'received', receivedAt: '2026-12-09' }, { users: USERS }),
    (err) => err.code === ERROR_CODES.MISSING_ORIGIN_CERTIFICATE && err.status === 400
  );

  batch = addProcurementDocument(
    batch,
    { docType: 'HD_VAO', fileName: 'Hoa-don-dau-vao.pdf', sizeBytes: 2048, uploadedBy: 'user-1' },
    { users: USERS }
  );
  batch = addProcurementDocument(
    batch,
    { docType: 'CO_CQ', fileName: 'CO-CQ-TV.pdf', sizeBytes: 4096, uploadedBy: 'user-1' },
    { users: USERS }
  );

  // Vẫn thiếu GTCNXX cho hàng VN -> chặn
  assert.throws(
    () => updateProcurementBatch(batch, { status: 'received', receivedAt: '2026-12-09' }, { users: USERS }),
    (err) => err.code === ERROR_CODES.MISSING_ORIGIN_CERTIFICATE && err.status === 400
  );

  batch = addProcurementDocument(
    batch,
    { docType: 'GTCNXX', fileName: 'Xuat-xuong-VN.pdf', sizeBytes: 2048, uploadedBy: 'user-1' },
    { users: USERS }
  );
  const done = updateProcurementBatch(batch, { status: 'received', receivedAt: '2026-12-09' }, { users: USERS });
  assert.equal(done.status, 'received');
  assert.equal(done.receivedAt, '2026-12-09');
});
