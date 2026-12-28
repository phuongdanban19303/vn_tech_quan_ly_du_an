import { describe, expect, it } from 'vitest';
import { computeProcurementDeliveryBalances } from './fulfillment-pull-through.js';

describe('SPEC-021 F2: computeProcurementDeliveryBalances', () => {
  it('tính đúng SL đã nhận, SL còn lại và mặc định 100% còn lại cho đợt giao sau', () => {
    const procBatch = {
      id: 'proc-1',
      items: [
        { allocationId: 'a-1', productId: 'p-1', sku: 'TV65', productName: 'Tivi 65 inch', unit: 'Chiếc', qty: 10 },
        { allocationId: null, productId: 'p-2', sku: 'GT01', productName: 'Giá treo', unit: 'Chiếc', qty: 10 }
      ]
    };

    const existingDeliveries = [
      {
        id: 'del-1',
        procurementBatchId: 'proc-1',
        items: [
          { allocationId: 'a-1', productId: 'p-1', totalDeliveredQty: 4 },
          { allocationId: null, productId: 'p-2', totalDeliveredQty: 10 }
        ]
      },
      {
        id: 'del-other',
        procurementBatchId: 'proc-other',
        items: [{ allocationId: 'a-1', productId: 'p-1', totalDeliveredQty: 99 }]
      }
    ];

    const rows = computeProcurementDeliveryBalances(procBatch, existingDeliveries);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      allocationId: 'a-1',
      productId: 'p-1',
      orderedQty: 10,
      alreadyDeliveredQty: 4,
      remainingQty: 6,
      defaultQty: 6
    });
    expect(rows[1]).toMatchObject({
      productId: 'p-2',
      orderedQty: 10,
      alreadyDeliveredQty: 10,
      remainingQty: 0,
      defaultQty: 0
    });
  });

  it('trả về 100% SL đơn khi chưa có đợt giao nhận nào trước đó', () => {
    const rows = computeProcurementDeliveryBalances(
      { id: 'proc-2', items: [{ productId: 'p-3', productName: 'Bàn trẻ em', qty: 120 }] },
      []
    );
    expect(rows[0]).toMatchObject({
      orderedQty: 120,
      alreadyDeliveredQty: 0,
      remainingQty: 120,
      defaultQty: 120
    });
  });
});
