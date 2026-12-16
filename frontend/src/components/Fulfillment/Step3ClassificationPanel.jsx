import React, { useState } from 'react';
import { GitFork, Wrench, PackageCheck, ArrowRight, Warehouse, ChevronDown, ChevronRight } from 'lucide-react';
import { ORIGIN_SCOPES } from '../../domain/fulfillment-procurement.js';
import { BATCH_GATE_STATUSES } from '../../domain/fulfillment-delivery.js';

const GATE_STATUS_META = {
  [BATCH_GATE_STATUSES.IN_PROCUREMENT]: { label: 'Đang nhập mua (B1)', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  [BATCH_GATE_STATUSES.READY_FOR_DELIVERY]: { label: 'Chờ giao nhận (B2)', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  [BATCH_GATE_STATUSES.COMPLETED_NO_INSTALL]: { label: 'Hoàn thành ngay (→ B5)', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  [BATCH_GATE_STATUSES.WAITING_INSTALLATION]: { label: 'Chờ lắp đặt (→ B4)', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  [BATCH_GATE_STATUSES.INSTALLING]: { label: 'Đang thi công (B4)', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  [BATCH_GATE_STATUSES.COMPLETED_INSTALLED]: { label: 'Đã lắp xong (→ B5)', cls: 'bg-teal-50 text-teal-800 border-teal-200' },
  [BATCH_GATE_STATUSES.INSTALLATION_FAILED]: { label: 'Không làm được (B4)', cls: 'bg-rose-50 text-rose-700 border-rose-200' }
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
  const [filterMode, setFilterMode] = useState('all'); // all | install | non_install
  const [expandedBatchIds, setExpandedBatchIds] = useState(() => new Set());
  const batches = batchGate?.batches || [];
  const nonInstallBatches = batchGate?.nonInstallBatches || [];
  const installBatches = batchGate?.installBatches || [];
  const summary = batchGate?.summary || {};
  const procMap = new Map(procurements.map((p) => [p.id, p]));
  const delMap = new Map(deliveries.map((d) => [d.id, d]));
  const allocMap = new Map(allocations.map((a) => [a.id, a]));
  const productMap = new Map(products.map((p) => [p.id, p]));

  const toggleExpand = (batchId) => {
    setExpandedBatchIds((prev) => {
      const next = new Set(prev);
      if (next.has(batchId)) next.delete(batchId);
      else next.add(batchId);
      return next;
    });
  };

  const filtered = batches.filter((b) => {
    if (filterMode === 'install') return Boolean(b.requiresInstallation);
    if (filterMode === 'non_install') return !b.requiresInstallation;
    return true;
  });

  const handleToggleInstall = (batch) => {
    const nextValue = !batch.requiresInstallation;
    if (batch.sourceType === 'PROCUREMENT' && batch.procurementBatchId) {
      onUpdateProcurement(batch.procurementBatchId, { requiresInstallation: nextValue });
    } else if (batch.deliveryBatchId) {
      onUpdateDelivery(batch.deliveryBatchId, { requiresInstallation: nextValue });
    }
  };

  const handleCycleOrigin = (batch) => {
    if (batch.sourceType !== 'PROCUREMENT' || !batch.procurementBatchId) {
      return;
    }
    const idx = ORIGIN_CYCLE.indexOf(batch.originScope);
    const nextScope = ORIGIN_CYCLE[(idx + 1) % ORIGIN_CYCLE.length];
    onUpdateProcurement(batch.procurementBatchId, { originScope: nextScope });
  };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-sm font-bold text-slate-900">Bước 3: Cổng Phân loại &amp; Điều hướng Lắp đặt theo Lô hàng (Có LĐ / Không LĐ)</h3>
        <p className="text-xs text-slate-500">
          Điều hướng tự động toàn bộ từng <strong>Lô hàng</strong> sau Bước 2 Giao nhận: Lô <strong>Không LĐ</strong> hoàn thành ngay sang Bước 5; Lô <strong>Có LĐ</strong> chuyển thẳng sang Bước 4 Thi công.
        </p>
      </div>

      {/* Two-Branch Visual Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div
          onClick={() => setFilterMode(filterMode === 'non_install' ? 'all' : 'non_install')}
          className={`rounded-xl border p-4 cursor-pointer transition-colors ${
            filterMode === 'non_install' ? 'bg-emerald-50 border-emerald-400' : 'bg-white border-slate-200 hover:border-emerald-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800">
              <PackageCheck className="w-4 h-4" />
              Nhánh 1: Không lắp đặt (Không LĐ)
            </span>
            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold tabular-nums">
              {nonInstallBatches.length} lô hàng
            </span>
          </div>
          <p className="text-xs text-slate-600">
            VD: Lô chăn màn, thảm nỉ, thiết bị y tế... Giao xong ở Bước 2 → tự động <strong>Hoàn thành ngay</strong> → Bước 5 Nghiệm thu.
          </p>
          <div className="mt-2 text-xs font-semibold text-emerald-700">
            Đã hoàn thành ngay sau giao nhận: {summary.nonInstallDoneBatches || 0}/{nonInstallBatches.length} lô
          </div>
        </div>

        <div
          onClick={() => setFilterMode(filterMode === 'install' ? 'all' : 'install')}
          className={`rounded-xl border p-4 cursor-pointer transition-colors ${
            filterMode === 'install' ? 'bg-blue-50 border-blue-400' : 'bg-white border-slate-200 hover:border-blue-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-800">
              <Wrench className="w-4 h-4" />
              Nhánh 2: Có lắp đặt (Có LĐ)
            </span>
            <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-xs font-bold tabular-nums">
              {installBatches.length} lô hàng
            </span>
          </div>
          <p className="text-xs text-slate-600">
            VD: Lô Smart TV, thiết bị bếp inox, điều hòa... Sau Bước 2 → chuyển <strong>Chờ lắp đặt</strong> → bắt buộc hoàn tất Bước 4 Thi công.
          </p>
          <div className="mt-2 flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-blue-700">
              Chờ lắp: {summary.installWaitingBatches || 0} • Đang thi công: {summary.installInProgressBatches || 0} • Xong: {summary.installDoneBatches || 0}/{installBatches.length}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onGoToStep4();
              }}
              className="inline-flex items-center gap-1 text-blue-600 font-semibold hover:underline cursor-pointer"
            >
              Sang Bước 4 <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Batch Classification Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-slate-700 flex items-center gap-1.5">
            <GitFork className="w-3.5 h-3.5 text-blue-600" />
            Danh sách Lô hàng điều hướng ({filtered.length} lô) — Bấm trực tiếp để đổi nhóm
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
                  filterMode === tab.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-3 font-semibold">Lô hàng / Quy mô</th>
                <th className="py-2.5 px-3 font-semibold">Nguồn gốc (Bước 1)</th>
                <th className="py-2.5 px-3 font-semibold">Phân loại Lắp đặt (Bước 3)</th>
                <th className="py-2.5 px-3 font-semibold">Giao nhận (B2)</th>
                <th className="py-2.5 px-3 font-semibold">Trạng thái điều hướng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((batch) => {
                const st = GATE_STATUS_META[batch.gateStatus] || GATE_STATUS_META.in_procurement;
                const originMeta = ORIGIN_LABELS[batch.originScope] || ORIGIN_LABELS.DOMESTIC_VN;
                const sourceItems =
                  (batch.procurementBatchId && procMap.get(batch.procurementBatchId)?.items) ||
                  (batch.deliveryBatchId && delMap.get(batch.deliveryBatchId)?.items) ||
                  [];
                const isExpanded = expandedBatchIds.has(batch.id);
                return (
                  <React.Fragment key={batch.id}>
                    <tr className="hover:bg-slate-50">
                      <td className="py-2.5 px-3">
                        <div className="flex items-start gap-1.5">
                          {sourceItems.length > 0 && (
                            <button
                              type="button"
                              onClick={() => toggleExpand(batch.id)}
                              className="mt-0.5 p-0.5 rounded hover:bg-slate-200 text-slate-500 cursor-pointer shrink-0"
                              aria-label="Xem sản phẩm trong lô"
                            >
                              {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                            </button>
                          )}
                          <div>
                            <div className="font-semibold text-slate-900">{batch.batchName}</div>
                            <div className="text-[11px] text-slate-500">
                              <span className="font-mono">{batch.code}</span>
                              {batch.quantitySummary && <span> • {batch.quantitySummary}</span>}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        {batch.sourceType === 'PROCUREMENT' ? (
                          <button
                            type="button"
                            onClick={() => handleCycleOrigin(batch)}
                            className={`px-2 py-0.5 rounded border text-[11px] font-semibold cursor-pointer ${originMeta.cls}`}
                            title="Bấm để đổi phạm vi nguồn gốc lô"
                          >
                            {originMeta.label}
                          </button>
                        ) : (
                          <span className="text-slate-400">Giao độc lập</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={() => handleToggleInstall(batch)}
                          className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold cursor-pointer ${
                            batch.requiresInstallation
                              ? 'bg-blue-50 text-blue-700 border-blue-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          {batch.requiresInstallation ? 'Có LĐ (Qua B4)' : 'Không LĐ (Bỏ qua B4)'}
                        </button>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className={batch.deliveryStatus === 'delivered' ? 'text-emerald-700 font-semibold' : 'text-slate-500'}>
                            {batch.deliveryStatus === 'delivered' ? 'Đã giao' : 'Chưa giao xong'}
                          </span>
                          {batch.offsiteStoredPercent > 0 && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-semibold">
                              <Warehouse className="w-3 h-3" />
                              {batch.offsiteStoredPercent}% kho tạm
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${st.cls}`}>
                          {st.label}
                        </span>
                      </td>
                    </tr>
                    {isExpanded && sourceItems.length > 0 && (
                      <tr className="bg-slate-50/70">
                        <td colSpan={5} className="px-6 py-2">
                          <div className="flex flex-wrap gap-1.5">
                            {sourceItems.map((it, idx) => {
                              const al = allocMap.get(it.allocationId);
                              const p = al ? productMap.get(al.productId) : null;
                              return (
                                <span key={idx} className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] text-slate-700">
                                  {p?.name || it.allocationId} <strong className="font-mono">×{it.qty || it.totalDeliveredQty}</strong>
                                </span>
                              );
                            })}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500">
                    Chưa có lô hàng nào trong nhóm này. Hãy tạo Lô nhập mua ở Bước 1.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
