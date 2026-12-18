import test from 'node:test';
import assert from 'node:assert/strict';
import { ERROR_CODES } from '../src/domain/errors.js';
import {
  SYSTEM_ROLES,
  canAccessProject,
  getAccessibleProjects
} from '../src/domain/auth-rbac.js';
import {
  JOB_TITLE_SUGGESTIONS,
  createUser
} from '../src/domain/users-roles.js';
import { buildProjectOverviewReport } from '../src/domain/project-analytics.js';
import {
  PROJECT_TASK_STEPS,
  PROJECT_TASK_STATUSES,
  buildDefaultProjectTasks,
  claimProjectTask,
  createProjectTask,
  deleteProjectTask,
  updateProjectTask
} from '../src/domain/project-tasks.js';

const LEADER = { id: 'u-lead', fullName: 'Minh Leader', systemRole: SYSTEM_ROLES.LEADER, department: 'Quản lý dự án', active: true };
const STAFF_KE_TOAN = { id: 'u-kt', fullName: 'Hương Kế Toán', systemRole: SYSTEM_ROLES.STAFF, department: 'Kế toán', active: true };
const STAFF_KHO = { id: 'u-kho', fullName: 'Nam Kho Vận', systemRole: SYSTEM_ROLES.STAFF, department: 'Kho vận & Giao nhận', active: true };
const USERS = [LEADER, STAFF_KE_TOAN, STAFF_KHO];

test('SPEC-014 F1: Khung mẫu đầu việc 5 bước & tạo/sửa/xóa đầu việc chuẩn', () => {
  const defaults = buildDefaultProjectTasks('proj-1', LEADER.id, '2026-12-18T00:00:00Z');
  assert.ok(defaults.length >= 8);
  const stepCodes = new Set(defaults.map((t) => t.stepCode));
  for (const s of ['B1', 'B2', 'B3', 'B4', 'B5']) {
    assert.ok(stepCodes.has(s), `Missing template task for ${s}`);
  }
  assert.ok(defaults.every((t) => t.assigneeId === null && t.status === PROJECT_TASK_STATUSES.PENDING));

  // Chỉ Leader mới được tạo hoặc xóa đầu việc
  assert.throws(
    () => createProjectTask({ projectId: 'proj-1', stepCode: 'B1', title: 'Test' }, { actor: STAFF_KE_TOAN, users: USERS }),
    (err) => err.status === 403 && err.code === ERROR_CODES.FORBIDDEN
  );

  // Input validation khi tạo đầu việc
  assert.throws(
    () => createProjectTask({ projectId: 'proj-1', stepCode: 'INVALID', title: 'Test' }, { actor: LEADER, users: USERS }),
    (err) => err.status === 400
  );

  const custom = createProjectTask(
    {
      projectId: 'proj-1',
      stepCode: PROJECT_TASK_STEPS.B1,
      title: 'Đặt mua màn hình tương tác',
      dueDate: '2026-12-25',
      assigneeId: null
    },
    { actor: LEADER, users: USERS }
  );
  assert.equal(custom.assigneeId, null);
  assert.equal(custom.status, PROJECT_TASK_STATUSES.PENDING);

  // Nhân viên không được xóa đầu việc
  assert.throws(
    () => deleteProjectTask(custom.id, [custom], { actor: STAFF_KE_TOAN }),
    (err) => err.status === 403
  );
  const remaining = deleteProjectTask(custom.id, [custom], { actor: LEADER });
  assert.equal(remaining.length, 0);
});

test('SPEC-014 F1: Cơ chế Tự nhận việc (claim), chống nhận trùng 409 và phân quyền sửa nội dung', () => {
  const openTask = createProjectTask(
    {
      projectId: 'proj-1',
      stepCode: PROJECT_TASK_STEPS.B2,
      title: 'Điều phối xe giao MN Vân Hòa',
      assigneeId: null
    },
    { actor: LEADER, users: USERS }
  );

  // Nhân viên kế toán tự bấm Nhận việc
  const claimed = claimProjectTask(openTask, { actor: STAFF_KE_TOAN, now: '2026-12-18T10:00:00Z' });
  assert.equal(claimed.assigneeId, STAFF_KE_TOAN.id);
  assert.equal(claimed.status, PROJECT_TASK_STATUSES.IN_PROGRESS);
  assert.equal(claimed.claimedAt, '2026-12-18T10:00:00Z');

  // Người khác bấm nhận trùng -> 409 TASK_ALREADY_CLAIMED
  assert.throws(
    () => claimProjectTask(claimed, { actor: STAFF_KHO }),
    (err) => err.status === 409 && err.code === 'TASK_ALREADY_CLAIMED'
  );

  // Nhân viên khác sửa task của người đã nhận -> 403 FORBIDDEN
  assert.throws(
    () => updateProjectTask(claimed, { resultNote: 'Sửa ké' }, { actor: STAFF_KHO, users: USERS }),
    (err) => err.status === 403
  );

  // Chính người nhận điền thông tin kết quả & hoàn thành -> OK
  const completed = updateProjectTask(
    claimed,
    {
      status: PROJECT_TASK_STATUSES.COMPLETED,
      resultNote: 'Đã điều 2 xe tải giao xong',
      attachments: [{ fileId: 'f1', fileName: 'anh-giao-hang.jpg' }]
    },
    { actor: STAFF_KE_TOAN, users: USERS }
  );
  assert.equal(completed.status, PROJECT_TASK_STATUSES.COMPLETED);
  assert.equal(completed.resultNote, 'Đã điều 2 xe tải giao xong');
  assert.equal(completed.attachments.length, 1);
  assert.ok(completed.completedAt);

  // Leader vẫn sửa/thu hồi về chờ nhận được
  const reopened = updateProjectTask(completed, { assigneeId: null, status: PROJECT_TASK_STATUSES.PENDING }, { actor: LEADER, users: USERS });
  assert.equal(reopened.assigneeId, null);
  assert.equal(reopened.status, PROJECT_TASK_STATUSES.PENDING);
});

test('SPEC-014 F1: Nhân viên tự động thấy dự án có đầu việc mở hoặc việc của mình (không cần memberIds) & đồng bộ Tổng quan + Chức danh tài khoản', () => {
  const projOpen = { id: 'p-open', code: 'DA1', name: 'Dự án Có Việc Mở', leaderId: LEADER.id, memberIds: [] };
  const projClosed = { id: 'p-closed', code: 'DA2', name: 'Dự án Riêng Tư', leaderId: LEADER.id, memberIds: [] };

  const taskOpen = createProjectTask(
    { projectId: 'p-open', stepCode: 'B1', title: 'Nhập mua thiết bị', assigneeId: null },
    { actor: LEADER, users: USERS }
  );
  const taskPrivate = createProjectTask(
    { projectId: 'p-closed', stepCode: 'B1', title: 'Việc riêng Nam', assigneeId: STAFF_KHO.id },
    { actor: LEADER, users: USERS }
  );

  const state = {
    projects: [projOpen, projClosed],
    users: USERS,
    projectTasks: [taskOpen, taskPrivate],
    procurements: [],
    deliveries: [],
    constructions: [],
    acceptances: [],
    allocations: [],
    bidPackages: []
  };

  // Kế toán thấy p-open (vì có việc mở chờ nhận) nhưng không thấy p-closed (chỉ giao cho Nam)
  const visibleKt = getAccessibleProjects(STAFF_KE_TOAN, state);
  assert.deepEqual(visibleKt.map((p) => p.id), ['p-open']);
  assert.equal(canAccessProject(STAFF_KE_TOAN, 'p-open', state), true);
  assert.equal(canAccessProject(STAFF_KE_TOAN, 'p-closed', state), false);

  // Nam thấy cả p-open (có việc mở) và p-closed (được giao taskPrivate)
  const visibleKho = getAccessibleProjects(STAFF_KHO, state);
  assert.deepEqual(visibleKho.map((p) => p.id).sort(), ['p-closed', 'p-open']);

  // Dashboard p-closed tính đầu việc từ projectTasks cho Nam
  const report = buildProjectOverviewReport(state, 'p-closed');
  assert.equal(report.personnelProgress.length, 1);
  assert.equal(report.personnelProgress[0].userId, STAFF_KHO.id);
  assert.equal(report.personnelProgress[0].totalTasks, 1);

  // JOB_TITLE_SUGGESTIONS & tạo user gắn quyền trực tiếp
  assert.ok(JOB_TITLE_SUGGESTIONS.includes('Kế toán'));
  assert.ok(JOB_TITLE_SUGGESTIONS.includes('Quản lý dự án'));
  const newUser = createUser({
    fullName: 'Nguyễn Thị An',
    email: 'an.nt@yb04.vn',
    department: 'Kế toán',
    systemRole: SYSTEM_ROLES.STAFF
  });
  assert.equal(newUser.department, 'Kế toán');
  assert.equal(newUser.systemRole, SYSTEM_ROLES.STAFF);
});
