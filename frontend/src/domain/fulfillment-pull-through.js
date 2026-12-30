import { DELIVERY_DESTINATION_TYPES, ORIGIN_SCOPES, PROCUREMENT_STATUSES } from './fulfillment-procurement.js';
import { ORIGIN_TYPES } from './products.js';

/**
 * Compute remaining unprocured quantities from the Project BOM (allocations)
 * against all existing Step 1 procurement batches.
 * @param {Array<Record<string, any>>} allocations
 * @param {Array<Record<string, any>>} procurements
 * @param {Array<Record<string, any>>} products
 * @returns {Array<Record<string, any>>}
 */
export function getUnprocuredAllocations(allocations = [], procurements = [], products = []) {
  if (!Array.isArray(allocations) || allocations.length === 0) {
    return [];
  }
  const productMap = new Map((Array.isArray(products) ? products : []).map((p) => [p.id, p]));
  const procuredByAlloc = new Map();

  for (const batch of Array.isArray(procurements) ? procurements : []) {
    if (!batch || !Array.isArray(batch.items)) continue;
    for (const item of batch.items) {
      if (!item || !item.allocationId) continue;
      const qty = Math.max(0, Number(item.qty) || 0);
      procuredByAlloc.set(item.allocationId, (procuredByAlloc.get(item.allocationId) || 0) + qty);
    }
  }

  const rows = [];
  for (const alloc of allocations) {
    if (!alloc || !alloc.id) continue;
    const totalQty = Math.max(0, Number(alloc.totalQty) || 0);
    const procuredQty = procuredByAlloc.get(alloc.id) || 0;
    const remainingQty = Math.max(0, totalQty - procuredQty);
    if (remainingQty <= 0) continue;

    const prod = productMap.get(alloc.productId);
    rows.push({
      allocationId: alloc.id,
      productId: alloc.productId,
      productName: prod?.name || alloc.productId,
      sku: prod?.sku || '',
      unit: prod?.unit || 'Chiếc',
      totalQty,
      procuredQty,
      remainingQty,
      originType: alloc.originType || prod?.originType || ORIGIN_TYPES.DOMESTIC_VN,
      requiresInstallation: alloc.requiresInstallation !== false,
      siteAllocations: Array.isArray(alloc.siteAllocations) ? alloc.siteAllocations : []
    });
  }

  return rows;
}

/**
 * Auto-derive procurement batch defaults (name, originScope, requiresInstallation, quantitySummary)
 * from the items checked by the user from the Project BOM.
 * @param {Array<{ allocationId: string, qty: number }>} selectedItems
 * @param {Array<Record<string, any>>} allocations
 * @param {Array<Record<string, any>>} products
 * @returns {{ batchName: string, originScope: string, requiresInstallation: boolean, quantitySummary: string, totalUnits: number }}
 */
export function deriveProcurementDefaultsFromItems(selectedItems = [], allocations = [], products = []) {
  const safeSelected = Array.isArray(selectedItems)
    ? selectedItems.filter((it) => it && it.allocationId && Number(it.qty) > 0)
    : [];

  if (safeSelected.length === 0) {
    return {
      batchName: '',
      originScope: ORIGIN_SCOPES.DOMESTIC_VN,
      requiresInstallation: true,
      quantitySummary: '',
      totalUnits: 0
    };
  }

  const allocMap = new Map((Array.isArray(allocations) ? allocations : []).map((a) => [a.id, a]));
  const productMap = new Map((Array.isArray(products) ? products : []).map((p) => [p.id, p]));

  let hasImported = false;
  let hasDomestic = false;
  let anyRequiresInstall = false;
  let totalUnits = 0;
  const names = [];

  for (const item of safeSelected) {
    const alloc = allocMap.get(item.allocationId);
    const prod = alloc ? productMap.get(alloc.productId) : null;
    const origin = alloc?.originType || prod?.originType || ORIGIN_TYPES.DOMESTIC_VN;
    if (origin === ORIGIN_TYPES.IMPORTED) {
      hasImported = true;
    } else {
      hasDomestic = true;
    }
    if (!alloc || alloc.requiresInstallation !== false) {
      anyRequiresInstall = true;
    }
    totalUnits += Number(item.qty) || 0;
    const label = prod?.name || item.allocationId;
    if (label && !names.includes(label)) {
      names.push(label);
    }
  }

  let originScope = ORIGIN_SCOPES.DOMESTIC_VN;
  if (hasImported && hasDomestic) {
    originScope = ORIGIN_SCOPES.MIXED;
  } else if (hasImported) {
    originScope = ORIGIN_SCOPES.IMPORTED;
  }

  const previewNames = names.slice(0, 2).join(', ');
  const batchName = names.length > 2
    ? `Lô ${previewNames} & ${names.length - 2} MH khác`
    : `Lô ${previewNames}`;

  return {
    batchName,
    originScope,
    requiresInstallation: anyRequiresInstall,
    quantitySummary: `${safeSelected.length} mặt hàng · ${totalUnits} ĐV`,
    totalUnits
  };
}

/**
 * List all Step 1 batches that have arrived at the project hub (status === 'received')
 * along with their distribution count in Step 2.
 * @param {Array<Record<string, any>>} procurements
 * @param {Array<Record<string, any>>} deliveries
 * @returns {Array<{ batch: Record<string, any>, distributedCount: number, isDistributed: boolean }>}
 */
export function getReadyToDistributeBatches(procurements = [], deliveries = []) {
  const safeProcs = Array.isArray(procurements) ? procurements : [];
  const safeDels = Array.isArray(deliveries) ? deliveries : [];

  return safeProcs
    .filter((b) => Boolean(b && b.id))
    .map((batch) => {
      const linkedDeliveries = safeDels.filter((d) => d && d.procurementBatchId === batch.id);
      const batchItems = Array.isArray(batch.items) ? batch.items : [];
      const distributedByAlloc = new Map();

      for (const del of linkedDeliveries) {
        for (const it of Array.isArray(del.items) ? del.items : []) {
          if (!it || !it.allocationId) continue;
          const q = Math.max(0, Number(it.totalDeliveredQty) || 0);
          distributedByAlloc.set(it.allocationId, (distributedByAlloc.get(it.allocationId) || 0) + q);
        }
      }

      let totalBatchQty = 0;
      let distributedQty = 0;
      for (const item of batchItems) {
        if (!item) continue;
        const qty = Math.max(0, Number(item.qty) || 0);
        totalBatchQty += qty;
        if (item.allocationId) {
          const sent = distributedByAlloc.get(item.allocationId) || 0;
          distributedQty += Math.min(qty, sent);
        }
      }

      const remainingQty = Math.max(0, totalBatchQty - distributedQty);
      const isFullyDistributed = totalBatchQty > 0
        ? remainingQty === 0
        : linkedDeliveries.length > 0;

      return {
        batch,
        distributedCount: linkedDeliveries.length,
        isDistributed: linkedDeliveries.length > 0,
        totalBatchQty,
        distributedQty,
        remainingQty,
        isFullyDistributed
      };
    });
}

/**
 * Build default distribution drafts (1 row per target sub-location) from a Step 1 received batch.
 * Subtracts any quantities already distributed in existingDeliveries for this batch.
 * Uses siteAllocations from the Project BOM if available; otherwise returns a single editable draft.
 * Defaults to 100% received at the target site (0% offsite), letting user toggle offsite exception only if needed.
 * @param {Record<string, any> | null} procBatch
 * @param {Array<Record<string, any>>} allocations
 * @param {Array<Record<string, any>>} locations
 * @param {Array<Record<string, any>>} existingDeliveries
 * @returns {Array<Record<string, any>>}
 */
export function buildDistributionDraftsFromBatch(procBatch, allocations = [], locations = [], existingDeliveries = []) {
  if (!procBatch || typeof procBatch !== 'object') {
    return [];
  }

  const allocMap = new Map((Array.isArray(allocations) ? allocations : []).map((a) => [a.id, a]));
  const locMap = new Map((Array.isArray(locations) ? locations : []).map((l) => [l.id, l]));
  const byLocation = new Map();

  const linkedDeliveries = (Array.isArray(existingDeliveries) ? existingDeliveries : []).filter(
    (d) => d && d.procurementBatchId === procBatch.id
  );
  const sentByAlloc = new Map();
  const sentByLocAlloc = new Map();
  for (const del of linkedDeliveries) {
    for (const it of Array.isArray(del.items) ? del.items : []) {
      if (!it || !it.allocationId) continue;
      const q = Math.max(0, Number(it.totalDeliveredQty) || 0);
      sentByAlloc.set(it.allocationId, (sentByAlloc.get(it.allocationId) || 0) + q);
      const locKey = `${del.locationNodeId || ''}::${it.allocationId}`;
      sentByLocAlloc.set(locKey, (sentByLocAlloc.get(locKey) || 0) + q);
    }
  }

  const batchItems = Array.isArray(procBatch.items) ? procBatch.items : [];
  for (const item of batchItems) {
    if (!item || !item.allocationId) continue;
    const alloc = allocMap.get(item.allocationId);
    const sites = Array.isArray(alloc?.siteAllocations) ? alloc.siteAllocations : [];
    if (sites.length === 0) continue;

    const alreadySentTotal = sentByAlloc.get(item.allocationId) || 0;
    let remaining = Math.max(0, (Math.max(0, Number(item.qty) || 0)) - alreadySentTotal);
    for (const site of sites) {
      if (remaining <= 0) break;
      const locKey = `${site.locationNodeId || ''}::${item.allocationId}`;
      const alreadyAtLoc = sentByLocAlloc.get(locKey) || 0;
      const siteNeed = Math.max(0, (Math.max(0, Number(site.qty) || 0)) - alreadyAtLoc);
      const siteQty = Math.min(remaining, siteNeed);
      if (siteQty <= 0) continue;
      remaining -= siteQty;

      if (!byLocation.has(site.locationNodeId)) {
        const loc = locMap.get(site.locationNodeId);
        byLocation.set(site.locationNodeId, {
          locationNodeId: site.locationNodeId,
          locationName: loc?.name || site.locationNodeId,
          receiverContactName: loc?.contactName || '',
          receiverContactPhone: loc?.phone || '',
          siteReceivedPercent: 100,
          offsiteStoredPercent: 0,
          hasOffsiteException: false,
          offsiteWarehouseNote: '',
          items: []
        });
      }
      byLocation.get(site.locationNodeId).items.push({
        allocationId: item.allocationId,
        totalDeliveredQty: siteQty,
        siteReceivedQty: siteQty,
        offsiteStoredQty: 0
      });
    }
  }

  if (byLocation.size > 0) {
    return Array.from(byLocation.values());
  }

  const directLoc = procBatch.directSiteNodeId
    ? (Array.isArray(locations) ? locations : []).find((l) => l && l.id === procBatch.directSiteNodeId)
    : null;
  const firstLoc = directLoc || (Array.isArray(locations) ? locations : []).find((l) => l && l.active !== false) || null;
  return [
    {
      locationNodeId: firstLoc?.id || '',
      locationName: firstLoc?.name || '',
      receiverContactName: firstLoc?.contactName || '',
      receiverContactPhone: firstLoc?.phone || '',
      siteReceivedPercent: 100,
      offsiteStoredPercent: 0,
      hasOffsiteException: false,
      offsiteWarehouseNote: '',
      items: batchItems
        .map((it) => {
          const rem = Math.max(0, (Number(it.qty) || 0) - (sentByAlloc.get(it.allocationId) || 0));
          return rem > 0
            ? {
                allocationId: it.allocationId || null,
                productId: it.productId || null,
                totalDeliveredQty: rem,
                siteReceivedQty: rem,
                offsiteStoredQty: 0
              }
            : null;
        })
        .filter(Boolean)
    }
  ];
}

/**
 * Aggregate all Step 1 Purchase Orders by Product (SKU) to show total ordered qty,
 * contract quota comparison (Way B optional), pricing stats, total amount, and per-person breakdown.
 * @param {Array<Record<string, any>>} procurements
 * @param {Array<Record<string, any>>} products
 * @param {Array<Record<string, any>>} allocations
 * @param {Array<Record<string, any>>} users
 * @returns {Array<Record<string, any>>}
 */
export function summarizeProjectProcurementByProduct(
  procurements = [],
  products = [],
  allocations = [],
  users = []
) {
  const safeProcs = Array.isArray(procurements) ? procurements : [];
  const safeProds = Array.isArray(products) ? products : [];
  const safeAllocs = Array.isArray(allocations) ? allocations : [];
  const safeUsers = Array.isArray(users) ? users : [];

  const productMap = new Map(safeProds.filter((p) => p && p.id).map((p) => [p.id, p]));
  const allocMap = new Map(safeAllocs.filter((a) => a && a.id).map((a) => [a.id, a]));
  const userMap = new Map(safeUsers.filter((u) => u && u.id).map((u) => [u.id, u]));

  const summaryMap = new Map();

  const ensureEntry = (key, prod, fallbackItem = null, requiredQty = null) => {
    if (!summaryMap.has(key)) {
      summaryMap.set(key, {
        productId: prod?.id || fallbackItem?.productId || key,
        sku: prod?.sku || fallbackItem?.sku || key,
        productName: prod?.name || fallbackItem?.productName || key,
        unit: prod?.unit || fallbackItem?.unit || 'Chiếc',
        requiredQty,
        orderedQty: 0,
        receivedQty: 0,
        shortageQty: requiredQty !== null ? requiredQty : null,
        minUnitPrice: null,
        maxUnitPrice: null,
        avgUnitPrice: 0,
        totalAmount: 0,
        assignments: []
      });
    } else if (requiredQty !== null) {
      const existing = summaryMap.get(key);
      existing.requiredQty = (existing.requiredQty || 0) + requiredQty;
    }
    return summaryMap.get(key);
  };

  for (const alloc of safeAllocs) {
    if (!alloc || !alloc.productId) continue;
    const prod = productMap.get(alloc.productId) || null;
    ensureEntry(alloc.productId, prod, null, Math.max(0, Number(alloc.totalQty) || 0));
  }

  for (const batch of safeProcs) {
    if (!batch || !Array.isArray(batch.items)) continue;
    const assignee = userMap.get(batch.assigneeId);
    const isReceived = batch.status === PROCUREMENT_STATUSES.RECEIVED;

    for (const item of batch.items) {
      if (!item) continue;
      const alloc = item.allocationId ? allocMap.get(item.allocationId) : null;
      const resolvedProdId = item.productId || alloc?.productId || item.sku || item.allocationId;
      if (!resolvedProdId) continue;

      const prod = productMap.get(resolvedProdId) || null;
      const qty = Math.max(0, Number(item.qty) || 0);
      if (qty <= 0) continue;

      const unitPrice = Math.max(0, Number(item.unitPrice ?? prod?.unitPriceVat ?? alloc?.unitPriceVat ?? 0) || 0);
      const lineTotal = item.lineTotal !== undefined && item.lineTotal !== null
        ? Number(item.lineTotal) || 0
        : Math.round(qty * unitPrice * 100) / 100;

      const entry = ensureEntry(resolvedProdId, prod, item, null);
      entry.orderedQty += qty;
      if (isReceived) {
        entry.receivedQty += qty;
      }
      entry.totalAmount += lineTotal;
      if (unitPrice > 0) {
        entry.minUnitPrice = entry.minUnitPrice === null ? unitPrice : Math.min(entry.minUnitPrice, unitPrice);
        entry.maxUnitPrice = entry.maxUnitPrice === null ? unitPrice : Math.max(entry.maxUnitPrice, unitPrice);
      }

      entry.assignments.push({
        batchId: batch.id,
        batchCode: batch.code,
        assigneeId: batch.assigneeId,
        assigneeName: assignee?.fullName || batch.assigneeId || 'Chưa gán',
        supplierId: batch.supplierId,
        qty,
        unitPrice,
        lineTotal,
        status: batch.status,
        deliveryDestinationType: batch.deliveryDestinationType || DELIVERY_DESTINATION_TYPES.OTHER_HUB
      });
    }
  }

  return Array.from(summaryMap.values()).map((entry) => ({
    ...entry,
    avgUnitPrice: entry.orderedQty > 0 ? Math.round(entry.totalAmount / entry.orderedQty) : 0,
    shortageQty: entry.requiredQty !== null ? Math.max(0, entry.requiredQty - entry.orderedQty) : null
  }));
}

/**
 * Aggregate Step 1 Purchase Orders by Assignee so Leader sees who owns which orders, item count, and total money.
 * @param {Array<Record<string, any>>} procurements
 * @param {Array<Record<string, any>>} users
 * @returns {Array<Record<string, any>>}
 */
export function summarizeProcurementByAssignee(procurements = [], users = []) {
  const safeProcs = Array.isArray(procurements) ? procurements : [];
  const safeUsers = Array.isArray(users) ? users : [];
  const userMap = new Map(safeUsers.filter((u) => u && u.id).map((u) => [u.id, u]));
  const byAssignee = new Map();

  for (const batch of safeProcs) {
    if (!batch || !batch.assigneeId) continue;
    if (!byAssignee.has(batch.assigneeId)) {
      const u = userMap.get(batch.assigneeId);
      byAssignee.set(batch.assigneeId, {
        assigneeId: batch.assigneeId,
        assigneeName: u?.fullName || batch.assigneeId,
        orderCount: 0,
        receivedCount: 0,
        itemLineCount: 0,
        totalUnits: 0,
        totalAmount: 0
      });
    }
    const row = byAssignee.get(batch.assigneeId);
    row.orderCount += 1;
    if (batch.status === PROCUREMENT_STATUSES.RECEIVED) {
      row.receivedCount += 1;
    }
    const items = Array.isArray(batch.items) ? batch.items : [];
    row.itemLineCount += items.length;
    row.totalUnits += items.reduce((s, it) => s + (Number(it?.qty) || 0), 0);
    const batchAmount = batch.totalAmount !== undefined && batch.totalAmount !== null
      ? Number(batch.totalAmount) || 0
      : items.reduce((s, it) => s + (Number(it?.lineTotal) || (Number(it?.qty) || 0) * (Number(it?.unitPrice) || 0)), 0);
    row.totalAmount += batchAmount;
  }

  return Array.from(byAssignee.values()).sort((a, b) => b.totalAmount - a.totalAmount || b.orderCount - a.orderCount);
}

/**
 * Compute per-item delivery balances for a Step 1 Procurement Batch across existing Step 2 deliveries.
 * Defaults to 100% of remaining quantity for the next delivery batch.
 * @param {Record<string, any> | null | undefined} procBatch
 * @param {Array<Record<string, any>>} existingDeliveries
 */
export function computeProcurementDeliveryBalances(procBatch, existingDeliveries = []) {
  if (!procBatch || typeof procBatch !== 'object') {
    return [];
  }
  const batchItems = Array.isArray(procBatch.items) ? procBatch.items : [];
  if (batchItems.length === 0) return [];

  const linkedDeliveries = (Array.isArray(existingDeliveries) ? existingDeliveries : []).filter(
    (d) => d && d.procurementBatchId === procBatch.id
  );

  const deliveredByAlloc = new Map();
  const deliveredByProduct = new Map();
  for (const del of linkedDeliveries) {
    for (const it of Array.isArray(del.items) ? del.items : []) {
      if (!it) continue;
      const qty = Math.max(0, Number(it.totalDeliveredQty ?? it.qty ?? 0));
      if (it.allocationId) {
        deliveredByAlloc.set(it.allocationId, (deliveredByAlloc.get(it.allocationId) || 0) + qty);
      }
      if (it.productId) {
        deliveredByProduct.set(it.productId, (deliveredByProduct.get(it.productId) || 0) + qty);
      }
    }
  }

  return batchItems.map((it, idx) => {
    const orderedQty = Math.max(0, Number(it?.qty) || 0);
    const alreadyDeliveredQty = it?.allocationId
      ? (deliveredByAlloc.get(it.allocationId) || 0)
      : (it?.productId ? (deliveredByProduct.get(it.productId) || 0) : 0);
    const remainingQty = Math.max(0, orderedQty - alreadyDeliveredQty);

    return {
      key: `${it?.allocationId || it?.productId || idx}`,
      allocationId: it?.allocationId || null,
      productId: it?.productId || null,
      sku: it?.sku || '',
      productName: it?.productName || it?.sku || it?.productId || it?.allocationId || `Sản phẩm #${idx + 1}`,
      unit: it?.unit || 'Chiếc',
      orderedQty,
      alreadyDeliveredQty,
      remainingQty,
      defaultQty: remainingQty
    };
  });
}

/**
 * Summarizes which wave a delivery is for its parent B1 procurement order
 * and whether all ordered items have been scheduled/delivered.
 */
export function summarizeDeliveryWaveProgress(delivery, procBatch, allDeliveries = []) {
  if (!delivery || !procBatch || typeof procBatch !== 'object') {
    return null;
  }

  const linkedDeliveries = (Array.isArray(allDeliveries) ? allDeliveries : []).filter(
    (d) => d && d.procurementBatchId === procBatch.id
  );
  const totalWaves = linkedDeliveries.length;
  if (totalWaves === 0) return null;

  const idx = linkedDeliveries.findIndex((d) => d.id === delivery.id);
  const waveNumber = idx >= 0 ? idx + 1 : 1;

  const balances = computeProcurementDeliveryBalances(procBatch, linkedDeliveries);
  const totalOrderedQty = balances.reduce((s, b) => s + (b.orderedQty || 0), 0);
  const remainingQty = balances.reduce((s, b) => s + (b.remainingQty || 0), 0);

  if (totalOrderedQty === 0) {
    if (totalWaves <= 1) return null;
    if (waveNumber === totalWaves) {
      return {
        label: `Đợt cuối (${waveNumber}/${totalWaves})`,
        tone: 'emerald',
        remainingQty: 0,
        isLastWave: true,
        canDeliverMore: false
      };
    }
    return {
      label: `Đợt ${waveNumber}/${totalWaves}`,
      tone: 'indigo',
      remainingQty: 0,
      isLastWave: false,
      canDeliverMore: false
    };
  }

  if (remainingQty > 0) {
    if (waveNumber < totalWaves) {
      return {
        label: `Đợt ${waveNumber}`,
        tone: 'indigo',
        remainingQty,
        isLastWave: false,
        canDeliverMore: false
      };
    }
    return {
      label: totalWaves > 1 ? `Đợt ${waveNumber} · Còn ${remainingQty} SP chưa giao` : `Còn ${remainingQty} SP chưa giao`,
      tone: 'amber',
      remainingQty,
      isLastWave: false,
      canDeliverMore: true
    };
  }

  if (totalWaves === 1) {
    return {
      label: 'Đã giao hết',
      tone: 'emerald',
      remainingQty: 0,
      isLastWave: true,
      canDeliverMore: false
    };
  }

  if (waveNumber < totalWaves) {
    return {
      label: `Đợt ${waveNumber}/${totalWaves}`,
      tone: 'indigo',
      remainingQty: 0,
      isLastWave: false,
      canDeliverMore: false
    };
  }

  return {
    label: `Đợt cuối (${waveNumber}/${totalWaves}) · Đã giao hết`,
    tone: 'emerald',
    remainingQty: 0,
    isLastWave: true,
    canDeliverMore: false
  };
}

function summarizeGroupQuantities(proc, waves) {
  if (proc) {
    const balances = computeProcurementDeliveryBalances(proc, waves);
    const totalOrderedQty = balances.reduce((s, b) => s + (b.orderedQty || 0), 0);
    const totalDeliveredQty = balances.reduce((s, b) => s + (b.alreadyDeliveredQty || 0), 0);
    const remainingQty = balances.reduce((s, b) => s + (b.remainingQty || 0), 0);
    return { totalOrderedQty, totalDeliveredQty, remainingQty };
  }
  const totalDeliveredQty = waves.reduce(
    (s, w) => s + (Array.isArray(w?.items) ? w.items.reduce((s2, it) => s2 + Number(it?.totalDeliveredQty ?? it?.qty ?? 0), 0) : 0),
    0
  );
  return { totalOrderedQty: totalDeliveredQty, totalDeliveredQty, remainingQty: 0 };
}

function summarizeGroupForwarding(waves) {
  const hubWaves = (waves || []).filter(
    (w) => w && w.deliveryDestinationType && w.deliveryDestinationType !== 'DIRECT_TO_SITE'
  );
  const hubWavesCount = hubWaves.length;
  const forwardedWavesCount = hubWaves.filter((w) => w.forwardStatus === 'delivered').length;
  const inTransitForwardCount = hubWaves.filter(
    (w) => w.forwardStatus !== 'delivered' && Boolean(w.forwardCarrierName || w.forwardLocationNodeId)
  ).length;
  const pendingForwardCount = Math.max(0, hubWavesCount - forwardedWavesCount);
  return {
    hubWavesCount,
    forwardedWavesCount,
    inTransitForwardCount,
    pendingForwardCount,
    allHubWavesForwarded: hubWavesCount === 0 || forwardedWavesCount === hubWavesCount
  };
}

/**
 * Builds unified 2-tier Step 2 entries:
 * - Every Step 1 procurement order renders as 1 parent card (`kind: 'group'`, `waves: 0..N`)
 * - Standalone deliveries without a matching Step 1 order render as `kind: 'standalone'`
 */
export function buildStep2GroupedEntries({ procurements = [], deliveries = [] } = {}) {
  const safeProcs = Array.isArray(procurements) ? procurements.filter(Boolean) : [];
  const safeDels = Array.isArray(deliveries) ? deliveries.filter(Boolean) : [];

  const procMap = new Map(safeProcs.map((p) => [p.id, p]));
  const wavesByProcId = new Map();
  const standaloneDeliveries = [];

  for (const del of safeDels) {
    const linkedProc = del.procurementBatchId ? procMap.get(del.procurementBatchId) || null : null;
    if (linkedProc) {
      if (!wavesByProcId.has(linkedProc.id)) {
        wavesByProcId.set(linkedProc.id, []);
      }
      wavesByProcId.get(linkedProc.id).push(del);
    } else {
      standaloneDeliveries.push(del);
    }
  }

  const entries = safeProcs.map((proc, idx) => {
    const waves = wavesByProcId.get(proc.id) || [];
    const { totalOrderedQty, totalDeliveredQty, remainingQty } = summarizeGroupQuantities(proc, waves);
    const totalGroupCost = waves.reduce((s, w) => s + Number(w?.totalDeliveryCost || 0), 0);
    const deliveredWavesCount = waves.filter((w) => w?.status === 'delivered').length;
    const forwardSummary = summarizeGroupForwarding(waves);
    return {
      kind: 'group',
      key: `group-${proc.id}`,
      proc,
      waves,
      hasWaves: waves.length > 0,
      isMultiWave: waves.length > 1,
      totalOrderedQty,
      totalDeliveredQty,
      remainingQty,
      totalGroupCost,
      deliveredWavesCount,
      allWavesDelivered: waves.length > 0 && deliveredWavesCount === waves.length,
      ...forwardSummary,
      sortOrder: idx
    };
  });

  for (let i = 0; i < standaloneDeliveries.length; i += 1) {
    const del = standaloneDeliveries[i];
    const { totalOrderedQty, totalDeliveredQty, remainingQty } = summarizeGroupQuantities(null, [del]);
    const isDelivered = del?.status === 'delivered';
    entries.push({
      kind: 'standalone',
      key: `standalone-${del.id}`,
      proc: null,
      waves: [del],
      hasWaves: true,
      isMultiWave: false,
      totalOrderedQty,
      totalDeliveredQty,
      remainingQty,
      totalGroupCost: Number(del?.totalDeliveryCost || 0),
      deliveredWavesCount: isDelivered ? 1 : 0,
      allWavesDelivered: isDelivered,
      sortOrder: safeProcs.length + i
    });
  }

  return entries;
}
