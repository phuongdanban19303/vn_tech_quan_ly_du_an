import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SYSTEM_ROLES,
  FILE_APPROVAL_STATUSES,
  PERMISSION_ACTIONS,
  validateSystemRole,
  isLeader,
  authenticateUser,
  getAccessibleProjects,
  getAccessibleBidPackages,
  canAccessProject,
  canEditTask,
  canModifyDocument,
  evaluatePermission,
  assertPermission,
  approveFileAttachment,
  unlockFileAttachment
} from '../src/domain/auth-rbac.js';
import { createUser } from '../src/domain/users-roles.js';
import { createProject } from '../src/domain/allocations.js';
import {
  ACCEPTANCE_APPROVAL_STATUSES,
  initializeAcceptanceDossier,
  updateAcceptanceDocumentStatus,
  uploadAcceptanceFile
} from '../src/domain/fulfillment-acceptance.js';

const SAMPLE_USERS = [
  {
    id: 'user-1',
    fullName: 'Nguyễn Văn Minh',
    username: 'minh.nv',
    email: 'minh.nv@vntech.vn',
    password: '123456',
    systemRole: SYSTEM_ROLES.LEADER,
    active: true
  },
  {
    id: 'user-2',
    fullName: 'Trần Thị Hương',
    username: 'huong.tt',
    email: 'huong.tt@vntech.vn',
    password: '123456',
    systemRole: SYSTEM_ROLES.STAFF,
    active: true
  },
  {
    id: 'user-3',
    fullName: 'Lê Hoàng Nam',
    username: 'nam.lh',
    email: 'nam.lh@haison.vn',
    password: '123456',
    systemRole: SYSTEM_ROLES.STAFF,
    active: true
  },
  {
    id: 'user-inactive',
    fullName: 'Nhân sự đã nghỉ',
    username: 'nghi.nv',
    email: 'nghi.nv@vntech.vn',
    password: '123456',
    systemRole: SYSTEM_ROLES.STAFF,
    active: false
  }
];

const SAMPLE_STATE = {
  users: SAMPLE_USERS,
  projects: [
    { id: 'proj-1', code: 'YB04', name: 'Yên Bài 04', leaderId: 'user-1', memberIds: ['user-2'] },
    { id: 'proj-2', code: 'BV26', name: 'Ba Vì 2026', leaderId: 'user-1', memberIds: [] }
  ],
  procurements: [
    { id: 'proc-1', projectId: 'proj-1', assigneeId: 'user-2', batchName: 'Lô Tivi' },
    { id: 'proc-2', projectId: 'proj-2', assigneeId: 'user-3', batchName: 'Lô Bàn ghế' }
  ],
  deliveries: [],
  constructions: [],
  acceptances: [],
  steps: [],
  bidPackages: [
    {
      id: 'bid-1',
      code: 'BID-01',
      name: 'Gói thầu 01',
      step1: { assigneeId: 'user-2' },
      step2: { assigneeId: 'user-1' },
      step3: { documents: [{ id: 'doc-1', assigneeId: 'user-2', reviewStatus: 'PENDING' }] },
      step4: { assigneeId: 'user-1' }
    },
    {
      id: 'bid-2',
      code: 'BID-02',
      name: 'Gói thầu 02',
      step1: { assigneeId: 'user-3' },
      step2: { assigneeId: 'user-3' },
      step3: { documents: [] },
      step4: { assigneeId: 'user-1' }
    }
  ]
};

test('F1: authenticateUser đăng nhập thành công bằng email hoặc username và chặn sai mật khẩu / tài khoản khóa', () => {
  const byEmail = authenticateUser({ identifier: 'minh.nv@vntech.vn', password: '123456' }, SAMPLE_USERS);
  assert.equal(byEmail.user.id, 'user-1');
  assert.equal(isLeader(byEmail.user), true);

  const byUsername = authenticateUser({ identifier: 'huong.tt', password: '123456' }, SAMPLE_USERS);
  assert.equal(byUsername.user.id, 'user-2');
  assert.equal(isLeader(byUsername.user), false);

  assert.throws(
    () => authenticateUser({ identifier: 'huong.tt', password: 'wrong' }, SAMPLE_USERS),
    (err) => err.status === 401
  );
  assert.throws(
    () => authenticateUser({ identifier: 'nghi.nv', password: '123456' }, SAMPLE_USERS),
    (err) => err.status === 401
  );
  assert.throws(
    () => authenticateUser({ identifier: '', password: '123456' }, SAMPLE_USERS),
    (err) => err.status === 400
  );
});

test('F1: createUser và createProject hỗ trợ systemRole và memberIds với mặc định an toàn', () => {
  assert.equal(validateSystemRole('leader'), SYSTEM_ROLES.LEADER);
  assert.equal(validateSystemRole('STAFF'), SYSTEM_ROLES.STAFF);
  assert.throws(() => validateSystemRole('ADMIN'), (err) => err.status === 400);

  const createdStaff = createUser({ fullName: 'Nguyễn Test', email: 'test@vntech.vn' }, []);
  assert.equal(createdStaff.systemRole, SYSTEM_ROLES.STAFF);
  assert.equal(createdStaff.username, 'test@vntech.vn');

  const createdLeader = createUser(
    { fullName: 'Leader Mới', username: 'lead.new', systemRole: 'LEADER', password: 'secret' },
    [createdStaff]
  );
  assert.equal(createdLeader.systemRole, SYSTEM_ROLES.LEADER);
  assert.equal(createdLeader.username, 'lead.new');

  const proj = createProject(
    { code: 'DA09', name: 'Dự án 09', leaderId: 'user-1', memberIds: ['user-2', 'user-2'] },
    { users: SAMPLE_USERS, existingProjects: [] }
  );
  assert.deepEqual(proj.memberIds, ['user-2']);
});

test('F2: Scope dự án và gói thầu — Leader thấy tất cả, Nhân viên chỉ thấy dự án/gói thầu được phân', () => {
  const leader = SAMPLE_USERS[0];
  const huong = SAMPLE_USERS[1];
  const nam = SAMPLE_USERS[2];
  const unassigned = { id: 'user-99', systemRole: SYSTEM_ROLES.STAFF, active: true };

  assert.equal(getAccessibleProjects(leader, SAMPLE_STATE).length, 2);
  assert.deepEqual(getAccessibleProjects(huong, SAMPLE_STATE).map((p) => p.id), ['proj-1']);
  assert.deepEqual(getAccessibleProjects(nam, SAMPLE_STATE).map((p) => p.id), ['proj-2']);
  assert.deepEqual(getAccessibleProjects(unassigned, SAMPLE_STATE), []);

  assert.equal(canAccessProject(huong, 'proj-1', SAMPLE_STATE), true);
  assert.equal(canAccessProject(huong, 'proj-2', SAMPLE_STATE), false);
  assert.equal(canAccessProject(leader, 'proj-2', SAMPLE_STATE), true);

  assert.equal(getAccessibleBidPackages(leader, SAMPLE_STATE).length, 2);
  assert.deepEqual(getAccessibleBidPackages(huong, SAMPLE_STATE).map((b) => b.id), ['bid-1']);
  assert.deepEqual(getAccessibleBidPackages(nam, SAMPLE_STATE).map((b) => b.id), ['bid-2']);
});

test('F2: Quyền sở hữu Task — Nhân viên chỉ sửa task giao cho mình, bị chặn 403 trên task người khác & hành động quản trị', () => {
  const leader = SAMPLE_USERS[0];
  const huong = SAMPLE_USERS[1];
  const taskOfHuong = SAMPLE_STATE.procurements[0];
  const taskOfNam = SAMPLE_STATE.procurements[1];

  assert.equal(canEditTask(leader, taskOfNam), true);
  assert.equal(canEditTask(huong, taskOfHuong), true);
  assert.equal(canEditTask(huong, taskOfNam), false);

  assert.equal(evaluatePermission(leader, PERMISSION_ACTIONS.MANAGE_PROJECTS).allowed, true);
  assert.equal(evaluatePermission(huong, PERMISSION_ACTIONS.MANAGE_PROJECTS).allowed, false);
  assert.equal(evaluatePermission(huong, PERMISSION_ACTIONS.VIEW_PORTFOLIO).allowed, false);

  assert.equal(evaluatePermission(huong, PERMISSION_ACTIONS.EDIT_TASK, taskOfHuong).allowed, true);
  assert.throws(
    () => assertPermission(huong, PERMISSION_ACTIONS.EDIT_TASK, taskOfNam),
    (err) => err.status === 403
  );
  assert.throws(
    () => assertPermission(huong, PERMISSION_ACTIONS.APPROVE_DOCUMENT, taskOfHuong),
    (err) => err.status === 403
  );
});

test('F2: Khóa file tài liệu sau khi Leader duyệt — Nhân viên không được sửa/xóa, chỉ Leader duyệt & mở khóa', () => {
  const leader = SAMPLE_USERS[0];
  const huong = SAMPLE_USERS[1];

  const file = {
    id: 'f-1',
    fileName: 'hoa-don.pdf',
    approvalStatus: FILE_APPROVAL_STATUSES.PENDING
  };

  assert.equal(canModifyDocument(huong, file, 'user-2').allowed, true);
  assert.equal(canModifyDocument(huong, file, 'user-3').allowed, false);

  assert.throws(
    () => approveFileAttachment(file, huong, '2026-12-16T10:00:00+07:00'),
    (err) => err.status === 403
  );

  const approved = approveFileAttachment(file, leader, '2026-12-16T10:00:00+07:00');
  assert.equal(approved.approvalStatus, FILE_APPROVAL_STATUSES.APPROVED);
  assert.equal(approved.approvedBy, 'user-1');

  const staffCheckAfterApprove = canModifyDocument(huong, approved, 'user-2');
  assert.equal(staffCheckAfterApprove.allowed, false);
  assert.equal(canModifyDocument(leader, approved, 'user-2').allowed, true);

  const unlocked = unlockFileAttachment(approved, leader);
  assert.equal(unlocked.approvalStatus, FILE_APPROVAL_STATUSES.PENDING);
  assert.equal(canModifyDocument(huong, unlocked, 'user-2').allowed, true);
});

test('F2: Nghiệm thu Bước 5 khóa tải file khi hồ sơ đã được Leader duyệt', () => {
  const dossier = initializeAcceptanceDossier(
    { projectId: 'proj-1', assigneeId: 'user-2' },
    { users: SAMPLE_USERS }
  );
  const docId = dossier.documents[1].id;
  const uploaded = uploadAcceptanceFile(
    dossier,
    docId,
    { fileName: 'bbbg.pdf', mimeType: 'application/pdf', sizeBytes: 1024, uploadedBy: 'user-2' },
    { users: SAMPLE_USERS, now: '2026-12-16T10:00:00+07:00', actor: SAMPLE_USERS[1] }
  );
  const approved = updateAcceptanceDocumentStatus(
    uploaded,
    docId,
    { approvalStatus: ACCEPTANCE_APPROVAL_STATUSES.DA_DUOC_DUYET, reviewerId: 'user-1' },
    { users: SAMPLE_USERS, now: '2026-12-16T11:00:00+07:00' }
  );

  assert.throws(
    () =>
      uploadAcceptanceFile(
        approved,
        docId,
        { fileName: 'bbbg-v2.pdf', mimeType: 'application/pdf', sizeBytes: 1024, uploadedBy: 'user-2' },
        { users: SAMPLE_USERS, now: '2026-12-16T12:00:00+07:00', actor: SAMPLE_USERS[1] }
      ),
    (err) => err.status === 403 || err.code === 'DOCUMENT_LOCKED_APPROVED'
  );
});
