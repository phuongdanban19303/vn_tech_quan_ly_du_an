import { describe, it, expect, beforeEach } from 'vitest';
import { createDataStore } from './dataStore.js';

describe('T11: Local JSON DataStore', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('nạp dữ liệu mẫu Yên Bài 04 (86 sản phẩm, 10 bước) và lưu bền vững vào localStorage', () => {
    const store = createDataStore();
    const state = store.getState();

    expect(state.products).toHaveLength(86);
    expect(state.projects.length).toBeGreaterThanOrEqual(2);
    expect(state.steps.filter((s) => s.projectId === 'proj-yb04')).toHaveLength(10);

    store.addUser({ fullName: 'Nhân sự mới', phone: '0909123456', department: 'Kế toán' });
    const reloaded = createDataStore().getState();
    expect(reloaded.users.some((u) => u.fullName === 'Nhân sự mới')).toBe(true);
  });

  it('chặn chuyển trạng thái bước khi bước tiên quyết chưa hoàn thành và hỗ trợ reset seed', () => {
    const store = createDataStore();
    // step-yb-09 phụ thuộc step-yb-07 và step-yb-08 (đang in_progress)
    expect(() =>
      store.updateStep('proj-yb04', 'step-yb-09', { status: 'in_progress' })
    ).toThrow(/tiên quyết/i);

    store.addUser({ fullName: 'Tạm thời' });
    store.resetToSeed();
    expect(store.getState().users.some((u) => u.fullName === 'Tạm thời')).toBe(false);
  });

  it('exportJson và importJson khôi phục chính xác trạng thái dữ liệu', () => {
    const store = createDataStore();
    store.addPartner({ code: 'THO-TEST', name: 'Đội Test', type: 'INSTALLER' });
    const exported = store.exportJson();

    window.localStorage.clear();
    const freshStore = createDataStore();
    freshStore.importJson(exported);
    expect(freshStore.getState().partners.some((p) => p.code === 'THO-TEST')).toBe(true);
  });

  it('quản lý gói thầu 4 bước và chuyển giao gói đã ký sang Dự án triển khai', () => {
    const store = createDataStore();
    expect(store.getState().bidPackages.length).toBeGreaterThanOrEqual(3);

    const created = store.addBidPackage({
      code: 'BID-TEST-01',
      baseName: 'Gói thầu Test',
      createdAt: '2026-12-15T10:00:00+07:00',
      createdBy: 'user-1'
    });
    expect(created.displayName).toBe('Gói thầu Test – 12/2026');

    // Chuyển gói Sơn Tây (đã ký) sang Dự án
    const handover = store.convertBidToProject('bid-son-tay');
    expect(handover.project.code).toBe('BID-202611-003');
    expect(store.getState().projects.some((p) => p.id === handover.project.id)).toBe(true);
  });

  it('T8: hỗ trợ đầy đủ quy trình 5 bước cấp hàng-thi công và báo cáo tổng quan / toàn công ty', () => {
    const store = createDataStore();
    const state = store.getState();

    expect(state.procurements.length).toBeGreaterThanOrEqual(4);
    expect(state.deliveries.length).toBeGreaterThanOrEqual(3);
    expect(state.constructions.length).toBeGreaterThanOrEqual(3);
    expect(state.acceptances.length).toBeGreaterThanOrEqual(2);

    // Đổi phân loại Có LĐ / Không LĐ
    const toggled = store.updateAllocationClassification('alloc-yb-03', { requiresInstallation: false });
    expect(toggled.requiresInstallation).toBe(false);

    // Báo cáo 1 dự án & Báo cáo toàn công ty (chế độ BATCH theo SPEC-005)
    const overview = store.getProjectOverviewReport('proj-yb04', { now: '2026-12-16T10:00:00+07:00' });
    expect(overview.twoPhaseProgress.preProject.hasLinkedBid).toBe(true);
    expect(overview.externalCosts.grandTotal).toBeGreaterThan(0);
    expect(overview.goodsFunnel.unitMode).toBe('BATCH');
    expect(overview.goodsFunnel.totalBatches).toBe(3);
    expect(overview.goodsFunnel.offsiteStoredBatches).toBe(1);
    expect(overview.goodsFunnel.offsiteStoredQty).toBe(112);

    const portfolio = store.getPortfolioReport({ period: 'all', status: 'all', now: '2026-12-16T10:00:00+07:00' });
    expect(portfolio.projectHealthMatrix.length).toBeGreaterThanOrEqual(2);
    expect(portfolio.businessFunnel.totalBids).toBeGreaterThanOrEqual(4);
  });

  it('SPEC-017: applyBidTaskTemplate hỗ trợ danh sách chọn items + fill_missing không trùng lặp', () => {
    const store = createDataStore();
    const createdBid = store.addBidPackage({
      code: 'BID-TPL-17',
      baseName: 'Gói Mẫu S17',
      createdBy: 'user-1',
      autoApplyTaskTemplate: false,
      initialTasks: []
    });

    const firstApply = store.applyBidTaskTemplate(createdBid.id, {
      mode: 'fill_missing',
      items: [
        { stepCode: 'DT_B1', title: 'Thu thập bảng kê hàng hóa & gửi báo giá Chủ đầu tư', assigneeId: 'user-2', dueDate: '2026-12-25' }
      ]
    });
    expect(firstApply).toHaveLength(1);
    expect(firstApply[0].assigneeId).toBe('user-2');

    const secondApply = store.applyBidTaskTemplate(createdBid.id, {
      mode: 'fill_missing',
      items: [
        { stepCode: 'DT_B1', title: 'Thu thập bảng kê hàng hóa & gửi báo giá Chủ đầu tư' },
        { stepCode: 'DT_B2', title: 'Lập bảng dự toán chi tiết & kiểm soát giá vốn' }
      ]
    });
    expect(secondApply).toHaveLength(2);
  });
});
