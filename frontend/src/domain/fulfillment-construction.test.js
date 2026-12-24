import { describe, it, expect } from 'vitest';
import {
  CONSTRUCTION_STATUSES,
  buildConstructionDemandSummary,
  summarizeStep2DeliveryQuantities,
  summarizeStep4AcceptanceGoods,
  validateConstructionItemAssignments,
  applyPartialFailureToItems
} from './fulfillment-construction.js';

describe('SPEC-023: Step 4 per-product construction splitting & progress tracking', () => {
  const allocations = [
    { id: 'alloc-ac', productId: 'p-ac', requiresInstallation: true, locationNodeId: 'loc-a' },
    { id: 'alloc-tv', productId: 'p-tv', requiresInstallation: true, locationNodeId: 'loc-a' },
    { id: 'alloc-blanket', productId: 'p-blanket', requiresInstallation: false, locationNodeId: 'loc-a' }
  ];
  const products = [
    { id: 'p-ac', name: 'Điều hòa 12000BTU', code: 'AC-12K', unit: 'Bộ', requiresInstallation: true },
    { id: 'p-tv', name: 'Tivi 65 inch', code: 'TV-65', unit: 'Chiếc', requiresInstallation: true },
    { id: 'p-blanket', name: 'Chăn màn bán trú', code: 'CM-01', unit: 'Bộ', requiresInstallation: false }
  ];
  const partners = [
    { id: 'inst-1', name: 'Đội Lạnh A', type: 'INSTALLER' },
    { id: 'inst-2', name: 'Đội Lạnh B', type: 'INSTALLER' }
  ];

  it('aggregates only installable items from deliveries/procurements and avoids double counting', () => {
    const procurements = [
      {
        id: 'proc-1',
        code: 'NM-01',
        requiresInstallation: true,
        destinationLocationNodeId: 'loc-a',
        items: [
          { allocationId: 'alloc-ac', productId: 'p-ac', productName: 'Điều hòa 12000BTU', qty: 50 },
          { allocationId: 'alloc-blanket', productId: 'p-blanket', productName: 'Chăn màn bán trú', qty: 30 }
        ]
      }
    ];
    const deliveries = [
      {
        id: 'del-1',
        code: 'GN-01',
        procurementBatchId: 'proc-1',
        requiresInstallation: true,
        status: 'delivered',
        locationNodeId: 'loc-a',
        items: [
          { allocationId: 'alloc-ac', productId: 'p-ac', productName: 'Điều hòa 12000BTU', totalDeliveredQty: 50 },
          { allocationId: 'alloc-blanket', productId: 'p-blanket', productName: 'Chăn màn bán trú', totalDeliveredQty: 30 }
        ]
      }
    ];
    const constructions = [
      {
        id: 'tc-1',
        code: 'TC-01',
        installerId: 'inst-1',
        constructionStatus: CONSTRUCTION_STATUSES.DANG_NHAN_LAM,
        items: [{ allocationId: 'alloc-ac', productId: 'p-ac', productName: 'Điều hòa 12000BTU', qty: 20, completedQty: 12 }]
      },
      {
        id: 'tc-2',
        code: 'TC-02',
        installerId: 'inst-2',
        constructionStatus: CONSTRUCTION_STATUSES.DA_XONG,
        items: [{ allocationId: 'alloc-ac', productId: 'p-ac', productName: 'Điều hòa 12000BTU', qty: 15, completedQty: 15 }]
      }
    ];

    const summary = buildConstructionDemandSummary({
      deliveries,
      procurements,
      constructions,
      allocations,
      products,
      partners
    });

    expect(summary.rows).toHaveLength(1);
    const ac = summary.rows[0];
    expect(ac.productId).toBe('p-ac');
    expect(ac.requiredQty).toBe(50);
    expect(ac.assignedQty).toBe(35);
    expect(ac.unassignedQty).toBe(15);
    expect(ac.completedQty).toBe(27);
    expect(ac.remainingQty).toBe(23);
    expect(ac.progressPct).toBe(54);
    expect(ac.assignments).toHaveLength(2);
    expect(ac.assignments[0].installerName).toBe('Đội Lạnh A');
  });

  it('returns unfinished quantity back to unassignedQty when a team marks khong_lam_duoc', () => {
    const deliveries = [
      {
        id: 'del-1',
        code: 'GN-01',
        locationNodeId: 'loc-a',
        requiresInstallation: true,
        status: 'delivered',
        items: [{ allocationId: 'alloc-ac', productId: 'p-ac', productName: 'Điều hòa 12000BTU', totalDeliveredQty: 20 }]
      }
    ];
    const constructions = [
      {
        id: 'tc-1',
        code: 'TC-01',
        installerId: 'inst-1',
        constructionStatus: CONSTRUCTION_STATUSES.KHONG_LAM_DUOC,
        issueReason: 'Thiếu nhân công',
        items: [{ allocationId: 'alloc-ac', productId: 'p-ac', productName: 'Điều hòa 12000BTU', qty: 20, completedQty: 8 }]
      }
    ];

    const summary = buildConstructionDemandSummary({
      deliveries,
      procurements: [],
      constructions,
      allocations,
      products,
      partners
    });

    const ac = summary.rows[0];
    expect(ac.requiredQty).toBe(20);
    expect(ac.completedQty).toBe(8);
    expect(ac.assignedQty).toBe(8);
    expect(ac.unassignedQty).toBe(12);
    expect(ac.remainingQty).toBe(12);
  });

  it('only counts delivered quantities actually handed over at site and computes Step 2 4-card stats', () => {
    const procurements = [
      { id: 'proc-1', code: 'NM-01', requiresInstallation: true, items: [{ productId: 'p-ac', qty: 100 }] },
      { id: 'proc-2', code: 'NM-02', requiresInstallation: true, items: [{ productId: 'p-tv', qty: 20 }] }
    ];
    const deliveries = [
      // TH1: 100 ordered, 70 at site, 30 still in temp warehouse
      {
        id: 'del-th1',
        code: 'GN-01',
        procurementBatchId: 'proc-1',
        deliveryDestinationType: 'DIRECT_TO_SITE',
        locationNodeId: 'loc-a',
        requiresInstallation: true,
        status: 'delivered',
        items: [{ allocationId: 'alloc-ac', productId: 'p-ac', productName: 'Điều hòa', totalDeliveredQty: 100, siteReceivedQty: 70, offsiteStoredQty: 30, tempTransferStatus: 'IN_TEMP_WAREHOUSE' }]
      },
      // TH2: received at company warehouse, forward NOT delivered yet -> 0 at site
      {
        id: 'del-th2-wait',
        code: 'GN-02',
        procurementBatchId: 'proc-2',
        deliveryDestinationType: 'COMPANY_WAREHOUSE',
        requiresInstallation: true,
        status: 'delivered',
        forwardStatus: 'pending',
        items: [{ allocationId: 'alloc-tv', productId: 'p-tv', productName: 'Tivi 65 inch', totalDeliveredQty: 15 }]
      }
    ];

    const statsBefore = summarizeStep2DeliveryQuantities(procurements, deliveries);
    expect(statsBefore.totalPurchasedQty).toBe(120);
    expect(statsBefore.totalReceivedQty).toBe(115);
    expect(statsBefore.totalAtSiteQty).toBe(70);
    expect(statsBefore.totalNotAtSiteQty).toBe(50);

    const summaryBefore = buildConstructionDemandSummary({ deliveries, procurements, constructions: [], allocations, products, partners });
    expect(summaryBefore.totals.totalRequiredQty).toBe(70);

    // After TH2 forward transfer is marked Đã bàn giao
    const deliveriesAfter = deliveries.map((d) => (d.id === 'del-th2-wait' ? { ...d, forwardStatus: 'delivered', forwardLocationNodeId: 'loc-a' } : d));
    const statsAfter = summarizeStep2DeliveryQuantities(procurements, deliveriesAfter);
    expect(statsAfter.totalAtSiteQty).toBe(85);
    expect(statsAfter.totalNotAtSiteQty).toBe(35);

    const summaryAfter = buildConstructionDemandSummary({ deliveries: deliveriesAfter, procurements, constructions: [], allocations, products, partners });
    expect(summaryAfter.totals.totalRequiredQty).toBe(85);
  });

  it('validates assignment quantities and rejects over-assignment or invalid completedQty', () => {
    const demandMap = new Map([
      ['p-ac', { key: 'p-ac', productName: 'Điều hòa 12000BTU', requiredQty: 20, assignedQty: 12, unassignedQty: 8 }]
    ]);

    expect(() =>
      validateConstructionItemAssignments(
        [{ allocationId: 'alloc-ac', productId: 'p-ac', productName: 'Điều hòa 12000BTU', qty: 10, completedQty: 0 }],
        demandMap
      )
    ).toThrow(/vượt quá SL chưa giao/);

    expect(() =>
      validateConstructionItemAssignments(
        [{ allocationId: 'alloc-ac', productId: 'p-ac', productName: 'Điều hòa 12000BTU', qty: 5, completedQty: 6 }],
        demandMap
      )
    ).toThrow(/SL đã lắp xong/);

    const valid = validateConstructionItemAssignments(
      [{ allocationId: 'alloc-ac', productId: 'p-ac', productName: 'Điều hòa 12000BTU', qty: 8, completedQty: 3 }],
      demandMap
    );
    expect(valid[0]).toMatchObject({ qty: 8, completedQty: 3 });
  });

  it('applies partial failure completedQty safely bounded within [0, qty]', () => {
    const updated = applyPartialFailureToItems(
      [
        { allocationId: 'alloc-ac', productId: 'p-ac', qty: 20, completedQty: 5 },
        { allocationId: 'alloc-tv', productId: 'p-tv', qty: 4, completedQty: 0 }
      ],
      { 'alloc-ac': 8, 'alloc-tv': 10 }
    );
    expect(updated[0].completedQty).toBe(8);
    expect(updated[1].completedQty).toBe(4);
  });

  it('keeps identical products separated by order group instead of merging across orders', () => {
    const deliveries = [
      {
        id: 'del-1',
        code: 'GN-01',
        batchName: 'Đơn hàng 1',
        locationNodeId: 'loc-a',
        requiresInstallation: true,
        status: 'delivered',
        items: [{ allocationId: 'alloc-tv', productId: 'p-tv', productName: 'Tivi 65 inch', totalDeliveredQty: 2 }]
      },
      {
        id: 'del-2',
        code: 'GN-02',
        batchName: 'Đơn hàng 2',
        locationNodeId: 'loc-a',
        requiresInstallation: true,
        status: 'delivered',
        items: [{ allocationId: 'alloc-tv', productId: 'p-tv', productName: 'Tivi 65 inch', totalDeliveredQty: 3 }]
      }
    ];
    const constructions = [
      {
        id: 'tc-1',
        code: 'TC-01',
        deliveryBatchId: 'del-1',
        installerId: 'inst-1',
        constructionStatus: CONSTRUCTION_STATUSES.DANG_NHAN_LAM,
        items: [{ allocationId: 'alloc-tv', productId: 'p-tv', productName: 'Tivi 65 inch', qty: 2, completedQty: 1 }]
      }
    ];

    const summary = buildConstructionDemandSummary({
      deliveries,
      procurements: [],
      constructions,
      allocations,
      products,
      partners
    });

    expect(summary.groups).toHaveLength(2);
    expect(summary.groups[0].orderCode).toBe('GN-01');
    expect(summary.groups[0].items[0].requiredQty).toBe(2);
    expect(summary.groups[0].items[0].completedQty).toBe(1);
    expect(summary.groups[0].items[0].unassignedQty).toBe(0);
    expect(summary.groups[1].orderCode).toBe('GN-02');
    expect(summary.groups[1].items[0].requiredQty).toBe(3);
    expect(summary.groups[1].items[0].assignedQty).toBe(0);
    expect(summary.groups[1].items[0].unassignedQty).toBe(3);
  });

  it('summarizes Step 4 Acceptance handed-over goods as installed (installable) + delivered at site (non-installable)', () => {
    const procurements = [
      {
        id: 'proc-1',
        code: 'NM-01',
        requiresInstallation: true,
        items: [
          { allocationId: 'alloc-ac', productId: 'p-ac', productName: 'Điều hòa 12000BTU', qty: 50, requiresInstallation: true },
          { allocationId: 'alloc-blanket', productId: 'p-blanket', productName: 'Chăn màn bán trú', qty: 30, requiresInstallation: false }
        ]
      }
    ];
    const deliveries = [
      {
        id: 'del-1',
        code: 'GN-01',
        procurementBatchId: 'proc-1',
        deliveryDestinationType: 'DIRECT_TO_SITE',
        locationNodeId: 'loc-a',
        status: 'delivered',
        items: [
          { allocationId: 'alloc-ac', productId: 'p-ac', productName: 'Điều hòa 12000BTU', totalDeliveredQty: 50 },
          { allocationId: 'alloc-blanket', productId: 'p-blanket', productName: 'Chăn màn bán trú', totalDeliveredQty: 25, siteReceivedQty: 25 }
        ]
      }
    ];
    const constructions = [
      {
        id: 'tc-1',
        code: 'TC-01',
        constructionStatus: CONSTRUCTION_STATUSES.DANG_NHAN_LAM,
        items: [{ allocationId: 'alloc-ac', productId: 'p-ac', productName: 'Điều hòa 12000BTU', qty: 50, completedQty: 40 }]
      }
    ];

    const res = summarizeStep4AcceptanceGoods({ procurements, deliveries, constructions, allocations, products });
    expect(res.items).toHaveLength(2);
    expect(res.totals.totalOrderedQty).toBe(80);
    expect(res.totals.totalInstalledQty).toBe(40);
    expect(res.totals.totalNonInstallHandedOverQty).toBe(25);
    expect(res.totals.totalHandedOverQty).toBe(65);
  });
});
