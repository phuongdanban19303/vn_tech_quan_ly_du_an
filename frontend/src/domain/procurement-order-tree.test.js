import { describe, expect, it } from 'vitest';
import { buildProcurementOrderTree } from './procurement-order-tree.js';

describe('SPEC-020 F1: buildProcurementOrderTree', () => {
  const USERS = [
    { id: 'u1', fullName: 'Minh Tâm' },
    { id: 'u2', fullName: 'Việt Phương' }
  ];
  const PARTNERS = [
    { id: 'sup1', name: 'Thiết bị Bảo Sơn' },
    { id: 'ins1', name: 'Đội Kỹ thuật Tuấn' }
  ];
  const LOCATIONS = [
    { id: 'loc1', name: 'MN Vân Hòa - PH2' },
    { id: 'loc2', name: 'TH Yên Bài' }
  ];

  it('trả về null nếu batch đầu vào không hợp lệ', () => {
    expect(buildProcurementOrderTree(null)).toBeNull();
    expect(buildProcurementOrderTree(undefined)).toBeNull();
    expect(buildProcurementOrderTree({})).toBeNull();
  });

  it('dựng đúng sơ đồ cây 4 chặng cho duy nhất 1 đơn hàng nhập mua', () => {
    const targetBatch = {
      id: 'proc-1',
      code: 'NM-YB04-01',
      batchName: 'Đơn Thiết bị Bảo Sơn',
      supplierId: 'sup1',
      assigneeId: 'u1',
      status: 'received',
      totalAmount: 150000000,
      orderedAt: '2026-12-12',
      receivedAt: '2026-12-18',
      requiresInstallation: true,
      items: [{ productId: 'p1', qty: 10 }, { productId: 'p2', qty: 5 }]
    };

    const deliveries = [
      {
        id: 'del-1',
        procurementBatchId: 'proc-1',
        code: 'GN-01',
        batchName: 'Giao về MN Vân Hòa',
        locationNodeId: 'loc1',
        assigneeId: 'u2',
        status: 'delivered',
        items: [{ allocationId: 'a1', totalDeliveredQty: 10 }]
      },
      {
        id: 'del-other',
        procurementBatchId: 'proc-other',
        code: 'GN-OTHER',
        batchName: 'Đơn khác không liên quan',
        status: 'delivered'
      }
    ];

    const constructions = [
      {
        id: 'con-1',
        deliveryBatchId: 'del-1',
        procurementBatchId: 'proc-1',
        code: 'TC-01',
        workTitle: 'Lắp đặt tại MN Vân Hòa',
        locationNodeId: 'loc1',
        installerId: 'ins1',
        assigneeId: 'u2',
        constructionStatus: 'da_xong',
        items: [{ productId: 'p1', qty: 10, completedQty: 10 }]
      },
      {
        id: 'con-direct',
        deliveryBatchId: null,
        procurementBatchId: 'proc-1',
        code: 'TC-02',
        workTitle: 'Lắp đặt bổ sung',
        locationNodeId: 'loc2',
        assigneeId: 'u2',
        constructionStatus: 'dang_nhan_lam',
        items: [{ productId: 'p2', qty: 5, completedQty: 2 }]
      },
      {
        id: 'con-other',
        deliveryBatchId: 'del-other',
        procurementBatchId: 'proc-other',
        code: 'TC-OTHER',
        workTitle: 'Phiếu của đơn khác',
        constructionStatus: 'da_xong'
      }
    ];

    const acceptance = {
      id: 'acc-1',
      acceptanceStatus: 'da_duoc_duyet',
      completedAt: '2026-12-25',
      documents: [{ id: 'f1', fileName: 'bbnt.pdf' }]
    };

    const tree = buildProcurementOrderTree(targetBatch, {
      deliveries,
      constructions,
      acceptance,
      locations: LOCATIONS,
      partners: PARTNERS,
      users: USERS
    });

    expect(tree.procurement.code).toBe('NM-YB04-01');
    expect(tree.procurement.supplierName).toBe('Thiết bị Bảo Sơn');
    expect(tree.procurement.assigneeName).toBe('Minh Tâm');
    expect(tree.procurement.itemCount).toBe(2);

    // Chỉ lấy đúng delivery của proc-1, không lấy del-other
    expect(tree.deliveries).toHaveLength(1);
    expect(tree.deliveries[0].code).toBe('GN-01');
    expect(tree.deliveries[0].locationName).toBe('MN Vân Hòa - PH2');
    expect(tree.deliveries[0].constructions).toHaveLength(1);
    expect(tree.deliveries[0].constructions[0].code).toBe('TC-01');
    expect(tree.deliveries[0].constructions[0].installerName).toBe('Đội Kỹ thuật Tuấn');

    // Phiếu thi công nối thẳng proc-1
    expect(tree.directConstructions).toHaveLength(1);
    expect(tree.directConstructions[0].code).toBe('TC-02');

    expect(tree.summary).toEqual({
      deliveryCount: 1,
      deliveredCount: 1,
      constructionCount: 2,
      constructionDoneCount: 1
    });

    expect(tree.acceptance.status).toBe('da_duoc_duyet');
    expect(tree.acceptance.documentCount).toBe(1);
    expect(tree.acceptance.readyForAcceptance).toBe(false);
  });

  it('xử lý đơn Không yêu cầu lắp đặt -> readyForAcceptance = true khi đã giao xong', () => {
    const batch = {
      id: 'proc-no-ld',
      code: 'NM-02',
      batchName: 'Lô Chăn màn',
      status: 'received',
      requiresInstallation: false,
      items: [{ productId: 'p3', qty: 20, requiresInstallation: false }]
    };
    const tree = buildProcurementOrderTree(batch, {
      deliveries: [
        { id: 'del-2', procurementBatchId: 'proc-no-ld', code: 'GN-02', status: 'delivered', items: [] }
      ],
      constructions: [],
      acceptance: { acceptanceStatus: 'chua_duoc_duyet', documents: [] }
    });

    expect(tree.procurement.requiresInstallation).toBe(false);
    expect(tree.acceptance.readyForAcceptance).toBe(true);
  });
});
