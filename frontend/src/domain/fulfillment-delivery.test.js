import { describe, it, expect } from 'vitest';
import {
  TEMP_TRANSFER_STATUSES,
  normalizeItemSplitsFromItems,
  validateItemSplits,
  summarizeItemSplits
} from './fulfillment-delivery.js';

describe('SPEC-022: Delivery item splits by quantity & temp warehouse status', () => {
  it('normalizes procurement/delivery items into per-product quantity splits', () => {
    const splits = normalizeItemSplitsFromItems([
      { productId: 'p1', productName: 'Tivi 65 inch', qty: 10 },
      { productId: 'p2', productName: 'Loa kéo', qty: 4 }
    ]);
    expect(splits).toEqual([
      {
        productId: 'p1',
        productName: 'Tivi 65 inch',
        orderedQty: 10,
        receivedQty: 10,
        tempWarehouseQty: 0,
        tempWarehouseNote: '',
        tempTransferStatus: TEMP_TRANSFER_STATUSES.NONE
      },
      {
        productId: 'p2',
        productName: 'Loa kéo',
        orderedQty: 4,
        receivedQty: 4,
        tempWarehouseQty: 0,
        tempWarehouseNote: '',
        tempTransferStatus: TEMP_TRANSFER_STATUSES.NONE
      }
    ]);
  });

  it('validates per-product receivedQty + tempWarehouseQty == orderedQty and rejects invalid numbers', () => {
    expect(() =>
      validateItemSplits([
        {
          productId: 'p1',
          productName: 'Tivi 65 inch',
          orderedQty: 10,
          receivedQty: 11,
          tempWarehouseQty: 0
        }
      ])
    ).toThrow(/Tổng SL nhận tại điểm và gửi kho tạm/);

    const valid = validateItemSplits([
      {
        productId: 'p1',
        productName: 'Tivi 65 inch',
        orderedQty: 10,
        receivedQty: 7,
        tempWarehouseQty: 3,
        tempWarehouseNote: 'Kho tạm Sơn Tây',
        tempTransferStatus: TEMP_TRANSFER_STATUSES.IN_TEMP_WAREHOUSE
      }
    ]);
    expect(valid[0].tempWarehouseQty).toBe(3);
    expect(valid[0].tempTransferStatus).toBe(TEMP_TRANSFER_STATUSES.IN_TEMP_WAREHOUSE);
  });

  it('summarizes total ordered, received at site, in temp warehouse, and transferred to site', () => {
    const summary = summarizeItemSplits([
      {
        productId: 'p1',
        orderedQty: 10,
        receivedQty: 7,
        tempWarehouseQty: 3,
        tempTransferStatus: TEMP_TRANSFER_STATUSES.IN_TEMP_WAREHOUSE
      },
      {
        productId: 'p2',
        orderedQty: 4,
        receivedQty: 2,
        tempWarehouseQty: 2,
        tempTransferStatus: TEMP_TRANSFER_STATUSES.TRANSFERRED_TO_SITE
      }
    ]);
    expect(summary.totalOrderedQty).toBe(14);
    expect(summary.totalReceivedAtSiteQty).toBe(11);
    expect(summary.inTempWarehouseQty).toBe(3);
    expect(summary.allAtSite).toBe(false);
  });
});
