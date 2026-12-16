import { ORIGIN_SCOPES, PROCUREMENT_STATUSES } from './fulfillment-procurement.js';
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
    .filter((b) => b && b.status === PROCUREMENT_STATUSES.RECEIVED)
    .map((batch) => {
      const linkedDeliveries = safeDels.filter((d) => d && d.procurementBatchId === batch.id);
      return {
        batch,
        distributedCount: linkedDeliveries.length,
        isDistributed: linkedDeliveries.length > 0
      };
    });
}

/**
 * Build default distribution drafts (1 row per target sub-location) from a Step 1 received batch.
 * Uses siteAllocations from the Project BOM if available; otherwise returns a single editable draft.
 * Defaults to 100% received at the target site (0% offsite), letting user toggle offsite exception only if needed.
 * @param {Record<string, any> | null} procBatch
 * @param {Array<Record<string, any>>} allocations
 * @param {Array<Record<string, any>>} locations
 * @returns {Array<Record<string, any>>}
 */
export function buildDistributionDraftsFromBatch(procBatch, allocations = [], locations = []) {
  if (!procBatch || typeof procBatch !== 'object') {
    return [];
  }

  const allocMap = new Map((Array.isArray(allocations) ? allocations : []).map((a) => [a.id, a]));
  const locMap = new Map((Array.isArray(locations) ? locations : []).map((l) => [l.id, l]));
  const byLocation = new Map();

  const batchItems = Array.isArray(procBatch.items) ? procBatch.items : [];
  for (const item of batchItems) {
    if (!item || !item.allocationId) continue;
    const alloc = allocMap.get(item.allocationId);
    const sites = Array.isArray(alloc?.siteAllocations) ? alloc.siteAllocations : [];
    if (sites.length === 0) continue;

    let remaining = Math.max(0, Number(item.qty) || 0);
    for (const site of sites) {
      if (remaining <= 0) break;
      const siteQty = Math.min(remaining, Math.max(0, Number(site.qty) || 0));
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

  const firstLoc = (Array.isArray(locations) ? locations : []).find((l) => l && l.active !== false) || null;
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
      items: batchItems.map((it) => ({
        allocationId: it.allocationId,
        totalDeliveredQty: Math.max(0, Number(it.qty) || 0),
        siteReceivedQty: Math.max(0, Number(it.qty) || 0),
        offsiteStoredQty: 0
      }))
    }
  ];
}
