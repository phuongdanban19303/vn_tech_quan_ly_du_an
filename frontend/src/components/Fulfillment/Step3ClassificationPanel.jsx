import React, { useState } from 'react';
import { GitFork, Wrench, PackageCheck, ArrowRight } from 'lucide-react';
import { ORIGIN_TYPES } from '../../domain/products.js';

export const FULFILLMENT_STATUS_META = {
  pending_purchase: { label: 'Chờ nhập mua', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  purchased: { label: 'Đã nhập kho', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  delivered: { label: 'Đang giao nhận', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  waiting_installation: { label: 'Chờ lắp đặt (→ B4)', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  installing: { label: 'Đang thi công (B4)', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  installation_failed: { label: 'Không làm được (B4)', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  completed: { label: 'Hoàn thành (→ B5)', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  accepted: { label: 'Đã nghiệm thu', cls: 'bg-teal-50 text-teal-800 border-teal-200' }
};

export default function Step3ClassificationPanel({
  allocations,
  products,
  onUpdateClassification,
  onGoToStep4
}) {
  const [filterMode, setFilterMode] = useState('all'); // all | install | non_install
  const productMap = new Map(products.map((p) => [p.id, p]));

  const nonInstallAllocs = allocations.filter((a) => !a.requiresInstallation);
  const installAllocs = allocations.filter((a) => a.requiresInstallation);
  const nonInstallDone = nonInstallAllocs.filter((a) => a.fulfillmentStatus === 'completed' || a.fulfillmentStatus === 'accepted').length;
  const installWaiting = installAllocs.filter((a) => a.fulfillmentStatus === 'waiting_installation').length;
  const installDone = installAllocs.filter((a) => a.fulfillmentStatus === 'completed' || a.fulfillmentStatus === 'accepted').length;

  const filtered = allocations.filter((a) => {
    if (filterMode === 'install') return Boolean(a.requiresInstallation);
    if (filterMode === 'non_install') return !a.requiresInstallation;
    return true;
  });

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-sm font-bold text-slate-900">Bước 3: Cổng Phân loại & Điều hướng Lắp đặt (Có LĐ / Không LĐ)</h3>
        <p className="text-xs text-slate-500">
          Quyết định tự động luồng hàng sau Bước 2 Giao nhận: hàng <strong>Không lắp đặt</strong> hoàn thành ngay và đi thẳng sang Bước 5; hàng <strong>Có lắp đặt</strong> buộc qua Bước 4 Thi công.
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
              {nonInstallAllocs.length} mặt hàng
            </span>
          </div>
          <p className="text-xs text-slate-600">
            VD: chăn màn, thảm nỉ, thiết bị y tế... Giao đủ ở Bước 2 → tự động <strong>Hoàn thành ngay</strong> → Bước 5 Nghiệm thu.
          </p>
          <div className="mt-2 text-xs font-semibold text-emerald-700">
            Đã hoàn thành ngay sau giao nhận: {nonInstallDone}/{nonInstallAllocs.length} dòng hàng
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
              {installAllocs.length} mặt hàng
            </span>
          </div>
          <p className="text-xs text-slate-600">
            VD: Tivi, bàn ghế, thiết bị bếp, điều hòa... Sau Bước 2 → chuyển <strong>Chờ lắp đặt</strong> → bắt buộc hoàn tất Bước 4 Thi công.
          </p>
          <div className="mt-2 flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-blue-700">
              Chờ lắp: {installWaiting} • Đã lắp xong: {installDone}/{installAllocs.length}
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

      {/* Classification Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-slate-700 flex items-center gap-1.5">
            <GitFork className="w-3.5 h-3.5 text-blue-600" />
            Danh sách phân loại ({filtered.length} mặt hàng) — Bấm trực tiếp để đổi nhóm
          </span>
          <div className="flex items-center gap-1">
            {[
              { id: 'all', label: `Tất cả (${allocations.length})` },
              { id: 'install', label: `Có LĐ (${installAllocs.length})` },
              { id: 'non_install', label: `Không LĐ (${nonInstallAllocs.length})` }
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

        <div className="overflow-x-auto max-h-96 overflow-y-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2 px-3 font-semibold">Sản phẩm</th>
                <th className="py-2 px-3 font-semibold text-right">Đã giao / Tổng KL</th>
                <th className="py-2 px-3 font-semibold">Nguồn gốc (Bước 1)</th>
                <th className="py-2 px-3 font-semibold">Phân loại Lắp đặt (Bước 3)</th>
                <th className="py-2 px-3 font-semibold">Trạng thái điều hướng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((alloc) => {
                const prod = productMap.get(alloc.productId);
                const st = FULFILLMENT_STATUS_META[alloc.fulfillmentStatus] || FULFILLMENT_STATUS_META.pending_purchase;
                return (
                  <tr key={alloc.id} className="hover:bg-slate-50">
                    <td className="py-2 px-3">
                      <div className="font-semibold text-slate-900">{prod?.name || alloc.productId}</div>
                      <div className="text-[11px] font-mono text-slate-500">{prod?.sku} • {prod?.category}</div>
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums">
                      <strong>{alloc.receivedQty || 0}</strong> / {alloc.totalQty}
                    </td>
                    <td className="py-2 px-3">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateClassification(alloc.id, {
                            originType: alloc.originType === ORIGIN_TYPES.IMPORTED ? ORIGIN_TYPES.DOMESTIC_VN : ORIGIN_TYPES.IMPORTED
                          })
                        }
                        className={`px-2 py-0.5 rounded border text-[11px] font-semibold cursor-pointer ${
                          alloc.originType === ORIGIN_TYPES.IMPORTED
                            ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                            : 'bg-teal-50 text-teal-700 border-teal-200'
                        }`}
                      >
                        {alloc.originType === ORIGIN_TYPES.IMPORTED ? 'Nhập khẩu (CO-CQ)' : 'SX tại VN (GTCNXX)'}
                      </button>
                    </td>
                    <td className="py-2 px-3">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateClassification(alloc.id, {
                            requiresInstallation: !alloc.requiresInstallation
                          })
                        }
                        className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold cursor-pointer ${
                          alloc.requiresInstallation
                            ? 'bg-blue-50 text-blue-700 border-blue-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {alloc.requiresInstallation ? 'Có LĐ (Qua B4)' : 'Không LĐ (Bỏ qua B4)'}
                      </button>
                    </td>
                    <td className="py-2 px-3">
                      <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${st.cls}`}>
                        {st.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
