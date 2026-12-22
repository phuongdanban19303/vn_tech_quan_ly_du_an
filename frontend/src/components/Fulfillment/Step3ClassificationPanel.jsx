import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  GitFork,
  PackageCheck,
  Pencil,
  SlidersHorizontal,
  Wrench,
  X
} from 'lucide-react';
import { ORIGIN_SCOPES } from '../../domain/fulfillment-procurement.js';
import { BATCH_GATE_STATUSES } from '../../domain/fulfillment-delivery.js';
import { useToast } from '../../contexts/ToastContext.jsx';

const GATE_STATUS_META = {
  [BATCH_GATE_STATUSES.IN_PROCUREMENT]: { label: 'Đang nhập mua', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  [BATCH_GATE_STATUSES.READY_FOR_DELIVERY]: { label: 'Chờ giao nhận', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  [BATCH_GATE_STATUSES.COMPLETED_NO_INSTALL]: { label: 'Hoàn thành ngay', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  [BATCH_GATE_STATUSES.WAITING_INSTALLATION]: { label: 'Chờ lắp đặt', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  [BATCH_GATE_STATUSES.INSTALLING]: { label: 'Đang thi công', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  [BATCH_GATE_STATUSES.COMPLETED_INSTALLED]: { label: 'Đã lắp xong', cls: 'bg-teal-50 text-teal-800 border-teal-200' },
  [BATCH_GATE_STATUSES.INSTALLATION_FAILED]: { label: 'Không làm được', cls: 'bg-rose-50 text-rose-700 border-rose-200' }
};

const ORIGIN_CYCLE = [ORIGIN_SCOPES.IMPORTED, ORIGIN_SCOPES.DOMESTIC_VN, ORIGIN_SCOPES.MIXED];
const ORIGIN_LABELS = {
  [ORIGIN_SCOPES.IMPORTED]: { label: 'Nhập khẩu (CO-CQ)', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  [ORIGIN_SCOPES.DOMESTIC_VN]: { label: 'SX tại VN (GTCNXX)', cls: 'bg-teal-50 text-teal-700 border-teal-200' },
  [ORIGIN_SCOPES.MIXED]: { label: 'Hỗn hợp (CO-CQ + VN)', cls: 'bg-purple-50 text-purple-700 border-purple-200' }
};

export default function Step3ClassificationPanel({
  batchGate,
  procurements = [],
  deliveries = [],
  allocations = [],
  products = [],
  onUpdateProcurement,
  onUpdateDelivery,
  onGoToStep4
}) {
  const { toast } = useToast();
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [filterMode, setFilterMode] = useState('all'); // all | install | non_install
  const [expandedBatchIds, setExpandedBatchIds] = useState(() => new Set());
  const [editingKey, setEditingKey] = useState(null); // `${batch.id}::${idx}`

  const toggleExpandBatch = (batchId) => {
    setExpandedBatchIds((prev) => {
      const next = new Set(prev);
      if (next.has(batchId)) next.delete(batchId);
      else next.add(batchId);
      return next;
    });
  };
  const [editDraft, setEditDraft] = useState({ requiresInstallation: true, note: '' });
  const [saving, setSaving] = useState(false);

  const batches = batchGate?.batches || [];
  const nonInstallBatches = batchGate?.nonInstallBatches || [];
  const installBatches = batchGate?.installBatches || [];
  const summary = batchGate?.summary || {};
  const procMap = new Map(procurements.map((p) => [p.id, p]));
  const delMap = new Map(deliveries.map((d) => [d.id, d]));
  const allocMap = new Map(allocations.map((a) => [a.id, a]));
  const productMap = new Map(products.map((p) => [p.id, p]));

  const filtered = batches.filter((b) => {
    if (filterMode === 'install') return Boolean(b.requiresInstallation);
    if (filterMode === 'non_install') return !b.requiresInstallation;
    return true;
  });

  const handleToggleBatchInstall = async (batch) => {
    const nextValue = !batch.requiresInstallation;
    try {
      if (batch.sourceType === 'PROCUREMENT' && batch.procurementBatchId) {
        await onUpdateProcurement(batch.procurementBatchId, { requiresInstallation: nextValue });
      } else if (batch.deliveryBatchId) {
        await onUpdateDelivery(batch.deliveryBatchId, { requiresInstallation: nextValue });
      }
      toast.success('Đã cập nhật phân loại lắp đặt cho đơn hàng.');
    } catch (err) {
      toast.error(err?.message || 'Không thể cập nhật phân loại lắp đặt.');
    }
  };

  const handleCycleOrigin = async (batch) => {
    if (batch.sourceType !== 'PROCUREMENT' || !batch.procurementBatchId) {
      return;
    }
    const idx = ORIGIN_CYCLE.indexOf(batch.originScope);
    const nextScope = ORIGIN_CYCLE[(idx + 1) % ORIGIN_CYCLE.length];
    try {
      await onUpdateProcurement(batch.procurementBatchId, { originScope: nextScope });
    } catch (err) {
      toast.error(err?.message || 'Không thể đổi nguồn gốc đơn hàng.');
    }
  };

  const resolveItemMeta = (it, batch) => {
    const al = it.allocationId ? allocMap.get(it.allocationId) : null;
    const p = (al ? productMap.get(al.productId) : null) || (it.productId ? productMap.get(it.productId) : null);
    const name = it.productName || p?.name || it.sku || it.allocationId || 'Sản phẩm';
    const sku = it.sku || p?.sku || '';
    const unit = it.unit || p?.unit || 'Chiếc';
    const qty = it.qty || it.totalDeliveredQty || 1;
    const needsInstall = it.requiresInstallation !== undefined
      ? Boolean(it.requiresInstallation)
      : (al?.requiresInstallation !== undefined
        ? Boolean(al.requiresInstallation)
        : (p?.defaultRequiresInstallation !== undefined
          ? Boolean(p.defaultRequiresInstallation)
          : Boolean(batch.requiresInstallation)));
    const note = it.note || '';
    return { name, sku, unit, qty, needsInstall, note };
  };

  const handleStartEditItem = (batch, idx, meta) => {
    setEditingKey(`${batch.id}::${idx}`);
    setEditDraft({
      requiresInstallation: meta.needsInstall,
      note: meta.note || ''
    });
  };

  const handleSaveItem = async (batch, sourceItems, idx) => {
    if (saving) return;
    setSaving(true);
    try {
      const updatedItems = sourceItems.map((it, i) => (
        i === idx
          ? {
              ...it,
              requiresInstallation: Boolean(editDraft.requiresInstallation),
              note: editDraft.note.trim()
            }
          : it
      ));
      const anyNeedsInstall = updatedItems.some((it) => {
        if (it.requiresInstallation !== undefined) return Boolean(it.requiresInstallation);
        return resolveItemMeta(it, batch).needsInstall;
      });

      if (batch.procurementBatchId && onUpdateProcurement) {
        await onUpdateProcurement(batch.procurementBatchId, {
          items: updatedItems,
          requiresInstallation: anyNeedsInstall
        });
      } else if (batch.deliveryBatchId && onUpdateDelivery) {
        await onUpdateDelivery(batch.deliveryBatchId, {
          items: updatedItems,
          requiresInstallation: anyNeedsInstall
        });
      }
      setEditingKey(null);
      toast.success('Đã lưu phân loại & ghi chú sản phẩm.');
    } catch (err) {
      toast.error(err?.message || 'Không thể lưu thay đổi sản phẩm.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header + Advanced Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Bước 3: Danh sách sản phẩm Cần lắp đặt / Không cần lắp đặt theo Đơn hàng
          </h3>
          <p className="text-xs text-slate-500">
            Xem trực tiếp từng sản phẩm trong đơn hàng có cần lắp đặt hay không, chỉnh sửa phân loại hoặc thêm ghi chú nếu cần.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
              showAdvanced || filterMode !== 'all'
                ? 'bg-indigo-50 border-indigo-300 text-indigo-800'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Lọc &amp; Phân loại nâng cao
            {showAdvanced ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          </button>

          {onGoToStep4 && (
            <button
              type="button"
              onClick={onGoToStep4}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              Mở Thi công (B4) <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Advanced Filtering & Batch Branching */}
      {showAdvanced && (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div
              onClick={() => setFilterMode(filterMode === 'non_install' ? 'all' : 'non_install')}
              className={`rounded-xl border p-3.5 cursor-pointer transition-colors ${
                filterMode === 'non_install' ? 'bg-emerald-50 border-emerald-400' : 'bg-white border-slate-200 hover:border-emerald-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                  <PackageCheck className="w-4 h-4" />
                  Đơn hàng Không lắp đặt (Không LĐ)
                </span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold tabular-nums">
                  {nonInstallBatches.length} đơn hàng
                </span>
              </div>
              <div className="text-[11px] text-emerald-700 font-medium">
                Hoàn thành ngay sau giao nhận: {summary.nonInstallDoneBatches || 0}/{nonInstallBatches.length} lô
              </div>
            </div>

            <div
              onClick={() => setFilterMode(filterMode === 'install' ? 'all' : 'install')}
              className={`rounded-xl border p-3.5 cursor-pointer transition-colors ${
                filterMode === 'install' ? 'bg-blue-50 border-blue-400' : 'bg-white border-slate-200 hover:border-blue-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-800">
                  <Wrench className="w-4 h-4" />
                  Đơn hàng Có lắp đặt (Có LĐ)
                </span>
                <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-xs font-bold tabular-nums">
                  {installBatches.length} đơn hàng
                </span>
              </div>
              <div className="text-[11px] text-blue-700 font-medium">
                Chờ lắp: {summary.installWaitingBatches || 0} • Đang thi công: {summary.installInProgressBatches || 0} • Xong: {summary.installDoneBatches || 0}/{installBatches.length}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-600 font-medium flex items-center gap-1.5">
              <GitFork className="w-3.5 h-3.5 text-blue-600" />
              Lọc nhanh danh sách đơn hàng ({filtered.length}/{batches.length} đơn hàng):
            </span>
            <div className="flex items-center gap-1">
              {[
                { id: 'all', label: `Tất cả (${batches.length})` },
                { id: 'install', label: `Có LĐ (${installBatches.length})` },
                { id: 'non_install', label: `Không LĐ (${nonInstallBatches.length})` }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterMode(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                    filterMode === tab.id ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Main View: Batches & Their Products Directly Visible */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl py-8 text-center text-xs text-slate-500">
          Chưa có đơn hàng nào trong nhóm này. Hãy tạo Đơn nhập mua ở Bước 1.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((batch) => {
            const st = GATE_STATUS_META[batch.gateStatus] || GATE_STATUS_META.in_procurement;
            const originMeta = ORIGIN_LABELS[batch.originScope] || ORIGIN_LABELS.DOMESTIC_VN;
            const sourceItems =
              (batch.procurementBatchId && procMap.get(batch.procurementBatchId)?.items) ||
              (batch.deliveryBatchId && delMap.get(batch.deliveryBatchId)?.items) ||
              [];
            const resolvedItems = sourceItems.map((it) => resolveItemMeta(it, batch));
            const needInstallCount = resolvedItems.filter((x) => x.needsInstall).length;
            const noInstallCount = resolvedItems.length - needInstallCount;
            const isExpanded = expandedBatchIds.has(batch.id);

            return (
              <div key={batch.id} className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
                {/* Batch Header (clickable dropdown toggle) */}
                <div
                  onClick={() => toggleExpandBatch(batch.id)}
                  className="px-4 py-3 bg-slate-50/80 hover:bg-slate-100/70 flex flex-wrap items-center justify-between gap-2 cursor-pointer transition-colors"
                >
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="p-0.5 rounded text-slate-500 shrink-0">
                      {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-[11px] font-mono font-bold">
                      {batch.code}
                    </span>
                    <span className="text-sm font-bold text-slate-900 truncate">{batch.batchName}</span>
                    {batch.quantitySummary && (
                      <span className="text-xs text-slate-500">({batch.quantitySummary})</span>
                    )}
                  </div>

                  <div
                    className="flex flex-wrap items-center gap-2 text-xs"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-semibold">
                      <Wrench className="w-3 h-3" />
                      {needInstallCount} cần LĐ
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                      <PackageCheck className="w-3 h-3" />
                      {noInstallCount} không LĐ
                    </span>
                    <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${st.cls}`}>
                      {st.label}
                    </span>
                    {showAdvanced && (
                      <>
                        {batch.sourceType === 'PROCUREMENT' && (
                          <button
                            type="button"
                            onClick={() => handleCycleOrigin(batch)}
                            className={`px-2 py-0.5 rounded border text-[11px] font-semibold cursor-pointer ${originMeta.cls}`}
                            title="Bấm để đổi phạm vi nguồn gốc đơn hàng"
                          >
                            {originMeta.label}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleToggleBatchInstall(batch)}
                          className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold cursor-pointer ${
                            batch.requiresInstallation
                              ? 'bg-blue-50 text-blue-700 border-blue-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          {batch.requiresInstallation ? 'Đơn hàng: Có LĐ' : 'Đơn hàng: Không LĐ'}
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Product List inside Batch (collapsed by default) */}
                {isExpanded && (
                  <div className="border-t border-slate-200">
                    {resolvedItems.length === 0 ? (
                      <div className="px-4 py-4 text-xs text-slate-400 italic">
                        Đơn hàng này chưa có danh sách mặt hàng chi tiết.
                      </div>
                    ) : (
                      <div className="overflow-x-auto max-h-[60vh] overflow-y-auto">
                        <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-white border-b border-slate-100 text-[11px] text-slate-500">
                        <tr>
                          <th className="py-2 px-4 font-semibold w-10">#</th>
                          <th className="py-2 px-3 font-semibold">Sản phẩm</th>
                          <th className="py-2 px-3 font-semibold text-right w-24">Số lượng</th>
                          <th className="py-2 px-3 font-semibold w-44">Lắp đặt</th>
                          <th className="py-2 px-3 font-semibold">Ghi chú</th>
                          <th className="py-2 px-4 font-semibold text-right w-32">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {resolvedItems.map((meta, idx) => {
                          const rowKey = `${batch.id}::${idx}`;
                          const isEditing = editingKey === rowKey;
                          const canEdit = Boolean(
                            (batch.procurementBatchId && onUpdateProcurement) ||
                            (batch.deliveryBatchId && onUpdateDelivery)
                          );

                          return (
                            <tr key={rowKey} className={isEditing ? 'bg-amber-50/40' : 'hover:bg-slate-50/60'}>
                              <td className="py-2.5 px-4 text-slate-400 tabular-nums">{idx + 1}</td>
                              <td className="py-2.5 px-3">
                                <div className="font-semibold text-slate-900">{meta.name}</div>
                                {meta.sku && (
                                  <div className="text-[11px] font-mono text-slate-400">{meta.sku}</div>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right font-semibold text-slate-700 tabular-nums">
                                {meta.qty} <span className="text-[11px] font-normal text-slate-500">{meta.unit}</span>
                              </td>
                              <td className="py-2.5 px-3">
                                {isEditing ? (
                                  <select
                                    aria-label={`Phân loại lắp đặt ${meta.name}`}
                                    value={editDraft.requiresInstallation ? 'yes' : 'no'}
                                    onChange={(e) => setEditDraft((prev) => ({
                                      ...prev,
                                      requiresInstallation: e.target.value === 'yes'
                                    }))}
                                    className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium"
                                  >
                                    <option value="yes">Cần lắp đặt</option>
                                    <option value="no">Không cần lắp đặt</option>
                                  </select>
                                ) : meta.needsInstall ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-semibold">
                                    <Wrench className="w-3 h-3" />
                                    Cần lắp đặt
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                                    <PackageCheck className="w-3 h-3" />
                                    Không cần LĐ
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3">
                                {isEditing ? (
                                  <input
                                    type="text"
                                    value={editDraft.note}
                                    onChange={(e) => setEditDraft((prev) => ({ ...prev, note: e.target.value }))}
                                    placeholder="Nhập ghi chú cho sản phẩm..."
                                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                                  />
                                ) : meta.note ? (
                                  <span className="text-slate-700">{meta.note}</span>
                                ) : (
                                  <span className="text-slate-300">—</span>
                                )}
                              </td>
                              <td className="py-2.5 px-4 text-right">
                                {isEditing ? (
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      disabled={saving}
                                      onClick={() => handleSaveItem(batch, sourceItems, idx)}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                                    >
                                      <Check className="w-3 h-3" />
                                      Lưu
                                    </button>
                                    <button
                                      type="button"
                                      disabled={saving}
                                      onClick={() => setEditingKey(null)}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-[11px] font-medium cursor-pointer"
                                    >
                                      <X className="w-3 h-3" />
                                      Huỷ
                                    </button>
                                  </div>
                                ) : canEdit ? (
                                  <button
                                    type="button"
                                    onClick={() => handleStartEditItem(batch, idx, meta)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold cursor-pointer"
                                  >
                                    <Pencil className="w-3 h-3" />
                                    Chỉnh sửa
                                  </button>
                                ) : null}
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
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
