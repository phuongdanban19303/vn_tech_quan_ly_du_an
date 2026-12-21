import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DAILY_TASK_PRIORITIES,
  DAILY_TASK_STATUSES,
  buildDailyTasksOverview,
  claimDailyTask,
  createDailyTask,
  deleteDailyTask,
  updateDailyTask
} from '../src/domain/daily-tasks.js';
import { ERROR_CODES } from '../src/domain/errors.js';

const NOW = '2026-12-20T09:00:00+07:00';
const USERS = [
  { id: 'u-lead', fullName: 'Minh Leader', systemRole: 'LEADER', active: true },
  { id: 'u-a', fullName: 'Trần Thị Hương', systemRole: 'STAFF', active: true },
  { id: 'u-b', fullName: 'Lê Hoàng Nam', systemRole: 'STAFF', active: true },
  { id: 'u-off', fullName: 'Nhân sự Nghỉ', systemRole: 'STAFF', active: false }
];

test('SPEC-018 F1: createDailyTask kiểm tra input, mức độ (Khẩn cấp/Trung bình), 4 trạng thái và ngày tạo/kết thúc', () => {
  assert.equal(DAILY_TASK_PRIORITIES.URGENT, 'urgent');
  assert.equal(DAILY_TASK_PRIORITIES.MEDIUM, 'medium');
  assert.deepEqual(Object.values(DAILY_TASK_STATUSES), ['backlog', 'in_progress', 'completed', 'cancelled']);

  // Rỗng hoặc sai mức độ/trạng thái hoặc dueDate < createdDate -> INVALID_INPUT
  assert.throws(
    () => createDailyTask({ title: '   ' }, { actor: USERS[0], users: USERS, now: NOW }),
    (err) => err.code === ERROR_CODES.INVALID_INPUT
  );
  assert.throws(
    () => createDailyTask({ title: 'Việc A', priority: 'high' }, { actor: USERS[0], users: USERS, now: NOW }),
    (err) => err.code === ERROR_CODES.INVALID_INPUT
  );
  assert.throws(
    () => createDailyTask({ title: 'Việc A', status: 'unknown' }, { actor: USERS[0], users: USERS, now: NOW }),
    (err) => err.code === ERROR_CODES.INVALID_INPUT
  );
  assert.throws(
    () => createDailyTask({ title: 'Việc A', createdDate: '2026-12-20', dueDate: '2026-12-19' }, { actor: USERS[0], users: USERS, now: NOW }),
    (err) => err.code === ERROR_CODES.INVALID_INPUT
  );
  assert.throws(
    () => createDailyTask({ title: 'Việc A', assigneeId: 'u-off' }, { actor: USERS[0], users: USERS, now: NOW }),
    (err) => err.code === ERROR_CODES.INVALID_INPUT
  );

  // Tạo hợp lệ với mặc định medium + backlog + createdDate hôm nay
  const t1 = createDailyTask(
    { title: 'Kiểm tra công nợ NCC', priority: 'urgent', dueDate: '2026-12-22' },
    { actor: USERS[0], users: USERS, now: NOW }
  );
  assert.equal(t1.priority, 'urgent');
  assert.equal(t1.status, 'backlog');
  assert.equal(t1.createdDate, '2026-12-20');
  assert.equal(t1.dueDate, '2026-12-22');
  assert.equal(t1.assigneeId, null);
});

test('SPEC-018 F1: claimDailyTask, updateDailyTask & deleteDailyTask kiểm tra RBAC và chống nhận trùng 409', () => {
  const openTask = createDailyTask(
    { id: 'dt-1', title: 'Gọi xác nhận lịch giao', priority: 'medium' },
    { actor: USERS[0], users: USERS, now: NOW }
  );

  // Staff A tự nhận việc -> chuyển in_progress
  const claimed = claimDailyTask('dt-1', [openTask], { actor: USERS[1], now: NOW });
  assert.equal(claimed.assigneeId, 'u-a');
  assert.equal(claimed.status, 'in_progress');

  // Staff B cố nhận trùng -> 409 TASK_ALREADY_CLAIMED
  assert.throws(
    () => claimDailyTask('dt-1', [claimed], { actor: USERS[2], now: NOW }),
    (err) => err.code === ERROR_CODES.TASK_ALREADY_CLAIMED && err.status === 409
  );

  // Staff B không được sửa việc của Staff A -> 403 FORBIDDEN
  assert.throws(
    () => updateDailyTask('dt-1', { status: 'completed' }, [claimed], { actor: USERS[2], users: USERS, now: NOW }),
    (err) => err.code === ERROR_CODES.FORBIDDEN && err.status === 403
  );

  // Staff A hoàn thành việc của mình -> có completedAt
  const done = updateDailyTask(
    'dt-1',
    { status: 'completed', resultNote: 'Đã xác nhận' },
    [claimed],
    { actor: USERS[1], users: USERS, now: NOW }
  );
  assert.equal(done.status, 'completed');
  assert.ok(done.completedAt);

  // Staff không được xóa việc của người khác; Leader xóa được
  assert.throws(
    () => deleteDailyTask('dt-1', [done], { actor: USERS[2] }),
    (err) => err.code === ERROR_CODES.FORBIDDEN
  );
  const afterDelete = deleteDailyTask('dt-1', [done], { actor: USERS[0] });
  assert.equal(afterDelete.length, 0);
});

test('SPEC-018 F1: buildDailyTasksOverview tổng hợp 4 trạng thái (sort theo createdAt), tiến độ nhân sự và lọc khối lượng ngày/tuần/tháng', () => {
  const tasks = [
    {
      id: 'd1',
      title: 'Việc ngày 20 - Cũ hơn',
      assigneeId: 'u-a',
      priority: 'urgent',
      status: 'completed',
      createdDate: '2026-12-20',
      dueDate: '2026-12-20',
      createdAt: '2026-12-20T08:00:00+07:00'
    },
    {
      id: 'd2',
      title: 'Việc ngày 20 - Mới hơn',
      assigneeId: 'u-a',
      priority: 'medium',
      status: 'in_progress',
      createdDate: '2026-12-20',
      dueDate: '2026-12-22',
      createdAt: '2026-12-20T10:00:00+07:00'
    },
    {
      id: 'd3',
      title: 'Việc tuần này (18/12) - Quá hạn',
      assigneeId: 'u-b',
      priority: 'urgent',
      status: 'backlog',
      createdDate: '2026-12-18',
      dueDate: '2026-12-19',
      createdAt: '2026-12-18T09:00:00+07:00'
    },
    {
      id: 'd4',
      title: 'Việc đầu tháng (02/12) - Hủy',
      assigneeId: 'u-b',
      priority: 'medium',
      status: 'cancelled',
      createdDate: '2026-12-02',
      dueDate: '2026-12-03',
      createdAt: '2026-12-02T09:00:00+07:00'
    }
  ];

  // Lọc theo ngày 2026-12-20 -> chỉ còn 2 việc (d1, d2) của u-a
  const dayOv = buildDailyTasksOverview(tasks, USERS, { period: 'day', date: '2026-12-20', now: NOW });
  assert.equal(dayOv.statusSummary.total, 4);
  assert.equal(dayOv.statusSummary.counts.backlog, 1);
  assert.equal(dayOv.statusSummary.counts.in_progress, 1);
  assert.equal(dayOv.statusSummary.counts.completed, 1);
  assert.equal(dayOv.statusSummary.counts.cancelled, 1);
  assert.equal(dayOv.workloadPie.totalTasks, 2);
  assert.equal(dayOv.workloadPie.items[0].userId, 'u-a');
  assert.equal(dayOv.workloadPie.items[0].taskCount, 2);

  // Lọc theo tuần chứa 2026-12-20 (14/12..20/12) -> 3 việc (d1, d2, d3)
  const weekOv = buildDailyTasksOverview(tasks, USERS, { period: 'week', date: '2026-12-20', now: NOW });
  assert.equal(weekOv.workloadPie.totalTasks, 3);

  // Lọc theo tháng 2026-12 -> cả 4 việc
  const monthOv = buildDailyTasksOverview(tasks, USERS, { period: 'month', date: '2026-12-20', now: NOW });
  assert.equal(monthOv.workloadPie.totalTasks, 4);

  // Tiến độ nhân sự: u-a 1/2 xong (50%), u-b 0/2 xong (0%, 1 quá hạn)
  const progA = monthOv.personnelProgress.find((p) => p.userId === 'u-a');
  const progB = monthOv.personnelProgress.find((p) => p.userId === 'u-b');
  assert.equal(progA.completedTasks, 1);
  assert.equal(progA.totalTasks, 2);
  assert.equal(progA.completionRate, 50);
  assert.equal(progB.overdueCount, 1);
});
