import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getUnprocuredAllocations,
  deriveProcurementDefaultsFromItems,
  getReadyToDistributeBatches,
  buildDistributionDraftsFromBatch
} from '../src/domain/fulfillment-pull-through.js';
import { createProcurementBatch, ORIGIN_SCOPES } from '../src/domain/fulfillment-procurement.js';

const PRODUCTS = [
  { id: 'p-tv', sku: 'TV65', name: 'Smart Tivi 65 inch', unit: 'Chiếc', originType: 'IMPORTED' },
  { id: 'p-bg', sku: 'BG01', name: 'Bộ bàn ghế học sinh', unit: 'Bộ', originType: 'DOMESTIC_VN' },
  { id: 'p-cm', sku: 'CM01', name: 'Chăn màn bán trú', unit: 'Bộ', originType: 'DOMESTIC_VN' }
];

const ALLOCATIONS = [
  {
    id: 'a-tv',
    projectId: 'proj-1',
    productId: 'p-tv',
    totalQty: 20,
    originType: 'IMPORTED',
    requiresInstallation: true,
    siteAllocations: [
      { locationNodeId: 'loc-a', qty: 12 },
      { locationNodeId: 'loc-b', qty: 8 }
    ]
  },
  {
    id: 'a-bg',
    projectId: 'proj-1',
    productId: 'p-bg',
    totalQty: 50,
    originType: 'DOMESTIC_VN',
    requiresInstallation: true,
    siteAllocations: [{ locationNodeId: 'loc-a', qty: 50 }]
  },
  {
    id: 'a-cm',
    projectId: 'proj-1',
    productId: 'p-cm',
    totalQty: 30,
    originType: 'DOMESTIC_VN',
    requiresInstallation: false,
    siteAllocations: [{ locationNodeId: 'loc-b', qty: 30 }]
  }
];

const LOCATIONS = [
  { id: 'loc-a', projectId: 'proj-1', name: 'Điểm trường A', parentId: null, active: true },
  { id: 'loc-b', projectId: 'proj-1', name: 'Điểm trường B', parentId: null, active: true }
];

test('F1: getUnprocuredAllocations tính đúng số lượng còn chưa đặt mua và loại bỏ mặt hàng đã mua đủ', () => {
  const procurements = [
    {
      id: 'proc-1',
      projectId: 'proj-1',
      items: [
        { allocationId: 'a-tv', qty: 10 },
        { allocationId: 'a-bg', qty: 50 }
      ]
    }
  ];

  const remaining = getUnprocuredAllocations(ALLOCATIONS, procurements, PRODUCTS);
  assert.equal(remaining.length, 2);
  const tvRow = remaining.find((r) => r.allocationId === 'a-tv');
  const cmRow = remaining.find((r) => r.allocationId === 'a-cm');
  assert.equal(tvRow.procuredQty, 10);
  assert.equal(tvRow.remainingQty, 10);
  assert.equal(cmRow.procuredQty, 0);
  assert.equal(cmRow.remainingQty, 30);

  // Input rỗng / null an toàn
  assert.deepEqual(getUnprocuredAllocations(null, null, null), []);
});

test('F1: deriveProcurementDefaultsFromItems tự suy diễn tên lô, nguồn gốc (IMPORTED/DOMESTIC_VN/MIXED) và Có LĐ', () => {
  const mixed = deriveProcurementDefaultsFromItems(
    [{ allocationId: 'a-tv', qty: 10 }, { allocationId: 'a-cm', qty: 30 }],
    ALLOCATIONS,
    PRODUCTS
  );
  assert.equal(mixed.originScope, ORIGIN_SCOPES.MIXED);
  assert.equal(mixed.requiresInstallation, true);
  assert.equal(mixed.totalUnits, 40);
  assert.match(mixed.batchName, /Smart Tivi 65 inch/i);
  assert.match(mixed.quantitySummary, /2 mặt hàng/i);

  const nonInstallDomestic = deriveProcurementDefaultsFromItems(
    [{ allocationId: 'a-cm', qty: 30 }],
    ALLOCATIONS,
    PRODUCTS
  );
  assert.equal(nonInstallDomestic.originScope, ORIGIN_SCOPES.DOMESTIC_VN);
  assert.equal(nonInstallDomestic.requiresInstallation, false);
});

test('F1: getReadyToDistributeBatches lọc lô đã nhập về điểm tập kết & buildDistributionDraftsFromBatch gợi ý phân phát đa điểm', () => {
  const procReceived = {
    id: 'proc-1',
    code: 'NM-01',
    projectId: 'proj-1',
    status: 'received',
    hubLocationNote: 'Kho tập kết Yên Bài',
    items: [{ allocationId: 'a-tv', qty: 20 }]
  };
  const procOrdered = {
    id: 'proc-2',
    code: 'NM-02',
    projectId: 'proj-1',
    status: 'ordered',
    items: [{ allocationId: 'a-cm', qty: 30 }]
  };

  const ready = getReadyToDistributeBatches([procReceived, procOrdered], []);
  assert.equal(ready.length, 1);
  assert.equal(ready[0].batch.id, 'proc-1');
  assert.equal(ready[0].isDistributed, false);

  const drafts = buildDistributionDraftsFromBatch(procReceived, ALLOCATIONS, LOCATIONS);
  assert.equal(drafts.length, 2);
  assert.equal(drafts[0].locationNodeId, 'loc-a');
  assert.equal(drafts[0].siteReceivedPercent, 100);
  assert.equal(drafts[0].offsiteStoredPercent, 0);
  assert.equal(drafts[0].items[0].totalDeliveredQty, 12);
  assert.equal(drafts[1].locationNodeId, 'loc-b');
  assert.equal(drafts[1].items[0].totalDeliveredQty, 8);

  // Sau khi đã phân phát 12 chiếc về Điểm A -> chỉ còn 8 chiếc cho Điểm B
  const partialDeliveries = [
    {
      id: 'del-1',
      procurementBatchId: 'proc-1',
      locationNodeId: 'loc-a',
      items: [{ allocationId: 'a-tv', totalDeliveredQty: 12 }]
    }
  ];
  const readyPartial = getReadyToDistributeBatches([procReceived], partialDeliveries);
  assert.equal(readyPartial[0].distributedQty, 12);
  assert.equal(readyPartial[0].remainingQty, 8);
  assert.equal(readyPartial[0].isFullyDistributed, false);

  const remainingDrafts = buildDistributionDraftsFromBatch(procReceived, ALLOCATIONS, LOCATIONS, partialDeliveries);
  assert.equal(remainingDrafts.length, 1);
  assert.equal(remainingDrafts[0].locationNodeId, 'loc-b');
  assert.equal(remainingDrafts[0].items[0].totalDeliveredQty, 8);

  // Sau khi đã phân phát đủ 20/20 -> isFullyDistributed = true, remainingQty = 0
  const fullDeliveries = [
    ...partialDeliveries,
    {
      id: 'del-2',
      procurementBatchId: 'proc-1',
      locationNodeId: 'loc-b',
      items: [{ allocationId: 'a-tv', totalDeliveredQty: 8 }]
    }
  ];
  const readyFull = getReadyToDistributeBatches([procReceived], fullDeliveries);
  assert.equal(readyFull[0].remainingQty, 0);
  assert.equal(readyFull[0].isFullyDistributed, true);
});

test('F1: createProcurementBatch hỗ trợ lưu Điểm tập kết dự án (hubLocationNote)', () => {
  const created = createProcurementBatch(
    {
      projectId: 'proj-1',
      code: 'NM-HUB-01',
      batchName: 'Lô Tivi tập kết',
      supplierId: 'sup-1',
      assigneeId: 'u-1',
      orderedAt: '2026-12-10',
      originScope: 'IMPORTED',
      hubLocationNote: 'Điểm tập kết Trung tâm Yên Bài'
    },
    {
      users: [{ id: 'u-1', fullName: 'Hương', active: true }],
      partners: [{ id: 'sup-1', type: 'SUPPLIER', name: 'Samsung', active: true }]
    }
  );
  assert.equal(created.hubLocationNote, 'Điểm tập kết Trung tâm Yên Bài');
});
