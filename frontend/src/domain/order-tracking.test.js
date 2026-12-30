import { describe, expect, it } from 'vitest';
import {
  ORDER_TRACKING_STAGE_FILTERS,
  buildProjectOrderTrackingReport
} from './order-tracking.js';

describe('SPEC-030 F1: buildProjectOrderTrackingReport (Order Journey & Hub Inventory)', () => {
  const users = [
    { id: 'u-buyer', fullName: 'Việt Phương' },
    { id: 'u-wh', fullName: 'Ngọc Điệp' },
    { id: 'u-fwd', fullName: 'Minh Tâm' },
    { id: 'u-con', fullName: 'Duy Phương' }
  ];

  const partners = [
    { id: 'sup-1', name: 'Công ty Điện tử Sony VN', type: 'SUPPLIER' },
    { id: 'ins-1', name: 'Đội lắp đặt Tuấn Kiệt', type: 'INSTALLER' }
  ];

  const locations = [
    { id: 'loc-s1', projectId: 'p1', name: 'Trường Mầm non Vân Hòa - Phân hiệu 1' },
    { id: 'loc-s2', projectId: 'p1', name: 'Trường Tiểu học Yên Bài A' },
    { id: 'loc-wh', projectId: 'p1', name: 'Kho trung tâm dự án' }
  ];

  const products = [
    { id: 'prod-tv', sku: 'TV-65', name: 'Tivi 65 inch 4K', unit: 'Chiếc' },
    { id: 'prod-desk', sku: 'BG-01', name: 'Bộ bàn ghế học sinh', unit: 'Bộ' }
  ];

  const allocations = [
    { id: 'al-tv-s1', projectId: 'p1', productId: 'prod-tv', locationNodeId: 'loc-s1' },
    { id: 'al-tv-s2', projectId: 'p1', productId: 'prod-tv', locationNodeId: 'loc-s2' },
    { id: 'al-desk-s1', projectId: 'p1', productId: 'prod-desk', locationNodeId: 'loc-s1' }
  ];

  it('handles null, undefined or empty context safely with zeroed metrics', () => {
    const emptyFromNull = buildProjectOrderTrackingReport(null);
    expect(emptyFromNull.orders).toEqual([]);
    expect(emptyFromNull.hubGroups).toEqual([]);
    expect(emptyFromNull.summary).toEqual({
      totalOrders: 0,
      atSupplierOrders: 0,
      atHubOrders: 0,
      inTransitOrders: 0,
      atSiteOrders: 0,
      totalOrderedQty: 0,
      totalAtSupplierQty: 0,
      totalAtHubQty: 0,
      totalInTransitQty: 0,
      totalAtSiteQty: 0,
      totalHubCount: 0
    });

    const emptyFromUndefined = buildProjectOrderTrackingReport();
    expect(emptyFromUndefined.orders).toHaveLength(0);
  });

  it('maps multi-branch order across Direct Site, Warehouse Storage, Forwarding Transit, Temp Storage, Installation, and Remaining at Supplier', () => {
    const procurements = [
      {
        id: 'po-1',
        projectId: 'p1',
        code: 'NM-YB04-2026-01',
        batchName: 'Đơn nhập mua Tivi 65 inch - 13/12/2026',
        supplierId: 'sup-1',
        assigneeId: 'u-buyer',
        orderedAt: '2026-12-13',
        expectedReadyAt: '2026-12-20',
        deliveryDestinationType: 'OTHER_HUB',
        hubLocationNote: 'Kho tập kết Liên danh VN Tech - Hải Sơn',
        requiresInstallation: true,
        items: [
          { productId: 'prod-tv', sku: 'TV-65', productName: 'Tivi 65 inch 4K', unit: 'Chiếc', qty: 40, unitPrice: 12000000 }
        ]
      }
    ];

    const deliveries = [
      // Wave 1: TH1 direct to site (15 total: 12 received at site, 3 stored at temp warehouse)
      {
        id: 'del-1',
        projectId: 'p1',
        code: 'GN-YB04-2026-01',
        procurementBatchId: 'po-1',
        batchName: 'Đợt 1 - Giao thẳng Vân Hòa',
        deliveryDestinationType: 'DIRECT_TO_SITE',
        locationNodeId: 'loc-s1',
        assigneeId: 'u-wh',
        deliveredAt: '2026-12-18',
        receiverContactName: 'Cô Hồng',
        receiverContactPhone: '0988111222',
        requiresInstallation: true,
        offsiteWarehouseNote: 'Kho tạm Nhà văn hóa thôn',
        status: 'delivered',
        items: [
          {
            allocationId: 'al-tv-s1',
            totalDeliveredQty: 15,
            siteReceivedQty: 12,
            offsiteStoredQty: 3,
            offsiteWarehouseNote: 'Kho tạm Nhà văn hóa thôn',
            tempTransferStatus: 'at_temp_warehouse'
          }
        ]
      },
      // Wave 2: TH2 received into Company Warehouse (10 SP) and sitting at warehouse (forwardStatus = pending, no carrier yet)
      {
        id: 'del-2',
        projectId: 'p1',
        code: 'GN-YB04-2026-02',
        procurementBatchId: 'po-1',
        batchName: 'Phiếu nhận Đợt 2',
        deliveryDestinationType: 'COMPANY_WAREHOUSE',
        hubLocationNote: 'Kho chính Công ty Hòa Lạc',
        locationNodeId: 'loc-wh',
        assigneeId: 'u-wh',
        deliveredAt: '2026-12-19',
        forwardStatus: 'pending',
        requiresInstallation: true,
        status: 'delivered',
        items: [
          { allocationId: 'al-tv-s2', totalDeliveredQty: 10, siteReceivedQty: 10, offsiteStoredQty: 0 }
        ]
      },
      // Wave 3: TH3 received into Hub (8 SP) and currently forwarding in transit to school
      {
        id: 'del-3',
        projectId: 'p1',
        code: 'GN-YB04-2026-03',
        procurementBatchId: 'po-1',
        batchName: 'Phiếu nhận Đợt 3',
        deliveryDestinationType: 'OTHER_HUB',
        hubLocationNote: 'Kho tập kết Liên danh VN Tech - Hải Sơn',
        locationNodeId: 'loc-wh',
        assigneeId: 'u-wh',
        deliveredAt: '2026-12-20',
        forwardStatus: 'in_transit',
        forwardCarrierName: 'Nhà xe Hải Sơn',
        forwardAssigneeId: 'u-fwd',
        forwardLocationNodeId: 'loc-s2',
        forwardPlannedAt: '2026-12-22',
        requiresInstallation: true,
        status: 'delivered',
        items: [
          { allocationId: 'al-tv-s2', totalDeliveredQty: 8, siteReceivedQty: 8, offsiteStoredQty: 0 }
        ]
      }
      // Remaining at supplier: 40 - (15 + 10 + 8) = 7 SP
    ];

    const constructions = [
      {
        id: 'con-1',
        projectId: 'p1',
        code: 'TC-YB04-2026-01',
        procurementBatchId: 'po-1',
        deliveryBatchId: 'del-1',
        workTitle: 'Lắp đặt Tivi Trường Vân Hòa',
        locationNodeId: 'loc-s1',
        installerId: 'ins-1',
        assigneeId: 'u-con',
        constructionStatus: 'da_xong',
        handoverConfirmed: true,
        completedAt: '2026-12-21',
        items: [{ productId: 'prod-tv', productName: 'Tivi 65 inch 4K', qty: 12 }]
      }
    ];

    const report = buildProjectOrderTrackingReport({
      procurements,
      deliveries,
      constructions,
      locations,
      partners,
      users,
      products,
      allocations
    });

    expect(report.summary.totalOrders).toBe(1);
    expect(report.summary.totalOrderedQty).toBe(40);
    // 12 SP at site (from Wave 1 siteReceivedQty)
    expect(report.summary.totalAtSiteQty).toBe(12);
    // 10 SP in Company Warehouse (Wave 2) + 3 SP in Temp Warehouse (Wave 1 offsite) = 13 SP
    expect(report.summary.totalAtHubQty).toBe(13);
    // 8 SP forwarding in transit (Wave 3)
    expect(report.summary.totalInTransitQty).toBe(8);
    // 7 SP still at supplier
    expect(report.summary.totalAtSupplierQty).toBe(7);

    const order = report.orders[0];
    expect(order.code).toBe('NM-YB04-2026-01');
    expect(order.buyerName).toBe('Việt Phương');
    expect(order.supplierName).toBe('Công ty Điện tử Sony VN');
    expect(order.stageFlags[ORDER_TRACKING_STAGE_FILTERS.AT_SUPPLIER]).toBe(true);
    expect(order.stageFlags[ORDER_TRACKING_STAGE_FILTERS.AT_HUB]).toBe(true);
    expect(order.stageFlags[ORDER_TRACKING_STAGE_FILTERS.IN_TRANSIT]).toBe(true);
    expect(order.stageFlags[ORDER_TRACKING_STAGE_FILTERS.AT_SITE]).toBe(true);

    // 3 delivery waves + 1 remaining supplier branch = 4 branches
    expect(order.branches).toHaveLength(4);

    // Wave 1 branch has Direct Site station + Temp Warehouse note + Installation station
    const wave1 = order.branches.find((b) => b.deliveryId === 'del-1');
    expect(wave1).toBeTruthy();
    expect(wave1.stations.some((s) => s.kind === 'site' && s.locationName.includes('Trường Mầm non Vân Hòa'))).toBe(true);
    expect(wave1.stations.some((s) => s.kind === 'installation' && s.managerName === 'Duy Phương')).toBe(true);

    // Wave 2 branch shows sitting at Company Warehouse waiting forward
    const wave2 = order.branches.find((b) => b.deliveryId === 'del-2');
    expect(wave2).toBeTruthy();
    const whStation = wave2.stations.find((s) => s.kind === 'hub');
    expect(whStation).toBeTruthy();
    expect(whStation.locationName).toContain('Kho chính Công ty Hòa Lạc');
    expect(whStation.managerName).toBe('Ngọc Điệp');
    expect(whStation.dateLabel).toBe('2026-12-19');
    const fwdPendingStation = wave2.stations.find((s) => s.kind === 'forward');
    expect(fwdPendingStation.status).toBe('pending');

    // Hub inventory groups: Kho chính Công ty Hòa Lạc (10 SP) and Kho tạm Nhà văn hóa thôn (3 SP)
    expect(report.hubGroups).toHaveLength(2);
    const mainWhGroup = report.hubGroups.find((g) => g.hubName.includes('Kho chính Công ty Hòa Lạc'));
    expect(mainWhGroup).toBeTruthy();
    expect(mainWhGroup.totalStoredQty).toBe(10);
    expect(mainWhGroup.entries[0].receiverName).toBe('Ngọc Điệp');
    expect(mainWhGroup.entries[0].orderCode).toBe('NM-YB04-2026-01');
  });

  it('counts TH2/TH3 wave with forwardStatus === delivered as atSiteQty and removes it from hubGroups', () => {
    const report = buildProjectOrderTrackingReport({
      procurements: [
        {
          id: 'po-2',
          projectId: 'p1',
          code: 'NM-YB04-2026-02',
          batchName: 'Đơn nhập mua Bàn ghế',
          assigneeId: 'u-buyer',
          orderedAt: '2026-12-15',
          requiresInstallation: false,
          items: [{ productId: 'prod-desk', productName: 'Bộ bàn ghế học sinh', qty: 20 }]
        }
      ],
      deliveries: [
        {
          id: 'del-20',
          projectId: 'p1',
          code: 'GN-YB04-2026-20',
          procurementBatchId: 'po-2',
          deliveryDestinationType: 'OTHER_HUB',
          hubLocationNote: 'Kho tập kết Liên danh',
          locationNodeId: 'loc-wh',
          assigneeId: 'u-wh',
          deliveredAt: '2026-12-18',
          forwardStatus: 'delivered',
          forwardLocationNodeId: 'loc-s1',
          forwardAssigneeId: 'u-fwd',
          forwardPlannedAt: '2026-12-19',
          requiresInstallation: false,
          status: 'delivered',
          items: [{ allocationId: 'al-desk-s1', totalDeliveredQty: 20, siteReceivedQty: 20, offsiteStoredQty: 0 }]
        }
      ],
      locations,
      users,
      products,
      allocations
    });

    expect(report.summary.totalAtSiteQty).toBe(20);
    expect(report.summary.totalAtHubQty).toBe(0);
    expect(report.hubGroups).toHaveLength(0);
    expect(report.orders[0].stageFlags[ORDER_TRACKING_STAGE_FILTERS.AT_SITE]).toBe(true);
    expect(report.orders[0].stageFlags[ORDER_TRACKING_STAGE_FILTERS.AT_HUB]).toBe(false);
  });
});
