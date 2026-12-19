import test from 'node:test';
import assert from 'node:assert/strict';
import { ERROR_CODES } from '../src/domain/errors.js';
import {
  buildPortfolioReport,
  buildProjectOverviewReport
} from '../src/domain/project-analytics.js';

const NOW = '2026-12-16T10:00:00+07:00';

function buildFixtureState() {
  return {
    users: [
      { id: 'u1', fullName: 'Nguyễn Văn Minh', active: true },
      { id: 'u2', fullName: 'Trần Thị Hương', active: true },
      { id: 'u3', fullName: 'Phạm Quốc Tuấn', active: true },
      { id: 'u4', fullName: 'Lê Hoàng Nam', active: true }
    ],
    projects: [
      {
        id: 'proj-1',
        code: 'YB04',
        name: 'Dự án Yên Bài 04',
        leaderId: 'u1',
        startDate: '2026-12-01',
        dueDate: '2026-12-30',
        totalBudget: 1000000000,
        externalCostBudget: 20000000,
        sourceBidPackageId: 'bid-1',
        status: 'active'
      },
      {
        id: 'proj-2',
        code: 'BV26',
        name: 'Dự án Ba Vì 2026',
        leaderId: 'u2',
        startDate: '2026-11-01',
        dueDate: '2026-12-25',
        totalBudget: 500000000,
        externalCostBudget: 50000000,
        sourceBidPackageId: null,
        status: 'active'
      }
    ],
    bidPackages: [
      {
        id: 'bid-1',
        code: 'BID-001',
        displayName: 'Gói thầu Yên Bài 04 – 11/2026',
        ownerId: 'u1',
        overallStatus: 'won_contract_signed',
        linkedProjectId: 'proj-1',
        createdAt: '2026-11-01T08:00:00+07:00',
        step1: { status: 'approved', assigneeId: 'u1' },
        step2: { status: 'completed', assigneeId: 'u2' },
        step3: {
          status: 'approved',
          documents: [
            { id: 'd1', name: 'Hồ sơ pháp lý', assigneeId: 'u1', reviewStatus: 'approved', files: [{ id: 'f1' }], targetDueAt: '2026-11-15T17:00:00+07:00' },
            { id: 'd2', name: 'Hồ sơ kỹ thuật', assigneeId: 'u3', reviewStatus: 'approved', files: [{ id: 'f2' }], targetDueAt: '2026-11-16T17:00:00+07:00' }
          ]
        },
        step4: { status: 'signed', signerId: 'u1', files: [{ id: 'f-hd' }] }
      },
      {
        id: 'bid-2',
        code: 'BID-002',
        displayName: 'Gói thầu Phúc Lộc – 12/2026',
        ownerId: 'u1',
        overallStatus: 'step3_bidding',
        linkedProjectId: null,
        createdAt: '2026-12-02T08:00:00+07:00',
        step1: { status: 'approved', assigneeId: 'u1' },
        step2: { status: 'completed', assigneeId: 'u2' },
        step3: {
          status: 'in_progress',
          documents: [
            { id: 'd3', name: 'Bảo lãnh ngân hàng', assigneeId: 'u2', reviewStatus: 'pending', files: [], targetDueAt: '2026-12-10T17:00:00+07:00' }
          ]
        },
        step4: { status: 'not_started', signerId: null, files: [] }
      }
    ],
    allocations: [
      { id: 'al-cm', projectId: 'proj-1', productId: 'p1', totalQty: 100, receivedQty: 100, installedQty: 0, requiresInstallation: false, fulfillmentStatus: 'completed' },
      { id: 'al-tv', projectId: 'proj-1', productId: 'p2', totalQty: 20, receivedQty: 20, installedQty: 10, requiresInstallation: true, fulfillmentStatus: 'installing' },
      { id: 'al-ac', projectId: 'proj-1', productId: 'p3', totalQty: 10, receivedQty: 10, installedQty: 0, requiresInstallation: true, fulfillmentStatus: 'installation_failed' }
    ],
    procurements: [
      {
        id: 'proc-1',
        projectId: 'proj-1',
        code: 'NM-01',
        assigneeId: 'u2',
        orderedAt: '2026-12-01',
        supplierPromisedAt: '2026-12-10',
        receivedAt: '2026-12-09',
        items: [{ allocationId: 'al-cm', qty: 100 }, { allocationId: 'al-tv', qty: 20 }],
        status: 'received'
      },
      {
        id: 'proc-2',
        projectId: 'proj-1',
        code: 'NM-02',
        assigneeId: 'u1',
        orderedAt: '2026-12-05',
        supplierPromisedAt: '2026-12-14',
        receivedAt: null,
        items: [{ allocationId: 'al-ac', qty: 10 }],
        status: 'in_transit'
      }
    ],
    deliveries: [
      {
        id: 'del-1',
        projectId: 'proj-1',
        code: 'GN-01',
        assigneeId: 'u1',
        plannedDeliveryAt: '2026-12-12',
        deliveredAt: '2026-12-12',
        shippingCost: 4000000,
        extraCosts: [
          { id: 'ec-1', name: 'Phí gửi kho tạm Ba Vì', amount: 1500000, note: '50% chăn màn gửi kho' }
        ],
        totalDeliveryCost: 5500000,
        handoverReceiptFiles: [{ id: 'bb-1' }],
        items: [
          { allocationId: 'al-cm', totalDeliveredQty: 100, siteReceivedQty: 50, offsiteStoredQty: 50, offsiteWarehouseNote: 'Kho Ba Vì' },
          { allocationId: 'al-tv', totalDeliveredQty: 20, siteReceivedQty: 20, offsiteStoredQty: 0 }
        ],
        status: 'delivered'
      }
    ],
    constructions: [
      {
        id: 'con-1',
        projectId: 'proj-1',
        code: 'TC-01',
        assigneeId: 'u3',
        usesExternalWorkers: true,
        externalWorkers: [{ fullName: 'Thợ A', phone: '0901234567' }],
        paymentCommitmentFiles: [{ id: 'ck-1' }],
        promisedHandoverAt: '2026-12-15',
        completedAt: '2026-12-15',
        handoverConfirmed: true,
        constructionStatus: 'da_xong',
        laborCost: 12000000,
        allowanceExtraCosts: [{ id: 'alw-1', name: 'Phụ cấp đi lại vùng xa', amount: 2500000, note: '' }],
        totalConstructionCost: 14500000,
        items: [{ allocationId: 'al-tv', qty: 10 }]
      },
      {
        id: 'con-2',
        projectId: 'proj-1',
        code: 'TC-02',
        assigneeId: 'u3',
        usesExternalWorkers: true,
        externalWorkers: [{ fullName: 'Thợ B', phone: '0909888777' }],
        paymentCommitmentFiles: [],
        promisedHandoverAt: '2026-12-15',
        completedAt: null,
        handoverConfirmed: false,
        constructionStatus: 'khong_lam_duoc',
        issueReason: 'Chưa cấp điện 3 pha tại điểm trường',
        laborCost: 5000000,
        allowanceExtraCosts: [{ id: 'alw-2', name: 'Vật tư phụ phát sinh', amount: 1000000, note: '' }],
        totalConstructionCost: 6000000,
        items: [{ allocationId: 'al-ac', qty: 10 }]
      }
    ],
    acceptances: [
      {
        id: 'acc-proj-1',
        projectId: 'proj-1',
        assigneeId: 'u2',
        acceptanceStatus: 'in_progress',
        documents: [
          { id: 'ad1', docType: 'HOP_DONG', name: 'Hợp đồng', isRequired: true, approvalStatus: 'da_duoc_duyet', files: [{ id: 'f1' }] },
          { id: 'ad2', docType: 'BIEN_BAN_BAN_GIAO', name: 'Biên bản bàn giao', isRequired: true, approvalStatus: 'chua_nop', files: [] }
        ]
      }
    ]
  };
}

test('T6: buildProjectOverviewReport tổng hợp chuẩn biểu đồ 2 giai đoạn (Đấu thầu + Triển khai), drill-down, chi phí ngoài, phễu & cảnh báo', () => {
  const report = buildProjectOverviewReport(buildFixtureState(), 'proj-1', { now: NOW });

  // 1. Workload Pie: bao gồm nhân sự từ cả Giai đoạn 1 (Đấu thầu: u1) và Giai đoạn 2 (Triển khai: u3) theo SPEC-015
  assert.equal(report.workloadPie.some((s) => s.userId === 'u1'), true);
  assert.equal(report.workloadPie.some((s) => s.userId === 'u3'), true);
  assert.equal(report.workloadPie.some((s) => s.userId === 'u4'), false);
  const totalShare = report.workloadPie.reduce((sum, s) => sum + s.sharePercent, 0);
  assert.ok(totalShare >= 99.5 && totalShare <= 100.5);

  // 2. Personnel Progress + Drill-down tasks: bao gồm cả PRE_PROJECT (d2) lẫn EXECUTION (con-1, con-2)
  const u3Prog = report.personnelProgress.find((p) => p.userId === 'u3');
  assert.ok(u3Prog);
  assert.equal(u3Prog.totalTasks, 3); // 1 B3 bid doc (d2) + 2 B4 constructions
  assert.equal(u3Prog.completedTasks, 2); // d2 approved + con-1 completed
  assert.equal(u3Prog.overdueCount, 1); // con-2 promised 12-15 < 12-16
  assert.equal(u3Prog.tasks.length, 3);
  assert.equal(u3Prog.tasks.some((t) => t.phase === 'PRE_PROJECT'), true);
  assert.equal(u3Prog.tasks.some((t) => t.phase === 'EXECUTION'), true);
  const u1Prog = report.personnelProgress.find((p) => p.userId === 'u1');
  assert.ok(u1Prog);
  assert.equal(u1Prog.tasks.some((t) => t.phase === 'PRE_PROJECT'), true);
  assert.equal(u1Prog.tasks.some((t) => t.phase === 'EXECUTION'), true);

  // 3. Two-Phase Progress tách riêng Pre-Project (SPEC-002) vs Execution (SPEC-003)
  assert.equal(report.twoPhaseProgress.preProject.hasLinkedBid, true);
  assert.equal(report.twoPhaseProgress.preProject.byStep.length, 4);
  assert.equal(report.twoPhaseProgress.preProject.completionPercent, 100);
  assert.equal(report.twoPhaseProgress.execution.byStep.length, 5);
  assert.ok(report.twoPhaseProgress.execution.pending > 0);

  // 4. External Cost Analytics: 4 nhóm + cảnh báo vượt budget (26tr > 20tr)
  assert.equal(report.externalCosts.shippingTotal, 4000000);
  assert.equal(report.externalCosts.deliveryExtraTotal, 1500000);
  assert.equal(report.externalCosts.constructionLaborTotal, 17000000);
  assert.equal(report.externalCosts.constructionAllowanceTotal, 3500000);
  assert.equal(report.externalCosts.grandTotal, 26000000);
  assert.equal(report.externalCosts.costRatioPercent, 2.6);
  assert.equal(report.externalCosts.isOverBudget, true); // 26M > 20M externalCostBudget
  assert.equal(report.externalCosts.topExtraItems[0].name, 'Phụ cấp đi lại vùng xa');

  // 5. Goods Funnel & Risk Alerts
  assert.equal(report.goodsFunnel.totalQty, 130);
  assert.equal(report.goodsFunnel.siteReceivedQty, 70);
  assert.equal(report.goodsFunnel.offsiteStoredQty, 50);
  assert.equal(report.goodsFunnel.nonInstallCompletedQty, 100);
  assert.equal(report.goodsFunnel.installFailedQty, 10);
  assert.ok(report.riskAlerts.length >= 4); // late B1, offsite B2, failed/missing-NCTM B4, unapproved B5
});

test('T6: Dự án không gắn gói thầu & dự án rỗng không sinh NaN/Infinity và không trộn Giai đoạn 1 sang Giai đoạn 2', () => {
  const emptyState = {
    users: [{ id: 'u1', fullName: 'Minh', active: true }],
    projects: [{ id: 'p0', code: 'EMPTY', name: 'Dự án mới', leaderId: 'u1', totalBudget: 0, externalCostBudget: 0, sourceBidPackageId: null, status: 'active' }],
    bidPackages: [],
    allocations: [],
    procurements: [],
    deliveries: [],
    constructions: [],
    acceptances: []
  };

  const report = buildProjectOverviewReport(emptyState, 'p0', { now: NOW });
  assert.equal(report.twoPhaseProgress.preProject.hasLinkedBid, false);
  assert.equal(report.twoPhaseProgress.preProject.total, 0);
  assert.equal(report.twoPhaseProgress.preProject.completionPercent, 0);
  assert.equal(report.twoPhaseProgress.execution.completionPercent, 0);
  assert.equal(report.externalCosts.costRatioPercent, 0);
  assert.equal(Number.isNaN(report.externalCosts.costRatioPercent), false);
  assert.deepEqual(report.workloadPie, []);

  assert.throws(
    () => buildProjectOverviewReport(emptyState, 'khong-ton-tai'),
    (err) => err.code === ERROR_CODES.ENTITY_NOT_FOUND && err.status === 404
  );
});

test('T6: buildPortfolioReport tổng hợp toàn công ty, bảng Project Health Matrix và End-to-End Business Funnel (Win Rate %)', () => {
  const portfolio = buildPortfolioReport(buildFixtureState(), { period: 'all', status: 'all', now: NOW });

  assert.equal(portfolio.projectHealthMatrix.length, 2);
  assert.equal(portfolio.businessFunnel.totalBids, 2);
  assert.equal(portfolio.businessFunnel.wonBids, 1);
  assert.equal(portfolio.businessFunnel.winRatePercent, 50);
  assert.equal(portfolio.externalCosts.grandTotal, 26000000);
  assert.equal(portfolio.externalCosts.byProject[0].projectId, 'proj-1');
  assert.equal(portfolio.twoPhaseProgress.preProject.hasLinkedBid, true);
  assert.ok(portfolio.twoPhaseProgress.preProject.pending > 0); // bid-2 chưa xong B3/B4
});

test('SPEC-005 F5: goodsFunnel chế độ BATCH đếm chuẩn số Lô hàng (Không LĐ xong ngay vs Có LĐ chờ lắp / thi công / lỗi) và cảnh báo kho tạm %', () => {
  const batchOnlyState = {
    users: [{ id: 'u1', fullName: 'Minh', active: true }],
    projects: [{ id: 'p-batch', code: 'YB05', name: 'Dự án theo Lô', leaderId: 'u1', totalBudget: 1000000000, externalCostBudget: 50000000, status: 'active' }],
    bidPackages: [],
    allocations: [],
    procurements: [
      { id: 'pb-1', projectId: 'p-batch', code: 'NM-01', batchName: 'Lô Chăn màn', originScope: 'DOMESTIC_VN', requiresInstallation: false, assigneeId: 'u1', status: 'received' },
      { id: 'pb-2', projectId: 'p-batch', code: 'NM-02', batchName: 'Lô TV 65 inch', originScope: 'IMPORTED', requiresInstallation: true, assigneeId: 'u1', status: 'received' },
      { id: 'pb-3', projectId: 'p-batch', code: 'NM-03', batchName: 'Lô Điều hòa', originScope: 'IMPORTED', requiresInstallation: true, assigneeId: 'u1', status: 'ordered' }
    ],
    deliveries: [
      { id: 'db-1', projectId: 'p-batch', code: 'GN-01', procurementBatchId: 'pb-1', batchName: 'Lô Chăn màn', requiresInstallation: false, siteReceivedPercent: 50, offsiteStoredPercent: 50, offsiteWarehouseNote: 'Kho Ba Vì', assigneeId: 'u1', shippingCost: 2000000, extraCosts: [], handoverReceiptFiles: [{ id: 'f1' }], status: 'delivered' },
      { id: 'db-2', projectId: 'p-batch', code: 'GN-02', procurementBatchId: 'pb-2', batchName: 'Lô TV 65 inch', requiresInstallation: true, siteReceivedPercent: 100, offsiteStoredPercent: 0, assigneeId: 'u1', shippingCost: 1000000, extraCosts: [], handoverReceiptFiles: [{ id: 'f2' }], status: 'delivered' }
    ],
    constructions: [
      { id: 'cb-1', projectId: 'p-batch', code: 'TC-01', deliveryBatchId: 'db-2', procurementBatchId: 'pb-2', workTitle: 'Lắp đặt Lô TV 65 inch', assigneeId: 'u1', constructionStatus: 'da_xong', handoverConfirmed: true, laborCost: 5000000, allowanceExtraCosts: [] }
    ],
    acceptances: []
  };

  const report = buildProjectOverviewReport(batchOnlyState, 'p-batch', { now: NOW });
  assert.equal(report.goodsFunnel.unitMode, 'BATCH');
  assert.equal(report.goodsFunnel.totalBatches, 3);
  assert.equal(report.goodsFunnel.purchasedBatches, 2);
  assert.equal(report.goodsFunnel.deliveredBatches, 2);
  assert.equal(report.goodsFunnel.offsiteStoredBatches, 1);
  assert.equal(report.goodsFunnel.nonInstallTotalBatches, 1);
  assert.equal(report.goodsFunnel.nonInstallDoneBatches, 1);
  assert.equal(report.goodsFunnel.installTotalBatches, 2);
  assert.equal(report.goodsFunnel.installDoneBatches, 1);
  assert.ok(report.riskAlerts.some((a) => a.id === 'risk-b2-offsite-db-1'));
});

test('SPEC-006 F4: buildProjectOverviewReport trả về exceptionItems chỉ gồm mặt hàng gửi kho tạm, chưa giao đủ hoặc lỗi lắp đặt', () => {
  const base = buildFixtureState();
  base.products = [
    { id: 'p1', sku: 'CM-01', name: 'Chăn màn học sinh', unit: 'Bộ' },
    { id: 'p2', sku: 'TV-65', name: 'Smart TV 65 inch', unit: 'Chiếc' },
    { id: 'p3', sku: 'AC-18', name: 'Điều hòa 18000BTU', unit: 'Bộ' }
  ];
  // Thêm 1 mặt hàng đã giao đủ và không có bất thường -> phải bị lọc ra khỏi exceptionItems
  base.allocations.push({
    id: 'al-ok',
    projectId: 'proj-1',
    productId: 'p2',
    totalQty: 5,
    receivedQty: 5,
    installedQty: 5,
    requiresInstallation: true,
    fulfillmentStatus: 'completed'
  });

  const report = buildProjectOverviewReport(base, 'proj-1', { now: NOW });
  assert.ok(Array.isArray(report.exceptionItems));
  // al-ac (installation_failed) + al-cm (offsiteStoredQty = 50) nằm trong exceptionItems; al-ok KHÔNG nằm trong exceptionItems
  assert.equal(report.exceptionItems.some((item) => item.allocationId === 'al-ac' && item.issueType === 'INSTALL_FAILED'), true);
  assert.equal(report.exceptionItems.some((item) => item.allocationId === 'al-cm' && item.issueType === 'OFFSITE_WAREHOUSE' && item.offsiteStoredQty === 50), true);
  assert.equal(report.exceptionItems.some((item) => item.allocationId === 'al-ok'), false);
});
