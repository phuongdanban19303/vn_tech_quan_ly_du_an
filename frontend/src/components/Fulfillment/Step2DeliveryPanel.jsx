import React, { useState } from 'react';
import { Plus, Upload, CheckCircle2, AlertTriangle, Warehouse, MapPin, FileText, ChevronDown, ChevronRight, FileSpreadsheet, Eye } from 'lucide-react';
import { DELIVERY_STATUSES } from '../../domain/fulfillment-delivery.js';
import { IMPORT_ENTITY_TYPES } from '../../domain/excel-bulk-import.js';
import { getLeafLocations } from '../../domain/partners-locations.js';
import { formatVnd } from '../../utils/formatters.js';
import { useFileViewer } from '../../contexts/FileViewerContext.jsx';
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
  const projectLocations = locations.filter((l) => l.projectId === project.id && l.active !== false);
  const leafLocations = getLeafLocations(project.id, locations);
  const locMap = new Map(projectLocations.map((l) => [l.id, l]));
  const userMap = new Map(users.map((u) => [u.id, u]));
  const procMap = new Map(procurements.map((p) => [p.id, p]));
  const productMap = new Map(products.map((p) => [p.id, p]));
  const allocMap = new Map(allocations.map((a) => [a.id, a]));

  const [showCreate, setShowCreate] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [expandedIds, setExpandedIds] = useState(() => new Set());
  const [itemSplits, setItemSplits] = useState([]);
  const [errorMsg, setErrorMsg] = useState('');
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
        allocationId: it.allocationId,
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

  const handleCreate = (e) => {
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
      onCreateDelivery({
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
        items: payloadItems
      });
      setShowCreate(false);
    } catch (err) {
      setErrorMsg(err.message || 'Không thể tạo đợt giao nhận.');
    }
  };

  const handleUploadReceipt = async (batchId, fileEvent) => {
    const file = fileEvent.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    try {
      const payload = await prepareUploadedFilePayload(file, {
        uploadedBy: users[0]?.id
      });
      onAddDeliveryFile(batchId, payload);
      fileEvent.target.value = '';
    } catch (err) {
      setErrorMsg(err.message || 'Không thể tải Biên bản giao nhận.');
    }
  };

  const handleQuickReceipt = (batchId) => {
    setErrorMsg('');
    try {
      onAddDeliveryFile(batchId, {
        fileName: `BB-Giao-Nhan-${batchId}.pdf`,
        sizeBytes: 310000,
        uploadedBy: users[0]?.id
      });
    } catch (err) {
      setErrorMsg(err.message || 'Không thể đính kèm Biên bản.');
    }
  };

  const handleMarkDelivered = (batch) => {
    setErrorMsg('');
    try {
      onUpdateDelivery(batch.id, {
        status: DELIVERY_STATUSES.DELIVERED,
        deliveredAt: batch.deliveredAt || new Date().toISOString().slice(0, 10)
      });
    } catch (err) {
      setErrorMsg(err.message || 'Không thể chốt giao nhận.');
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
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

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
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${
                          needsInstall
                            ? 'bg-blue-50 text-blue-700 border-blue-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {needsInstall ? 'Có LĐ → Bước 4' : 'Không LĐ → Xong ngay'}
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
                    <div className="text-xs text-slate-600">
                      <strong>Phụ trách giao nhận:</strong> {assignee?.fullName || del.assigneeId} •{' '}
                      <span>Ngày giao: <strong>{del.deliveredAt || del.plannedDeliveryAt || '—'}</strong></span>
                      {linkedProc && <span className="ml-2 text-slate-500">• Từ lô B1: <strong>{linkedProc.code}</strong></span>}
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
                    {(del.handoverReceiptFiles || []).length > 0 ? (
                      <button
                        type="button"
                        onClick={() => openFileViewer(del.handoverReceiptFiles[del.handoverReceiptFiles.length - 1])}
                        className="inline-flex items-center gap-1 text-xs text-emerald-700 hover:text-emerald-900 hover:underline font-medium cursor-pointer"
                        title="Bấm để xem Biên bản giao nhận"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        {del.handoverReceiptFiles[del.handoverReceiptFiles.length - 1].fileName}
                        <Eye className="w-3 h-3 opacity-70" />
                      </button>
                    ) : (
                      <span className="text-xs text-amber-700 font-medium">Chưa có Biên bản giao nhận</span>
                    )}
                    <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      Tải Biên bản
                      <input type="file" className="hidden" onChange={(e) => handleUploadReceipt(del.id, e)} />
                    </label>
                    {(del.handoverReceiptFiles || []).length === 0 && (
                      <button
                        type="button"
                        onClick={() => handleQuickReceipt(del.id)}
                        className="px-2.5 py-1 rounded-lg bg-slate-800 text-white text-xs font-medium cursor-pointer"
                      >
                        +BB mẫu
                      </button>
                    )}
                    {del.status !== DELIVERY_STATUSES.DELIVERED && (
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
          title="Import Đợt Giao nhận (Bước 2) từ Excel / CSV"
          subtitle="Nhập nhiều đợt giao nhận, tỷ lệ % tại điểm / gửi kho tạm và chi phí vận chuyển, phát sinh."
          templateFilePrefix={`b2-giao-nhan-${project.code}`}
          context={{ users, locations: projectLocations, procurements }}
          previewColumns={[
            { key: 'code', label: 'Mã đợt' },
            { key: 'batchName', label: 'Tên lô' },
            { key: 'locationLabel', label: 'Điểm nhận' },
            { key: 'siteReceivedPercent', label: '% Điểm / Kho', render: (r) => `${r.siteReceivedPercent}% / ${r.offsiteStoredPercent}%` },
            { key: 'shippingCost', label: 'CP Vận chuyển', render: (r) => formatVnd(r.shippingCost || 0) }
          ]}
          onConfirmImport={(rows) => onBulkImportDeliveries(rows)}
          onClose={() => setShowImport(false)}
        />
      )}
    </div>
  );
}
