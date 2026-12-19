import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PROJECT_TASK_PHASES,
  PROJECT_TASK_STEPS,
  PROJECT_TASK_STEP_LABELS,
  PROJECT_TASK_STATUSES,
  DEFAULT_BIDDING_TASK_TEMPLATE,
  DEFAULT_EXECUTION_TASK_TEMPLATE,
  buildDefaultBidTasks,
  buildInitialBidTasks,
  buildTasksFromTemplateItems,
  createProjectTask,
  linkBidTasksToProject,
  resolveTaskExecutionTarget
} from '../src/domain/project-tasks.js';
import { getAccessibleBidPackages, getAccessibleProjects } from '../src/domain/auth-rbac.js';
import { buildProjectOverviewReport, buildPortfolioReport } from '../src/domain/project-analytics.js';
import { ERROR_CODES } from '../src/domain/errors.js';

const NOW = '2026-12-18T10:00:00.000Z';

const USERS = [
  { id: 'u-leader', fullName: 'Minh Leader', systemRole: 'LEADER', jobTitle: 'Quản lý dự án', active: true },
  { id: 'u-nam', fullName: 'Lê Hoàng Nam', systemRole: 'STAFF', jobTitle: 'Kế toán mua hàng', active: true },
  { id: 'u-lan', fullName: 'Trần Thị Lan', systemRole: 'STAFF', jobTitle: 'Kỹ thuật hiện trường', active: true }
];

test('SPEC-015 F1: DEFAULT_BIDDING_TASK_TEMPLATE + EXECUTION sinh 13 đầu việc 2 giai đoạn với bidPackageId', () => {
  assert.equal(PROJECT_TASK_PHASES.PRE_PROJECT, 'PRE_PROJECT');
  assert.equal(PROJECT_TASK_PHASES.EXECUTION, 'EXECUTION');
  assert.equal(PROJECT_TASK_STEPS.DT_B1, 'DT_B1');
  assert.equal(PROJECT_TASK_STEPS.DT_B4, 'DT_B4');
  assert.ok(PROJECT_TASK_STEP_LABELS.DT_B1);
  assert.equal(DEFAULT_BIDDING_TASK_TEMPLATE.length, 4);
  assert.equal(DEFAULT_EXECUTION_TASK_TEMPLATE.length, 9);

  const tasks = buildDefaultBidTasks('bid-100', { now: NOW });
  assert.equal(tasks.length, 13);

  const preTasks = tasks.filter((t) => t.phase === 'PRE_PROJECT');
  const execTasks = tasks.filter((t) => t.phase === 'EXECUTION');
  assert.equal(preTasks.length, 4);
  assert.equal(execTasks.length, 9);
  assert.equal(tasks.every((t) => t.bidPackageId === 'bid-100' && t.projectId === null && t.assigneeId === null), true);
  assert.equal(tasks.every((t) => t.status === PROJECT_TASK_STATUSES.PENDING), true);
});

test('SPEC-015 F1: createProjectTask hỗ trợ gắn bidPackageId độc lập và yêu cầu ít nhất bidPackageId hoặc projectId', () => {
  const bidTask = createProjectTask(
    {
      bidPackageId: 'bid-100',
      stepCode: 'DT_B1',
      title: 'Khảo sát giá NCC cho gói thầu',
      dueDate: '2026-12-20'
    },
    { users: USERS, now: NOW }
  );
  assert.equal(bidTask.bidPackageId, 'bid-100');
  assert.equal(bidTask.projectId, null);
  assert.equal(bidTask.phase, 'PRE_PROJECT');

  assert.throws(
    () => createProjectTask({ stepCode: 'DT_B1', title: 'Thiếu ID' }, { users: USERS, now: NOW }),
    (err) => err.code === ERROR_CODES.INVALID_INPUT
  );
});

test('SPEC-015 F1: linkBidTasksToProject kế thừa toàn bộ đầu việc từ Gói thầu sang Dự án không trùng lặp', () => {
  const tasks = buildDefaultBidTasks('bid-100', { now: NOW }).map((task, idx) =>
    idx === 0
      ? { ...task, assigneeId: 'u-nam', status: PROJECT_TASK_STATUSES.COMPLETED }
      : task
  );
  const unrelatedTask = createProjectTask(
    { bidPackageId: 'bid-200', stepCode: 'DT_B2', title: 'Việc gói khác' },
    { users: USERS, now: NOW }
  );

  const { updatedTasks, linkedCount } = linkBidTasksToProject([...tasks, unrelatedTask], 'bid-100', 'proj-100');
  assert.equal(linkedCount, 13);

  const linked = updatedTasks.filter((t) => t.bidPackageId === 'bid-100');
  assert.equal(linked.length, 13);
  assert.equal(linked.every((t) => t.projectId === 'proj-100'), true);
  assert.equal(linked[0].assigneeId, 'u-nam');
  assert.equal(linked[0].status, PROJECT_TASK_STATUSES.COMPLETED);

  const other = updatedTasks.find((t) => t.id === unrelatedTask.id);
  assert.equal(other.projectId, null);
});

test('SPEC-015 F1: STAFF tự động nhìn thấy Gói thầu có việc trống hoặc việc của mình, ẩn gói đã giao hết cho người khác', () => {
  const bidOpen = { id: 'bid-open', code: 'DT-OPEN', createdBy: 'u-leader', step1: { assigneeId: 'u-leader' } };
  const bidMine = { id: 'bid-mine', code: 'DT-MINE', createdBy: 'u-leader', step1: { assigneeId: 'u-leader' } };
  const bidOthersOnly = { id: 'bid-other', code: 'DT-OTHER', createdBy: 'u-leader', step1: { assigneeId: 'u-leader' } };

  const projectTasks = [
    { id: 't1', bidPackageId: 'bid-open', projectId: null, stepCode: 'DT_B1', phase: 'PRE_PROJECT', assigneeId: null },
    { id: 't2', bidPackageId: 'bid-mine', projectId: null, stepCode: 'DT_B2', phase: 'PRE_PROJECT', assigneeId: 'u-nam' },
    { id: 't3', bidPackageId: 'bid-other', projectId: null, stepCode: 'DT_B3', phase: 'PRE_PROJECT', assigneeId: 'u-lan' }
  ];

  const namBids = getAccessibleBidPackages(USERS[1], {
    bidPackages: [bidOpen, bidMine, bidOthersOnly],
    projectTasks
  });
  assert.deepEqual(
    namBids.map((b) => b.id).sort(),
    ['bid-mine', 'bid-open']
  );

  const namProjects = getAccessibleProjects(USERS[1], {
    projects: [{ id: 'proj-link', code: 'DA-01', sourceBidPackageId: 'bid-mine', leaderId: 'u-leader' }],
    projectTasks: [
      { id: 't2', bidPackageId: 'bid-mine', projectId: null, stepCode: 'DT_B2', phase: 'PRE_PROJECT', assigneeId: 'u-nam' }
    ]
  });
  assert.equal(namProjects.length, 1);
});

test('SPEC-015 F1: buildProjectOverviewReport & buildPortfolioReport tổng hợp cả GĐ1 (Đấu thầu + task ĐT) lẫn GĐ2 (Triển khai)', () => {
  const state = {
    users: USERS,
    bidPackages: [
      {
        id: 'bid-1',
        code: 'DT-01',
        displayName: 'Gói thầu Yên Bài – 12/2026',
        createdBy: 'u-leader',
        linkedProjectId: 'proj-1',
        overallStatus: 'step4_contract_signed',
        step1: { assigneeId: 'u-nam', sendStatus: 'da_gui', result: 'thanh_cong', dueDate: '2026-12-10' },
        step2: { assigneeId: 'u-nam', status: 'completed', dueDate: '2026-12-12' },
        step3: { assigneeId: 'u-nam', submissionStatus: 'da_nop', result: 'duyet', dueDate: '2026-12-14', requiredDocuments: [] },
        step4: { signerId: 'u-leader', signStatus: 'da_ky', contractValue: 500000000, dueDate: '2026-12-15' }
      },
      {
        id: 'bid-open',
        code: 'DT-02',
        displayName: 'Gói thầu Sơn Tây – 12/2026',
        createdBy: 'u-leader',
        linkedProjectId: null,
        overallStatus: 'step1_quoting',
        step1: { assigneeId: null, sendStatus: 'chua_gui', result: 'pending', dueDate: '2026-12-17' },
        step2: {},
        step3: { requiredDocuments: [] },
        step4: {}
      }
    ],
    projects: [
      {
        id: 'proj-1',
        code: 'YB-01',
        name: 'Dự án Yên Bài',
        leaderId: 'u-leader',
        sourceBidPackageId: 'bid-1',
        totalBudget: 500000000,
        externalCostBudget: 50000000,
        status: 'active'
      }
    ],
    allocations: [],
    procurements: [],
    deliveries: [],
    constructions: [],
    acceptances: [],
    projectTasks: [
      {
        id: 'pt-bid-only',
        bidPackageId: 'bid-open',
        projectId: null,
        phase: 'PRE_PROJECT',
        stepCode: 'DT_B1',
        title: 'Lập bảng báo giá Sơn Tây',
        assigneeId: 'u-lan',
        status: 'in_progress',
        dueDate: '2026-12-17'
      },
      {
        id: 'pt-linked-pre',
        bidPackageId: 'bid-1',
        projectId: 'proj-1',
        phase: 'PRE_PROJECT',
        stepCode: 'DT_B2',
        title: 'Rà soát dự toán Yên Bài',
        assigneeId: 'u-nam',
        status: 'completed',
        dueDate: '2026-12-12'
      },
      {
        id: 'pt-linked-exec',
        bidPackageId: 'bid-1',
        projectId: 'proj-1',
        phase: 'EXECUTION',
        stepCode: 'B1',
        title: 'Đặt mua lô TV',
        assigneeId: 'u-lan',
        status: 'in_progress',
        dueDate: '2026-12-22'
      }
    ]
  };

  const overview = buildProjectOverviewReport(state, 'proj-1', { now: NOW });
  assert.equal(overview.twoPhaseProgress.preProject.hasLinkedBid, true);
  // Nhân sự u-nam làm GĐ1 (step1..3 + pt-linked-pre) & u-lan làm GĐ2 (pt-linked-exec) đều có trong workloadPie và personnelProgress
  assert.equal(overview.workloadPie.some((s) => s.userId === 'u-nam'), true);
  assert.equal(overview.workloadPie.some((s) => s.userId === 'u-lan'), true);

  const namProg = overview.personnelProgress.find((p) => p.userId === 'u-nam');
  assert.ok(namProg);
  assert.equal(namProg.tasks.some((t) => t.id === 'pre-ptask-pt-linked-pre' && t.phase === 'PRE_PROJECT'), true);
  const lanProg = overview.personnelProgress.find((p) => p.userId === 'u-lan');
  assert.ok(lanProg);
  assert.equal(lanProg.tasks.some((t) => t.id === 'exec-ptask-pt-linked-exec' && t.phase === 'EXECUTION'), true);
  // Không tính đúp pt-linked-pre vào EXECUTION
  assert.equal(lanProg.tasks.some((t) => t.id === 'exec-ptask-pt-linked-pre'), false);

  const portfolio = buildPortfolioReport(state, { period: 'all', status: 'all', now: NOW });
  const totalTasksTracked = portfolio.personnelProgress.reduce((sum, p) => sum + p.totalTasks, 0);
  assert.ok(
    portfolio.personnelProgress.some(
      (p) => p.userId === 'u-lan' && p.tasks.some((t) => t.id === 'pre-ptask-pt-bid-only' && t.phase === 'PRE_PROJECT')
    )
  );
  assert.ok(totalTasksTracked >= 3);
});

test('SPEC-016 F1: buildInitialBidTasks hỗ trợ initialTasks tùy chỉnh ngay lúc tạo Gói thầu, kiểm tra biên & auto template', () => {
  // 1. Mặc định không truyền initialTasks -> sinh 13 đầu việc 2 giai đoạn
  const defaultList = buildInitialBidTasks('bid-201', { createdBy: 'u-leader', users: USERS, now: NOW });
  assert.equal(defaultList.length, 13);

  // 2. Truyền initialTasks tùy chỉnh (chỉ 2 việc: 1 GĐ1 gán sẵn nhân sự, 1 GĐ2 mở)
  const customList = buildInitialBidTasks('bid-202', {
    createdBy: 'u-leader',
    users: USERS,
    now: NOW,
    initialTasks: [
      { stepCode: 'DT_B1', title: 'Liên hệ lấy báo giá thiết bị', assigneeId: 'u-nam', dueDate: '2026-12-22' },
      { stepCode: 'B1', title: 'Chốt hợp đồng khung NCC', assigneeId: null }
    ]
  });
  assert.equal(customList.length, 2);
  assert.equal(customList[0].bidPackageId, 'bid-202');
  assert.equal(customList[0].projectId, null);
  assert.equal(customList[0].phase, 'PRE_PROJECT');
  assert.equal(customList[0].assigneeId, 'u-nam');
  assert.equal(customList[1].phase, 'EXECUTION');
  assert.equal(customList[1].assigneeId, null);

  // 3. Truyền initialTasks = [] hoặc autoApplyTaskTemplate = false -> trả về []
  assert.deepEqual(
    buildInitialBidTasks('bid-203', { initialTasks: [], users: USERS, now: NOW }),
    []
  );
  assert.deepEqual(
    buildInitialBidTasks('bid-204', { autoApplyTaskTemplate: false, users: USERS, now: NOW }),
    []
  );

  // 4. Ràng buộc edge cases: initialTasks sai kiểu hoặc thiếu title -> throw INVALID_INPUT
  assert.throws(
    () => buildInitialBidTasks('bid-205', { initialTasks: 'khong-phai-mang', users: USERS, now: NOW }),
    (err) => err.code === ERROR_CODES.INVALID_INPUT
  );
  assert.throws(
    () => buildInitialBidTasks('bid-206', { initialTasks: [{ stepCode: 'DT_B1', title: '   ' }], users: USERS, now: NOW }),
    (err) => err.code === ERROR_CODES.INVALID_INPUT
  );
});

test('SPEC-017 F1: resolveTaskExecutionTarget điều hướng đúng Bước Đấu thầu / Triển khai và chặn khi Gói chưa chuyển Dự án', () => {
  const bids = [
    { id: 'b-open', code: 'DT-01', linkedProjectId: null },
    { id: 'b-won', code: 'DT-02', linkedProjectId: 'p-won' }
  ];
  const projects = [
    { id: 'p-won', code: 'DA-02', sourceBidPackageId: 'b-won' },
    { id: 'p-direct', code: 'DA-03', sourceBidPackageId: null }
  ];

  // 1. Công việc GĐ1 DT_B2 -> mở đúng Gói thầu bước 2
  const dtTarget = resolveTaskExecutionTarget(
    { id: 't1', bidPackageId: 'b-open', stepCode: 'DT_B2', phase: 'PRE_PROJECT' },
    bids,
    projects
  );
  assert.equal(dtTarget.targetView, 'bidding');
  assert.equal(dtTarget.bidPackageId, 'b-open');
  assert.equal(dtTarget.stepNumber, 2);
  assert.equal(dtTarget.canJumpToStep, true);

  // 2. Công việc GĐ1 gắn ở project đã chuyển giao (chỉ có projectId) -> suy ra sourceBidPackageId
  const dtFromProj = resolveTaskExecutionTarget(
    { id: 't1b', projectId: 'p-won', stepCode: 'DT_B3' },
    bids,
    projects
  );
  assert.equal(dtFromProj.targetView, 'bidding');
  assert.equal(dtFromProj.bidPackageId, 'b-won');
  assert.equal(dtFromProj.stepNumber, 3);
  assert.equal(dtFromProj.canJumpToStep, true);

  // 3. Công việc GĐ2 B4 gắn qua bid b-won (đã có linkedProjectId) -> suy ra projectId p-won, bước 4
  const execTarget = resolveTaskExecutionTarget(
    { id: 't2', bidPackageId: 'b-won', stepCode: 'B4', phase: 'EXECUTION' },
    bids,
    projects
  );
  assert.equal(execTarget.targetView, 'fulfillment');
  assert.equal(execTarget.projectId, 'p-won');
  assert.equal(execTarget.stepNumber, 4);
  assert.equal(execTarget.canJumpToStep, true);

  // 4. Công việc GĐ2 B1 trên gói chưa ký HĐ chuyển sang Dự án -> báo lý do & fallback Bước 4 Đấu thầu
  const blockedExec = resolveTaskExecutionTarget(
    { id: 't3', bidPackageId: 'b-open', stepCode: 'B1', phase: 'EXECUTION' },
    bids,
    projects
  );
  assert.equal(blockedExec.canJumpToStep, false);
  assert.equal(blockedExec.fallbackToBidStep4, true);
  assert.equal(blockedExec.bidPackageId, 'b-open');
  assert.ok(blockedExec.blockedReason.length > 0);

  // 5. Công việc CHUNG hoặc input null
  const generalTarget = resolveTaskExecutionTarget({ id: 't4', projectId: 'p-direct', stepCode: 'CHUNG' }, bids, projects);
  assert.equal(generalTarget.targetView, 'detail');
  assert.equal(resolveTaskExecutionTarget(null, bids, projects).canJumpToStep, false);
});

test('SPEC-017 F1: buildTasksFromTemplateItems kiểm tra biên, lọc trùng tiêu đề & tạo việc từ khung mẫu', () => {
  assert.throws(
    () => buildTasksFromTemplateItems([], { bidPackageId: 'b-1', users: USERS, now: NOW }),
    (err) => err.code === ERROR_CODES.INVALID_INPUT
  );
  assert.throws(
    () => buildTasksFromTemplateItems('khong-phai-mang', { bidPackageId: 'b-1', users: USERS, now: NOW }),
    (err) => err.code === ERROR_CODES.INVALID_INPUT
  );

  const existing = [
    { id: 'ex-1', title: 'Thu thập bảng kê hàng hóa & gửi báo giá Chủ đầu tư', stepCode: 'DT_B1', sortOrder: 1 }
  ];
  const created = buildTasksFromTemplateItems(
    [
      { stepCode: 'DT_B1', title: 'Thu thập bảng kê hàng hóa & gửi báo giá Chủ đầu tư', assigneeId: 'u-nam' },
      { stepCode: 'DT_B2', title: 'Lập bảng dự toán chi tiết & kiểm soát giá vốn', assigneeId: 'u-lan', dueDate: '2026-12-25' }
    ],
    {
      bidPackageId: 'b-1',
      projectId: 'p-1',
      existingTasks: existing,
      skipExistingTitles: true,
      users: USERS,
      createdBy: 'u-leader',
      now: NOW
    }
  );

  assert.equal(created.length, 1);
  assert.equal(created[0].stepCode, 'DT_B2');
  assert.equal(created[0].phase, 'PRE_PROJECT');
  assert.equal(created[0].assigneeId, 'u-lan');
  assert.equal(created[0].dueDate, '2026-12-25');
  assert.equal(created[0].bidPackageId, 'b-1');
  assert.equal(created[0].projectId, 'p-1');
});
