/**
 * Pure Domain Builder for Visual Project Order Tracking & Hub Inventory (SPEC-030).
 * Maps every Step 1 Procurement order into physical location buckets,
 * visual left-to-right branching journey stations, and Warehouse/Hub inventory groups.
 */

export const ORDER_TRACKING_STAGE_FILTERS = Object.freeze({
  ALL: 'all',
  AT_SUPPLIER: 'at_supplier',
  AT_HUB: 'at_hub',
  IN_TRANSIT: 'in_transit',
  AT_SITE: 'at_site'
});

const DESTINATION_TYPES = Object.freeze({
  DIRECT_TO_SITE: 'DIRECT_TO_SITE',
  COMPANY_WAREHOUSE: 'COMPANY_WAREHOUSE',
  OTHER_HUB: 'OTHER_HUB'
});

const DELIVERY_STATUS = Object.freeze({
  SCHEDULED: 'scheduled',
  IN_DELIVERY: 'in_delivery',
  DELIVERED: 'delivered'
});

const FORWARD_STATUS = Object.freeze({
  PENDING: 'pending',
  IN_TRANSIT: 'in_transit',
  DELIVERED: 'delivered'
});

const TEMP_TRANSFER_STATUS = Object.freeze({
  TRANSFERRED_TO_SITE: 'transferred_to_site'
});

const CONSTRUCTION_STATUS_LABELS = Object.freeze({
  dang_nhan_lam: 'Đang thi công lắp đặt',
  da_xong: 'Đã lắp đặt xong',
  khong_lam_duoc: 'Gặp vướng mắc thi công'
});

const PERCENT_MAX = 100;

function toArray(val) {
  return Array.isArray(val) ? val : [];
}

function toSafeNonNegativeNumber(val) {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) {
    return 0;
  }
  return num;
}

function createEmptySummary() {
  return {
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
  };
}

function resolveBatchRequiresInstallation(batch) {
  const items = toArray(batch?.items);
  if (items.length > 0 && items.some((it) => it && it.requiresInstallation !== undefined)) {
    return items.some((it) => Boolean(it?.requiresInstallation));
  }
  return batch?.requiresInstallation !== false;
}

function resolveHubDisplayInfo(delivery, locMap) {
  const destType = delivery?.deliveryDestinationType || DESTINATION_TYPES.DIRECT_TO_SITE;
  const locName = delivery?.locationNodeId ? (locMap.get(delivery.locationNodeId)?.name || '') : '';
  const customNote = String(delivery?.hubLocationNote || '').trim();

  if (destType === DESTINATION_TYPES.COMPANY_WAREHOUSE) {
    return {
      hubKey: `wh:${(customNote || locName || 'kho-cong-ty').toLowerCase()}`,
      hubName: customNote || locName || 'Kho chính Công ty',
      hubTypeLabel: 'TH2 · Kho Công ty'
    };
  }

  return {
    hubKey: `hub:${(customNote || locName || 'diem-tap-ket').toLowerCase()}`,
    hubName: customNote || locName || 'Điểm tập kết dự án',
    hubTypeLabel: 'TH3 · Điểm tập kết'
  };
}

function resolveItemDetailsList(items, { allocMap, productMap }) {
  return toArray(items).map((it) => {
    const alloc = it?.allocationId ? allocMap.get(it.allocationId) : null;
    const prodId = it?.productId || alloc?.productId || '';
    const prod = prodId ? productMap.get(prodId) : null;
    const qty = toSafeNonNegativeNumber(
      it?.totalDeliveredQty !== undefined ? it.totalDeliveredQty : it?.qty
    );
    const siteQty = it?.siteReceivedQty !== undefined
      ? toSafeNonNegativeNumber(it.siteReceivedQty)
      : qty;
    const tempQty = toSafeNonNegativeNumber(it?.offsiteStoredQty);

    return {
      productId: prodId,
      sku: it?.sku || prod?.sku || '—',
      productName: it?.productName || prod?.name || 'Mặt hàng theo lô',
      unit: it?.unit || prod?.unit || 'SP',
      qty,
      siteQty,
      tempQty,
      tempTransferred: it?.tempTransferStatus === TEMP_TRANSFER_STATUS.TRANSFERRED_TO_SITE,
      offsiteWarehouseNote: String(it?.offsiteWarehouseNote || '').trim()
    };
  });
}

function resolveDeliveryQuantities(delivery, resolvedItems) {
  if (resolvedItems.length > 0) {
    const waveTotalQty = resolvedItems.reduce((sum, it) => sum + it.qty, 0);
    const activeTempQty = resolvedItems.reduce(
      (sum, it) => sum + (it.tempTransferred ? 0 : it.tempQty),
      0
    );
    const effectiveSiteOrMainQty = Math.max(0, waveTotalQty - activeTempQty);
    return { waveTotalQty, activeTempQty, effectiveSiteOrMainQty };
  }
  return { waveTotalQty: 0, activeTempQty: 0, effectiveSiteOrMainQty: 0 };
}

function buildInstallationStation(relatedConstructions, { locMap, partnerMap, userMap }) {
  if (relatedConstructions.length === 0) {
    return null;
  }
  const primary = relatedConstructions[0];
  const allDone = relatedConstructions.every(
    (c) => c.constructionStatus === 'da_xong' && Boolean(c.handoverConfirmed)
  );
  const hasIssue = relatedConstructions.some((c) => c.constructionStatus === 'khong_lam_duoc');
  const statusKey = hasIssue ? 'issue' : (allDone ? 'done' : 'in_progress');
  const installerName = (primary.installerId && partnerMap.get(primary.installerId)?.name)
    || (primary.usesExternalWorkers ? 'Nhân công thuê ngoài' : 'Đội nội bộ');
  const managerName = (primary.assigneeId && userMap.get(primary.assigneeId)?.fullName) || 'Chưa gán';
  const locationName = (primary.locationNodeId && locMap.get(primary.locationNodeId)?.name) || 'Điểm lắp đặt';
  const totalQty = relatedConstructions.reduce(
    (sum, task) => sum + toArray(task.items).reduce((s, it) => s + toSafeNonNegativeNumber(it?.qty), 0),
    0
  );

  return {
    id: `st-install-${primary.id}`,
    kind: 'installation',
    stepNum: 3,
    targetId: primary.id,
    code: relatedConstructions.length > 1
      ? `${primary.code} (+${relatedConstructions.length - 1})`
      : (primary.code || 'B3'),
    title: relatedConstructions.length > 1
      ? `Thi công lắp đặt (${relatedConstructions.length} phiếu)`
      : (primary.workTitle || 'Thi công lắp đặt'),
    status: statusKey,
    statusLabel: hasIssue
      ? CONSTRUCTION_STATUS_LABELS.khong_lam_duoc
      : (allDone ? 'Đã lắp & bàn giao' : CONSTRUCTION_STATUS_LABELS.dang_nhan_lam),
    tone: hasIssue ? 'rose' : (allDone ? 'emerald' : 'blue'),
    locationName,
    subLabel: `Đội thợ: ${installerName}`,
    managerName,
    dateLabel: primary.completedAt || primary.promisedHandoverAt || '',
    qty: totalQty,
    files: relatedConstructions.flatMap((c) => toArray(c.paymentCommitmentFiles)),
    items: toArray(primary.items).map((it) => ({
      sku: it?.sku || '—',
      productName: it?.productName || 'Thiết bị thi công',
      unit: it?.unit || 'SP',
      qty: toSafeNonNegativeNumber(it?.qty)
    }))
  };
}

/**
 * Build complete visual order journey report + warehouse/hub inventory view for a project.
 * @param {Record<string, any> | null | undefined} context
 */
export function buildProjectOrderTrackingReport(context) {
  if (!context || typeof context !== 'object') {
    return {
      summary: createEmptySummary(),
      orders: [],
      hubGroups: []
    };
  }

  const procurements = toArray(context.procurements).filter((p) => p && typeof p === 'object' && p.id);
  const deliveries = toArray(context.deliveries).filter((d) => d && typeof d === 'object' && d.id);
  const constructions = toArray(context.constructions).filter((c) => c && typeof c === 'object' && c.id);
  const locations = toArray(context.locations).filter(Boolean);
  const partners = toArray(context.partners).filter(Boolean);
  const users = toArray(context.users).filter(Boolean);
  const products = toArray(context.products).filter(Boolean);
  const allocations = toArray(context.allocations).filter(Boolean);

  const locMap = new Map(locations.map((l) => [l.id, l]));
  const partnerMap = new Map(partners.map((p) => [p.id, p]));
  const userMap = new Map(users.map((u) => [u.id, u]));
  const productMap = new Map(products.map((p) => [p.id, p]));
  const allocMap = new Map(allocations.map((a) => [a.id, a]));

  const hubGroupMap = new Map();
  const registerHubInventoryEntry = ({
    hubKey,
    hubName,
    hubTypeLabel,
    order,
    delivery,
    storedQty,
    storedItems,
    receiverName,
    receivedDate,
    targetSiteName,
    forwardStatusLabel
  }) => {
    if (storedQty <= 0) return;
    if (!hubGroupMap.has(hubKey)) {
      hubGroupMap.set(hubKey, {
        hubKey,
        hubName,
        hubTypeLabel,
        totalStoredQty: 0,
        receiptCount: 0,
        entries: []
      });
    }
    const group = hubGroupMap.get(hubKey);
    group.totalStoredQty += storedQty;
    group.receiptCount += 1;
    group.entries.push({
      deliveryId: delivery.id,
      deliveryCode: delivery.code || delivery.id,
      orderId: order.id,
      orderCode: order.code || order.id,
      orderTitle: order.batchName || `Đơn mua ${order.code || ''}`.trim(),
      storedQty,
      items: storedItems,
      receiverName,
      receivedDate,
      targetSiteName: targetSiteName || 'Chưa chọn điểm lắp đặt đích',
      forwardStatusLabel
    });
  };

  const summary = createEmptySummary();
  const orders = [];

  procurements.forEach((proc) => {
    const procItems = resolveItemDetailsList(proc.items, { allocMap, productMap });
    const orderedQty = procItems.reduce((sum, it) => sum + it.qty, 0);
    const buyerName = (proc.assigneeId && userMap.get(proc.assigneeId)?.fullName) || 'Chưa phân công';
    const supplierName = (proc.supplierId && partnerMap.get(proc.supplierId)?.name) || 'Chưa rõ NCC';
    const requiresInstallation = resolveBatchRequiresInstallation(proc);

    const orderDeliveries = deliveries.filter((d) => d.procurementBatchId === proc.id);
    const orderConstructions = constructions.filter(
      (c) => c.procurementBatchId === proc.id || orderDeliveries.some((d) => d.id === c.deliveryBatchId)
    );
    const consumedConstructionIds = new Set();

    let orderAtHubQty = 0;
    let orderInTransitQty = 0;
    let orderAtSiteQty = 0;
    let accountedWaveQty = 0;

    const branches = [];
    const managerNamesSet = new Set([buyerName]);
    const locationNamesSet = new Set();

    orderDeliveries.forEach((del, index) => {
      const waveNumber = index + 1;
      const delItems = resolveItemDetailsList(del.items, { allocMap, productMap });
      const { waveTotalQty, activeTempQty, effectiveSiteOrMainQty } = resolveDeliveryQuantities(del, delItems);
      accountedWaveQty += waveTotalQty;

      const receiverName = (del.assigneeId && userMap.get(del.assigneeId)?.fullName) || 'Chưa phân công';
      managerNamesSet.add(receiverName);

      const isHubDest = del.deliveryDestinationType === DESTINATION_TYPES.COMPANY_WAREHOUSE
        || del.deliveryDestinationType === DESTINATION_TYPES.OTHER_HUB;
      const isDelivered = del.status === DELIVERY_STATUS.DELIVERED;
      const waveNeedsInstall = del.requiresInstallation !== undefined
        ? Boolean(del.requiresInstallation)
        : requiresInstallation;

      const waveConstructions = orderConstructions.filter((c) => c.deliveryBatchId === del.id);
      waveConstructions.forEach((c) => consumedConstructionIds.add(c.id));

      const stations = [];
      const receiptFiles = toArray(del.handoverReceiptFiles);
      const deliveryDate = del.deliveredAt || del.plannedDeliveryAt || '';

      if (isHubDest) {
        const hubInfo = resolveHubDisplayInfo(del, locMap);
        locationNamesSet.add(hubInfo.hubName);

        const fwdStatus = del.forwardStatus || FORWARD_STATUS.PENDING;
        const isForwardDelivered = isDelivered && fwdStatus === FORWARD_STATUS.DELIVERED;
        const isForwardInTransit = isDelivered
          && !isForwardDelivered
          && (fwdStatus === FORWARD_STATUS.IN_TRANSIT || Boolean(del.forwardCarrierName));

        if (!isDelivered) {
          orderInTransitQty += waveTotalQty;
        } else if (isForwardDelivered) {
          orderAtSiteQty += waveTotalQty;
        } else if (isForwardInTransit) {
          orderInTransitQty += waveTotalQty;
        } else {
          orderAtHubQty += waveTotalQty;
        }

        // Station 1: Warehouse / Hub Station
        const hubTone = !isDelivered
          ? 'blue'
          : (isForwardDelivered ? 'slate' : 'amber');
        const hubStatusLabel = !isDelivered
          ? 'Đang chở về Kho/Tập kết'
          : (isForwardDelivered
            ? 'Đã xuất khỏi Kho'
            : (isForwardInTransit ? 'Đang xuất chuyển tiếp' : 'Đang lưu tại Kho'));

        stations.push({
          id: `st-hub-${del.id}`,
          kind: 'hub',
          stepNum: 2,
          targetId: del.id,
          ariaLabel: `Xem trạm Kho ${del.code || del.id}`,
          code: del.code || `Đợt ${waveNumber}`,
          title: hubInfo.hubTypeLabel,
          status: isDelivered ? (isForwardDelivered ? 'forwarded' : 'stored') : 'arriving',
          statusLabel: hubStatusLabel,
          tone: hubTone,
          locationName: hubInfo.hubName,
          subLabel: del.senderContactName ? `Người giao: ${del.senderContactName}` : `Phiếu nhận #${waveNumber}`,
          managerName: receiverName,
          contactName: del.receiverContactName || '',
          contactPhone: del.receiverContactPhone || '',
          dateLabel: deliveryDate,
          qty: waveTotalQty,
          files: receiptFiles,
          items: delItems
        });

        // Station 2: Forwarding to Installation Site (Step 2.1)
        const fwdSiteName = (del.forwardLocationNodeId && locMap.get(del.forwardLocationNodeId)?.name)
          || del.forwardLocationNodeId
          || '';
        if (fwdSiteName) locationNamesSet.add(fwdSiteName);
        const fwdManagerName = (del.forwardAssigneeId && userMap.get(del.forwardAssigneeId)?.fullName)
          || receiverName;
        if (fwdManagerName) managerNamesSet.add(fwdManagerName);

        stations.push({
          id: `st-fwd-${del.id}`,
          kind: 'forward',
          stepNum: 2,
          targetId: del.id,
          ariaLabel: `Xem trạm Điều chuyển ${del.code || del.id}`,
          code: `${del.code || 'B2.1'} · Điều chuyển`,
          title: isForwardDelivered ? 'Điểm lắp đặt đích' : 'Điều chuyển về Điểm LĐ',
          status: isForwardDelivered ? 'delivered' : (isForwardInTransit ? 'in_transit' : 'pending'),
          statusLabel: isForwardDelivered
            ? 'Đã tới Điểm lắp đặt'
            : (isForwardInTransit ? 'Đang vận chuyển đến điểm LĐ' : 'Chờ điều chuyển khỏi Kho'),
          tone: isForwardDelivered ? 'emerald' : (isForwardInTransit ? 'blue' : 'slate'),
          locationName: fwdSiteName || 'Chưa chọn điểm lắp đặt đích',
          subLabel: del.forwardCarrierName ? `Vận chuyển: ${del.forwardCarrierName}` : 'Chưa gán nhà xe chuyển tiếp',
          managerName: fwdManagerName,
          contactName: del.forwardCarrierName || '',
          contactPhone: del.forwardCarrierPhone || '',
          dateLabel: del.forwardPlannedAt || '',
          qty: waveTotalQty,
          files: receiptFiles,
          items: delItems
        });

        // Register in Hub Inventory if currently sitting in warehouse waiting forward
        if (isDelivered && !isForwardDelivered && !isForwardInTransit) {
          registerHubInventoryEntry({
            hubKey: hubInfo.hubKey,
            hubName: hubInfo.hubName,
            hubTypeLabel: hubInfo.hubTypeLabel,
            order: proc,
            delivery: del,
            storedQty: waveTotalQty,
            storedItems: delItems,
            receiverName,
            receivedDate: deliveryDate,
            targetSiteName: fwdSiteName,
            forwardStatusLabel: 'Đang lưu kho · Chờ điều chuyển'
          });
        }
      } else {
        // TH1: Direct to Installation Site (with optional Temp Warehouse split)
        const siteName = (del.locationNodeId && locMap.get(del.locationNodeId)?.name)
          || del.locationNodeId
          || 'Điểm lắp đặt';
        locationNamesSet.add(siteName);

        if (!isDelivered) {
          orderInTransitQty += waveTotalQty;
        } else {
          orderAtSiteQty += effectiveSiteOrMainQty;
          orderAtHubQty += activeTempQty;
        }

        stations.push({
          id: `st-site-${del.id}`,
          kind: 'site',
          stepNum: 2,
          targetId: del.id,
          ariaLabel: `Xem trạm Điểm lắp đặt ${del.code || del.id}`,
          code: del.code || `Đợt ${waveNumber}`,
          title: 'TH1 · Giao thẳng Điểm LĐ',
          status: isDelivered ? 'delivered' : 'in_transit',
          statusLabel: isDelivered ? 'Đã bàn giao tại điểm' : 'Đang giao tới điểm LĐ',
          tone: isDelivered ? 'emerald' : 'blue',
          locationName: siteName,
          subLabel: activeTempQty > 0
            ? `Nhận tại điểm: ${effectiveSiteOrMainQty} SP · Gửi kho tạm: ${activeTempQty} SP`
            : (del.receiverContactName ? `Người nhận tại điểm: ${del.receiverContactName}` : `Phiếu nhận #${waveNumber}`),
          managerName: receiverName,
          contactName: del.receiverContactName || '',
          contactPhone: del.receiverContactPhone || '',
          dateLabel: deliveryDate,
          qty: isDelivered ? effectiveSiteOrMainQty : waveTotalQty,
          files: receiptFiles,
          items: delItems
        });

        if (isDelivered && activeTempQty > 0) {
          const tempNote = String(
            del.offsiteWarehouseNote
            || delItems.find((it) => it.offsiteWarehouseNote)?.offsiteWarehouseNote
            || 'Kho tạm tại địa phương'
          ).trim();
          locationNamesSet.add(tempNote);

          stations.push({
            id: `st-temp-${del.id}`,
            kind: 'temp_hub',
            stepNum: 2,
            targetId: del.id,
            ariaLabel: `Xem trạm Kho tạm ${del.code || del.id}`,
            code: `${del.code || ''} · Kho tạm`,
            title: 'Đang gửi Kho tạm',
            status: 'stored',
            statusLabel: `Lưu kho tạm (${activeTempQty} SP)`,
            tone: 'amber',
            locationName: tempNote,
            subLabel: `Chờ chuyển nốt vào ${siteName}`,
            managerName: receiverName,
            dateLabel: deliveryDate,
            qty: activeTempQty,
            files: receiptFiles,
            items: delItems.filter((it) => !it.tempTransferred && it.tempQty > 0)
          });

          registerHubInventoryEntry({
            hubKey: `temp:${tempNote.toLowerCase()}`,
            hubName: tempNote,
            hubTypeLabel: 'Kho tạm (tách từ TH1)',
            order: proc,
            delivery: del,
            storedQty: activeTempQty,
            storedItems: delItems
              .filter((it) => !it.tempTransferred && it.tempQty > 0)
              .map((it) => ({ ...it, qty: it.tempQty })),
            receiverName,
            receivedDate: deliveryDate,
            targetSiteName: siteName,
            forwardStatusLabel: 'Đang gửi kho tạm · Chờ chuyển vào điểm LĐ'
          });
        }
      }

      // Station 3 (if requires installation): Step 3 Construction
      if (waveNeedsInstall) {
        const installStation = buildInstallationStation(waveConstructions, { locMap, partnerMap, userMap });
        if (installStation) {
          managerNamesSet.add(installStation.managerName);
          stations.push(installStation);
        } else {
          stations.push({
            id: `st-install-wait-${del.id}`,
            kind: 'installation',
            stepNum: 3,
            targetId: '',
            ariaLabel: `Xem trạm Thi công ${del.code || del.id}`,
            code: 'Bước 3 · Thi công',
            title: 'Thi công lắp đặt',
            status: 'waiting',
            statusLabel: 'Chờ giao đội thợ lắp',
            tone: 'slate',
            locationName: stations[stations.length - 1]?.locationName || 'Điểm lắp đặt',
            subLabel: 'Có yêu cầu lắp đặt',
            managerName: 'Chưa gán đội thợ',
            dateLabel: '',
            qty: waveTotalQty,
            files: [],
            items: delItems
          });
        }
      }

      branches.push({
        id: `branch-del-${del.id}`,
        kind: 'delivery_wave',
        waveNumber,
        deliveryId: del.id,
        label: `Đợt ${waveNumber} · ${del.code || ''}`.trim(),
        qty: waveTotalQty,
        stations
      });
    });

    // Attach any order-level constructions not linked to a specific deliveryBatchId
    const unlinkedConstructions = orderConstructions.filter((c) => !consumedConstructionIds.has(c.id));
    if (unlinkedConstructions.length > 0 && branches.length > 0) {
      const extraInstallStation = buildInstallationStation(unlinkedConstructions, { locMap, partnerMap, userMap });
      if (extraInstallStation) {
        managerNamesSet.add(extraInstallStation.managerName);
        branches[0].stations.push(extraInstallStation);
      }
    }

    const orderAtSupplierQty = orderDeliveries.length === 0
      ? orderedQty
      : Math.max(0, orderedQty - accountedWaveQty);

    if (orderDeliveries.length === 0 || orderAtSupplierQty > 0) {
      locationNamesSet.add(supplierName);
      branches.push({
        id: `branch-sup-${proc.id}`,
        kind: 'at_supplier',
        waveNumber: null,
        deliveryId: null,
        label: orderDeliveries.length === 0 ? 'Chưa có đợt giao nhận' : 'Phần còn lại tại NCC',
        qty: orderAtSupplierQty,
        stations: [
          {
            id: `st-sup-${proc.id}`,
            kind: 'supplier',
            stepNum: 2,
            targetId: proc.id,
            ariaLabel: `Xem trạm Chờ NCC giao ${proc.code || proc.id}`,
            code: 'Chờ NCC giao',
            title: orderDeliveries.length === 0 ? 'Chưa lập phiếu nhận hàng' : 'Còn lại chưa giao về',
            status: 'at_supplier',
            statusLabel: orderDeliveries.length === 0
              ? 'Đang ở Nhà cung cấp'
              : `Còn ${orderAtSupplierQty} SP chưa về`,
            tone: 'slate',
            locationName: supplierName,
            subLabel: proc.expectedReadyAt ? `NCC hẹn giao: ${proc.expectedReadyAt}` : 'Chờ tạo phiếu nhận ở Bước 2',
            managerName: buyerName,
            dateLabel: proc.expectedReadyAt || proc.orderedAt || '',
            qty: orderAtSupplierQty,
            files: toArray(proc.documents),
            items: procItems
          }
        ]
      });
    }

    const hasAtSupplier = orderDeliveries.length === 0 || orderAtSupplierQty > 0;
    const hasAtHub = orderAtHubQty > 0;
    const hasInTransit = orderInTransitQty > 0;
    const hasAtSite = orderAtSiteQty > 0;

    let primaryStage = ORDER_TRACKING_STAGE_FILTERS.AT_SUPPLIER;
    if (hasAtHub) {
      primaryStage = ORDER_TRACKING_STAGE_FILTERS.AT_HUB;
    } else if (hasInTransit) {
      primaryStage = ORDER_TRACKING_STAGE_FILTERS.IN_TRANSIT;
    } else if (hasAtSite && !hasAtSupplier) {
      primaryStage = ORDER_TRACKING_STAGE_FILTERS.AT_SITE;
    } else if (hasAtSite && hasAtSupplier) {
      primaryStage = ORDER_TRACKING_STAGE_FILTERS.AT_SUPPLIER;
    }

    const stageFlags = {
      [ORDER_TRACKING_STAGE_FILTERS.ALL]: true,
      [ORDER_TRACKING_STAGE_FILTERS.AT_SUPPLIER]: hasAtSupplier,
      [ORDER_TRACKING_STAGE_FILTERS.AT_HUB]: hasAtHub,
      [ORDER_TRACKING_STAGE_FILTERS.IN_TRANSIT]: hasInTransit,
      [ORDER_TRACKING_STAGE_FILTERS.AT_SITE]: hasAtSite
    };

    summary.totalOrders += 1;
    if (hasAtSupplier) summary.atSupplierOrders += 1;
    if (hasAtHub) summary.atHubOrders += 1;
    if (hasInTransit) summary.inTransitOrders += 1;
    if (hasAtSite) summary.atSiteOrders += 1;

    summary.totalOrderedQty += orderedQty;
    summary.totalAtSupplierQty += orderAtSupplierQty;
    summary.totalAtHubQty += orderAtHubQty;
    summary.totalInTransitQty += orderInTransitQty;
    summary.totalAtSiteQty += orderAtSiteQty;

    const totalAccountedForBar = Math.max(
      1,
      orderAtSiteQty + orderAtHubQty + orderInTransitQty + orderAtSupplierQty
    );

    const rootStation = {
      id: `st-root-${proc.id}`,
      kind: 'procurement',
      stepNum: 1,
      targetId: proc.id,
      ariaLabel: `Xem trạm Đặt mua ${proc.code || proc.id}`,
      code: proc.code || proc.id,
      title: 'Bước 1 · Đặt mua NCC',
      status: 'ordered',
      statusLabel: `${orderedQty.toLocaleString('vi-VN')} SP đặt mua`,
      tone: 'indigo',
      locationName: supplierName,
      subLabel: proc.expectedReadyAt ? `Hẹn giao: ${proc.expectedReadyAt}` : 'Đơn nhập mua gốc',
      managerName: buyerName,
      dateLabel: proc.orderedAt || '',
      qty: orderedQty,
      files: toArray(proc.documents),
      items: procItems
    };

    const searchHaystack = [
      proc.code,
      proc.batchName,
      supplierName,
      buyerName,
      proc.hubLocationNote,
      ...Array.from(managerNamesSet),
      ...Array.from(locationNamesSet),
      ...procItems.map((it) => `${it.sku} ${it.productName}`),
      ...orderDeliveries.map((d) => `${d.code || ''} ${d.batchName || ''} ${d.forwardCarrierName || ''}`)
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    orders.push({
      id: proc.id,
      code: proc.code || proc.id,
      title: proc.batchName || `Đơn nhập mua ${proc.code || ''}`.trim(),
      supplierName,
      buyerId: proc.assigneeId || '',
      buyerName,
      orderedAt: proc.orderedAt || '',
      expectedReadyAt: proc.expectedReadyAt || '',
      requiresInstallation,
      waveCount: orderDeliveries.length,
      quantities: {
        orderedQty,
        atSiteQty: orderAtSiteQty,
        atHubQty: orderAtHubQty,
        inTransitQty: orderInTransitQty,
        atSupplierQty: orderAtSupplierQty,
        atSitePct: Math.round((orderAtSiteQty * PERCENT_MAX) / totalAccountedForBar),
        atHubPct: Math.round((orderAtHubQty * PERCENT_MAX) / totalAccountedForBar),
        inTransitPct: Math.round((orderInTransitQty * PERCENT_MAX) / totalAccountedForBar)
      },
      primaryStage,
      stageFlags,
      rootStation,
      branches,
      managerIds: Array.from(
        new Set([
          proc.assigneeId,
          ...orderDeliveries.map((d) => d.assigneeId),
          ...orderDeliveries.map((d) => d.forwardAssigneeId),
          ...orderConstructions.map((c) => c.assigneeId)
        ].filter(Boolean))
      ),
      searchHaystack
    });
  });

  const hubGroups = Array.from(hubGroupMap.values()).sort(
    (a, b) => b.totalStoredQty - a.totalStoredQty
  );
  summary.totalHubCount = hubGroups.length;

  return {
    summary,
    orders,
    hubGroups
  };
}
