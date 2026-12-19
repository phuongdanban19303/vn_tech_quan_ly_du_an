import test from 'node:test';
import assert from 'node:assert/strict';
import { ERROR_CODES } from '../src/domain/errors.js';
import {
  CONSTRUCTION_STATUSES,
  addConstructionCommitmentFile,
  createConstructionTask,
  updateConstructionTask
} from '../src/domain/fulfillment-construction.js';

const USERS = [{ id: 'user-4', fullName: 'Phạm Quốc Tuấn', active: true }];
const PARTNERS = [{ id: 'ins-1', code: 'THO-01', name: 'Đội lắp đặt Minh Đức', type: 'INSTALLER', active: true }];
const LOCATIONS = [{ id: 'loc-a', projectId: 'proj-1', parentId: null, name: 'Điểm A', levelType: 'FACILITY', active: true }];
const ALLOCATIONS = [
  { id: 'al-cm', projectId: 'proj-1', totalQty: 50, requiresInstallation: false },
  { id: 'al-tv', projectId: 'proj-1', totalQty: 10, requiresInstallation: true }
];

test('T4: Chặn tạo Bước 4 Thi công cho hàng Không lắp đặt và kiểm tra 3 trạng thái cố định', () => {
  assert.throws(
    () =>
      createConstructionTask(
        {
          projectId: 'proj-1',
          code: 'TC-BAD',
          assigneeId: 'user-4',
          locationNodeId: 'loc-a',
          installerId: 'ins-1',
          items: [{ allocationId: 'al-cm', qty: 50 }]
        },
        { users: USERS, partners: PARTNERS, locations: LOCATIONS, allocations: ALLOCATIONS }
      ),
    (err) => err.code === ERROR_CODES.INSTALLATION_NOT_REQUIRED && err.status === 409
  );

  let task = createConstructionTask(
    {
      id: 'con-1',
      projectId: 'proj-1',
      code: 'TC-01',
      assigneeId: 'user-4',
      locationNodeId: 'loc-a',
      installerId: 'ins-1',
      promisedHandoverAt: '2026-12-18',
      laborCost: 15000000,
      allowanceExtraCosts: [
        { name: 'Phụ cấp đi lại xã miền núi', amount: 1500000 },
        { name: 'Vật tư phụ dây cáp & nở sắt', amount: 900000 }
      ],
      items: [{ allocationId: 'al-tv', qty: 10 }]
    },
    { users: USERS, partners: PARTNERS, locations: LOCATIONS, allocations: ALLOCATIONS }
  );

  assert.equal(task.constructionStatus, CONSTRUCTION_STATUSES.DANG_NHAN_LAM);
  assert.equal(task.totalConstructionCost, 17400000);

  // Trạng thái ngoài 3 giá trị -> 400 INVALID_CONSTRUCTION_STATUS
  assert.throws(
    () => updateConstructionTask(task, { constructionStatus: 'tam_dung' }, { users: USERS }),
    (err) => err.code === ERROR_CODES.INVALID_CONSTRUCTION_STATUS && err.status === 400
  );

  // Chọn Không làm được nhưng thiếu lý do -> 400 INVALID_INPUT
  assert.throws(
    () => updateConstructionTask(task, { constructionStatus: 'khong_lam_duoc' }, { users: USERS }),
    (err) => err.code === ERROR_CODES.INVALID_INPUT && err.status === 400
  );

  // Hoàn thành bắt buộc có completedAt và handoverConfirmed: true
  task = updateConstructionTask(
    task,
    { constructionStatus: 'da_xong', completedAt: '2026-12-17', handoverConfirmed: true },
    { users: USERS }
  );
  assert.equal(task.constructionStatus, 'da_xong');
  assert.equal(task.completedAt, '2026-12-17');
});

test('T4: Khi dùng Nhân công thuê ngoài (NCTM) bắt buộc đủ Họ tên + SĐT và file Cam kết thanh toán', () => {
  // Thiếu SĐT thợ -> 400
  assert.throws(
    () =>
      createConstructionTask(
        {
          projectId: 'proj-1',
          code: 'TC-NCTM-1',
          assigneeId: 'user-4',
          locationNodeId: 'loc-a',
          usesExternalWorkers: true,
          externalWorkers: [{ fullName: 'Nguyễn Văn Thợ', phone: '' }],
          items: [{ allocationId: 'al-tv', qty: 5 }]
        },
        { users: USERS, partners: PARTNERS, locations: LOCATIONS, allocations: ALLOCATIONS }
      ),
    (err) => err.code === ERROR_CODES.INVALID_INPUT && err.status === 400
  );

  let task = createConstructionTask(
    {
      id: 'con-nctm',
      projectId: 'proj-1',
      code: 'TC-NCTM-2',
      assigneeId: 'user-4',
      locationNodeId: 'loc-a',
      usesExternalWorkers: true,
      externalWorkers: [{ fullName: 'Nguyễn Văn Thợ', phone: '0988777666' }],
      laborCost: 6000000,
      items: [{ allocationId: 'al-tv', qty: 5 }]
    },
    { users: USERS, partners: PARTNERS, locations: LOCATIONS, allocations: ALLOCATIONS }
  );

  // Chưa có file cam kết thanh toán -> chặn chuyển da_xong (400 MISSING_NCTM_COMMITMENT)
  assert.throws(
    () =>
      updateConstructionTask(
        task,
        { constructionStatus: 'da_xong', completedAt: '2026-12-18', handoverConfirmed: true },
        { users: USERS }
      ),
    (err) => err.code === ERROR_CODES.MISSING_NCTM_COMMITMENT && err.status === 400
  );

  task = addConstructionCommitmentFile(
    task,
    { fileName: 'Cam-ket-thanh-toan-NCTM.pdf', sizeBytes: 2500, uploadedBy: 'user-4' },
    { users: USERS }
  );
  const done = updateConstructionTask(
    task,
    { constructionStatus: 'da_xong', completedAt: '2026-12-18', handoverConfirmed: true },
    { users: USERS }
  );
  assert.equal(done.constructionStatus, 'da_xong');
});

test('SPEC-005 F4: Tạo phiếu Thi công theo Lô Có LĐ (không cần chọn sản phẩm lẻ) và chặn Lô Không LĐ (409)', () => {
  const deliveries = [
    { id: 'del-cm', projectId: 'proj-1', code: 'GN-CM', batchName: 'Lô Chăn màn', requiresInstallation: false, status: 'delivered' },
    { id: 'del-tv', projectId: 'proj-1', code: 'GN-TV', batchName: 'Lô Smart TV 65 inch', requiresInstallation: true, status: 'delivered' }
  ];

  // Cố tạo phiếu thi công cho lô Không LĐ -> 409 INSTALLATION_NOT_REQUIRED
  assert.throws(
    () =>
      createConstructionTask(
        {
          projectId: 'proj-1',
          code: 'TC-NO-INSTALL',
          deliveryBatchId: 'del-cm',
          assigneeId: 'user-4',
          locationNodeId: 'loc-a'
        },
        { users: USERS, partners: PARTNERS, locations: LOCATIONS, deliveries }
      ),
    (err) => err.code === ERROR_CODES.INSTALLATION_NOT_REQUIRED && err.status === 409
  );

  // Thiếu workTitle và không link lô -> 400 INVALID_INPUT
  assert.throws(
    () =>
      createConstructionTask(
        {
          projectId: 'proj-1',
          code: 'TC-NO-TITLE',
          assigneeId: 'user-4',
          locationNodeId: 'loc-a'
        },
        { users: USERS, partners: PARTNERS, locations: LOCATIONS, deliveries }
      ),
    (err) => err.code === ERROR_CODES.INVALID_INPUT && err.status === 400
  );

  // Chọn lô Có LĐ -> tự kế thừa workTitle, không cần items[]
  const task = createConstructionTask(
    {
      id: 'con-batch-tv',
      projectId: 'proj-1',
      code: 'TC-TV-01',
      deliveryBatchId: 'del-tv',
      assigneeId: 'user-4',
      locationNodeId: 'loc-a',
      installerId: 'ins-1',
      laborCost: 8000000
    },
    { users: USERS, partners: PARTNERS, locations: LOCATIONS, deliveries }
  );

  assert.equal(task.workTitle, 'Lô Smart TV 65 inch');
  assert.equal(task.deliveryBatchId, 'del-tv');
  assert.deepEqual(task.items, []);
  assert.equal(task.totalConstructionCost, 8000000);
});
