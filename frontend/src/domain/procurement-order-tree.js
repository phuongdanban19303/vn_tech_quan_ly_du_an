const ACCEPTANCE_LABELS = Object.freeze({
  chua_nop: 'Chưa nộp hồ sơ',
  chua_duoc_duyet: 'Chờ duyệt nghiệm thu',
  da_duoc_duyet: 'Đã duyệt nghiệm thu'
});

function toArray(val) {
  return Array.isArray(val) ? val : [];
}

function resolveBatchRequiresInstallation(batch) {
  const items = toArray(batch?.items);
  if (items.length > 0 && items.some((it) => it && it.requiresInstallation !== undefined)) {
    return items.some((it) => Boolean(it?.requiresInstallation));
  }
  return batch?.requiresInstallation !== false;
}

function normalizeConstructionNode(task, { locMap, partnerMap, userMap }) {
  const items = toArray(task.items);
  const allowances = toArray(task.allowanceExtraCosts);
  const laborCost = Number(task.laborCost || 0);
  const totalCost = task.totalConstructionCost !== undefined && task.totalConstructionCost !== null
    ? Number(task.totalConstructionCost)
    : laborCost + allowances.reduce((s, c) => s + Number(c?.amount || 0), 0);
  return {
    id: task.id,
    code: task.code || task.id,
    title: task.workTitle || `Phiếu ${task.code || ''}`.trim(),
    status: task.constructionStatus || 'dang_nhan_lam',
    locationName: (task.locationNodeId && locMap.get(task.locationNodeId)?.name) || '—',
    installerName: (task.installerId && partnerMap.get(task.installerId)?.name) || (task.usesExternalWorkers ? 'Nhân công thuê ngoài' : 'Nội bộ'),
    assigneeName: (task.assigneeId && userMap.get(task.assigneeId)?.fullName) || '—',
    usesExternalWorkers: Boolean(task.usesExternalWorkers),
    externalWorkers: toArray(task.externalWorkers),
    laborCost,
    allowanceExtraCosts: allowances,
    totalConstructionCost: totalCost,
    handoverConfirmed: Boolean(task.handoverConfirmed),
    issueReason: task.issueReason || '',
    itemCount: items.length,
    items,
    note: task.note || '',
    files: toArray(task.paymentCommitmentFiles),
    documentCount: toArray(task.paymentCommitmentFiles).length,
    completedAt: task.completedAt || null,
    promisedHandoverAt: task.promisedHandoverAt || null
  };
}

function normalizeAcceptanceNode(rawAcceptance, readyForAcceptance, userMap) {
  const list = Array.isArray(rawAcceptance)
    ? rawAcceptance.filter(Boolean)
    : (rawAcceptance && typeof rawAcceptance === 'object' ? [rawAcceptance] : []);

  if (list.length === 0) {
    return {
      status: 'chua_nop',
      label: ACCEPTANCE_LABELS.chua_nop,
      assigneeName: '—',
      stakeholderNotes: '',
      completedAt: null,
      documents: [],
      documentCount: 0,
      readyForAcceptance
    };
  }

  const approved = list.find((a) => a.acceptanceStatus === 'da_duoc_duyet');
  const primary = approved || list[0];
  const status = primary.acceptanceStatus || 'chua_nop';
  const documents = list.flatMap((a) => toArray(a.documents));

  return {
    status,
    label: ACCEPTANCE_LABELS[status] || status,
    assigneeName: (primary.assigneeId && userMap.get(primary.assigneeId)?.fullName) || '—',
    stakeholderNotes: primary.stakeholderNotes || '',
    completedAt: primary.completedAt || null,
    documents,
    documentCount: documents.length,
    readyForAcceptance
  };
}

/**
 * Build a 4-stage lifecycle tree for a single Step 1 Procurement Batch:
 * Procurement (B1) -> Deliveries (B2) -> Constructions (B3/B4) -> Acceptance (B5).
 * @param {Record<string, any> | null | undefined} batch
 * @param {{
 *   deliveries?: Array<Record<string, any>>,
 *   constructions?: Array<Record<string, any>>,
 *   acceptance?: Record<string, any> | Array<Record<string, any>> | null,
 *   locations?: Array<Record<string, any>>,
 *   partners?: Array<Record<string, any>>,
 *   users?: Array<Record<string, any>>
 * }} context
 */
export function buildProcurementOrderTree(batch, context = {}) {
  if (!batch || typeof batch !== 'object' || !batch.id) {
    return null;
  }

  const {
    deliveries = [],
    constructions = [],
    acceptance = null,
    locations = [],
    partners = [],
    users = []
  } = context || {};

  const locMap = new Map(toArray(locations).filter(Boolean).map((l) => [l.id, l]));
  const partnerMap = new Map(toArray(partners).filter(Boolean).map((p) => [p.id, p]));
  const userMap = new Map(toArray(users).filter(Boolean).map((u) => [u.id, u]));

  const batchItems = toArray(batch.items);
  const totalAmount = batch.totalAmount !== undefined && batch.totalAmount !== null
    ? Number(batch.totalAmount) || 0
    : batchItems.reduce((sum, it) => sum + (Number(it?.lineTotal) || (Number(it?.qty) || 0) * (Number(it?.unitPrice) || 0)), 0);

  const requiresInstallation = resolveBatchRequiresInstallation(batch);

  const linkedDeliveries = toArray(deliveries).filter((d) => d && d.procurementBatchId === batch.id);
  const linkedDeliveryIds = new Set(linkedDeliveries.map((d) => d.id));
  const safeConstructions = toArray(constructions).filter(Boolean);

  const constructionsByDelivery = new Map();
  const directConstructions = [];

  for (const con of safeConstructions) {
    const node = normalizeConstructionNode(con, { locMap, partnerMap, userMap });
    if (con.deliveryBatchId && linkedDeliveryIds.has(con.deliveryBatchId)) {
      const arr = constructionsByDelivery.get(con.deliveryBatchId) || [];
      arr.push(node);
      constructionsByDelivery.set(con.deliveryBatchId, arr);
    } else if (!con.deliveryBatchId && con.procurementBatchId === batch.id) {
      directConstructions.push(node);
    }
  }

  const deliveryNodes = linkedDeliveries.map((d) => {
    const extraCosts = toArray(d.extraCosts);
    const shippingCost = Number(d.shippingCost || 0);
    const totalDeliveryCost = d.totalDeliveryCost !== undefined && d.totalDeliveryCost !== null
      ? Number(d.totalDeliveryCost)
      : shippingCost + extraCosts.reduce((s, c) => s + Number(c?.amount || 0), 0);
    return {
      id: d.id,
      code: d.code || d.id,
      title: d.batchName || `Đợt giao ${d.code || ''}`.trim(),
      status: d.status || 'scheduled',
      locationName: (d.locationNodeId && locMap.get(d.locationNodeId)?.name) || '—',
      assigneeName: (d.assigneeId && userMap.get(d.assigneeId)?.fullName) || '—',
      deliveryDestinationType: d.deliveryDestinationType || '',
      hubLocationNote: d.hubLocationNote || '',
      senderContactName: d.senderContactName || '',
      senderContactPhone: d.senderContactPhone || '',
      receiverContactName: d.receiverContactName || '',
      receiverContactPhone: d.receiverContactPhone || '',
      siteReceivedPercent: d.siteReceivedPercent ?? 100,
      offsiteStoredPercent: d.offsiteStoredPercent ?? 0,
      offsiteWarehouseNote: d.offsiteWarehouseNote || '',
      incidentNote: d.incidentNote || '',
      shippingCost,
      extraCosts,
      totalDeliveryCost,
      forwardStatus: d.forwardStatus || '',
      forwardCarrierName: d.forwardCarrierName || '',
      forwardCarrierPhone: d.forwardCarrierPhone || '',
      forwardNote: d.forwardNote || '',
      itemCount: toArray(d.items).length,
      items: toArray(d.items),
      note: d.incidentNote || d.offsiteWarehouseNote || d.forwardNote || '',
      files: toArray(d.handoverReceiptFiles),
      documentCount: toArray(d.handoverReceiptFiles).length,
      plannedDeliveryAt: d.plannedDeliveryAt || null,
      deliveredAt: d.deliveredAt || null,
      constructions: constructionsByDelivery.get(d.id) || []
    };
  });

  const allConstructionNodes = [
    ...deliveryNodes.flatMap((d) => d.constructions),
    ...directConstructions
  ];

  const deliveryCount = deliveryNodes.length;
  const deliveredCount = deliveryNodes.filter((d) => d.status === 'delivered').length;
  const constructionCount = allConstructionNodes.length;
  const constructionDoneCount = allConstructionNodes.filter((c) => c.status === 'da_xong').length;

  const isProcurementReceived = batch.status === 'received';
  const areDeliveriesDone = deliveryCount > 0 && deliveredCount === deliveryCount;
  const areConstructionsDone = !requiresInstallation || (constructionCount > 0 && constructionDoneCount === constructionCount);
  const readyForAcceptance = isProcurementReceived && areDeliveriesDone && areConstructionsDone;

  return {
    procurement: {
      id: batch.id,
      code: batch.code || batch.id,
      title: batch.batchName || `Đơn nhập mua ${batch.code || ''}`.trim(),
      status: batch.status || 'ordered',
      supplierName: (batch.supplierId && partnerMap.get(batch.supplierId)?.name) || '—',
      supplierContactName: batch.supplierContactName || '',
      supplierContactPhone: batch.supplierContactPhone || '',
      assigneeName: (batch.assigneeId && userMap.get(batch.assigneeId)?.fullName) || '—',
      deliveryDestinationType: batch.deliveryDestinationType || '',
      destinationLocationName: (batch.destinationLocationNodeId && locMap.get(batch.destinationLocationNodeId)?.name) || '',
      hubLocationNote: batch.hubLocationNote || '',
      destinationContactName: batch.destinationContactName || '',
      destinationContactPhone: batch.destinationContactPhone || '',
      routeNote: batch.routeNote || '',
      taxType: batch.taxType || 'VAT',
      hasWarranty: Boolean(batch.hasWarranty),
      expectedDocTypes: toArray(batch.expectedDocTypes),
      totalAmount,
      itemCount: batchItems.length,
      items: batchItems,
      note: batch.note || '',
      files: toArray(batch.documents),
      documentCount: toArray(batch.documents).length,
      orderedAt: batch.orderedAt || null,
      supplierPromisedAt: batch.supplierPromisedAt || null,
      receivedAt: batch.receivedAt || null,
      requiresInstallation
    },
    deliveries: deliveryNodes,
    directConstructions,
    acceptance: normalizeAcceptanceNode(acceptance, readyForAcceptance, userMap),
    summary: {
      deliveryCount,
      deliveredCount,
      constructionCount,
      constructionDoneCount
    }
  };
}
