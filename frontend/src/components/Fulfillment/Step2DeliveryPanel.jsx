import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus, Upload, CheckCircle2, AlertTriangle, Warehouse, MapPin, Building2, FileText, ChevronDown, ChevronRight, FileSpreadsheet, Eye, Trash2, ArrowRightCircle, NotebookPen, Truck, Phone, UserCheck, Pencil, Search, X } from 'lucide-react';
import { DELIVERY_STATUSES, TEMP_TRANSFER_STATUSES } from '../../domain/fulfillment-delivery.js';
import {
  DELIVERY_DESTINATION_TYPES,
  formatDeliveryOrderTitle
} from '../../domain/fulfillment-procurement.js';
import {
  PARTNER_TYPES,
  getLeafLocations,
  splitPartnerContacts,
  splitLocationContacts
} from '../../domain/partners-locations.js';
import {
  buildDistributionDraftsFromBatch,
  buildStep2GroupedEntries,
  computeProcurementDeliveryBalances,
  getReadyToDistributeBatches,
  summarizeDeliveryWaveProgress
} from '../../domain/fulfillment-pull-through.js';
import { summarizeStep2DeliveryQuantities } from '../../domain/fulfillment-construction.js';
import { IMPORT_ENTITY_TYPES } from '../../domain/excel-bulk-import.js';
import { formatVnd } from '../../utils/formatters.js';
import { formatDateDdMmYyyy } from '../../utils/dateTimeDefaults.js';
import { useFileViewer } from '../../contexts/FileViewerContext.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useConfirm } from '../../contexts/ConfirmContext.jsx';
import AttachmentChip from '../Common/AttachmentChip.jsx';
import { prepareUploadedFilePayload } from '../../utils/fileStorage.js';
import SmartFileUploader from '../Common/SmartFileUploader.jsx';
import AttachmentFolderTree from '../Common/AttachmentFolderTree.jsx';
import LocationTreeSelect from '../Common/LocationTreeSelect.jsx';
import ExcelImportModal from '../Common/ExcelImportModal.jsx';
import Step2DeliveryDetailModal from './Step2DeliveryDetailModal.jsx';
import Step2HandoverReceiptBox from './Step2HandoverReceiptBox.jsx';
import PaginationBar from '../Common/PaginationBar.jsx';
import { DEFAULT_PAGE_SIZE, paginateItems } from '../../utils/pagination.js';

const FORWARD_STATUS_META = {
  pending: { label: 'Chờ chuyển đến điểm lắp đặt', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  in_transit: { label: 'Đang chuyển đến điểm lắp đặt', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  delivered: { label: 'Đã bàn giao', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
};

export default function Step2DeliveryPanel({
  project,
  procurements = [],
  deliveries,
  allocations = [],
  products = [],
  partners = [],
  locations,
  users,
  onCreateDelivery,
  onBulkImportDeliveries,
  onUpdateDelivery,
  onAddDeliveryFile,
  onDeleteDelivery,
  focusTarget = null,
  headerActionsNode = null
}) {
  const { openFileViewer } = useFileViewer();
  const { currentUser, isLeader, canEditTask, onRemoveAttachment } = useAuth();
  const confirm = useConfirm();
  const projectLocations = locations.filter((l) => l.projectId === project.id && l.active !== false);
  const leafLocations = getLeafLocations(project.id, locations);
  const activeUsers = users.filter((u) => u && u.active !== false);
  const carrierList = (partners || []).filter((p) => p && p.type === PARTNER_TYPES.CARRIER && p.active !== false);
  const supplierMap = new Map(
    (partners || []).filter((p) => p && p.type === PARTNER_TYPES.SUPPLIER).map((s) => [s.id, s])
  );
  const locMap = new Map(projectLocations.map((l) => [l.id, l]));
  const userMap = new Map(users.map((u) => [u.id, u]));
  const procMap = new Map(procurements.map((p) => [p.id, p]));
  const productMap = new Map(products.map((p) => [p.id, p]));
  const allocMap = new Map(allocations.map((a) => [a.id, a]));
  const linkedProcIds = new Set((deliveries || []).map((d) => d?.procurementBatchId).filter(Boolean));
  const pendingProcurements = (procurements || []).filter((p) => p && !linkedProcIds.has(p.id));

  const buildDefaultDeliveryTitle = (proc, itemsList = null, waveOffset = 1) => {
    if (!proc) return '';
    const existingCount = (deliveries || []).filter((d) => d?.procurementBatchId === proc.id).length;
    return `Phiếu nhận Đợt ${existingCount + waveOffset}`;
  };

  const getDriversForSupplier = (supplierId) => {
    const supplier = supplierId ? supplierMap.get(supplierId) : null;
    if (!supplier) return [];
    return splitPartnerContacts(supplier.contacts).drivers;
  };

  const getReceiversForLocation = (locationNodeId) => {
    const loc = locationNodeId ? locMap.get(locationNodeId) : null;
    if (!loc) return [];
    const { receivers, managers } = splitLocationContacts(loc.contacts);
    return [...receivers, ...managers];
  };

  const formatContactOptionValue = (contact) =>
    `${contact?.contactName || ''}||${contact?.phone || ''}`;

  const parseContactOptionValue = (value) => {
    const [contactName = '', phone = ''] = String(value || '').split('||');
    return { contactName, phone };
  };

  const formatDestinationLabel = (batch) => {
    if (!batch) return '';
    if (batch.deliveryDestinationType === 'DIRECT_TO_SITE') {
      const siteId = batch.destinationLocationNodeId || batch.directSiteNodeId || batch.locationNodeId;
      const siteName = siteId ? (locMap.get(siteId)?.name || siteId) : '';
      return siteName ? `Giao thẳng: ${siteName}` : 'Giao thẳng Điểm lắp đặt';
    }
    if (batch.deliveryDestinationType === 'COMPANY_WAREHOUSE') {
      return `Tập kết: ${batch.hubLocationNote || 'Kho chính Công ty'}`;
    }
    return batch.hubLocationNote ? `Tập kết: ${batch.hubLocationNote}` : '';
  };

  const [showCreate, setShowCreate] = useState(false);
  const [editingDelivery, setEditingDelivery] = useState(null);
  const [splitSourceDelivery, setSplitSourceDelivery] = useState(null);
  const [createReceipts, setCreateReceipts] = useState([]);
  const [showImport, setShowImport] = useState(false);
  const [distributeBatch, setDistributeBatch] = useState(null);
  const [distAssigneeId, setDistAssigneeId] = useState(users[0]?.id || '');
  const [distPlannedAt, setDistPlannedAt] = useState(new Date().toISOString().slice(0, 10));
  const [distRows, setDistRows] = useState([]);
  const [distReceipts, setDistReceipts] = useState([]);
  const [expandedCardIds, setExpandedCardIds] = useState(() => new Set());
  const [expandedGroupIds, setExpandedGroupIds] = useState(() => new Set());
  const toggleExpandGroup = (groupKey) => {
    setExpandedGroupIds((prev) => {
      const next = new Set(prev);
      if (next.has(groupKey)) next.delete(groupKey);
      else next.add(groupKey);
      return next;
    });
  };
  const toggleExpandCard = (delId) => {
    setExpandedCardIds((prev) => {
      const next = new Set(prev);
      if (next.has(delId)) next.delete(delId);
      else next.add(delId);
      return next;
    });
  };
  const [detailDeliveryId, setDetailDeliveryId] = useState(null);
  const [detailGroupKey, setDetailGroupKey] = useState(null);
  const [expandedIds, setExpandedIds] = useState(() => new Set());
  const [expandedPendingIds, setExpandedPendingIds] = useState(() => new Set());
  const [expandedReceiptIds, setExpandedReceiptIds] = useState(() => new Set());
  const toggleReceiptExpand = (delId) => {
    setExpandedReceiptIds((prev) => {
      const next = new Set(prev);
      if (next.has(delId)) next.delete(delId);
      else next.add(delId);
      return next;
    });
  };
  const [pendingDraftContacts, setPendingDraftContacts] = useState({});
  const [inlineContactEdit, setInlineContactEdit] = useState(null);
  const [itemSplits, setItemSplits] = useState([]);
  const [hasTempSplit, setHasTempSplit] = useState(false);
  const [editingForward, setEditingForward] = useState(null);
  const [forwardForm, setForwardForm] = useState({
    forwardCarrierId: '',
    forwardCarrierName: '',
    forwardCarrierPhone: '',
    forwardAssigneeId: '',
    forwardLocationNodeId: '',
    forwardShippingCost: 0,
    forwardPlannedAt: '',
    forwardStatus: 'pending',
    forwardNote: ''
  });
  const [errorMsg, setErrorMsg] = useState('');
  const [headerSearch, setHeaderSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

  const unifiedEntries = useMemo(() => {
    const allGrouped = buildStep2GroupedEntries({
      procurements,
      deliveries
    });

    const matchesProc = (p, q) => {
      if (!p) return false;
      const supplierName = supplierMap.get(p.supplierId)?.name || '';
      const itemText = (Array.isArray(p.items) ? p.items : [])
        .map((it) => `${it.sku || ''} ${it.productName || ''} ${it.note || ''}`)
        .join(' ');
      return [p.code, p.batchName, p.note, p.routeNote, p.hubLocationNote, supplierName, itemText]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q);
    };

    const matchesDel = (d, linkedProc, q) => {
      if (!d) return false;
      const locName = locMap.get(d.locationNodeId)?.name || '';
      const delItemText = (Array.isArray(d.items) ? d.items : [])
        .map((it) => {
          const al = it.allocationId ? allocMap.get(it.allocationId) : null;
          const prod = (al?.productId && productMap.get(al.productId)) || (it.productId && productMap.get(it.productId));
          return `${it.sku || prod?.sku || ''} ${it.productName || prod?.name || ''} ${it.offsiteWarehouseNote || ''}`;
        })
        .join(' ');
      const procItemText = (Array.isArray(linkedProc?.items) ? linkedProc.items : [])
        .map((it) => `${it.sku || ''} ${it.productName || ''} ${it.note || ''}`)
        .join(' ');
      return [
        d.code,
        d.batchName,
        d.incidentNote,
        d.offsiteWarehouseNote,
        d.forwardNote,
        locName,
        linkedProc?.code,
        linkedProc?.batchName,
        delItemText,
        procItemText
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q);
    };

    const q = headerSearch.trim().toLowerCase();
    if (!q) return allGrouped;
    return allGrouped.filter((entry) => {
      if (entry.proc && matchesProc(entry.proc, q)) return true;
      return (entry.waves || []).some((d) => matchesDel(d, entry.proc || (d.procurementBatchId ? procMap.get(d.procurementBatchId) : null), q));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [procurements, deliveries, headerSearch, partners, locations, products, allocations]);

  const paginatedEntries = useMemo(
    () => paginateItems(unifiedEntries, page, pageSize),
    [unifiedEntries, page, pageSize]
  );

  useEffect(() => {
    setPage(1);
  }, [headerSearch]);

  useEffect(() => {
    if (!focusTarget?.targetId) return;
    const idx = unifiedEntries.findIndex((e) =>
      e.proc?.id === focusTarget.targetId || (e.waves || []).some((w) => w.id === focusTarget.targetId)
    );
    if (idx >= 0) {
      const nextPage = Math.floor(idx / pageSize) + 1;
      setPage((prev) => (prev === nextPage ? prev : nextPage));
      const targetEntry = unifiedEntries[idx];
      if (targetEntry?.kind === 'group' && targetEntry.hasWaves && (targetEntry.waves || []).some((w) => w.id === focusTarget.targetId)) {
        setExpandedGroupIds((prev) => {
          if (prev.has(targetEntry.key)) return prev;
          const next = new Set(prev);
          next.add(targetEntry.key);
          return next;
        });
      }
    }
    const timer = setTimeout(() => {
      const el = document.getElementById(`del-card-${focusTarget.targetId}`);
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 50);
    return () => clearTimeout(timer);
  }, [focusTarget?.targetId, focusTarget?.stamp, unifiedEntries, pageSize]);
  const readyHubBatches = getReadyToDistributeBatches(procurements, deliveries);
  const detailDelivery = detailDeliveryId ? deliveries.find((d) => d.id === detailDeliveryId) || null : null;

  const handleOpenDistribute = (batch) => {
    setErrorMsg('');
    const drafts = buildDistributionDraftsFromBatch(batch, allocations, leafLocations, deliveries);
    setDistBatch(batch);
    setDistAssigneeId(batch.assigneeId || users[0]?.id || '');
    setDistPlannedAt(new Date().toISOString().slice(0, 10));
    setDistReceipts([]);
    setDistRows(
      drafts.map((d, idx) => ({
        key: `${Date.now()}-${idx}`,
        locationNodeId: d.locationNodeId || leafLocations[0]?.id || '',
        shippingCost: 0,
        hasOffsiteException: false,
        offsiteStoredQty: '',
        offsiteWarehouseNote: '',
        items: d.items || []
      }))
    );
  };

  const setDistBatch = (b) => setDistributeBatch(b);

  const handleAddDistRow = () => {
    setDistRows((prev) => [
      ...prev,
      {
        key: `${Date.now()}-${prev.length}`,
        locationNodeId: leafLocations[prev.length % Math.max(leafLocations.length, 1)]?.id || '',
        shippingCost: 0,
        hasOffsiteException: false,
        offsiteStoredQty: '',
        offsiteWarehouseNote: '',
        items: []
      }
    ]);
  };

  const handleUpdateDistRow = (key, patch) => {
    setDistRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  };

  const handleRemoveDistRow = (key) => {
    setDistRows((prev) => (prev.length > 1 ? prev.filter((r) => r.key !== key) : prev));
  };

  const handleSubmitDistribution = async (e) => {
    e.preventDefault();
    if (!distributeBatch) return;
    setErrorMsg('');
    try {
      const validRows = distRows.filter((r) => r.locationNodeId);
      if (validRows.length === 0) {
        setErrorMsg('Vui lòng chọn ít nhất 1 điểm nhỏ nhận hàng.');
        return;
      }
      const existingCodes = new Set(deliveries.map((d) => String(d.code || '').toUpperCase()));
      let seq = deliveries.length + 1;
      const payloadRows = [];

      for (let i = 0; i < validRows.length; i += 1) {
        const r = validRows[i];
        const rowTotalQty = (r.items || []).reduce((sum, it) => sum + Math.max(1, Number(it.totalDeliveredQty) || 1), 0);
        const rawOffQty = r.hasOffsiteException ? Math.max(0, Number(r.offsiteStoredQty) || 0) : 0;
        if (r.hasOffsiteException && rawOffQty <= 0) {
          setErrorMsg('Vui lòng nhập số lượng gửi nhờ lớn hơn 0.');
          return;
        }
        if (r.hasOffsiteException && !r.offsiteWarehouseNote.trim()) {
          setErrorMsg('Vui lòng ghi rõ nơi gửi nhờ / lý do khi điểm nhỏ không đáp ứng được.');
          return;
        }
        const cappedOffQty = rowTotalQty > 0 ? Math.min(rowTotalQty, rawOffQty) : rawOffQty;
        const offPct = r.hasOffsiteException
          ? (rowTotalQty > 0 ? Math.min(100, Math.max(1, Math.round((cappedOffQty / rowTotalQty) * 100))) : 100)
          : 0;
        const sitePct = 100 - offPct;
        let remainingOff = cappedOffQty;
        const rowItems = (r.items || []).map((it, idx, arr) => {
          const total = Math.max(1, Number(it.totalDeliveredQty) || 1);
          const offQty = !r.hasOffsiteException
            ? 0
            : (idx === arr.length - 1
              ? Math.min(total, remainingOff)
              : Math.min(total, Math.round((total * cappedOffQty) / Math.max(1, rowTotalQty))));
          remainingOff = Math.max(0, remainingOff - offQty);
          return {
            allocationId: it.allocationId || null,
            productId: it.productId || null,
            totalDeliveredQty: total,
            siteReceivedQty: total - offQty,
            offsiteStoredQty: offQty,
            offsiteWarehouseNote: offQty > 0 ? r.offsiteWarehouseNote.trim() : ''
          };
        });
        let nextCode = `GN-${project.code}-${String(seq).padStart(2, '0')}`;
        while (existingCodes.has(nextCode.toUpperCase())) {
          seq += 1;
          nextCode = `GN-${project.code}-${String(seq).padStart(2, '0')}`;
        }
        existingCodes.add(nextCode.toUpperCase());
        seq += 1;

        payloadRows.push({
          code: nextCode,
          procurementBatchId: distributeBatch.id,
          batchName: buildDefaultDeliveryTitle(distributeBatch, rowItems, i + 1),
          requiresInstallation: distributeBatch.requiresInstallation !== false,
          assigneeId: distAssigneeId || users[0]?.id || '',
          locationNodeId: r.locationNodeId,
          plannedDeliveryAt: distPlannedAt || null,
          siteReceivedPercent: sitePct,
          offsiteStoredPercent: offPct,
          offsiteWarehouseNote: offPct > 0 ? r.offsiteWarehouseNote.trim() : '',
          shippingCost: Number(r.shippingCost || 0),
          extraCosts: [],
          handoverReceiptFiles: distReceipts,
          items: rowItems
        });
      }

      if (onBulkImportDeliveries) {
        await onBulkImportDeliveries(payloadRows);
      } else {
        for (const payload of payloadRows) {
          await onCreateDelivery(payload);
        }
      }
      setDistReceipts([]);
      setDistributeBatch(null);
    } catch (err) {
      setErrorMsg(err.message || 'Không thể phân phát lô hàng.');
    }
  };
  const [form, setForm] = useState({
    code: `GN-${project.code}-${String(deliveries.length + 1).padStart(2, '0')}`,
    procurementBatchId: procurements[0]?.id || '',
    batchName: procurements[0]?.batchName || '',
    requiresInstallation: procurements[0] ? procurements[0].requiresInstallation !== false : true,
    assigneeId: users[0]?.id || '',
    deliveryDestinationType: procurements[0]?.deliveryDestinationType || DELIVERY_DESTINATION_TYPES.DIRECT_TO_SITE,
    locationNodeId: procurements[0]?.destinationLocationNodeId || leafLocations[0]?.id || '',
    hubLocationNote: procurements[0]?.hubLocationNote || 'Kho chính Công ty',
    senderContactName: '',
    senderContactPhone: '',
    receiverContactName: '',
    receiverContactPhone: '',
    plannedDeliveryAt: new Date().toISOString().slice(0, 10),
    offsiteWarehouseNote: '',
    incidentNote: '',
    shippingCost: 0,
    extraCostName: '',
    extraCostAmount: 0
  });

  const buildSplitsForProc = (proc, editingDel = null) => {
    if (!proc || !Array.isArray(proc.items) || proc.items.length === 0) return [];
    const otherDeliveries = editingDel
      ? (deliveries || []).filter((d) => d && d.id !== editingDel.id)
      : (deliveries || []);
    const balances = computeProcurementDeliveryBalances(proc, otherDeliveries);
    const editItems = Array.isArray(editingDel?.items) ? editingDel.items : [];

    return balances.map((b) => {
      const prod = b.productId ? productMap.get(b.productId) : null;
      const existingRow = editingDel
        ? editItems.find((x) => (b.allocationId && x.allocationId === b.allocationId) || (b.productId && x.productId === b.productId))
        : null;
      const initialQty = existingRow
        ? Math.min(b.remainingQty, Math.max(0, Number(existingRow.totalDeliveredQty ?? existingRow.qty ?? 0)))
        : b.remainingQty;
      const initialOff = existingRow ? Math.min(initialQty, Math.max(0, Number(existingRow.offsiteStoredQty || 0))) : 0;
      return {
        allocationId: b.allocationId,
        productId: b.productId,
        sku: b.sku || prod?.sku || '',
        productName: b.productName || prod?.name || 'Sản phẩm',
        unit: b.unit || prod?.unit || 'Chiếc',
        orderedQty: b.orderedQty,
        alreadyDeliveredQty: b.alreadyDeliveredQty,
        remainingQty: b.remainingQty,
        totalDeliveredQty: initialQty,
        siteReceivedQty: initialQty - initialOff,
        offsiteStoredQty: initialOff,
        offsiteWarehouseNote: existingRow?.offsiteWarehouseNote || '',
        tempTransferStatus: existingRow?.tempTransferStatus || TEMP_TRANSFER_STATUSES.NONE
      };
    });
  };

  const toggleExpand = (delId) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(delId)) next.delete(delId);
      else next.add(delId);
      return next;
    });
  };

  const togglePendingExpand = (procId) => {
    setExpandedPendingIds((prev) => {
      const next = new Set(prev);
      if (next.has(procId)) next.delete(procId);
      else next.add(procId);
      return next;
    });
  };

  const generateNextDeliveryCode = () => {
    const existingCodes = new Set((deliveries || []).map((d) => d?.code).filter(Boolean));
    let seq = (deliveries || []).length + 1;
    let candidate = `GN-${project.code}-${String(seq).padStart(2, '0')}`;
    while (existingCodes.has(candidate)) {
      seq += 1;
      candidate = `GN-${project.code}-${String(seq).padStart(2, '0')}`;
    }
    return candidate;
  };

  const handleQuickAssignPendingProc = async (proc, nextAssigneeId) => {
    if (!proc || !nextAssigneeId) return;
    setErrorMsg('');
    try {
      const drivers = getDriversForSupplier(proc.supplierId);
      const receivers = getReceiversForLocation(proc.destinationLocationNodeId);
      const draft = pendingDraftContacts[proc.id] || {};
      const defaultDriver = drivers[0] || null;
      const defaultReceiver = receivers[0] || null;
      const destType = proc.deliveryDestinationType || DELIVERY_DESTINATION_TYPES.DIRECT_TO_SITE;
      const payloadItems = buildSplitsForProc(proc).map((sp) => ({
        allocationId: sp.allocationId,
        productId: sp.productId,
        productName: sp.productName,
        totalDeliveredQty: Number(sp.totalDeliveredQty),
        siteReceivedQty: Number(sp.totalDeliveredQty),
        offsiteStoredQty: 0,
        offsiteWarehouseNote: '',
        tempTransferStatus: TEMP_TRANSFER_STATUSES.NONE
      }));
      await onCreateDelivery({
        code: generateNextDeliveryCode(),
        procurementBatchId: proc.id,
        batchName: buildDefaultDeliveryTitle(proc, payloadItems),
        requiresInstallation: proc.requiresInstallation !== false,
        assigneeId: nextAssigneeId,
        deliveryDestinationType: destType,
        locationNodeId: proc.destinationLocationNodeId || null,
        hubLocationNote: proc.hubLocationNote || (destType === DELIVERY_DESTINATION_TYPES.COMPANY_WAREHOUSE ? 'Kho chính Công ty' : ''),
        senderContactName: (draft.senderContactName ?? defaultDriver?.contactName ?? '').trim(),
        senderContactPhone: (draft.senderContactPhone ?? defaultDriver?.phone ?? '').trim(),
        receiverContactName: (draft.receiverContactName ?? defaultReceiver?.contactName ?? '').trim(),
        receiverContactPhone: (draft.receiverContactPhone ?? defaultReceiver?.phone ?? '').trim(),
        plannedDeliveryAt: null,
        offsiteWarehouseNote: '',
        incidentNote: '',
        shippingCost: 0,
        extraCosts: [],
        handoverReceiptFiles: [],
        items: payloadItems
      });
    } catch (err) {
      setErrorMsg(err.message || 'Không thể giao nhận đơn hàng từ Bước 1.');
    }
  };

  const handleOpenCreate = (preselectedProc = null) => {
    setErrorMsg('');
    setEditingDelivery(null);
    setSplitSourceDelivery(null);
    const targetProc = preselectedProc && preselectedProc.id ? preselectedProc : (pendingProcurements[0] || procurements[0] || null);
    const inheritedDestType = targetProc?.deliveryDestinationType || DELIVERY_DESTINATION_TYPES.DIRECT_TO_SITE;
    const defaultDriver = targetProc ? getDriversForSupplier(targetProc.supplierId)[0] : null;
    const defaultReceiver = targetProc ? getReceiversForLocation(targetProc.destinationLocationNodeId)[0] : null;
    setItemSplits(buildSplitsForProc(targetProc));
    setHasTempSplit(false);
    setForm((prev) => ({
      ...prev,
      code: generateNextDeliveryCode(),
      assigneeId: (!isLeader && currentUser?.id) ? currentUser.id : (targetProc?.assigneeId || prev.assigneeId || users[0]?.id || ''),
      deliveryDestinationType: inheritedDestType,
      locationNodeId: targetProc?.destinationLocationNodeId || prev.locationNodeId || leafLocations[0]?.id || '',
      hubLocationNote: targetProc?.hubLocationNote || (inheritedDestType === DELIVERY_DESTINATION_TYPES.COMPANY_WAREHOUSE ? 'Kho chính Công ty' : ''),
      procurementBatchId: targetProc?.id || '',
      batchName: targetProc ? buildDefaultDeliveryTitle(targetProc, targetProc.items) : '',
      requiresInstallation: targetProc ? targetProc.requiresInstallation !== false : true,
      senderContactName: defaultDriver?.contactName || '',
      senderContactPhone: defaultDriver?.phone || '',
      receiverContactName: defaultReceiver?.contactName || '',
      receiverContactPhone: defaultReceiver?.phone || '',
      offsiteWarehouseNote: '',
      incidentNote: '',
      shippingCost: 0,
      extraCostName: '',
      extraCostAmount: 0
    }));
    setCreateReceipts([]);
    setShowCreate(true);
  };

  const handleOpenEdit = (del) => {
    if (!del) return;
    setErrorMsg('');
    const linkedProc = del.procurementBatchId ? procMap.get(del.procurementBatchId) : null;
    const existingItems = linkedProc
      ? buildSplitsForProc(linkedProc, del)
      : (Array.isArray(del.items) ? del.items.map((it) => {
        const total = Number(it.totalDeliveredQty || 0);
        const off = Number(it.offsiteStoredQty || 0);
        return {
          allocationId: it.allocationId || null,
          productId: it.productId || null,
          productName: it.productName || 'Sản phẩm',
          orderedQty: total,
          alreadyDeliveredQty: 0,
          remainingQty: total,
          totalDeliveredQty: total,
          siteReceivedQty: it.siteReceivedQty !== undefined && it.siteReceivedQty !== null ? Number(it.siteReceivedQty) : Math.max(0, total - off),
          offsiteStoredQty: off,
          offsiteWarehouseNote: it.offsiteWarehouseNote || '',
          tempTransferStatus: it.tempTransferStatus || TEMP_TRANSFER_STATUSES.NONE
        };
      }) : []);
    const hasOffsite = existingItems.some((sp) => Number(sp.offsiteStoredQty || 0) > 0);
    const firstExtra = Array.isArray(del.extraCosts) && del.extraCosts.length > 0 ? del.extraCosts[0] : null;

    setEditingDelivery(del);
    setSplitSourceDelivery(null);
    setItemSplits(existingItems);
    setHasTempSplit(hasOffsite);
    setForm((prev) => ({
      ...prev,
      code: del.code || '',
      assigneeId: del.assigneeId || users[0]?.id || '',
      deliveryDestinationType: del.deliveryDestinationType || DELIVERY_DESTINATION_TYPES.DIRECT_TO_SITE,
      locationNodeId: del.locationNodeId || linkedProc?.destinationLocationNodeId || '',
      hubLocationNote: del.hubLocationNote || '',
      procurementBatchId: del.procurementBatchId || '',
      batchName: del.batchName || linkedProc?.batchName || '',
      requiresInstallation: del.requiresInstallation !== false,
      senderContactName: del.senderContactName || '',
      senderContactPhone: del.senderContactPhone || '',
      receiverContactName: del.receiverContactName || '',
      receiverContactPhone: del.receiverContactPhone || '',
      offsiteWarehouseNote: del.offsiteWarehouseNote || '',
      incidentNote: del.incidentNote || '',
      shippingCost: Number(del.shippingCost || 0),
      extraCostName: firstExtra?.name || '',
      extraCostAmount: Number(firstExtra?.amount || 0)
    }));
    setCreateReceipts([]);
    setShowCreate(true);
  };

  const handleSelectProcurement = (procId) => {
    const selected = procMap.get(procId);
    if (selected) {
      const destType = selected.deliveryDestinationType || DELIVERY_DESTINATION_TYPES.DIRECT_TO_SITE;
      const defaultDriver = getDriversForSupplier(selected.supplierId)[0] || null;
      const defaultReceiver = getReceiversForLocation(selected.destinationLocationNodeId)[0] || null;
      setItemSplits(buildSplitsForProc(selected));
      setForm((prev) => ({
        ...prev,
        procurementBatchId: procId,
        batchName: buildDefaultDeliveryTitle(selected, selected.items),
        deliveryDestinationType: destType,
        locationNodeId: selected.destinationLocationNodeId || (destType === DELIVERY_DESTINATION_TYPES.DIRECT_TO_SITE ? (leafLocations[0]?.id || '') : ''),
        hubLocationNote: selected.hubLocationNote || (destType === DELIVERY_DESTINATION_TYPES.COMPANY_WAREHOUSE ? 'Kho chính Công ty' : ''),
        requiresInstallation: selected.requiresInstallation !== false,
        senderContactName: defaultDriver?.contactName || prev.senderContactName,
        senderContactPhone: defaultDriver?.phone || prev.senderContactPhone,
        receiverContactName: defaultReceiver?.contactName || prev.receiverContactName,
        receiverContactPhone: defaultReceiver?.phone || prev.receiverContactPhone
      }));
      return;
    }
    setItemSplits([]);
    setForm((prev) => ({ ...prev, procurementBatchId: '' }));
  };

  const handleOpenSplitWave = (del, linkedProc = null) => {
    if (!del) return;
    setErrorMsg('');
    setEditingDelivery(null);
    setSplitSourceDelivery(del);
    const proc = linkedProc || (del.procurementBatchId ? procMap.get(del.procurementBatchId) : null);
    const sourceItems = Array.isArray(del.items) ? del.items : [];
    const autoDefaultSingleSplit = sourceItems.length === 1 && Number(sourceItems[0]?.totalDeliveredQty || 0) >= 2;
    const splits = sourceItems.map((it) => {
      const avail = Number(it.totalDeliveredQty || 0);
      const suggestedSplit = autoDefaultSingleSplit ? Math.max(1, Math.floor(avail / 2)) : 0;
      return {
        allocationId: it.allocationId || null,
        productId: it.productId || null,
        productName: it.productName || 'Sản phẩm',
        sku: productMap.get(it.productId)?.sku || '',
        orderedQty: avail,
        alreadyDeliveredQty: 0,
        remainingQty: avail,
        totalDeliveredQty: suggestedSplit,
        siteReceivedQty: suggestedSplit,
        offsiteStoredQty: 0,
        offsiteWarehouseNote: '',
        tempTransferStatus: TEMP_TRANSFER_STATUSES.NONE
      };
    });
    const inheritedDestType = del.deliveryDestinationType || proc?.deliveryDestinationType || DELIVERY_DESTINATION_TYPES.DIRECT_TO_SITE;
    const defaultDriver = proc ? getDriversForSupplier(proc.supplierId)[0] : null;
    const defaultReceiver = proc ? getReceiversForLocation(del.locationNodeId || proc.destinationLocationNodeId)[0] : null;
    setItemSplits(splits);
    setHasTempSplit(false);
    setForm((prev) => ({
      ...prev,
      code: generateNextDeliveryCode(),
      assigneeId: (!isLeader && currentUser?.id) ? currentUser.id : (del.assigneeId || proc?.assigneeId || prev.assigneeId || users[0]?.id || ''),
      deliveryDestinationType: inheritedDestType,
      locationNodeId: del.locationNodeId || proc?.destinationLocationNodeId || prev.locationNodeId || leafLocations[0]?.id || '',
      hubLocationNote: del.hubLocationNote || proc?.hubLocationNote || (inheritedDestType === DELIVERY_DESTINATION_TYPES.COMPANY_WAREHOUSE ? 'Kho chính Công ty' : ''),
      procurementBatchId: proc?.id || del.procurementBatchId || '',
      batchName: proc ? buildDefaultDeliveryTitle(proc, proc.items) : (del.batchName || ''),
      requiresInstallation: del.requiresInstallation !== undefined ? del.requiresInstallation : (proc ? proc.requiresInstallation !== false : true),
      senderContactName: del.senderContactName || defaultDriver?.contactName || '',
      senderContactPhone: del.senderContactPhone || defaultDriver?.phone || '',
      receiverContactName: del.receiverContactName || defaultReceiver?.contactName || '',
      receiverContactPhone: del.receiverContactPhone || defaultReceiver?.phone || '',
      offsiteWarehouseNote: '',
      incidentNote: '',
      shippingCost: 0,
      extraCostName: '',
      extraCostAmount: 0
    }));
    setCreateReceipts([]);
    setShowCreate(true);
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (form.deliveryDestinationType === DELIVERY_DESTINATION_TYPES.DIRECT_TO_SITE && !form.locationNodeId) {
      setErrorMsg('TH1 (Chở thẳng điểm lắp đặt) bắt buộc chọn Điểm lắp đặt trên Cây địa điểm.');
      return;
    }
    if (form.deliveryDestinationType === DELIVERY_DESTINATION_TYPES.OTHER_HUB && !form.hubLocationNote.trim()) {
      setErrorMsg('TH3 (Điểm tập kết khác) bắt buộc nhập tên / địa chỉ điểm tập kết.');
      return;
    }
    try {
      const remainingExtras = editingDelivery && Array.isArray(editingDelivery.extraCosts) && editingDelivery.extraCosts.length > 1
        ? editingDelivery.extraCosts.slice(1)
        : [];
      const extraCosts = form.extraCostName.trim()
        ? [{ name: form.extraCostName.trim(), amount: Number(form.extraCostAmount || 0) }, ...remainingExtras]
        : remainingExtras;
      const activeSplits = itemSplits.filter((sp) => Number(sp.totalDeliveredQty || 0) > 0);
      if (itemSplits.length > 0 && activeSplits.length === 0) {
        setErrorMsg('Vui lòng nhập số lượng nhận lớn hơn 0 cho ít nhất 1 sản phẩm.');
        return;
      }
      const payloadItems = activeSplits.map((sp) => {
        const offQty = Number(sp.offsiteStoredQty || 0);
        const siteQty = Number(sp.siteReceivedQty || 0);
        return {
          allocationId: sp.allocationId,
          productId: sp.productId,
          productName: sp.productName,
          totalDeliveredQty: Number(sp.totalDeliveredQty),
          siteReceivedQty: siteQty,
          offsiteStoredQty: offQty,
          offsiteWarehouseNote: offQty > 0 ? (sp.offsiteWarehouseNote?.trim() || form.offsiteWarehouseNote.trim() || 'Kho tạm') : '',
          tempTransferStatus: offQty > 0 ? (sp.tempTransferStatus || TEMP_TRANSFER_STATUSES.IN_TEMP_WAREHOUSE) : TEMP_TRANSFER_STATUSES.NONE
        };
      });
      const linkedProc = form.procurementBatchId ? procMap.get(form.procurementBatchId) : null;
      const resolvedBatchName = form.batchName.trim()
        || (linkedProc ? buildDefaultDeliveryTitle(linkedProc, payloadItems) : '')
        || formatDeliveryOrderTitle({ items: payloadItems, waveNumber: 1 })
        || `Giao nhận ${form.code}`;
      if (editingDelivery) {
        const nextStatusAfterEdit = editingDelivery.status === DELIVERY_STATUSES.SCHEDULED
          ? DELIVERY_STATUSES.IN_DELIVERY
          : editingDelivery.status;
        await onUpdateDelivery(editingDelivery.id, {
          procurementBatchId: form.procurementBatchId || null,
          batchName: resolvedBatchName,
          status: nextStatusAfterEdit,
          requiresInstallation: form.requiresInstallation,
          assigneeId: form.assigneeId,
          deliveryDestinationType: form.deliveryDestinationType,
          locationNodeId: form.deliveryDestinationType === DELIVERY_DESTINATION_TYPES.DIRECT_TO_SITE ? form.locationNodeId : (form.locationNodeId || null),
          hubLocationNote: form.deliveryDestinationType === DELIVERY_DESTINATION_TYPES.COMPANY_WAREHOUSE
            ? (form.hubLocationNote.trim() || 'Kho chính Công ty')
            : form.hubLocationNote.trim(),
          senderContactName: form.senderContactName.trim(),
          senderContactPhone: form.senderContactPhone.trim(),
          receiverContactName: form.receiverContactName.trim(),
          receiverContactPhone: form.receiverContactPhone.trim(),
          offsiteWarehouseNote: form.offsiteWarehouseNote,
          incidentNote: form.incidentNote,
          shippingCost: Number(form.shippingCost || 0),
          extraCosts,
          items: payloadItems
        });
        setEditingDelivery(null);
        setShowCreate(false);
        return;
      }
      if (splitSourceDelivery) {
        const splitMap = new Map(
          activeSplits.map((sp) => [
            String(sp.allocationId || sp.productId || sp.productName || ''),
            Number(sp.totalDeliveredQty || 0)
          ])
        );
        const updatedSourceItems = (splitSourceDelivery.items || [])
          .map((it) => {
            const key = String(it.allocationId || it.productId || it.productName || '');
            const splitOut = Number(splitMap.get(key) || 0);
            const oldTotal = Number(it.totalDeliveredQty || 0);
            const nextTotal = Math.max(0, oldTotal - splitOut);
            if (nextTotal === 0) return null;
            const oldOff = Number(it.offsiteStoredQty || 0);
            const nextOff = Math.min(nextTotal, oldOff);
            return {
              ...it,
              totalDeliveredQty: nextTotal,
              siteReceivedQty: Math.max(0, nextTotal - nextOff),
              offsiteStoredQty: nextOff
            };
          })
          .filter(Boolean);
        const remainingSourceUnits = updatedSourceItems.reduce((sum, it) => sum + Number(it.totalDeliveredQty || 0), 0);
        if (remainingSourceUnits <= 0) {
          setErrorMsg('Không thể tách hết 100% sang đợt mới (đợt gốc phải giữ lại ít nhất 1 sản phẩm).');
          return;
        }
        await onUpdateDelivery(splitSourceDelivery.id, { items: updatedSourceItems });
      }
      await onCreateDelivery({
        code: form.code,
        procurementBatchId: form.procurementBatchId || null,
        batchName: resolvedBatchName,
        status: DELIVERY_STATUSES.IN_DELIVERY,
        requiresInstallation: form.requiresInstallation,
        assigneeId: form.assigneeId,
        deliveryDestinationType: form.deliveryDestinationType,
        locationNodeId: form.deliveryDestinationType === DELIVERY_DESTINATION_TYPES.DIRECT_TO_SITE ? form.locationNodeId : (form.locationNodeId || null),
        hubLocationNote: form.deliveryDestinationType === DELIVERY_DESTINATION_TYPES.COMPANY_WAREHOUSE
          ? (form.hubLocationNote.trim() || 'Kho chính Công ty')
          : form.hubLocationNote.trim(),
        senderContactName: form.senderContactName.trim(),
        senderContactPhone: form.senderContactPhone.trim(),
        receiverContactName: form.receiverContactName.trim(),
        receiverContactPhone: form.receiverContactPhone.trim(),
        plannedDeliveryAt: form.plannedDeliveryAt || null,
        offsiteWarehouseNote: form.offsiteWarehouseNote,
        incidentNote: form.incidentNote,
        shippingCost: Number(form.shippingCost || 0),
        extraCosts,
        handoverReceiptFiles: createReceipts,
        items: payloadItems
      });
      if (form.procurementBatchId) {
        setExpandedGroupIds((prev) => {
          const groupKey = `group-${form.procurementBatchId}`;
          if (prev.has(groupKey)) return prev;
          const next = new Set(prev);
          next.add(groupKey);
          return next;
        });
      }
      setSplitSourceDelivery(null);
      setCreateReceipts([]);
      setShowCreate(false);
    } catch (err) {
      setErrorMsg(err.message || 'Không thể tạo đợt giao nhận.');
    }
  };

  const handleMarkItemTransferredToSite = async (delivery, itemIndex) => {
    setErrorMsg('');
    try {
      const nextItems = (delivery.items || []).map((it, idx) =>
        idx === itemIndex
          ? { ...it, tempTransferStatus: TEMP_TRANSFER_STATUSES.TRANSFERRED_TO_SITE }
          : it
      );
      await onUpdateDelivery(delivery.id, { items: nextItems });
    } catch (err) {
      setErrorMsg(err.message || 'Không thể cập nhật trạng thái chuyển kho tạm.');
    }
  };

  const buildSingleReceiptPayload = async (file, { relativePath } = {}) => {
    const payload = await prepareUploadedFilePayload(file, {
      uploadedBy: currentUser?.id || users[0]?.id,
      uploadedByName: currentUser?.fullName || '',
      relativePath: relativePath || ''
    });
    return {
      ...payload,
      id: payload.id || payload.fileId || `att-del-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      approvalStatus: 'pending'
    };
  };

  const handleUploadReceiptFile = async (batchId, file, meta) => {
    setErrorMsg('');
    try {
      const payload = await buildSingleReceiptPayload(file, meta);
      await onAddDeliveryFile(batchId, payload);
      return payload;
    } catch (err) {
      setErrorMsg(err.message || 'Không thể tải Biên bản bàn giao.');
      throw err;
    }
  };

  const handleModalReceiptFile = async (file, meta, setter) => {
    setErrorMsg('');
    try {
      const payload = await buildSingleReceiptPayload(file, meta);
      setter((prev) => [...prev, payload]);
      return payload;
    } catch (err) {
      setErrorMsg(err.message || 'Không thể tải Biên bản bàn giao.');
      throw err;
    }
  };

  const handleMarkDelivered = async (batch) => {
    setErrorMsg('');
    try {
      await onUpdateDelivery(batch.id, {
        status: DELIVERY_STATUSES.DELIVERED,
        deliveredAt: batch.deliveredAt || new Date().toISOString().slice(0, 10)
      });
    } catch (err) {
      setErrorMsg(err.message || 'Không thể chốt giao nhận.');
    }
  };

  const handleMarkForwardDelivered = async (batch) => {
    setErrorMsg('');
    try {
      const hasPendingTemp = (batch.items || []).some(
        (it) => Number(it.offsiteStoredQty || 0) > 0 && it.tempTransferStatus !== TEMP_TRANSFER_STATUSES.TRANSFERRED_TO_SITE
      );
      const patch = { forwardStatus: 'delivered' };
      if (hasPendingTemp) {
        patch.items = (batch.items || []).map((it) =>
          Number(it.offsiteStoredQty || 0) > 0
            ? { ...it, tempTransferStatus: TEMP_TRANSFER_STATUSES.TRANSFERRED_TO_SITE }
            : it
        );
      }
      await onUpdateDelivery(batch.id, patch);
    } catch (err) {
      setErrorMsg(err.message || 'Không thể cập nhật Đã bàn giao.');
    }
  };

  const handleReassignAssignee = async (batchId, nextAssigneeId) => {
    if (!nextAssigneeId) return;
    setErrorMsg('');
    try {
      await onUpdateDelivery(batchId, { assigneeId: nextAssigneeId });
    } catch (err) {
      setErrorMsg(err.message || 'Không thể phân công lại người phụ trách giao nhận.');
    }
  };

  const handleUpdateDeliveryContact = async (deliveryId, fieldPrefix, contactName, contactPhone) => {
    setErrorMsg('');
    try {
      const patch = fieldPrefix === 'sender'
        ? { senderContactName: String(contactName || '').trim(), senderContactPhone: String(contactPhone || '').trim() }
        : { receiverContactName: String(contactName || '').trim(), receiverContactPhone: String(contactPhone || '').trim() };
      await onUpdateDelivery(deliveryId, patch);
      setInlineContactEdit(null);
    } catch (err) {
      setErrorMsg(err.message || 'Không thể cập nhật thông tin liên hệ.');
    }
  };

  const getForwardTitle = (del) => {
    if (!del) return 'Chuyển hàng đến Điểm lắp đặt';
    if (del.deliveryDestinationType === DELIVERY_DESTINATION_TYPES.COMPANY_WAREHOUSE) {
      return 'Chuyển hàng từ Kho Công ty đến Điểm lắp đặt';
    }
    if (del.deliveryDestinationType === DELIVERY_DESTINATION_TYPES.OTHER_HUB) {
      return 'Chuyển hàng từ Điểm tập kết đến Điểm lắp đặt';
    }
    return 'Chuyển hàng từ Kho tạm đến Điểm lắp đặt';
  };

  const handleOpenForwardModal = (del) => {
    setErrorMsg('');
    setEditingForward(del);
    setForwardForm({
      forwardCarrierId: del.forwardCarrierId || '',
      forwardCarrierName: del.forwardCarrierName || '',
      forwardCarrierPhone: del.forwardCarrierPhone || '',
      forwardAssigneeId: del.forwardAssigneeId || (!isLeader && currentUser?.id ? currentUser.id : (activeUsers[0]?.id || '')),
      forwardLocationNodeId: del.forwardLocationNodeId || del.locationNodeId || leafLocations[0]?.id || '',
      forwardShippingCost: Number(del.forwardShippingCost || 0),
      forwardPlannedAt: del.forwardPlannedAt ? del.forwardPlannedAt.slice(0, 10) : new Date().toISOString().slice(0, 10),
      forwardStatus: del.forwardStatus || 'pending',
      forwardNote: del.forwardNote || ''
    });
  };

  const handleSelectForwardCarrier = (carrierId) => {
    const carrier = carrierList.find((c) => c.id === carrierId);
    if (!carrier) {
      setForwardForm((prev) => ({ ...prev, forwardCarrierId: '' }));
      return;
    }
    const primaryContact = Array.isArray(carrier.contacts) ? carrier.contacts[0] : null;
    setForwardForm((prev) => ({
      ...prev,
      forwardCarrierId: carrier.id,
      forwardCarrierName: carrier.name || prev.forwardCarrierName,
      forwardCarrierPhone: primaryContact?.phone || prev.forwardCarrierPhone
    }));
  };

  const handleSaveForward = async (e) => {
    e.preventDefault();
    if (!editingForward) return;
    setErrorMsg('');
    try {
      await onUpdateDelivery(editingForward.id, {
        forwardCarrierId: forwardForm.forwardCarrierId || null,
        forwardCarrierName: forwardForm.forwardCarrierName.trim(),
        forwardCarrierPhone: forwardForm.forwardCarrierPhone.trim(),
        forwardAssigneeId: forwardForm.forwardAssigneeId || null,
        forwardLocationNodeId: forwardForm.forwardLocationNodeId || null,
        forwardShippingCost: Number(forwardForm.forwardShippingCost || 0),
        forwardPlannedAt: forwardForm.forwardPlannedAt || null,
        forwardStatus: forwardForm.forwardStatus || 'pending',
        forwardNote: forwardForm.forwardNote.trim()
      });
      setEditingForward(null);
    } catch (err) {
      setErrorMsg(err.message || 'Không thể lưu thông tin Bước 2.1.');
    }
  };

  const actionButtons = (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={headerSearch}
          onChange={(e) => setHeaderSearch(e.target.value)}
          placeholder="Tìm mã đơn, mã SP, tên, diễn giải..."
          aria-label="Tìm kiếm giao nhận"
          className="w-56 sm:w-64 rounded-lg border border-slate-300 bg-white pl-8 pr-7 py-1 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        {headerSearch && (
          <button
            type="button"
            onClick={() => setHeaderSearch('')}
            aria-label="Xóa tìm kiếm"
            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>
      {onBulkImportDeliveries && (
        <button
          type="button"
          onClick={() => setShowImport(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          Import Excel
        </button>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      {headerActionsNode
        ? createPortal(actionButtons, headerActionsNode)
        : <div className="flex flex-wrap items-center justify-end gap-2">{actionButtons}</div>}

      {errorMsg && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Unified list: Step 1 orders (unassigned or already converted to Step 2 deliveries) in stable order */}
      {(() => {
        if (unifiedEntries.length === 0) {
          return (
            <div className="bg-white border border-dashed border-slate-300 rounded-xl p-8 text-center text-xs text-slate-500">
              Chưa có đơn hàng hoặc đợt giao nhận nào.
            </div>
          );
        }

        const renderPendingProcCard = (entry) => {
          const proc = entry.proc;
          const destLabel = formatDestinationLabel(proc);
          const procItems = Array.isArray(proc.items) ? proc.items : [];
          const itemsCount = procItems.length;
          const isExpanded = expandedPendingIds.has(proc.id);
          const drivers = getDriversForSupplier(proc.supplierId);
          const receivers = getReceiversForLocation(proc.destinationLocationNodeId);
          const draft = pendingDraftContacts[proc.id] || {};
          const selectedDriverName = draft.senderContactName ?? drivers[0]?.contactName ?? '';
          const selectedDriverPhone = draft.senderContactPhone ?? drivers[0]?.phone ?? '';
          const selectedReceiverName = draft.receiverContactName ?? receivers[0]?.contactName ?? '';
          const selectedReceiverPhone = draft.receiverContactPhone ?? receivers[0]?.phone ?? '';
          const supplierObj = proc.supplierId ? supplierMap.get(proc.supplierId) : null;
          const assignableUsers = isLeader
            ? activeUsers
            : activeUsers.filter((u) => u.id === currentUser?.id);
          const totalAmount = procItems.reduce((sum, it) => {
            const lineTotal = it.lineTotal !== undefined && it.lineTotal !== null
              ? Number(it.lineTotal)
              : (Number(it.qty || 0) * Number(it.unitPrice || 0));
            return sum + lineTotal;
          }, 0);

          return (
            <div
              key={entry.key}
              id={`del-card-${proc.id}`}
              className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 space-y-2 text-xs"
            >
              <div className="space-y-1">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      aria-label={`Mở chi tiết đơn B1 chờ giao nhận ${proc.code}`}
                      onClick={() => togglePendingExpand(proc.id)}
                      className="inline-flex items-center gap-1.5 text-left hover:text-blue-700 cursor-pointer"
                    >
                      {isExpanded ? (
                        <ChevronDown className="w-4 h-4 text-blue-600 shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                      )}
                      <span className="px-2 py-0.5 rounded bg-slate-100 font-mono text-xs font-bold text-slate-700">
                        {proc.code}
                      </span>
                      <span className="text-sm font-bold text-slate-900">{proc.batchName || proc.code}</span>
                    </button>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-semibold">
                      Chờ giao nhận
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-50 border border-slate-200 text-slate-600 text-[10px]">
                      {itemsCount} mặt hàng
                    </span>
                    {proc.deliveryDestinationType !== DELIVERY_DESTINATION_TYPES.DIRECT_TO_SITE && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-semibold">
                        Qua trung chuyển
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-end gap-2 shrink-0">
                    <span className="font-semibold text-slate-700 text-[11px]">Phụ trách:</span>
                    <select
                      aria-label={`Phụ trách giao nhận ${proc.code}`}
                      value=""
                      onChange={(e) => handleQuickAssignPendingProc(proc, e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-800 font-medium min-w-[180px]"
                    >
                      <option value="">-- Chọn nhân sự nhận việc --</option>
                      {assignableUsers.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 pl-5">
                  {destLabel && (
                    <span className="inline-flex items-center gap-1 text-slate-800">
                      <MapPin className="w-3 h-3 text-slate-600 shrink-0" />
                      <span>Địa điểm NCC bàn giao (B1): <strong className="text-slate-900">{destLabel}</strong></span>
                    </span>
                  )}
                  {supplierObj && (
                    <span>
                      NCC: <strong className="text-slate-800">{supplierObj.name}</strong>
                    </span>
                  )}
                  {totalAmount > 0 && (
                    <span className="tabular-nums text-blue-700 font-semibold">
                      {formatVnd(totalAmount)}
                    </span>
                  )}
                </div>
              </div>

              {/* Collapsible Details: Contacts + Product Items Table */}
              {isExpanded && (
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-[11px]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <strong className="text-slate-700">Người giao (NCC):</strong>
                      {drivers.length > 0 ? (
                        <select
                          aria-label={`Chọn người giao hàng ${proc.code}`}
                          value={formatContactOptionValue({ contactName: selectedDriverName, phone: selectedDriverPhone })}
                          onChange={(e) => {
                            const parsed = parseContactOptionValue(e.target.value);
                            setPendingDraftContacts((prev) => ({
                              ...prev,
                              [proc.id]: {
                                ...(prev[proc.id] || {}),
                                senderContactName: parsed.contactName,
                                senderContactPhone: parsed.phone
                              }
                            }));
                          }}
                          className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] text-slate-800"
                        >
                          {drivers.map((drv, idx) => (
                            <option key={`${drv.contactName}-${idx}`} value={formatContactOptionValue(drv)}>
                              {drv.contactName || 'Lái xe'}{drv.phone ? ` (${drv.phone})` : ''}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-slate-500">Chưa cấu hình người vận chuyển ở NCC</span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <strong className="text-slate-700">Người nhận tại điểm LĐ:</strong>
                      {receivers.length > 0 ? (
                        <select
                          aria-label={`Chọn người nhận tại điểm lắp đặt ${proc.code}`}
                          value={formatContactOptionValue({ contactName: selectedReceiverName, phone: selectedReceiverPhone })}
                          onChange={(e) => {
                            const parsed = parseContactOptionValue(e.target.value);
                            setPendingDraftContacts((prev) => ({
                              ...prev,
                              [proc.id]: {
                                ...(prev[proc.id] || {}),
                                receiverContactName: parsed.contactName,
                                receiverContactPhone: parsed.phone
                              }
                            }));
                          }}
                          className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] text-slate-800"
                        >
                          {receivers.map((rec, idx) => (
                            <option key={`${rec.contactName}-${idx}`} value={formatContactOptionValue(rec)}>
                              {rec.contactName || 'Người nhận'}{rec.phone ? ` (${rec.phone})` : ''}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-slate-500">Chưa cấu hình ở Cây địa điểm</span>
                      )}
                    </div>
                  </div>

                  {procItems.length > 0 && (
                    <div className="border border-slate-200 rounded-lg overflow-hidden">
                      <div className="px-3 py-1.5 bg-slate-50 flex items-center justify-between text-[11px] font-semibold text-slate-700 border-b border-slate-200">
                        <span>Chi tiết mặt hàng trong đơn ({procItems.length} mặt hàng)</span>
                        <span className="tabular-nums text-blue-700 font-bold">{formatVnd(totalAmount)}</span>
                      </div>
                      <div className="overflow-x-auto bg-white">
                        <table className="w-full text-[11px]">
                          <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                            <tr>
                              <th className="px-2.5 py-1.5 text-left">Mã SP</th>
                              <th className="px-2.5 py-1.5 text-left">Tên sản phẩm</th>
                              <th className="px-2.5 py-1.5 text-left">ĐVT</th>
                              <th className="px-2.5 py-1.5 text-right">SL</th>
                              <th className="px-2.5 py-1.5 text-right">Đơn giá</th>
                              <th className="px-2.5 py-1.5 text-right">Thành tiền</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {procItems.map((it, idx) => {
                              const prod = it.productId ? productMap.get(it.productId) : null;
                              const lineTotal = it.lineTotal !== undefined && it.lineTotal !== null
                                ? Number(it.lineTotal)
                                : (Number(it.qty || 0) * Number(it.unitPrice || 0));
                              return (
                                <tr key={`${it.productId || idx}-${idx}`}>
                                  <td className="px-2.5 py-1.5 font-mono text-slate-500">{it.productCode || prod?.code || '—'}</td>
                                  <td className="px-2.5 py-1.5 font-medium text-slate-800">{it.productName || prod?.name || 'Sản phẩm'}</td>
                                  <td className="px-2.5 py-1.5 text-slate-600">{it.unit || prod?.unit || '—'}</td>
                                  <td className="px-2.5 py-1.5 text-right font-semibold tabular-nums">{it.qty || 0}</td>
                                  <td className="px-2.5 py-1.5 text-right tabular-nums text-slate-600">{formatVnd(it.unitPrice || 0)}</td>
                                  <td className="px-2.5 py-1.5 text-right font-semibold tabular-nums text-blue-700">{formatVnd(lineTotal)}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        };

        const renderDeliveryCard = (del, { waveIndex = null, isDimmed = false } = {}) => {
          const loc = locMap.get(del.locationNodeId);
          const assignee = userMap.get(del.assigneeId);
          const linkedProc = del.procurementBatchId ? procMap.get(del.procurementBatchId) : null;
          const sitePct = del.siteReceivedPercent ?? 100;
          const offsitePct = del.offsiteStoredPercent ?? 0;
          const delItems = Array.isArray(del.items) ? del.items : [];
          const totalQty = delItems.reduce((s, it) => s + Number(it.totalDeliveredQty || 0), 0);
          const inTempQty = delItems.reduce(
            (s, it) => s + (it.tempTransferStatus === TEMP_TRANSFER_STATUSES.TRANSFERRED_TO_SITE ? 0 : Number(it.offsiteStoredQty || 0)),
            0
          );
          const atSiteQty = Math.max(0, totalQty - inTempQty);
          const computedSitePct = totalQty > 0 ? Math.round((atSiteQty * 100) / totalQty) : sitePct;
          const computedTempPct = totalQty > 0 ? Math.max(0, 100 - computedSitePct) : offsitePct;
          const isHubDestination = del.deliveryDestinationType !== DELIVERY_DESTINATION_TYPES.DIRECT_TO_SITE;
          const hasTempItems = inTempQty > 0 || (delItems.length === 0 && offsitePct > 0);
          const requiresWarehouseReceiveStep = isHubDestination || hasTempItems;
          const isDelivered = del.status === DELIVERY_STATUSES.DELIVERED;
          const deliveredBadgeLabel = requiresWarehouseReceiveStep && del.forwardStatus !== 'delivered'
            ? 'Đã nhận'
            : 'Đã bàn giao';
          const confirmBtnLabel = requiresWarehouseReceiveStep ? 'Đã nhận' : 'Đã bàn giao';
          const extraSum = (del.extraCosts || []).reduce((s, c) => s + (c.amount || 0), 0);
          const needsInstall = del.requiresInstallation !== false;
          const editable = canEditTask(del);
          const receiptFiles = Array.isArray(del.handoverReceiptFiles) ? del.handoverReceiptFiles : [];
          const hasReceivedReceipt = receiptFiles.some(
            (f) => f?.fileType === 'HARD_COPY' || f?.storageRef === 'hardcopy://physical'
          );
          const deliveryDateLabel = formatDateDdMmYyyy(del.deliveredAt || del.plannedDeliveryAt)
            || del.deliveredAt
            || del.plannedDeliveryAt
            || '—';
          const isCardExpanded = expandedCardIds.has(del.id);
          const isReceiptOpen = expandedReceiptIds.has(del.id);
          const showForwardPanel = isDelivered && (
            isHubDestination ||
            hasTempItems ||
            Boolean(del.forwardLocationNodeId || del.forwardCarrierName)
          );
          const fwdMeta = FORWARD_STATUS_META[del.forwardStatus || 'pending'] || FORWARD_STATUS_META.pending;
          const waveProgress = summarizeDeliveryWaveProgress(del, linkedProc, deliveries);
          const waveBadgeCls = waveProgress?.tone === 'amber'
            ? 'bg-amber-50 text-amber-800 border-amber-200'
            : waveProgress?.tone === 'indigo'
              ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
              : 'bg-emerald-50 text-emerald-700 border-emerald-200';

          const isFocused = focusTarget?.targetId === del.id;
          const destBadge = del.deliveryDestinationType === DELIVERY_DESTINATION_TYPES.COMPANY_WAREHOUSE
            ? {
              Icon: MapPin,
              cls: 'text-slate-800',
              label: `TH2 · Về Kho Công ty: ${del.hubLocationNote || 'Kho chính Công ty'}`
            }
            : del.deliveryDestinationType === DELIVERY_DESTINATION_TYPES.OTHER_HUB
              ? {
                Icon: MapPin,
                cls: 'text-slate-800',
                label: `TH3 · Điểm tập kết khác: ${del.hubLocationNote || 'Kho tập kết'}`
              }
              : {
                Icon: MapPin,
                cls: 'text-slate-800',
                label: `TH1 · Điểm lắp đặt: ${loc?.name || del.locationNodeId || 'Điểm trường'}`
              };
          const DestIcon = destBadge.Icon;
          return (
            <div
              key={del.id}
              id={`del-card-${del.id}`}
              className={`bg-white rounded-xl px-3.5 py-2.5 space-y-2 transition-all duration-150 ${
                isFocused
                  ? 'border-2 border-blue-500 ring-4 ring-blue-100'
                  : isCardExpanded
                    ? 'border border-blue-300 ring-2 ring-blue-100/80 shadow-sm'
                    : isDimmed
                      ? 'border border-slate-200 opacity-30 hover:opacity-100'
                      : 'border border-slate-200'
              }`}
            >
              {/* Clean 2-Row Compact Header */}
              <div className="space-y-1.5">
                {/* Row 1: Title + Status Pill <-> Action Buttons + Cost Chip */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
                    <button
                      type="button"
                      aria-expanded={isCardExpanded}
                      aria-label={`Mở chi tiết đợt giao nhận ${del.code}`}
                      onClick={() => toggleExpandCard(del.id)}
                      className="inline-flex items-center gap-1.5 text-left hover:text-blue-700 cursor-pointer"
                    >
                      {isCardExpanded ? (
                        <ChevronDown className="w-4 h-4 text-blue-600 shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                      )}
                      <span className="px-2 py-0.5 rounded bg-slate-100 font-mono text-xs font-bold text-slate-700">
                        {del.code}
                      </span>
                      <span className="text-sm font-bold text-slate-900">
                        {waveIndex !== null
                          ? (() => {
                            const customName = del.batchName && String(del.batchName).trim();
                            const baseLabel = customName || `Phiếu nhận Đợt ${waveIndex + 1}`;
                            if (totalQty > 0 && !/\(\d+\s*SP\)/i.test(baseLabel)) {
                              return `${baseLabel} (${totalQty} SP)`;
                            }
                            return baseLabel;
                          })()
                          : (del.batchName || linkedProc?.batchName || `Lô giao nhận ${del.code}`)}
                      </span>
                    </button>

                    {/* Status pill for child receipt */}
                    {isDelivered ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold bg-emerald-50 text-emerald-700 border-emerald-200">
                        <span aria-hidden="true" className="text-[9px]">●</span>
                        {deliveredBadgeLabel}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold bg-blue-50 text-blue-700 border-blue-200">
                        Đang nhận
                      </span>
                    )}
                    {!isLeader && (
                      <span className={`px-2 py-0.5 rounded-full border text-[10px] font-medium ${editable ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-slate-50 text-slate-500 border-slate-200'}`}>
                        {editable ? 'Việc của bạn' : 'Chỉ xem'}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setDetailDeliveryId(del.id)}
                      aria-label={`Xem chi tiết đợt giao nhận ${del.code}`}
                      title="Xem chi tiết phiếu nhận"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-blue-50 hover:border-blue-300 text-slate-700 hover:text-blue-700 text-xs font-semibold cursor-pointer"
                    >
                      <Eye className="w-3 h-3" /> {waveIndex !== null ? 'Xem phiếu' : 'Xem chi tiết'}
                    </button>
                    {(isLeader || editable) && (
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(del)}
                        aria-label={`Sửa đợt giao nhận ${del.code}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" /> Sửa
                      </button>
                    )}
                    {onDeleteDelivery && (isLeader || (del.createdBy && del.createdBy === currentUser?.id)) && (
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await confirm({
                            title: 'Xác nhận xóa phiếu nhận',
                            message: `Bạn có chắc chắn muốn xóa phiếu nhận "${del.code}"?`
                          });
                          if (ok) await onDeleteDelivery(del.id);
                        }}
                        aria-label={`Xóa đợt giao nhận ${del.code}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" /> Xóa
                      </button>
                    )}
                    {editable && !isDelivered && (
                      <button
                        type="button"
                        onClick={() => handleMarkDelivered(del)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        {confirmBtnLabel}
                      </button>
                    )}
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-xs">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-blue-700">CP giao nhận:</span>
                      <span className="font-bold text-blue-900 tabular-nums">{formatVnd(del.totalDeliveryCost || 0)}</span>
                    </div>
                  </div>
                </div>

                {/* Row 2: Destination Label + Temp Warning + Receipt <-> Assignee */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 pl-5 text-xs">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0 flex-1">
                    <span className={`inline-flex items-center gap-1.5 font-medium ${destBadge.cls}`}>
                      <DestIcon className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                      <span>{destBadge.label}</span>
                    </span>
                    {(inTempQty > 0 || (totalQty === 0 && offsitePct > 0)) && (
                      <span className="text-[11px] text-amber-700 font-semibold tabular-nums">
                        Gửi kho tạm: {totalQty > 0 ? `${inTempQty}/${totalQty} SP (${computedTempPct}%)` : `${computedTempPct}%`}
                      </span>
                    )}
                    <span className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${receiptFiles.length > 0
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-slate-50 text-slate-500 border-slate-200'
                      }`}>
                      Biên bản: {hasReceivedReceipt ? 'Đã nhận' : (receiptFiles.length > 0 ? `${receiptFiles.length} file` : 'Chưa có')}
                    </span>
                    {waveProgress && (
                      <span className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${waveBadgeCls}`}>
                        {waveProgress.label}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-end shrink-0">
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-600">
                      <strong>Người phụ trách nhận</strong>
                      {isLeader ? (
                        <select
                          aria-label={`Phụ trách giao nhận ${del.code}`}
                          value={del.assigneeId || ''}
                          onChange={(e) => handleReassignAssignee(del.id, e.target.value)}
                          className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] text-slate-800"
                        >
                          {users.filter((u) => u.active !== false).map((u) => (
                            <option key={u.id} value={u.id}>{u.fullName}</option>
                          ))}
                        </select>
                      ) : (
                        <span className="font-semibold text-slate-800">{assignee?.fullName || 'Chưa phân công'}</span>
                      )}
                    </span>
                  </div>
                </div>
              </div>

              {/* Outer Compact Forward Strip (chỉ hiện khi phiếu con đang thu gọn; khi mở xổ chỉ hiện 1 khối chi tiết bên trong) */}
              {showForwardPanel && !isCardExpanded && (() => {
                const fwdLoc = (del.forwardLocationNodeId || (!isHubDestination ? del.locationNodeId : null))
                  ? locMap.get(del.forwardLocationNodeId || del.locationNodeId)
                  : null;
                const canEditForward = isLeader || editable || (currentUser?.id && currentUser.id === del.forwardAssigneeId);
                const hasForwardInfo = Boolean(del.forwardCarrierName || del.forwardLocationNodeId);
                const isForwardDelivered = del.forwardStatus === 'delivered';
                const resolvedFwdLocLabel = fwdLoc?.name || del.forwardLocationNodeId || '';
                return (
                  <div className="pl-5">
                    <div className="rounded-lg border border-indigo-200/80 bg-indigo-50/40 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <Truck className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        {isForwardDelivered ? (
                          <>
                            <span className="px-2 py-0.5 rounded-full border text-[10px] font-semibold bg-emerald-50 text-emerald-700 border-emerald-200">
                              Đã giao hàng
                            </span>
                            <span className="text-[11px] text-slate-700">
                              Điểm lắp đặt đích:{' '}
                              {resolvedFwdLocLabel ? (
                                <strong className="text-slate-900">{resolvedFwdLocLabel}</strong>
                              ) : (
                                <strong className="text-amber-700">Chưa chọn điểm LĐ đích</strong>
                              )}
                            </span>
                          </>
                        ) : hasForwardInfo ? (
                          <span className="text-[11px] text-slate-700">
                            Điểm lắp đặt đích:{' '}
                            <strong className="text-slate-900">
                              {fwdLoc?.name || del.forwardLocationNodeId || 'Chưa chọn'}
                            </strong>
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full border text-[10px] font-semibold bg-amber-50 text-amber-800 border-amber-200">
                            Chưa chuyển hàng về điểm lắp đặt
                          </span>
                        )}
                      </div>

                      {canEditForward && !isForwardDelivered && (
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {!hasForwardInfo ? (
                            <button
                              type="button"
                              onClick={() => handleOpenForwardModal(del)}
                              className="px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Chuyển hàng
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleMarkForwardDelivered(del)}
                              aria-label={`Đã nhận chuyển tiếp ${del.code}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              Đã nhận
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Collapsible Dropdown Body */}
              {isCardExpanded && (
                <div className="space-y-2.5 pt-2.5 border-t border-slate-100">
                  {showForwardPanel && (() => {
                    const fwdLoc = (del.forwardLocationNodeId || (!isHubDestination ? del.locationNodeId : null))
                      ? locMap.get(del.forwardLocationNodeId || del.locationNodeId)
                      : null;
                    const fwdUser = del.forwardAssigneeId ? userMap.get(del.forwardAssigneeId) : null;
                    const canEditForward = isLeader || editable || (currentUser?.id && currentUser.id === del.forwardAssigneeId);
                    const fwdDateLabel = formatDateDdMmYyyy(del.forwardPlannedAt) || del.forwardPlannedAt;
                    return (
                      <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-2.5 space-y-1.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-indigo-900 inline-flex items-center gap-1">
                              <Truck className="w-3.5 h-3.5 text-indigo-600" />
                              {getForwardTitle(del)}
                            </span>
                            <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${fwdMeta.cls}`}>
                              {fwdMeta.label}
                            </span>
                          </div>
                          {canEditForward && (
                            <button
                              type="button"
                              onClick={() => handleOpenForwardModal(del)}
                              className="px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Cập nhật chuyển hàng
                            </button>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-700">
                          <span>
                            <strong>Điểm lắp đặt đích:</strong>{' '}
                            {fwdLoc?.name || del.forwardLocationNodeId || <span className="text-amber-700">Chưa chọn</span>}
                          </span>
                          <span>
                            <strong>Đơn vị / Người vận chuyển:</strong>{' '}
                            {del.forwardCarrierName || <span className="text-amber-700">Chưa điền</span>}
                            {del.forwardCarrierPhone && ` (${del.forwardCarrierPhone})`}
                          </span>
                          <span>
                            <strong>Người phụ trách chuyển hàng:</strong>{' '}
                            {fwdUser?.fullName || del.forwardAssigneeId || <span className="text-amber-700">Chưa gán</span>}
                          </span>
                          {Number(del.forwardShippingCost || 0) > 0 && (
                            <span>
                              <strong>CP vận chuyển bổ sung:</strong> {formatVnd(del.forwardShippingCost)}
                            </span>
                          )}
                          {fwdDateLabel && (
                            <span>
                              <strong>Ngày chuyển:</strong> {fwdDateLabel}
                            </span>
                          )}
                        </div>
                        {del.forwardNote && (
                          <div className="inline-flex items-start gap-1 text-[11px] text-slate-700">
                            <NotebookPen className="w-3 h-3 text-blue-600 shrink-0 mt-0.5" />
                            <span>{del.forwardNote}</span>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                    {linkedProc && (
                      <span>
                        Từ đơn B1: <strong>{linkedProc.code}</strong> ({linkedProc.batchName})
                      </span>
                    )}
                    <span>
                      Ngày giao: <strong className="text-slate-800">{deliveryDateLabel}</strong>
                    </span>
                    <span className="tabular-nums">
                      Tại điểm nhận:{' '}
                      <strong className="text-emerald-700">
                        {totalQty > 0 ? `${atSiteQty}/${totalQty} SP (${computedSitePct}%)` : `${computedSitePct}%`}
                      </strong>
                    </span>
                    <span className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${needsInstall ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-slate-100 text-slate-600 border-slate-200'}`}>
                      {needsInstall ? 'Có LĐ' : 'Không LĐ'}
                    </span>
                    <span>
                      Vận chuyển: <strong className="text-slate-800 tabular-nums">{formatVnd(del.shippingCost || 0)}</strong>
                    </span>
                    <span>
                      Phát sinh ({(del.extraCosts || []).length} khoản):{' '}
                      <strong className="text-slate-800 tabular-nums">{formatVnd(extraSum)}</strong>
                    </span>
                    {(del.extraCosts || []).map((ec) => (
                      <span key={ec.id} className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px]">
                        {ec.name}: <strong>{formatVnd(ec.amount)}</strong>
                      </span>
                    ))}
                  </div>

                  {(() => {
                    const delDrivers = getDriversForSupplier(linkedProc?.supplierId);
                    const targetLocId = del.locationNodeId || linkedProc?.destinationLocationNodeId || del.forwardLocationNodeId;
                    const delReceivers = getReceiversForLocation(targetLocId);
                    const isEditingSender = inlineContactEdit?.deliveryId === del.id && inlineContactEdit?.field === 'sender';
                    const isEditingReceiver = inlineContactEdit?.deliveryId === del.id && inlineContactEdit?.field === 'receiver';

                    return (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Truck className="w-3 h-3 text-amber-600 shrink-0" />
                          <strong>Người giao:</strong>
                          {isEditingSender ? (
                            <>
                              <input
                                type="text"
                                value={inlineContactEdit.name}
                                onChange={(e) => setInlineContactEdit((p) => ({ ...p, name: e.target.value }))}
                                placeholder="Tên"
                                className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px] w-24"
                              />
                              <input
                                type="text"
                                value={inlineContactEdit.phone}
                                onChange={(e) => setInlineContactEdit((p) => ({ ...p, phone: e.target.value }))}
                                placeholder="SĐT"
                                className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px] w-24"
                              />
                              <button
                                type="button"
                                onClick={() => handleUpdateDeliveryContact(del.id, 'sender', inlineContactEdit.name, inlineContactEdit.phone)}
                                className="px-1.5 py-0.5 rounded bg-blue-600 text-white text-[10px] font-semibold cursor-pointer"
                              >
                                Lưu
                              </button>
                              <button
                                type="button"
                                onClick={() => setInlineContactEdit(null)}
                                className="px-1.5 py-0.5 rounded border border-slate-300 bg-white text-[10px] cursor-pointer"
                              >
                                Hủy
                              </button>
                            </>
                          ) : (
                            <>
                              {delDrivers.length > 0 && editable ? (
                                <select
                                  aria-label={`Người giao hàng ${del.code}`}
                                  value={formatContactOptionValue({ contactName: del.senderContactName, phone: del.senderContactPhone })}
                                  onChange={(e) => {
                                    const parsed = parseContactOptionValue(e.target.value);
                                    handleUpdateDeliveryContact(del.id, 'sender', parsed.contactName, parsed.phone);
                                  }}
                                  className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] text-slate-800"
                                >
                                  {!delDrivers.some((d) => d.contactName === del.senderContactName && d.phone === del.senderContactPhone) && (
                                    <option value={formatContactOptionValue({ contactName: del.senderContactName, phone: del.senderContactPhone })}>
                                      {del.senderContactName || '-- Chọn lái xe --'}{del.senderContactPhone ? ` (${del.senderContactPhone})` : ''}
                                    </option>
                                  )}
                                  {delDrivers.map((drv, idx) => (
                                    <option key={`${drv.contactName}-${idx}`} value={formatContactOptionValue(drv)}>
                                      {drv.contactName}{drv.phone ? ` (${drv.phone})` : ''}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <span>
                                  {del.senderContactName || <span className="text-slate-400">Chưa có</span>}
                                  {del.senderContactPhone && ` (${del.senderContactPhone})`}
                                </span>
                              )}
                              {editable && (
                                <button
                                  type="button"
                                  title="Chỉnh sửa người giao"
                                  onClick={() => setInlineContactEdit({
                                    deliveryId: del.id,
                                    field: 'sender',
                                    name: del.senderContactName || '',
                                    phone: del.senderContactPhone || ''
                                  })}
                                  className="text-slate-400 hover:text-blue-600 cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                              )}
                            </>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <Phone className="w-3 h-3 text-emerald-600 shrink-0" />
                          <strong>Người nhận tại điểm LĐ:</strong>
                          {isEditingReceiver ? (
                            <>
                              <input
                                type="text"
                                value={inlineContactEdit.name}
                                onChange={(e) => setInlineContactEdit((p) => ({ ...p, name: e.target.value }))}
                                placeholder="Tên"
                                className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px] w-24"
                              />
                              <input
                                type="text"
                                value={inlineContactEdit.phone}
                                onChange={(e) => setInlineContactEdit((p) => ({ ...p, phone: e.target.value }))}
                                placeholder="SĐT"
                                className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px] w-24"
                              />
                              <button
                                type="button"
                                onClick={() => handleUpdateDeliveryContact(del.id, 'receiver', inlineContactEdit.name, inlineContactEdit.phone)}
                                className="px-1.5 py-0.5 rounded bg-blue-600 text-white text-[10px] font-semibold cursor-pointer"
                              >
                                Lưu
                              </button>
                              <button
                                type="button"
                                onClick={() => setInlineContactEdit(null)}
                                className="px-1.5 py-0.5 rounded border border-slate-300 bg-white text-[10px] cursor-pointer"
                              >
                                Hủy
                              </button>
                            </>
                          ) : (
                            <>
                              {delReceivers.length > 0 && editable ? (
                                <select
                                  aria-label={`Người nhận tại điểm lắp đặt ${del.code}`}
                                  value={formatContactOptionValue({ contactName: del.receiverContactName, phone: del.receiverContactPhone })}
                                  onChange={(e) => {
                                    const parsed = parseContactOptionValue(e.target.value);
                                    handleUpdateDeliveryContact(del.id, 'receiver', parsed.contactName, parsed.phone);
                                  }}
                                  className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] text-slate-800"
                                >
                                  {!delReceivers.some((r) => r.contactName === del.receiverContactName && r.phone === del.receiverContactPhone) && (
                                    <option value={formatContactOptionValue({ contactName: del.receiverContactName, phone: del.receiverContactPhone })}>
                                      {del.receiverContactName || '-- Chọn người nhận --'}{del.receiverContactPhone ? ` (${del.receiverContactPhone})` : ''}
                                    </option>
                                  )}
                                  {delReceivers.map((rec, idx) => (
                                    <option key={`${rec.contactName}-${idx}`} value={formatContactOptionValue(rec)}>
                                      {rec.contactName}{rec.phone ? ` (${rec.phone})` : ''}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <span>
                                  {del.receiverContactName || <span className="text-slate-400">Chưa có</span>}
                                  {del.receiverContactPhone && ` (${del.receiverContactPhone})`}
                                </span>
                              )}
                              {editable && (
                                <button
                                  type="button"
                                  title="Chỉnh sửa người nhận"
                                  onClick={() => setInlineContactEdit({
                                    deliveryId: del.id,
                                    field: 'receiver',
                                    name: del.receiverContactName || '',
                                    phone: del.receiverContactPhone || ''
                                  })}
                                  className="text-slate-400 hover:text-blue-600 cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })()}

                  {(del.offsiteWarehouseNote || del.deliveryTermsNote || del.incidentNote) && (
                    <div className="flex items-start gap-1.5 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                      <NotebookPen className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        {del.offsiteWarehouseNote && (
                          <div><strong>Ghi chú kho tạm:</strong> {del.offsiteWarehouseNote}</div>
                        )}
                        {del.deliveryTermsNote && (
                          <div><strong>Ghi chú điều kiện giao nhận:</strong> {del.deliveryTermsNote}</div>
                        )}
                        {del.incidentNote && (
                          <div><strong>Ghi chú phát sinh:</strong> {del.incidentNote}</div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Sub-accordion 1: Product items */}
                  {delItems.length > 0 && (
                    <div className="border border-slate-200 rounded-lg overflow-hidden">
                      <button
                        type="button"
                        onClick={() => toggleExpand(del.id)}
                        className="w-full px-3 py-1.5 bg-slate-50 hover:bg-slate-100 flex items-center justify-between text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          {expandedIds.has(del.id) ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                          Xem chi tiết SP ({delItems.length})
                        </span>
                        <span className="text-[11px] font-semibold text-emerald-700 tabular-nums">
                          {totalQty > 0 ? `${atSiteQty}/${totalQty} SP (${computedSitePct}%)` : `${computedSitePct}%`}
                        </span>
                      </button>
                      {expandedIds.has(del.id) && (
                        <div className="overflow-x-auto bg-white border-t border-slate-200">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                              <tr>
                                <th className="py-1.5 px-2.5 font-semibold">Mặt hàng</th>
                                <th className="py-1.5 px-2.5 font-semibold text-right">Tổng giao</th>
                                <th className="py-1.5 px-2.5 font-semibold text-right">Nhận tại điểm</th>
                                <th className="py-1.5 px-2.5 font-semibold text-right">Gửi kho tạm</th>
                                <th className="py-1.5 px-2.5 font-semibold">Kho tạm &amp; Trạng thái</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {del.items.map((it, idx) => {
                                const alloc = allocMap.get(it.allocationId);
                                const prod = alloc ? productMap.get(alloc.productId) : null;
                                const offQty = Number(it.offsiteStoredQty || 0);
                                const isTransferred = it.tempTransferStatus === TEMP_TRANSFER_STATUSES.TRANSFERRED_TO_SITE;
                                return (
                                  <tr key={idx}>
                                    <td className="py-1.5 px-2.5 font-medium text-slate-900">{it.productName || prod?.name || it.allocationId}</td>
                                    <td className="py-1.5 px-2.5 text-right font-bold tabular-nums">{it.totalDeliveredQty}</td>
                                    <td className="py-1.5 px-2.5 text-right text-emerald-700 font-semibold tabular-nums">{it.siteReceivedQty}</td>
                                    <td className="py-1.5 px-2.5 text-right text-amber-700 font-semibold tabular-nums">{offQty}</td>
                                    <td className="py-1.5 px-2.5">
                                      {offQty === 0 ? (
                                        <span className="text-[11px] text-emerald-700 font-medium">Đủ tại điểm nhận</span>
                                      ) : isTransferred ? (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                                          <CheckCircle2 className="w-3 h-3" />
                                          Đã chuyển về điểm lắp đặt ({it.offsiteWarehouseNote || del.offsiteWarehouseNote || 'Kho tạm'})
                                        </span>
                                      ) : (
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-semibold">
                                            <Warehouse className="w-3 h-3" />
                                            Đang ở kho tạm: {it.offsiteWarehouseNote || del.offsiteWarehouseNote || 'Chưa ghi tên'}
                                          </span>
                                          {editable && (
                                            <button
                                              type="button"
                                              onClick={() => handleMarkItemTransferredToSite(del, idx)}
                                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-semibold cursor-pointer"
                                            >
                                              <ArrowRightCircle className="w-3 h-3" />
                                              Đã chuyển về điểm lắp đặt
                                            </button>
                                          )}
                                        </div>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Sub-accordion 2: Handover receipt files */}
                  <div className="border border-slate-200 rounded-lg overflow-hidden">
                    <button
                      type="button"
                      onClick={() => toggleReceiptExpand(del.id)}
                      className="w-full px-3 py-1.5 bg-slate-50 hover:bg-slate-100 flex items-center justify-between text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        {isReceiptOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                        <FileText className="w-3.5 h-3.5 text-blue-600" />
                        <span>
                          Biên bản bàn giao
                          {hasReceivedReceipt
                            ? ' (Đã nhận)'
                            : receiptFiles.length > 0
                              ? ` (${receiptFiles.length} file)`
                              : ' (Chưa có)'}
                        </span>
                      </span>
                    </button>
                    {isReceiptOpen && (
                      <Step2HandoverReceiptBox
                        delivery={del}
                        editable={editable}
                        onUploadReceiptFile={handleUploadReceiptFile}
                      />
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        };

        const hasAnyExpandedGroup = paginatedEntries.pageItems.some(
          (e) => (e.kind === 'group' && e.waves.length > 0 && expandedGroupIds.has(e.key))
            || (e.kind === 'standalone' && expandedCardIds.has(e.waves[0]?.id))
        );

        return (
          <div className="space-y-2">
            {paginatedEntries.pageItems.map((entry) => {
              if (entry.kind === 'standalone' || !entry.proc) {
                const del = entry.waves[0];
                return renderDeliveryCard(del, {
                  isDimmed: hasAnyExpandedGroup && !expandedCardIds.has(del?.id)
                });
              }

              const proc = entry.proc;
              const hasWaves = entry.waves.length > 0;
              const isGroupExpanded = hasWaves && expandedGroupIds.has(entry.key);
              const isGroupDimmed = hasAnyExpandedGroup && !isGroupExpanded;
              const hasExpandedChildWave = isGroupExpanded && entry.waves.some((w) => expandedCardIds.has(w.id));
              const isGroupFocused = focusTarget?.targetId && (
                proc?.id === focusTarget.targetId || entry.waves.some((w) => w.id === focusTarget.targetId)
              );
              const canCreateReceipt = entry.remainingQty > 0 && (isLeader || !currentUser || currentUser.active !== false);
              const supplierObj = proc.supplierId ? supplierMap.get(proc.supplierId) : null;
              const destLabel = formatDestinationLabel(proc);
              const assigneeNames = Array.from(
                new Set(
                  entry.waves
                    .map((w) => userMap.get(w.assigneeId)?.fullName || '')
                    .filter(Boolean)
                )
              );

              return (
                <div
                  key={entry.key}
                  id={proc?.id ? `del-card-${proc.id}` : undefined}
                  className={`bg-white rounded-xl px-3.5 py-2.5 space-y-2 transition-all duration-150 ${
                    isGroupFocused
                      ? 'border-2 border-blue-500 ring-4 ring-blue-100'
                      : isGroupExpanded
                        ? 'border border-blue-300 ring-2 ring-blue-100/80 shadow-md'
                        : isGroupDimmed
                          ? 'border border-slate-200 opacity-30 hover:opacity-100'
                          : 'border border-slate-200'
                  }`}
                >
                  {/* Tầng 1: Thẻ Đơn cha thống nhất (1–1 từ Bước 1, từ 0..N phiếu nhận con) */}
                  <div className="space-y-1.5">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
                        {hasWaves ? (
                          <button
                            type="button"
                            aria-expanded={isGroupExpanded}
                            aria-label={`Mở các đợt giao của đơn ${proc.code}`}
                            onClick={() => toggleExpandGroup(entry.key)}
                            className="inline-flex items-center gap-1.5 text-left hover:text-blue-700 cursor-pointer"
                          >
                            {isGroupExpanded ? (
                              <ChevronDown className="w-4 h-4 text-blue-600 shrink-0" />
                            ) : (
                              <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                            )}
                            <span className="px-2 py-0.5 rounded bg-slate-100 font-mono text-xs font-bold text-slate-700">
                              {proc.code}
                            </span>
                            <span className="text-sm font-bold text-slate-900">
                              {proc.batchName || `Đơn ${proc.code}`}
                            </span>
                          </button>
                        ) : (
                          <div className="inline-flex items-center gap-1.5 text-left pl-1">
                            <span className="px-2 py-0.5 rounded bg-slate-100 font-mono text-xs font-bold text-slate-700">
                              {proc.code}
                            </span>
                            <span className="text-sm font-bold text-slate-900">
                              {proc.batchName || `Đơn ${proc.code}`}
                            </span>
                          </div>
                        )}

                        {hasWaves ? (
                          <>
                            <span className="px-2 py-0.5 rounded-full border text-[10px] font-semibold bg-indigo-50 text-indigo-700 border-indigo-200">
                              {entry.waves.length} phiếu nhận
                            </span>
                            {entry.allWavesDelivered && entry.remainingQty === 0 ? (
                              entry.allHubWavesForwarded !== false ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold bg-emerald-50 text-emerald-700 border-emerald-200">
                                  <span aria-hidden="true" className="text-[9px]">●</span>
                                  Đã nhận đủ
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold bg-indigo-50 text-indigo-700 border-indigo-200">
                                  <span aria-hidden="true" className="text-[9px]">●</span>
                                  Đã nhận tại kho
                                </span>
                              )
                            ) : (
                              <span className="px-2 py-0.5 rounded-full border text-[10px] font-semibold bg-slate-100 text-slate-700 border-slate-200">
                                {entry.deliveredWavesCount}/{entry.waves.length} phiếu xong
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full border text-[10px] font-semibold bg-slate-100 text-slate-600 border-slate-200">
                            Chưa lập phiếu
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setDetailGroupKey(entry.key)}
                          aria-label={`Xem chi tiết đơn ${proc.code}`}
                          title="Xem chi tiết đơn và các phiếu nhận con"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-blue-50 hover:border-blue-300 text-slate-700 hover:text-blue-700 text-xs font-semibold cursor-pointer"
                        >
                          <Eye className="w-3 h-3" /> Xem chi tiết
                        </button>
                        {canCreateReceipt && (
                          <button
                            type="button"
                            onClick={() => handleOpenCreate(proc)}
                            aria-label={`Tạo phiếu nhận cho đơn ${proc.code}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" /> Tạo phiếu nhận
                          </button>
                        )}
                        {hasWaves && onDeleteDelivery && (isLeader || entry.waves.every((w) => w.createdBy && w.createdBy === currentUser?.id)) && (
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await confirm({
                                title: 'Xác nhận xóa toàn bộ phiếu nhận',
                                message: `Bạn có chắc chắn muốn xóa toàn bộ ${entry.waves.length} phiếu nhận của đơn "${proc.batchName || proc.code}"?`
                              });
                              if (!ok) return;
                              for (const w of entry.waves) {
                                await onDeleteDelivery(w.id);
                              }
                            }}
                            aria-label={`Xóa các đợt giao nhận của đơn ${proc.code}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" /> Xóa
                          </button>
                        )}
                        {hasWaves && (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-xs">
                            <span className="text-[10px] font-semibold uppercase tracking-wide text-blue-700">CP giao nhận:</span>
                            <span className="font-bold text-blue-900 tabular-nums">{formatVnd(entry.totalGroupCost || 0)}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 pl-5 text-xs">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0 flex-1">
                        {!hasWaves && destLabel && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-800">
                            <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                            <span>Dự kiến giao (B1): {destLabel}</span>
                          </span>
                        )}
                        {!hasWaves && supplierObj && (
                          <span className="text-[11px] text-slate-600">
                            NCC: <strong className="text-slate-800">{supplierObj.name}</strong>
                          </span>
                        )}
                        <span className="text-[11px] text-slate-700 tabular-nums">
                          Đã lập phiếu:{' '}
                          <strong className="text-slate-900">
                            {entry.totalDeliveredQty}
                            {entry.totalOrderedQty > 0 ? `/${entry.totalOrderedQty}` : ''} SP
                          </strong>
                        </span>
                        {!hasWaves ? (
                          <span className="px-1.5 py-0.5 rounded border text-[10px] font-semibold bg-amber-50 text-amber-800 border-amber-200">
                            Chờ nhận {entry.remainingQty} SP
                          </span>
                        ) : entry.remainingQty > 0 ? (
                          <span className="px-1.5 py-0.5 rounded border text-[10px] font-semibold bg-amber-50 text-amber-800 border-amber-200">
                            Còn {entry.remainingQty} SP chưa lập phiếu
                          </span>
                        ) : entry.allWavesDelivered ? (
                          <span className="px-1.5 py-0.5 rounded border text-[10px] font-semibold bg-emerald-50 text-emerald-700 border-emerald-200">
                            Đã giao hết
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded border text-[10px] font-semibold bg-blue-50 text-blue-700 border-blue-200">
                            Đã lập đủ SL
                          </span>
                        )}
                        {hasWaves && entry.hubWavesCount > 0 && (
                          entry.allHubWavesForwarded ? (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-semibold bg-emerald-50 text-emerald-700 border-emerald-200">
                              <Truck className="w-3 h-3 shrink-0" />
                              Đã chuyển đến điểm LĐ
                            </span>
                          ) : entry.inTransitForwardCount > 0 ? (
                            <button
                              type="button"
                              onClick={() => {
                                if (!isGroupExpanded) toggleExpandGroup(entry.key);
                              }}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-semibold bg-blue-50 hover:bg-blue-100 text-blue-700 border-blue-200 cursor-pointer"
                            >
                              <Truck className="w-3 h-3 shrink-0" />
                              Đang chuyển về điểm LĐ ({entry.forwardedWavesCount}/{entry.hubWavesCount} phiếu)
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                if (!isGroupExpanded) toggleExpandGroup(entry.key);
                              }}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200 cursor-pointer"
                            >
                              <Truck className="w-3 h-3 shrink-0" />
                              Chờ chuyển về điểm LĐ ({entry.forwardedWavesCount}/{entry.hubWavesCount} phiếu)
                            </button>
                          )
                        )}
                      </div>

                      {assigneeNames.length > 0 && (
                        <div className="text-[11px] text-slate-600 shrink-0">
                          <strong>Phụ trách:</strong>{' '}
                          <span className="font-semibold text-slate-800">{assigneeNames.join(', ')}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Tầng 2: Các Phiếu nhận con bên trong Thẻ Đơn cha */}
                  {isGroupExpanded && (
                    <div className="pl-3 pt-2 border-t border-slate-100 space-y-2">
                      {entry.waves.map((del, wIdx) => renderDeliveryCard(del, {
                        waveIndex: wIdx,
                        isDimmed: hasExpandedChildWave && !expandedCardIds.has(del.id)
                      }))}
                    </div>
                  )}
                </div>
              );
            })}
            <PaginationBar
              currentPage={paginatedEntries.currentPage}
              totalPages={paginatedEntries.totalPages}
              totalItems={paginatedEntries.totalItems}
              pageSize={paginatedEntries.pageSize}
              startItem={paginatedEntries.startItem}
              endItem={paginatedEntries.endItem}
              itemLabel="đơn giao nhận"
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
            />
          </div>
        );
      })()}

      {distributeBatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form onSubmit={handleSubmitDistribution} className="w-full max-w-2xl bg-white rounded-xl p-5 space-y-3.5 shadow-xl border border-slate-200 max-h-[92vh] overflow-y-auto">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Phân phát Lô [{distributeBatch.code}] từ Điểm tập kết xuống các Điểm nhỏ
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                <strong>{distributeBatch.batchName}</strong>
                {formatDestinationLabel(distributeBatch) ? ` · ${formatDestinationLabel(distributeBatch)}` : ''}
                {' · '}Kế thừa tự động {(distributeBatch.items || []).length} mặt hàng từ Bước 1.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Người phụ trách giao nhận <span className="text-rose-500">*</span></label>
                <select
                  required
                  value={distAssigneeId}
                  onChange={(e) => setDistAssigneeId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 bg-white"
                >
                  {users.map((u) => <option key={u.id} value={u.id}>{u.fullName}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Ngày giao dự kiến</label>
                <input
                  type="date"
                  value={distPlannedAt}
                  onChange={(e) => setDistPlannedAt(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">
                  Danh sách các Điểm nhỏ nhận hàng ({distRows.length} điểm)
                </span>
                <button
                  type="button"
                  onClick={handleAddDistRow}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Thêm điểm nhỏ
                </button>
              </div>

              {distRows.map((row, idx) => (
                <div key={row.key} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-700">Điểm nhận #{idx + 1}</span>
                    {distRows.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveDistRow(row.key)}
                        className="text-rose-600 hover:text-rose-800 inline-flex items-center gap-1 text-[11px] cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        Bỏ điểm
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Điểm nhỏ nhận hàng <span className="text-rose-500">*</span></label>
                      <LocationTreeSelect
                        locations={projectLocations}
                        value={row.locationNodeId}
                        onChange={(locId) => handleUpdateDistRow(row.key, { locationNodeId: locId })}
                        leafOnly
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">CP vận chuyển (đ)</label>
                      <input
                        type="number"
                        min="0"
                        value={row.shippingCost}
                        onChange={(e) => handleUpdateDistRow(row.key, { shippingCost: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                      />
                    </div>
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs font-medium text-amber-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={row.hasOffsiteException}
                      onChange={(e) =>
                        handleUpdateDistRow(row.key, {
                          hasOffsiteException: e.target.checked,
                          offsiteStoredQty: e.target.checked ? (row.offsiteStoredQty || '') : ''
                        })
                      }
                    />
                    Điểm nhỏ không đáp ứng được → Gửi nhờ sang bên khác / kho tạm
                  </label>

                  {row.hasOffsiteException && (() => {
                    const rowTotalQty = (row.items || []).reduce((sum, it) => sum + Math.max(0, Number(it.totalDeliveredQty) || 0), 0);
                    const offQty = Math.max(0, Number(row.offsiteStoredQty) || 0);
                    const boundedOffQty = rowTotalQty > 0 ? Math.min(rowTotalQty, offQty) : offQty;
                    const offPct = rowTotalQty > 0 ? Math.min(100, Math.round((boundedOffQty / rowTotalQty) * 100)) : 0;
                    const siteQty = Math.max(0, rowTotalQty - boundedOffQty);
                    const sitePct = Math.max(0, 100 - offPct);

                    return (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-amber-900 mb-1">
                            Số lượng gửi nhờ{rowTotalQty > 0 ? ` (tối đa ${rowTotalQty})` : ''}
                          </label>
                          <input
                            type="number"
                            min="1"
                            max={rowTotalQty > 0 ? rowTotalQty : undefined}
                            value={row.offsiteStoredQty}
                            onChange={(e) => handleUpdateDistRow(row.key, { offsiteStoredQty: e.target.value })}
                            placeholder="Nhập số lượng..."
                            className="w-full rounded-lg border border-amber-300 bg-white px-2 py-1.5 text-xs"
                          />
                          {boundedOffQty > 0 && (
                            <div className="text-[10px] text-emerald-700 mt-0.5 tabular-nums">
                              Gửi nhờ: {boundedOffQty} ({offPct}%)
                              {rowTotalQty > 0 && ` · Tại điểm nhỏ: ${siteQty} (${sitePct}%)`}
                            </div>
                          )}
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-semibold text-amber-900 mb-1">Gửi nhờ tại đâu / Ghi chú xử lý <span className="text-rose-500">*</span></label>
                          <input
                            type="text"
                            required
                            value={row.offsiteWarehouseNote}
                            onChange={(e) => handleUpdateDistRow(row.key, { offsiteWarehouseNote: e.target.value })}
                            placeholder="VD: Phòng học chưa bàn giao, gửi tạm kho Trường chính..."
                            className="w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      </div>
                    );
                  })()}
                </div>
              ))}
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2 text-xs">
              <div className="font-semibold text-slate-700">Biên bản bàn giao đính kèm ({distReceipts.length} file)</div>
              <SmartFileUploader
                buttonLabel="Tải Biên bản bàn giao"
                hardCopyButtonLabel="Đã nhận"
                hardCopyLabel="Đã nhận"
                hardCopyButtonClass="bg-emerald-50 border-emerald-300 hover:bg-emerald-100 text-emerald-700"
                existingFiles={distReceipts}
                onUploadFile={(file, meta) => handleModalReceiptFile(file, meta, setDistReceipts)}
              />
              {distReceipts.length > 0 && (
                <AttachmentFolderTree
                  files={distReceipts}
                  onRemoveFile={(target) => setDistReceipts((prev) => prev.filter((f) => (f.id || f.fileName) !== (target.id || target.fileName)))}
                />
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setDistributeBatch(null)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs cursor-pointer">Hủy</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer">
                Xác nhận phân phát ({distRows.length} điểm)
              </button>
            </div>
          </form>
        </div>
      )}

      {showCreate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowCreate(false);
              setEditingDelivery(null);
              setSplitSourceDelivery(null);
            }
          }}
        >
          <form onSubmit={handleCreate} className={`w-full ${itemSplits.length > 0 ? 'max-w-6xl' : 'max-w-3xl'} bg-white rounded-xl p-5 space-y-4 shadow-xl border border-slate-200 max-h-[92vh] overflow-y-auto`}>
            <h3 className="text-base font-bold text-slate-900">
              {editingDelivery
                ? editingDelivery.status === DELIVERY_STATUSES.SCHEDULED
                  ? `Tạo phiếu nhận [${editingDelivery.code}]`
                  : `Cập nhật đợt Giao nhận [${editingDelivery.code}]`
                : splitSourceDelivery
                  ? `Tách đợt nhỏ từ [${splitSourceDelivery.code}]`
                  : 'Tạo đợt Giao nhận mới (Bước 2)'}
            </h3>
            {splitSourceDelivery && (
              <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-800">
                Đang tách từ đợt <strong>{splitSourceDelivery.code}</strong>: số lượng bạn nhập cho đợt mới sẽ tự động trừ khỏi đợt {splitSourceDelivery.code} và giữ cùng tên đơn Bước 1.
              </div>
            )}
            <div className={`grid grid-cols-1 ${itemSplits.length > 0 ? 'lg:grid-cols-12 gap-5 items-start' : 'gap-3'}`}>
              <div className={itemSplits.length > 0 ? 'lg:col-span-6 space-y-3' : 'space-y-3'}>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Mã đợt giao nhận <span className="text-rose-500">*</span></label>
                    <input
                      type="text"
                      required
                      disabled={Boolean(editingDelivery)}
                      value={form.code}
                      onChange={(e) => setForm({ ...form, code: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs disabled:bg-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Người phụ trách (1 người) <span className="text-rose-500">*</span></label>
                    <select
                      required
                      value={form.assigneeId}
                      onChange={(e) => setForm({ ...form, assigneeId: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
                    >
                      {users.map((u) => <option key={u.id} value={u.id}>{u.fullName}</option>)}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Chọn Đơn hàng từ Bước 1 (tùy chọn)</label>
                  <select
                    disabled={Boolean(editingDelivery || splitSourceDelivery)}
                    value={form.procurementBatchId}
                    onChange={(e) => handleSelectProcurement(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white disabled:bg-slate-100"
                  >
                    <option value="">— Tự nhập tên đơn hàng độc lập —</option>
                    {procurements.map((p) => {
                      const buyer = p.assigneeId ? (userMap.get(p.assigneeId)?.fullName || '') : '';
                      const meta = [buyer ? `Mua bởi: ${buyer}` : '', p.requiresInstallation === false ? 'Không LĐ' : 'Có LĐ'].filter(Boolean).join(' · ');
                      return (
                        <option key={p.id} value={p.id}>
                          {p.batchName || p.code} ({meta})
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Tên phiếu nhận</label>
                    <input
                      type="text"
                      value={form.batchName}
                      onChange={(e) => setForm({ ...form, batchName: e.target.value })}
                      placeholder="Mặc định: Phiếu nhận Đợt N"
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Nhóm LĐ</label>
                    <select
                      value={form.requiresInstallation ? 'yes' : 'no'}
                      onChange={(e) => setForm({ ...form, requiresInstallation: e.target.value === 'yes' })}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
                    >
                      <option value="yes">Có LĐ</option>
                      <option value="no">Không LĐ</option>
                    </select>
                  </div>
                </div>

                {form.procurementBatchId ? (
                  <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3 text-xs space-y-1">
                    <div className="font-bold text-slate-900">Địa điểm Nhà cung cấp bàn giao (kế thừa từ Bước 1)</div>
                    <div className="text-slate-700 flex items-center gap-1.5">
                      {form.deliveryDestinationType === DELIVERY_DESTINATION_TYPES.COMPANY_WAREHOUSE ? (
                        <>
                          <Building2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                          <span>TH2: Về Kho Công ty ({form.hubLocationNote || 'Kho chính Công ty'}) — sau khi Đã nhận sẽ mở phần chuyển đến điểm lắp đặt</span>
                        </>
                      ) : form.deliveryDestinationType === DELIVERY_DESTINATION_TYPES.OTHER_HUB ? (
                        <>
                          <Warehouse className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <span>TH3: Điểm giao khác ({form.hubLocationNote}) — sau khi Đã nhận sẽ mở phần chuyển đến điểm lắp đặt</span>
                        </>
                      ) : (
                        <>
                          <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          <span>TH1: Giao thẳng điểm lắp đặt ({locMap.get(form.locationNodeId)?.name || form.locationNodeId})</span>
                        </>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2 rounded-xl border border-blue-200 bg-blue-50/40 p-3">
                    <label className="block text-xs font-bold text-slate-900">Địa điểm Nhà cung cấp bàn giao hàng (3 trường hợp) <span className="text-rose-500">*</span></label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {[
                        { type: DELIVERY_DESTINATION_TYPES.DIRECT_TO_SITE, label: 'TH1: Điểm lắp đặt', icon: MapPin },
                        { type: DELIVERY_DESTINATION_TYPES.COMPANY_WAREHOUSE, label: 'TH2: Kho Công ty', icon: Building2 },
                        { type: DELIVERY_DESTINATION_TYPES.OTHER_HUB, label: 'TH3: Điểm tập kết khác', icon: Warehouse }
                      ].map((opt) => {
                        const Icon = opt.icon;
                        const active = form.deliveryDestinationType === opt.type;
                        return (
                          <button
                            key={opt.type}
                            type="button"
                            onClick={() =>
                              setForm((prev) => ({
                                ...prev,
                                deliveryDestinationType: opt.type,
                                hubLocationNote:
                                  opt.type === DELIVERY_DESTINATION_TYPES.COMPANY_WAREHOUSE
                                    ? 'Kho chính Công ty'
                                    : (opt.type === DELIVERY_DESTINATION_TYPES.OTHER_HUB && prev.hubLocationNote === 'Kho chính Công ty' ? '' : prev.hubLocationNote)
                              }))
                            }
                            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold cursor-pointer ${active ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-700 border-slate-200 hover:border-blue-300'
                              }`}
                          >
                            <Icon className="w-3.5 h-3.5 shrink-0" />
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    {form.deliveryDestinationType === DELIVERY_DESTINATION_TYPES.DIRECT_TO_SITE && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Điểm lắp đặt (Cây địa điểm) <span className="text-rose-500">*</span></label>
                        <LocationTreeSelect
                          locations={projectLocations}
                          value={form.locationNodeId}
                          onChange={(val) => setForm({ ...form, locationNodeId: val })}
                          leafOnly
                          ariaLabel="Điểm nhận hàng"
                        />
                      </div>
                    )}

                    {form.deliveryDestinationType === DELIVERY_DESTINATION_TYPES.OTHER_HUB && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Tên &amp; Địa chỉ Điểm tập kết khác <span className="text-rose-500">*</span></label>
                        <input
                          type="text"
                          required
                          value={form.hubLocationNote}
                          onChange={(e) => setForm({ ...form, hubLocationNote: e.target.value })}
                          placeholder="VD: Kho tạm UBND xã Yên Bài..."
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* 3 Contacts (Tên + SĐT, không chức danh) */}
                {(() => {
                  const modalProc = form.procurementBatchId ? procMap.get(form.procurementBatchId) : null;
                  const modalDrivers = getDriversForSupplier(modalProc?.supplierId);
                  const modalReceivers = getReceiversForLocation(form.locationNodeId || modalProc?.destinationLocationNodeId);
                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs">
                      <div className="space-y-1.5">
                        <div className="font-semibold text-slate-800">Người giao hàng (VD: lái xe NCC)</div>
                        {modalDrivers.length > 0 && (
                          <select
                            value=""
                            onChange={(e) => {
                              if (!e.target.value) return;
                              const parsed = parseContactOptionValue(e.target.value);
                              setForm((prev) => ({
                                ...prev,
                                senderContactName: parsed.contactName,
                                senderContactPhone: parsed.phone
                              }));
                            }}
                            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700"
                          >
                            <option value="">-- Chọn nhanh từ Danh mục NCC --</option>
                            {modalDrivers.map((drv, idx) => (
                              <option key={`${drv.contactName}-${idx}`} value={formatContactOptionValue(drv)}>
                                {drv.contactName}{drv.phone ? ` (${drv.phone})` : ''}
                              </option>
                            ))}
                          </select>
                        )}
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={form.senderContactName}
                            onChange={(e) => setForm({ ...form, senderContactName: e.target.value })}
                            placeholder="Tên người giao"
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <input
                            type="text"
                            value={form.senderContactPhone}
                            onChange={(e) => setForm({ ...form, senderContactPhone: e.target.value })}
                            placeholder="SĐT người giao"
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <div className="font-semibold text-slate-800">Người nhận tại điểm lắp đặt</div>
                        {modalReceivers.length > 0 && (
                          <select
                            value=""
                            onChange={(e) => {
                              if (!e.target.value) return;
                              const parsed = parseContactOptionValue(e.target.value);
                              setForm((prev) => ({
                                ...prev,
                                receiverContactName: parsed.contactName,
                                receiverContactPhone: parsed.phone
                              }));
                            }}
                            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700"
                          >
                            <option value="">-- Chọn nhanh từ Cây địa điểm --</option>
                            {modalReceivers.map((rec, idx) => (
                              <option key={`${rec.contactName}-${idx}`} value={formatContactOptionValue(rec)}>
                                {rec.contactName}{rec.phone ? ` (${rec.phone})` : ''}
                              </option>
                            ))}
                          </select>
                        )}
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={form.receiverContactName}
                            onChange={(e) => setForm({ ...form, receiverContactName: e.target.value })}
                            placeholder="Tên (bảo vệ, cô giáo...)"
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <input
                            type="text"
                            value={form.receiverContactPhone}
                            onChange={(e) => setForm({ ...form, receiverContactPhone: e.target.value })}
                            placeholder="SĐT người nhận"
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })()}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Ghi chú chung kho tạm / giao nhận</label>
                  <input
                    type="text"
                    value={form.offsiteWarehouseNote}
                    onChange={(e) => setForm({ ...form, offsiteWarehouseNote: e.target.value })}
                    placeholder="VD: Kho trường chỉ nhận được 7 chiếc, 3 chiếc gửi kho tạm..."
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                  />
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">CP Vận chuyển (đ)</label>
                    <input
                      type="number"
                      min="0"
                      value={form.shippingCost}
                      onChange={(e) => setForm({ ...form, shippingCost: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Tên khoản phát sinh</label>
                    <input
                      type="text"
                      value={form.extraCostName}
                      onChange={(e) => setForm({ ...form, extraCostName: e.target.value })}
                      placeholder="Phí kho tạm / bốc xếp"
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Số tiền phát sinh (đ)</label>
                    <input
                      type="number"
                      min="0"
                      value={form.extraCostAmount}
                      onChange={(e) => setForm({ ...form, extraCostAmount: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs tabular-nums"
                    />
                  </div>
                </div>
                {!editingDelivery && itemSplits.length === 0 && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2 text-xs">
                    <div>
                      <span className="font-semibold text-slate-800">Biên bản bàn giao / giao nhận ({createReceipts.length} file)</span>
                      <div className="text-[11px] text-slate-500">Có thể tải lên ngay khi tạo hoặc bổ sung sau trên thẻ giao nhận trước khi chốt Đã giao nhận.</div>
                    </div>
                    <SmartFileUploader
                      buttonLabel="Tải Biên bản bàn giao"
                      fileInputAriaLabel="Tải Biên bản bàn giao khi tạo"
                      hardCopyButtonLabel="Đã nhận"
                      hardCopyLabel="Đã nhận"
                      hardCopyButtonClass="bg-emerald-50 border-emerald-300 hover:bg-emerald-100 text-emerald-700"
                      existingFiles={createReceipts}
                      onUploadFile={(file, meta) => handleModalReceiptFile(file, meta, setCreateReceipts)}
                    />
                    {createReceipts.length > 0 && (
                      <AttachmentFolderTree
                        files={createReceipts}
                        onRemoveFile={(target) => setCreateReceipts((prev) => prev.filter((f) => (f.id || f.fileName) !== (target.id || target.fileName)))}
                      />
                    )}
                  </div>
                )}
              </div>

              {itemSplits.length > 0 && (
                <div className="lg:col-span-6 space-y-3">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-3">
                    {/* 3-Column Product Delivery Quantity Picker */}
                    <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
                      <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-bold text-slate-800">
                          Danh sách sản phẩm trong đơn ({itemSplits.length} mặt hàng)
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setItemSplits((prev) =>
                              prev.map((row) => ({
                                ...row,
                                totalDeliveredQty: row.remainingQty,
                                siteReceivedQty: row.remainingQty,
                                offsiteStoredQty: 0,
                                tempTransferStatus: TEMP_TRANSFER_STATUSES.NONE
                              }))
                            )
                          }
                          className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Nhận tất cả
                        </button>
                      </div>
                      <div className="max-h-[420px] overflow-y-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead className="bg-slate-50/70 border-b border-slate-200 text-[11px] text-slate-600 sticky top-0">
                            <tr>
                              <th className="py-2 px-3 font-semibold">Sản phẩm</th>
                              <th className="py-2 px-2 font-semibold text-right w-20">Đã nhận</th>
                              <th className="py-2 px-2 font-semibold text-right w-24">Nhận</th>
                              <th className="py-2 px-3 font-semibold text-right w-28">Tổng (Còn lại)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {itemSplits.map((sp, idx) => {
                              const maxAvail = Number(sp.remainingQty ?? sp.totalDeliveredQty ?? 0);
                              const currentReceive = Number(sp.totalDeliveredQty || 0);
                              const remainAfter = Math.max(0, maxAvail - currentReceive);
                              const totalOrdered = Number(sp.orderedQty ?? maxAvail);
                              return (
                                <tr key={sp.productId || sp.allocationId || idx} className="hover:bg-slate-50/60">
                                  <td className="py-2 px-3">
                                    <div className="font-semibold text-slate-900">{sp.productName}</div>
                                    {sp.sku && <div className="text-[10px] font-mono text-slate-400">{sp.sku}</div>}
                                  </td>
                                  <td className="py-2 px-2 text-right tabular-nums text-slate-600">
                                    {Number(sp.alreadyDeliveredQty || 0)}
                                  </td>
                                  <td className="py-2 px-2 text-right">
                                    <input
                                      type="number"
                                      min="0"
                                      max={maxAvail}
                                      disabled={maxAvail === 0}
                                      aria-label={`SL nhận ${sp.productName}`}
                                      value={currentReceive}
                                      onChange={(e) => {
                                        const nextQty = Math.max(0, Math.min(maxAvail, Number(e.target.value || 0)));
                                        setItemSplits((prev) =>
                                          prev.map((row, i) => {
                                            if (i !== idx) return row;
                                            const nextOff = Math.min(nextQty, Number(row.offsiteStoredQty || 0));
                                            return {
                                              ...row,
                                              totalDeliveredQty: nextQty,
                                              siteReceivedQty: nextQty - nextOff,
                                              offsiteStoredQty: nextOff
                                            };
                                          })
                                        );
                                      }}
                                      className="w-20 rounded border border-slate-300 bg-white px-2 py-1 text-xs text-right tabular-nums disabled:bg-slate-100"
                                    />
                                  </td>
                                  <td className="py-2 px-3 text-right tabular-nums font-semibold">
                                    <span className={remainAfter > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                                      {remainAfter}
                                    </span>
                                    <span className="text-slate-400"> / {totalOrdered}</span>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={hasTempSplit}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setHasTempSplit(checked);
                          if (!checked) {
                            setItemSplits((prev) =>
                              prev.map((row) => ({
                                ...row,
                                siteReceivedQty: row.totalDeliveredQty,
                                offsiteStoredQty: 0,
                                offsiteWarehouseNote: '',
                                tempTransferStatus: TEMP_TRANSFER_STATUSES.NONE
                              }))
                            );
                          }
                        }}
                        className="rounded border-slate-300 text-blue-600"
                      />
                      <span>Có gửi một phần sang kho tạm / kho khác (điểm nhận không đủ chứa)</span>
                    </label>

                    {!hasTempSplit ? (
                      <div className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-2.5 py-1.5 font-medium">
                        Mặc định nhận đủ 100% số lượng ({itemSplits.reduce((s, r) => s + Number(r.totalDeliveredQty || 0), 0)} SP) tại điểm đã chọn.
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-60 overflow-y-auto">
                        {itemSplits.map((sp, idx) => {
                          const al = allocMap.get(sp.allocationId);
                          const p = sp.productId ? productMap.get(sp.productId) : (al ? productMap.get(al.productId) : null);
                          const total = Number(sp.totalDeliveredQty || 0);
                          const off = Number(sp.offsiteStoredQty || 0);
                          const site = Math.max(0, total - off);
                          const sitePctRow = total > 0 ? Math.round((site * 100) / total) : 100;
                          const offPctRow = total > 0 ? Math.max(0, 100 - sitePctRow) : 0;
                          const hasTemp = off > 0;
                          return (
                            <div key={sp.productId || sp.allocationId || idx} className="bg-white p-2.5 rounded-lg border border-slate-200 space-y-2 text-xs">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <div className="font-semibold text-slate-900">
                                    {sp.productName || p?.name || sp.allocationId}
                                  </div>
                                  <div className="text-[11px] text-slate-500 tabular-nums">
                                    Tổng đặt: <strong>{total}</strong> · Nhận tại điểm: <strong className="text-emerald-700">{site} ({sitePctRow}%)</strong>
                                    {hasTemp && (
                                      <> · Gửi kho: <strong className="text-amber-700">{off} ({offPctRow}%)</strong></>
                                    )}
                                  </div>
                                </div>
                                <label className="flex items-center gap-1.5">
                                  <span className="text-[11px] text-amber-800 font-semibold">SL gửi kho tạm:</span>
                                  <input
                                    type="number"
                                    min="0"
                                    max={total}
                                    value={off}
                                    onChange={(e) => {
                                      const nextOff = Math.max(0, Math.min(total, Number(e.target.value || 0)));
                                      const nextSite = total - nextOff;
                                      setItemSplits((prev) =>
                                        prev.map((row, i) => (i === idx ? {
                                          ...row,
                                          siteReceivedQty: nextSite,
                                          offsiteStoredQty: nextOff,
                                          tempTransferStatus: nextOff > 0 ? (row.tempTransferStatus === TEMP_TRANSFER_STATUSES.NONE ? TEMP_TRANSFER_STATUSES.IN_TEMP_WAREHOUSE : row.tempTransferStatus) : TEMP_TRANSFER_STATUSES.NONE
                                        } : row))
                                      );
                                    }}
                                    className="w-16 rounded border border-amber-300 px-1.5 py-1 text-xs tabular-nums text-right"
                                  />
                                </label>
                              </div>
                              {hasTemp && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1.5 border-t border-slate-100">
                                  <input
                                    type="text"
                                    value={sp.offsiteWarehouseNote || ''}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setItemSplits((prev) => prev.map((row, i) => (i === idx ? { ...row, offsiteWarehouseNote: val } : row)));
                                    }}
                                    placeholder="Tên kho tạm cho sản phẩm này..."
                                    className="w-full rounded border border-amber-300 px-2 py-1 text-[11px]"
                                  />
                                  <select
                                    value={sp.tempTransferStatus || TEMP_TRANSFER_STATUSES.IN_TEMP_WAREHOUSE}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setItemSplits((prev) => prev.map((row, i) => (i === idx ? { ...row, tempTransferStatus: val } : row)));
                                    }}
                                    className="w-full rounded border border-amber-300 px-2 py-1 text-[11px] bg-white"
                                  >
                                    <option value={TEMP_TRANSFER_STATUSES.IN_TEMP_WAREHOUSE}>Đang ở kho tạm</option>
                                    <option value={TEMP_TRANSFER_STATUSES.TRANSFERRED_TO_SITE}>Đã chuyển về điểm lắp đặt</option>
                                  </select>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  {!editingDelivery && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2 text-xs">
                      <div>
                        <span className="font-semibold text-slate-800">Biên bản bàn giao / giao nhận ({createReceipts.length} file)</span>
                        <div className="text-[11px] text-slate-500">Có thể tải lên ngay khi tạo hoặc bổ sung sau trên thẻ giao nhận trước khi chốt Đã giao nhận.</div>
                      </div>
                      <SmartFileUploader
                        buttonLabel="Tải Biên bản bàn giao"
                        fileInputAriaLabel="Tải Biên bản bàn giao khi tạo"
                        hardCopyButtonLabel="Đã nhận"
                        hardCopyLabel="Đã nhận"
                        hardCopyButtonClass="bg-emerald-50 border-emerald-300 hover:bg-emerald-100 text-emerald-700"
                        existingFiles={createReceipts}
                        onUploadFile={(file, meta) => handleModalReceiptFile(file, meta, setCreateReceipts)}
                      />
                      {createReceipts.length > 0 && (
                        <AttachmentFolderTree
                          files={createReceipts}
                          onRemoveFile={(target) => setCreateReceipts((prev) => prev.filter((f) => (f.id || f.fileName) !== (target.id || target.fileName)))}
                        />
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setShowCreate(false);
                  setEditingDelivery(null);
                  setSplitSourceDelivery(null);
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs cursor-pointer"
              >
                Hủy
              </button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer">
                {editingDelivery
                  ? (editingDelivery.status === DELIVERY_STATUSES.SCHEDULED ? 'Lưu phiếu nhận' : 'Lưu cập nhật')
                  : 'Lưu đợt giao nhận'}
              </button>
            </div>
          </form>
        </div>
      )}

      {editingForward && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingForward(null);
          }}
        >
          <form onSubmit={handleSaveForward} className="w-full max-w-lg bg-white rounded-xl p-5 space-y-3 shadow-xl border border-slate-200 max-h-[90vh] overflow-y-auto text-xs">
            <h3 className="text-base font-bold text-slate-900">
              {getForwardTitle(editingForward)} ({editingForward.code})
            </h3>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Điểm lắp đặt đích (Cây địa điểm) <span className="text-rose-500">*</span></label>
              <LocationTreeSelect
                locations={projectLocations}
                value={forwardForm.forwardLocationNodeId}
                onChange={(val) => setForwardForm({ ...forwardForm, forwardLocationNodeId: val })}
                leafOnly
                ariaLabel="Điểm lắp đặt đích chuyển hàng"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Chọn Đơn vị / Người vận chuyển</label>
                <select
                  aria-label="Đơn vị vận chuyển chuyển hàng"
                  value={forwardForm.forwardCarrierId}
                  onChange={(e) => handleSelectForwardCarrier(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                >
                  <option value="">-- Tự nhập hoặc chọn từ danh mục --</option>
                  {carrierList.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Người phụ trách chuyển hàng <span className="text-rose-500">*</span></label>
                <select
                  required
                  aria-label="Người phụ trách chuyển hàng"
                  value={forwardForm.forwardAssigneeId}
                  onChange={(e) => setForwardForm({ ...forwardForm, forwardAssigneeId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                >
                  {activeUsers.map((u) => (
                    <option key={u.id} value={u.id}>{u.fullName}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tên đơn vị / người vận chuyển <span className="text-rose-500">*</span></label>
                <input
                  type="text"
                  required
                  value={forwardForm.forwardCarrierName}
                  onChange={(e) => setForwardForm({ ...forwardForm, forwardCarrierName: e.target.value })}
                  placeholder="VD: Nhà xe Minh Anh / Anh Hùng"
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">SĐT vận chuyển</label>
                <input
                  type="text"
                  value={forwardForm.forwardCarrierPhone}
                  onChange={(e) => setForwardForm({ ...forwardForm, forwardCarrierPhone: e.target.value })}
                  placeholder="09xx..."
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">CP vận chuyển bổ sung (đ)</label>
                <input
                  type="number"
                  min="0"
                  value={forwardForm.forwardShippingCost}
                  onChange={(e) => setForwardForm({ ...forwardForm, forwardShippingCost: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Ngày chuyển</label>
                <input
                  type="date"
                  value={forwardForm.forwardPlannedAt}
                  onChange={(e) => setForwardForm({ ...forwardForm, forwardPlannedAt: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Trạng thái chuyển hàng</label>
                <select
                  value={forwardForm.forwardStatus}
                  onChange={(e) => setForwardForm({ ...forwardForm, forwardStatus: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                >
                  <option value="pending">Chờ chuyển đến điểm lắp đặt</option>
                  <option value="in_transit">Đang chuyển đến điểm lắp đặt</option>
                  <option value="delivered">Đã bàn giao</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Ghi chú chuyển hàng</label>
              <input
                type="text"
                value={forwardForm.forwardNote}
                onChange={(e) => setForwardForm({ ...forwardForm, forwardNote: e.target.value })}
                placeholder="Ghi chú chuyến chuyển hàng..."
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingForward(null)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs cursor-pointer">Hủy</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer">Lưu thông tin chuyển hàng</button>
            </div>
          </form >
        </div >
      )}
      {
        detailDelivery && (
          <Step2DeliveryDetailModal
            delivery={detailDelivery}
            linkedProc={detailDelivery.procurementBatchId ? procMap.get(detailDelivery.procurementBatchId) : null}
            locations={projectLocations}
            products={products}
            allocations={allocations}
            users={users}
            onUploadReceiptFile={handleUploadReceiptFile}
            onMarkItemTransferredToSite={handleMarkItemTransferredToSite}
            onOpenForwardModal={handleOpenForwardModal}
            onMarkForwardDelivered={handleMarkForwardDelivered}
            onEdit={handleOpenEdit}
            onClose={() => setDetailDeliveryId(null)}
          />
        )
      }

      {(() => {
        const activeDetailGroup = detailGroupKey ? unifiedEntries.find((e) => e.key === detailGroupKey) : null;
        if (!activeDetailGroup || activeDetailGroup.kind !== 'group') return null;
        const gProc = activeDetailGroup.proc;
        const gSupplier = gProc?.supplierId ? supplierMap.get(gProc.supplierId) : null;
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setDetailGroupKey(null);
            }}
          >
            <div className="w-full max-w-4xl bg-white rounded-xl shadow-2xl border border-slate-200 max-h-[90vh] flex flex-col overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-slate-200 font-mono text-xs font-bold text-slate-800">
                      {gProc?.code || activeDetailGroup.key}
                    </span>
                    <h3 className="text-sm font-bold text-slate-900 truncate">
                      {gProc?.batchName || activeDetailGroup.waves[0]?.batchName || 'Chi tiết đơn giao nhận'}
                    </h3>
                  </div>
                  {gSupplier && (
                    <div className="text-xs text-slate-500 mt-0.5">Nhà cung cấp: {gSupplier.name}</div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setDetailGroupKey(null)}
                  aria-label="Đóng chi tiết đơn giao nhận"
                  className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Đóng
                </button>
              </div>

              <div className="p-5 overflow-y-auto space-y-4 text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                    <div className="text-[10px] uppercase font-semibold text-slate-500">Tổng SL mua (B1)</div>
                    <div className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">{activeDetailGroup.totalOrderedQty} SP</div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                    <div className="text-[10px] uppercase font-semibold text-slate-500">Đã lập phiếu</div>
                    <div className="text-sm font-bold text-blue-700 tabular-nums mt-0.5">{activeDetailGroup.totalDeliveredQty} SP</div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                    <div className="text-[10px] uppercase font-semibold text-slate-500">Còn lại chưa lập</div>
                    <div className={`text-sm font-bold tabular-nums mt-0.5 ${activeDetailGroup.remainingQty > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                      {activeDetailGroup.remainingQty} SP
                    </div>
                  </div>
                  <div className="rounded-lg border border-blue-200 bg-blue-50 p-2.5">
                    <div className="text-[10px] uppercase font-semibold text-blue-700">Tổng CP giao nhận</div>
                    <div className="text-sm font-bold text-blue-900 tabular-nums mt-0.5">{formatVnd(activeDetailGroup.totalGroupCost || 0)}</div>
                  </div>
                </div>

                {Array.isArray(gProc?.items) && gProc.items.length > 0 && (
                  <div className="rounded-lg border border-slate-200 overflow-hidden">
                    <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 font-bold text-slate-800">
                      Danh sách mặt hàng của đơn Bước 1 ({gProc.items.length} mặt hàng)
                    </div>
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead>
                        <tr className="border-b border-slate-100 text-slate-500 bg-white">
                          <th className="py-1.5 px-3 font-semibold">Mã SP</th>
                          <th className="py-1.5 px-2 font-semibold">Tên sản phẩm</th>
                          <th className="py-1.5 px-2 font-semibold">ĐVT</th>
                          <th className="py-1.5 px-3 text-right font-semibold">SL mua</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {gProc.items.map((it, idx) => {
                          const prod = it.productId ? productMap.get(it.productId) : null;
                          return (
                            <tr key={it.allocationId || it.productId || idx}>
                              <td className="py-1.5 px-3 font-mono text-slate-600">{it.productCode || it.sku || prod?.sku || '—'}</td>
                              <td className="py-1.5 px-2 font-medium text-slate-800">{it.productName || prod?.name || 'Sản phẩm'}</td>
                              <td className="py-1.5 px-2 text-slate-600">{it.unit || prod?.unit || '—'}</td>
                              <td className="py-1.5 px-3 text-right font-semibold tabular-nums text-slate-900">{it.qty || 0}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-bold text-slate-800">
                      Danh sách phiếu nhận con ({activeDetailGroup.waves.length} phiếu)
                    </div>
                    {activeDetailGroup.remainingQty > 0 && gProc && (
                      <button
                        type="button"
                        onClick={() => {
                          setDetailGroupKey(null);
                          handleOpenCreate(gProc);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Tạo phiếu nhận
                      </button>
                    )}
                  </div>
                  {activeDetailGroup.waves.length === 0 && (
                    <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3 py-4 text-center text-slate-500">
                      Đơn này chưa lập phiếu nhận nào. Nhấn <strong>+ Tạo phiếu nhận</strong> để lập phiếu nhận thực tế.
                    </div>
                  )}
                  {activeDetailGroup.waves.map((w, idx) => {
                    const wLoc = w.locationNodeId ? locMap.get(w.locationNodeId) : null;
                    const wUser = w.assigneeId ? userMap.get(w.assigneeId) : null;
                    const wStatusLabel = w.status === DELIVERY_STATUSES.DELIVERED
                      ? 'Đã nhận'
                      : w.status === DELIVERY_STATUSES.IN_DELIVERY
                        ? 'Đang nhận'
                        : 'Chờ tạo phiếu';
                    const wStatusCls = w.status === DELIVERY_STATUSES.DELIVERED
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : w.status === DELIVERY_STATUSES.IN_DELIVERY
                        ? 'bg-blue-50 text-blue-700 border-blue-200'
                        : 'bg-slate-100 text-slate-600 border-slate-200';
                    const wItems = Array.isArray(w.items) ? w.items : [];
                    return (
                      <div key={w.id} className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 rounded bg-slate-100 font-mono text-[11px] font-bold text-slate-700">
                              {w.code}
                            </span>
                            <span className="font-semibold text-slate-800">Phiếu nhận #{idx + 1}</span>
                            <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${wStatusCls}`}>
                              {wStatusLabel}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] text-slate-600">
                              CP: <strong className="text-slate-900 tabular-nums">{formatVnd(w.totalDeliveryCost || 0)}</strong>
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const targetGroupKey = activeDetailGroup.key;
                                const targetWaveId = w.id;
                                setDetailGroupKey(null);
                                setExpandedGroupIds((prev) => {
                                  if (prev.has(targetGroupKey)) return prev;
                                  const next = new Set(prev);
                                  next.add(targetGroupKey);
                                  return next;
                                });
                                setExpandedCardIds((prev) => {
                                  if (prev.has(targetWaveId)) return prev;
                                  const next = new Set(prev);
                                  next.add(targetWaveId);
                                  return next;
                                });
                                setTimeout(() => {
                                  const el = document.getElementById(`del-card-${targetWaveId}`);
                                  if (el && typeof el.scrollIntoView === 'function') {
                                    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                  }
                                }, 60);
                              }}
                              className="px-2 py-0.5 rounded border border-slate-200 bg-slate-50 hover:bg-blue-50 text-[11px] font-semibold text-blue-700 cursor-pointer"
                            >
                              Mở phiếu
                            </button>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-600">
                          <span><strong>Điểm nhận:</strong> {wLoc?.name || w.hubLocationNote || '—'}</span>
                          {w.status !== DELIVERY_STATUSES.SCHEDULED && (
                            <span><strong>Phụ trách:</strong> {wUser?.fullName || '—'}</span>
                          )}
                          <span><strong>Ngày giao:</strong> {formatDateDdMmYyyy(w.deliveredAt || w.plannedDeliveryAt) || '—'}</span>
                          <span><strong>Biên bản:</strong> {(w.handoverReceiptFiles || []).length} file</span>
                        </div>
                        {w.deliveryDestinationType !== DELIVERY_DESTINATION_TYPES.DIRECT_TO_SITE && w.status === DELIVERY_STATUSES.DELIVERED && (() => {
                          const wFwdLoc = w.forwardLocationNodeId ? locMap.get(w.forwardLocationNodeId) : null;
                          const wFwdUser = w.forwardAssigneeId ? userMap.get(w.forwardAssigneeId) : null;
                          const wFwdDelivered = w.forwardStatus === 'delivered';
                          const wFwdHasInfo = Boolean(w.forwardCarrierName || w.forwardLocationNodeId);
                          const wCanEditFwd = isLeader || canEditTask(w) || (currentUser?.id && currentUser.id === w.forwardAssigneeId);
                          const wFwdBadge = wFwdDelivered
                            ? { label: 'Đã chuyển về điểm LĐ', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
                            : wFwdHasInfo
                              ? { label: 'Đang chuyển về điểm LĐ', cls: 'bg-blue-50 text-blue-700 border-blue-200' }
                              : { label: 'Chưa chuyển về điểm LĐ', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
                          return (
                            <div className="rounded-md border border-indigo-200/80 bg-indigo-50/40 px-2.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-700">
                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold ${wFwdBadge.cls}`}>
                                  <Truck className="w-3 h-3 shrink-0" />
                                  {wFwdBadge.label}
                                </span>
                                <span>
                                  <strong>Điểm LĐ đích:</strong>{' '}
                                  {wFwdLoc?.name || w.forwardLocationNodeId || <span className="text-amber-700 font-medium">Chưa chọn</span>}
                                </span>
                                {w.forwardCarrierName && (
                                  <span><strong>Đơn vị VC:</strong> {w.forwardCarrierName}</span>
                                )}
                                {wFwdUser?.fullName && (
                                  <span><strong>Phụ trách chuyển:</strong> {wFwdUser.fullName}</span>
                                )}
                                {w.forwardPlannedAt && (
                                  <span><strong>Ngày chuyển:</strong> {formatDateDdMmYyyy(w.forwardPlannedAt) || w.forwardPlannedAt}</span>
                                )}
                              </div>
                              {wCanEditFwd && !wFwdDelivered && (
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {!wFwdHasInfo ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setDetailGroupKey(null);
                                        handleOpenForwardModal(w);
                                      }}
                                      className="px-2 py-0.5 rounded bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold cursor-pointer"
                                    >
                                      Chuyển hàng
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => handleMarkForwardDelivered(w)}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                                    >
                                      <CheckCircle2 className="w-3 h-3" /> Đã nhận tại điểm LĐ
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                        {wItems.length > 0 && (
                          <div className="border-t border-slate-100 pt-1.5">
                            <table className="w-full text-left border-collapse text-[11px]">
                              <thead>
                                <tr className="text-slate-500">
                                  <th className="py-1 pr-2 font-semibold">Sản phẩm</th>
                                  <th className="py-1 px-2 text-right font-semibold">SL nhận</th>
                                  <th className="py-1 pl-2 text-right font-semibold">Kho tạm</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {wItems.map((it, i) => (
                                  <tr key={it.allocationId || it.productId || i}>
                                    <td className="py-1 pr-2 text-slate-800">{it.productName || productMap.get(it.productId)?.name || 'Sản phẩm'}</td>
                                    <td className="py-1 px-2 text-right font-semibold tabular-nums text-slate-900">{it.totalDeliveredQty || 0}</td>
                                    <td className="py-1 pl-2 text-right tabular-nums text-slate-600">{it.offsiteStoredQty || 0}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {
        onBulkImportDeliveries && (
          <ExcelImportModal
            open={showImport}
            entityType={IMPORT_ENTITY_TYPES.DELIVERY}
            title="Import Phân phát & Giao nhận (Bước 2) từ Excel"
            subtitle={
              readyHubBatches.length > 0
                ? `File mẫu đã điền sẵn ${readyHubBatches.length} Lô đã về Điểm tập kết từ Bước 1 — chỉ cần chọn Điểm nhỏ nhận hàng, CP vận chuyển và điền Tỷ lệ gửi nhờ (%) nếu điểm nhỏ không đáp ứng được.`
                : 'Nhập nhanh nhiều đợt giao nhận, tỷ lệ gửi nhờ bên khác và chi phí vận chuyển.'
            }
            templateButtonLabel={
              readyHubBatches.length > 0
                ? `Tải Excel mẫu từ ${readyHubBatches.length} Lô đã về tập kết (.xlsx)`
                : 'Tải File Excel mẫu (.xlsx)'
            }
            templateFilePrefix={`b2-phan-phat-${project.code}`}
            context={{ project, users, locations: projectLocations, procurements, deliveries, allocations }}
            previewColumns={[
              { key: 'code', label: 'Mã đợt' },
              { key: 'batchName', label: 'Tên đơn hàng' },
              { key: 'locationLabel', label: 'Điểm nhận' },
              { key: 'siteReceivedPercent', label: '% Điểm / Gửi nhờ', render: (r) => `${r.siteReceivedPercent}% / ${r.offsiteStoredPercent}%` },
              { key: 'shippingCost', label: 'CP Vận chuyển', render: (r) => formatVnd(r.shippingCost || 0) }
            ]}
            onConfirmImport={(rows) => onBulkImportDeliveries(rows)}
            onClose={() => setShowImport(false)}
          />
        )
      }
    </div >
  );
}
