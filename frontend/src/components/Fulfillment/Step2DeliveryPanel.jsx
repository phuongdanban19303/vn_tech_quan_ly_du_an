import React, { useState } from 'react';
import { Plus, Upload, CheckCircle2, AlertTriangle, Warehouse, MapPin, FileText, ChevronDown, ChevronRight, FileSpreadsheet, Eye, Share2, Trash2 } from 'lucide-react';
import { DELIVERY_STATUSES } from '../../domain/fulfillment-delivery.js';
import {
  buildDistributionDraftsFromBatch,
  getReadyToDistributeBatches
} from '../../domain/fulfillment-pull-through.js';
import { IMPORT_ENTITY_TYPES } from '../../domain/excel-bulk-import.js';
import { getLeafLocations } from '../../domain/partners-locations.js';
import { formatVnd } from '../../utils/formatters.js';
import { useFileViewer } from '../../contexts/FileViewerContext.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import AttachmentChip from '../Common/AttachmentChip.jsx';
import { isDocumentApprovedLocked } from '../../domain/auth-rbac.js';
import { prepareUploadedFilePayload } from '../../utils/fileStorage.js';
import LocationTreeSelect from '../Common/LocationTreeSelect.jsx';
import ExcelImportModal from '../Common/ExcelImportModal.jsx';

const STATUS_META = {
  [DELIVERY_STATUSES.SCHEDULED]: { label: 'Lên lịch giao', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  [DELIVERY_STATUSES.IN_DELIVERY]: { label: 'Đang giao hàng', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  [DELIVERY_STATUSES.DELIVERED]: { label: 'Đã giao nhận', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
};

export default function Step2DeliveryPanel({
  project,
  procurements = [],
  deliveries,
  allocations = [],
  products = [],
  locations,
  users,
  onCreateDelivery,
  onBulkImportDeliveries,
  onUpdateDelivery,
  onAddDeliveryFile
}) {
  const { openFileViewer } = useFileViewer();
  const { currentUser, isLeader, canEditTask } = useAuth();
  const projectLocations = locations.filter((l) => l.projectId === project.id && l.active !== false);
  const leafLocations = getLeafLocations(project.id, locations);
  const locMap = new Map(projectLocations.map((l) => [l.id, l]));
  const userMap = new Map(users.map((u) => [u.id, u]));
  const procMap = new Map(procurements.map((p) => [p.id, p]));
  const productMap = new Map(products.map((p) => [p.id, p]));
  const allocMap = new Map(allocations.map((a) => [a.id, a]));

  const formatDestinationLabel = (batch) => {
    if (!batch) return '';
    if (batch.deliveryDestinationType === 'DIRECT_TO_SITE') {
      const siteName = batch.directSiteNodeId ? (locMap.get(batch.directSiteNodeId)?.name || batch.directSiteNodeId) : '';
      return siteName ? `Giao thẳng: ${siteName}` : 'Giao thẳng Điểm lắp đặt';
    }
    if (batch.deliveryDestinationType === 'COMPANY_WAREHOUSE') {
      return `Tập kết: ${batch.hubLocationNote || 'Kho chính Công ty'}`;
    }
    return batch.hubLocationNote ? `Tập kết: ${batch.hubLocationNote}` : '';
  };

  const [showCreate, setShowCreate] = useState(false);
  const [createReceipts, setCreateReceipts] = useState([]);
  const [showImport, setShowImport] = useState(false);
  const [distributeBatch, setDistributeBatch] = useState(null);
  const [distAssigneeId, setDistAssigneeId] = useState(users[0]?.id || '');
  const [distPlannedAt, setDistPlannedAt] = useState(new Date().toISOString().slice(0, 10));
  const [distRows, setDistRows] = useState([]);
  const [distReceipts, setDistReceipts] = useState([]);
  const [expandedIds, setExpandedIds] = useState(() => new Set());
  const [itemSplits, setItemSplits] = useState([]);
  const [errorMsg, setErrorMsg] = useState('');
  const readyHubBatches = getReadyToDistributeBatches(procurements, deliveries);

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
          batchName: distributeBatch.batchName || `Lô ${distributeBatch.code}`,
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
    locationNodeId: leafLocations[0]?.id || '',
    plannedDeliveryAt: new Date().toISOString().slice(0, 10),
    siteReceivedPercent: 100,
    offsiteStoredPercent: 0,
    offsiteWarehouseNote: '',
    incidentNote: '',
    shippingCost: 0,
    extraCostName: '',
    extraCostAmount: 0
  });

  const buildSplitsForProc = (proc, offsitePct = 0) => {
    if (!proc || !Array.isArray(proc.items) || proc.items.length === 0) return [];
    return proc.items.map((it) => {
      const total = Number(it.qty) || 1;
      const off = Math.round((total * offsitePct) / 100);
      return {
        allocationId: it.allocationId || null,
        productId: it.productId || null,
        totalDeliveredQty: total,
        siteReceivedQty: total - off,
        offsiteStoredQty: off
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

  const handleOpenCreate = () => {
    setErrorMsg('');
    const firstProc = procurements[0] || null;
    setItemSplits(buildSplitsForProc(firstProc, 0));
    setForm((prev) => ({
      ...prev,
      code: `GN-${project.code}-${String(deliveries.length + 1).padStart(2, '0')}`,
      assigneeId: prev.assigneeId || users[0]?.id || '',
      locationNodeId: prev.locationNodeId || leafLocations[0]?.id || '',
      procurementBatchId: firstProc?.id || '',
      batchName: firstProc?.batchName || '',
      requiresInstallation: firstProc ? firstProc.requiresInstallation !== false : true,
      siteReceivedPercent: 100,
      offsiteStoredPercent: 0,
      offsiteWarehouseNote: '',
      incidentNote: '',
      shippingCost: 0,
      extraCostName: '',
      extraCostAmount: 0
    }));
    setCreateReceipts([]);
    setShowCreate(true);
  };

  const handleSelectProcurement = (procId) => {
    const selected = procMap.get(procId);
    if (selected) {
      setItemSplits(buildSplitsForProc(selected, Number(form.offsiteStoredPercent || 0)));
      setForm((prev) => ({
        ...prev,
        procurementBatchId: procId,
        batchName: selected.batchName || `Lô ${selected.code}`,
        requiresInstallation: selected.requiresInstallation !== false
      }));
      return;
    }
    setItemSplits([]);
    setForm((prev) => ({ ...prev, procurementBatchId: '' }));
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const extraCosts = form.extraCostName.trim()
        ? [{ name: form.extraCostName.trim(), amount: Number(form.extraCostAmount || 0) }]
        : [];
      const payloadItems = itemSplits.map((sp) => ({
        allocationId: sp.allocationId,
        totalDeliveredQty: Number(sp.totalDeliveredQty),
        siteReceivedQty: Number(sp.siteReceivedQty),
        offsiteStoredQty: Number(sp.offsiteStoredQty),
        offsiteWarehouseNote: Number(sp.offsiteStoredQty) > 0 ? form.offsiteWarehouseNote : ''
      }));
      await onCreateDelivery({
        code: form.code,
        procurementBatchId: form.procurementBatchId || null,
        batchName: form.batchName,
        requiresInstallation: form.requiresInstallation,
        assigneeId: form.assigneeId,
        locationNodeId: form.locationNodeId,
        plannedDeliveryAt: form.plannedDeliveryAt || null,
        siteReceivedPercent: Number(form.siteReceivedPercent),
        offsiteStoredPercent: Number(form.offsiteStoredPercent),
        offsiteWarehouseNote: form.offsiteWarehouseNote,
        incidentNote: form.incidentNote,
        shippingCost: Number(form.shippingCost || 0),
        extraCosts,
        handoverReceiptFiles: createReceipts,
        items: payloadItems
      });
      setCreateReceipts([]);
      setShowCreate(false);
    } catch (err) {
      setErrorMsg(err.message || 'Không thể tạo đợt giao nhận.');
    }
  };

  const buildReceiptPayloadList = async (files) => {
    const out = [];
    for (const file of files) {
      const payload = await prepareUploadedFilePayload(file, {
        uploadedBy: currentUser?.id || users[0]?.id,
        uploadedByName: currentUser?.fullName || ''
      });
      out.push({
        ...payload,
        id: payload.id || payload.fileId || `att-del-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        approvalStatus: 'pending'
      });
    }
    return out;
  };

  const handleUploadReceipt = async (batchId, fileEvent) => {
    const files = Array.from(fileEvent.target.files || []);
    if (files.length === 0) return;
    setErrorMsg('');
    try {
      const payloads = await buildReceiptPayloadList(files);
      for (const payload of payloads) {
        await onAddDeliveryFile(batchId, payload);
      }
      fileEvent.target.value = '';
    } catch (err) {
      setErrorMsg(err.message || 'Không thể tải Biên bản bàn giao.');
    }
  };

  const handleModalReceiptUpload = async (fileEvent, setter) => {
    const files = Array.from(fileEvent.target.files || []);
    if (files.length === 0) return;
    setErrorMsg('');
    try {
      const payloads = await buildReceiptPayloadList(files);
      setter((prev) => [...prev, ...payloads]);
      fileEvent.target.value = '';
    } catch (err) {
      setErrorMsg(err.message || 'Không thể tải Biên bản bàn giao.');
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

  const handleReassignAssignee = async (batchId, nextAssigneeId) => {
    if (!nextAssigneeId) return;
    setErrorMsg('');
    try {
      await onUpdateDelivery(batchId, { assigneeId: nextAssigneeId });
    } catch (err) {
      setErrorMsg(err.message || 'Không thể phân công lại người phụ trách giao nhận.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Bước 2: Giao nhận theo Lô hàng, Chia Kho tạm (%) &amp; Chi phí Vận chuyển</h3>
          <p className="text-xs text-slate-500">
            Chọn trực tiếp <strong>Lô hàng từ Bước 1</strong> (hoặc nhập tên lô), chia tỷ lệ <strong>% tại điểm nhận / % gửi kho tạm</strong>, tự cộng chi phí vận chuyển và bắt buộc có <strong>Biên bản giao nhận</strong>.
          </p>
        </div>
        {isLeader && (
          <div className="flex flex-wrap items-center gap-2">
            {onBulkImportDeliveries && (
              <button
                type="button"
                onClick={() => setShowImport(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Import Excel
              </button>
            )}
            <button
              type="button"
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Tạo đợt giao nhận
            </button>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Hub-and-Spoke Ready Batches from Step 1 */}
      {readyHubBatches.length > 0 && (() => {
        const pendingCount = readyHubBatches.filter((h) => !h.isFullyDistributed).length;
        return (
          <div className="bg-blue-50/60 border border-blue-200 rounded-xl p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-blue-950 flex items-center gap-1.5">
                  <Share2 className="w-3.5 h-3.5 text-blue-600" />
                  Lô hàng từ Bước 1 đã về Điểm tập kết ({readyHubBatches.length} lô · {pendingCount > 0 ? `${pendingCount} lô còn hàng cần phân phát` : 'Đã phân phát đủ 100%'})
                </div>
                <div className="text-[11px] text-blue-800/80">
                  Lấy tự động từ các lô đã chốt <strong>Đã nhập hàng</strong> ở Bước 1 &amp; tự trừ số lượng đã chia xuống các điểm nhỏ bên dưới.
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {readyHubBatches.map(({ batch, distributedCount, totalBatchQty, distributedQty, remainingQty, isFullyDistributed }) => (
                <div key={batch.id} className="bg-white border border-blue-100 rounded-lg px-3 py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 truncate">
                      <span className="font-mono text-slate-500 mr-1.5">{batch.code}</span>
                      {batch.batchName}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {formatDestinationLabel(batch) ? `${formatDestinationLabel(batch)} · ` : ''}
                      {totalBatchQty > 0
                        ? `Đã phân phát ${distributedQty}/${totalBatchQty} ĐV (${distributedCount} đợt)`
                        : (batch.quantitySummary || `${(batch.items || []).length} mặt hàng`)}
                      {' · '}
                      <span className={isFullyDistributed ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                        {isFullyDistributed
                          ? 'Đã phân phát đủ 100%'
                          : (totalBatchQty > 0 ? `Còn ${remainingQty} ĐV chờ phân phát` : 'Chờ phân phát')}
                      </span>
                    </div>
                  </div>
                  {isFullyDistributed ? (
                    <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Đã phân phát đủ
                    </span>
                  ) : (
                    isLeader && (
                      <button
                        type="button"
                        onClick={() => handleOpenDistribute(batch)}
                        className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        <Share2 className="w-3 h-3" />
                        {distributedCount > 0 ? 'Phân phát phần còn lại' : 'Phân phát lô này'}
                      </button>
                    )
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {deliveries.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-xl p-8 text-center text-xs text-slate-500">
          Chưa có đợt giao nhận nào.
        </div>
      ) : (
        <div className="space-y-3">
          {deliveries.map((del) => {
            const loc = locMap.get(del.locationNodeId);
            const assignee = userMap.get(del.assigneeId);
            const linkedProc = del.procurementBatchId ? procMap.get(del.procurementBatchId) : null;
            const statusInfo = STATUS_META[del.status] || STATUS_META.scheduled;
            const sitePct = del.siteReceivedPercent ?? 100;
            const offsitePct = del.offsiteStoredPercent ?? 0;
            const extraSum = (del.extraCosts || []).reduce((s, c) => s + (c.amount || 0), 0);
            const needsInstall = del.requiresInstallation !== false;
            const editable = canEditTask(del);
            const latestReceipt = (del.handoverReceiptFiles || []).length > 0
              ? del.handoverReceiptFiles[del.handoverReceiptFiles.length - 1]
              : null;
            const receiptLocked = latestReceipt ? isDocumentApprovedLocked(latestReceipt) : false;

            return (
              <div key={del.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-500">{del.code}</span>
                      <span className="text-sm font-bold text-slate-900">
                        {del.batchName || linkedProc?.batchName || `Lô giao nhận ${del.code}`}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${statusInfo.cls}`}>
                        {statusInfo.label}
                      </span>
                      {!isLeader && (
                        <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${editable ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-slate-100 text-slate-500 border-slate-200'}`}>
                          {editable ? 'Việc của bạn' : 'Chỉ xem'}
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${
                          needsInstall
                            ? 'bg-blue-50 text-blue-700 border-blue-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {needsInstall ? 'Có lắp đặt' : 'Không lắp đặt'}
                      </span>
                      {offsitePct > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-semibold">
                          <Warehouse className="w-3 h-3" />
                          Gửi kho tạm: {offsitePct}%
                        </span>
                      )}
                    </div>

                    <div className="text-xs text-slate-700 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      <strong>{loc?.name || del.locationNodeId}</strong>
                      <span className="text-slate-500">
                        • Đầu mối nhận: {del.receiverContactName || '—'} ({del.receiverContactPhone || '—'})
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 flex flex-wrap items-center gap-1.5">
                      <strong>Phụ trách giao nhận:</strong>
                      {isLeader ? (
                        <select
                          aria-label={`Phụ trách giao nhận ${del.code}`}
                          value={del.assigneeId || ''}
                          onChange={(e) => handleReassignAssignee(del.id, e.target.value)}
                          className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-xs text-slate-800"
                        >
                          {users.filter((u) => u.active !== false).map((u) => (
                            <option key={u.id} value={u.id}>{u.fullName}</option>
                          ))}
                        </select>
                      ) : (
                        <span>{assignee?.fullName || del.assigneeId}</span>
                      )}
                      <span>• Ngày giao: <strong>{del.deliveredAt || del.plannedDeliveryAt || '—'}</strong></span>
                      {linkedProc && <span className="ml-1 text-slate-500">• Từ lô B1: <strong>{linkedProc.code}</strong></span>}
                    </div>
                  </div>

                  {/* Cost Summary Box */}
                  <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs min-w-[210px] space-y-0.5">
                    <div className="flex justify-between text-slate-600">
                      <span>Vận chuyển:</span>
                      <span className="tabular-nums font-medium">{formatVnd(del.shippingCost || 0)}</span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Phát sinh ({(del.extraCosts || []).length} khoản):</span>
                      <span className="tabular-nums font-medium">{formatVnd(extraSum)}</span>
                    </div>
                    <div className="flex justify-between border-t border-slate-200 pt-1 font-bold text-slate-900">
                      <span>Tổng CP giao nhận:</span>
                      <span className="tabular-nums text-blue-700">{formatVnd(del.totalDeliveryCost || 0)}</span>
                    </div>
                  </div>
                </div>

                {/* Percentage Split Bar (Site vs Offsite Warehouse) */}
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-700">Phân bổ nhận hàng của Lô tại điểm trường</span>
                    <span className="tabular-nums">
                      <strong className="text-emerald-700">{sitePct}% tại điểm nhận</strong>
                      {offsitePct > 0 && (
                        <>
                          {' · '}
                          <strong className="text-amber-700">{offsitePct}% gửi kho tạm</strong>
                        </>
                      )}
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden flex">
                    <div className="bg-emerald-500 h-full" style={{ width: `${sitePct}%` }} />
                    {offsitePct > 0 && <div className="bg-amber-500 h-full" style={{ width: `${offsitePct}%` }} />}
                  </div>
                  {(del.offsiteWarehouseNote || del.incidentNote) && (
                    <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded px-2.5 py-1.5">
                      <strong>Ghi chú kho tạm / phát sinh:</strong> {del.offsiteWarehouseNote || del.incidentNote}
                    </div>
                  )}

                  {/* Contextual Offsite Item Badges + Expandable Full Item List */}
                  {(del.items || []).length > 0 && (
                    <div className="pt-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {del.items
                          .filter((it) => (it.offsiteStoredQty || 0) > 0)
                          .map((it, idx) => {
                            const alloc = allocMap.get(it.allocationId);
                            const prod = alloc ? productMap.get(alloc.productId) : null;
                            return (
                              <span key={idx} className="px-2 py-0.5 rounded bg-amber-100/80 text-amber-900 text-[11px] font-medium">
                                {prod?.name || it.allocationId}: gửi kho <strong>{it.offsiteStoredQty}/{it.totalDeliveredQty}</strong>
                              </span>
                            );
                          })}
                        <button
                          type="button"
                          onClick={() => toggleExpand(del.id)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                        >
                          {expandedIds.has(del.id) ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                          Xem chi tiết SP ({del.items.length})
                        </button>
                      </div>

                      {expandedIds.has(del.id) && (
                        <div className="overflow-x-auto border border-slate-200 rounded bg-white">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                              <tr>
                                <th className="py-1.5 px-2.5 font-semibold">Mặt hàng</th>
                                <th className="py-1.5 px-2.5 font-semibold text-right">Tổng giao</th>
                                <th className="py-1.5 px-2.5 font-semibold text-right">Tại điểm nhận</th>
                                <th className="py-1.5 px-2.5 font-semibold text-right">Gửi kho tạm</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {del.items.map((it, idx) => {
                                const alloc = allocMap.get(it.allocationId);
                                const prod = alloc ? productMap.get(alloc.productId) : null;
                                return (
                                  <tr key={idx}>
                                    <td className="py-1.5 px-2.5 font-medium text-slate-900">{prod?.name || it.allocationId}</td>
                                    <td className="py-1.5 px-2.5 text-right font-bold tabular-nums">{it.totalDeliveredQty}</td>
                                    <td className="py-1.5 px-2.5 text-right text-emerald-700 font-semibold tabular-nums">{it.siteReceivedQty}</td>
                                    <td className="py-1.5 px-2.5 text-right text-amber-700 font-semibold tabular-nums">{it.offsiteStoredQty}</td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Extra costs detail & Handover Receipt */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {(del.extraCosts || []).map((ec) => (
                      <span key={ec.id} className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px]">
                        {ec.name}: <strong>{formatVnd(ec.amount)}</strong>
                      </span>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {Array.isArray(del.handoverReceiptFiles) && del.handoverReceiptFiles.length > 0 ? (
                      del.handoverReceiptFiles.map((receiptFile, rIdx) => (
                        <AttachmentChip
                          key={receiptFile.id || receiptFile.fileId || rIdx}
                          file={receiptFile}
                          scope="delivery"
                          entityId={del.id}
                          ownerAssigneeId={del.assigneeId}
                        />
                      ))
                    ) : (
                      <span className="text-xs text-amber-700 font-medium">Chưa có Biên bản bàn giao</span>
                    )}
                    {(isLeader || (editable && !receiptLocked)) && (
                      <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-xs font-semibold text-blue-700 cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        Tải Biên bản bàn giao
                        <input type="file" multiple className="hidden" onChange={(e) => handleUploadReceipt(del.id, e)} />
                      </label>
                    )}
                    {editable && del.status !== DELIVERY_STATUSES.DELIVERED && (
                      <button
                        type="button"
                        onClick={() => handleMarkDelivered(del)}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Chốt Đã giao nhận
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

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
                <label className="block font-semibold text-slate-700 mb-1">Người phụ trách giao nhận *</label>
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
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Điểm nhỏ nhận hàng *</label>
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
                          <label className="block text-[11px] font-semibold text-amber-900 mb-1">Gửi nhờ tại đâu / Ghi chú xử lý *</label>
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
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-700">Biên bản bàn giao đính kèm ({distReceipts.length} file)</span>
                <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-blue-200 bg-white hover:bg-blue-50 text-blue-700 font-semibold cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  Tải Biên bản bàn giao
                  <input type="file" multiple className="hidden" onChange={(e) => handleModalReceiptUpload(e, setDistReceipts)} />
                </label>
              </div>
              {distReceipts.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {distReceipts.map((f, idx) => (
                    <span key={f.id || idx} className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px]">
                      <span>{f.fileName}</span>
                      <button
                        type="button"
                        onClick={() => setDistReceipts((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-rose-600 cursor-pointer"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form onSubmit={handleCreate} className="w-full max-w-lg bg-white rounded-xl p-5 space-y-3 shadow-xl border border-slate-200 max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-bold text-slate-900">Tạo đợt Giao nhận mới (Bước 2)</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mã đợt giao nhận *</label>
                <input
                  type="text"
                  required
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Người phụ trách (1 người) *</label>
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">Chọn Lô hàng từ Bước 1 (tùy chọn)</label>
              <select
                value={form.procurementBatchId}
                onChange={(e) => handleSelectProcurement(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
              >
                <option value="">— Tự nhập tên lô độc lập —</option>
                {procurements.map((p) => (
                  <option key={p.id} value={p.id}>
                    [{p.code}] {p.batchName || p.code} ({p.requiresInstallation === false ? 'Không LĐ' : 'Có LĐ'})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tên lô hàng giao nhận *</label>
                <input
                  type="text"
                  required
                  value={form.batchName}
                  onChange={(e) => setForm({ ...form, batchName: e.target.value })}
                  placeholder="VD: Lô Chăn màn bán trú..."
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

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Điểm nhận hàng (Nút lá trên Cây địa điểm) *</label>
              <LocationTreeSelect
                locations={projectLocations}
                value={form.locationNodeId}
                onChange={(val) => setForm({ ...form, locationNodeId: val })}
                leafOnly
                ariaLabel="Điểm nhận hàng"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nhận tại điểm (%)</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={form.siteReceivedPercent}
                  onChange={(e) => {
                    const site = Math.max(0, Math.min(100, Number(e.target.value || 0)));
                    setForm({ ...form, siteReceivedPercent: site, offsiteStoredPercent: 100 - site });
                  }}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Gửi kho tạm (%)</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={form.offsiteStoredPercent}
                  onChange={(e) => {
                    const off = Math.max(0, Math.min(100, Number(e.target.value || 0)));
                    setForm({ ...form, offsiteStoredPercent: off, siteReceivedPercent: 100 - off });
                    if (form.procurementBatchId) {
                      setItemSplits(buildSplitsForProc(procMap.get(form.procurementBatchId), off));
                    }
                  }}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs tabular-nums"
                />
              </div>
            </div>

            {Number(form.offsiteStoredPercent) > 0 && itemSplits.length > 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-2.5 space-y-1.5">
                <div className="text-xs font-bold text-amber-900">Chi tiết SL gửi kho tạm từng mặt hàng trong lô:</div>
                <div className="space-y-1 max-h-32 overflow-y-auto">
                  {itemSplits.map((sp, idx) => {
                    const al = allocMap.get(sp.allocationId);
                    const p = al ? productMap.get(al.productId) : null;
                    return (
                      <div key={sp.allocationId} className="grid grid-cols-12 items-center gap-2 text-xs bg-white px-2 py-1 rounded border border-amber-200">
                        <span className="col-span-6 truncate font-medium text-slate-800">{p?.name || sp.allocationId} (Tổng {sp.totalDeliveredQty})</span>
                        <div className="col-span-3 flex items-center gap-1">
                          <span className="text-[10px] text-slate-500">Điểm:</span>
                          <input
                            type="number"
                            min="0"
                            max={sp.totalDeliveredQty}
                            value={sp.siteReceivedQty}
                            onChange={(e) => {
                              const site = Math.max(0, Math.min(sp.totalDeliveredQty, Number(e.target.value || 0)));
                              setItemSplits((prev) =>
                                prev.map((row, i) => (i === idx ? { ...row, siteReceivedQty: site, offsiteStoredQty: row.totalDeliveredQty - site } : row))
                              );
                            }}
                            className="w-full rounded border border-slate-300 px-1 py-0.5 text-xs tabular-nums"
                          />
                        </div>
                        <div className="col-span-3 flex items-center gap-1">
                          <span className="text-[10px] text-amber-700">Kho:</span>
                          <input
                            type="number"
                            min="0"
                            max={sp.totalDeliveredQty}
                            value={sp.offsiteStoredQty}
                            onChange={(e) => {
                              const off = Math.max(0, Math.min(sp.totalDeliveredQty, Number(e.target.value || 0)));
                              setItemSplits((prev) =>
                                prev.map((row, i) => (i === idx ? { ...row, offsiteStoredQty: off, siteReceivedQty: row.totalDeliveredQty - off } : row))
                              );
                            }}
                            className="w-full rounded border border-amber-300 px-1 py-0.5 text-xs tabular-nums"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Ghi chú kho tạm / phát sinh (bắt buộc nếu gửi kho tạm &gt; 0%)</label>
              <input
                type="text"
                value={form.offsiteWarehouseNote}
                onChange={(e) => setForm({ ...form, offsiteWarehouseNote: e.target.value })}
                placeholder="VD: Điểm nhận chỉ chứa được 50%, 50% gửi kho phụ Ba Vì..."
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
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-slate-800">Biên bản bàn giao / giao nhận ({createReceipts.length} file)</span>
                  <div className="text-[11px] text-slate-500">Có thể tải lên ngay khi tạo hoặc bổ sung sau trên thẻ giao nhận trước khi chốt Đã giao nhận.</div>
                </div>
                <label className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-200 bg-white hover:bg-blue-50 text-blue-700 font-semibold cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  Tải Biên bản bàn giao
                  <input type="file" multiple aria-label="Tải Biên bản bàn giao khi tạo" className="hidden" onChange={(e) => handleModalReceiptUpload(e, setCreateReceipts)} />
                </label>
              </div>
              {createReceipts.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {createReceipts.map((f, idx) => (
                    <span key={f.id || idx} className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px]">
                      <span>{f.fileName}</span>
                      <button
                        type="button"
                        onClick={() => setCreateReceipts((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-rose-600 cursor-pointer"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCreate(false)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs cursor-pointer">Hủy</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer">Lưu đợt giao nhận</button>
            </div>
          </form>
        </div>
      )}
      {onBulkImportDeliveries && (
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
            { key: 'batchName', label: 'Tên lô' },
            { key: 'locationLabel', label: 'Điểm nhận' },
            { key: 'siteReceivedPercent', label: '% Điểm / Gửi nhờ', render: (r) => `${r.siteReceivedPercent}% / ${r.offsiteStoredPercent}%` },
            { key: 'shippingCost', label: 'CP Vận chuyển', render: (r) => formatVnd(r.shippingCost || 0) }
          ]}
          onConfirmImport={(rows) => onBulkImportDeliveries(rows)}
          onClose={() => setShowImport(false)}
        />
      )}
    </div>
  );
}
