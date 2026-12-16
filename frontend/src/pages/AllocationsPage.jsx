import React, { useState } from 'react';
import { Plus, MapPin } from 'lucide-react';
import { ORIGIN_TYPES, PRODUCT_CATEGORIES } from '../domain/products.js';
import { getLeafLocations } from '../domain/partners-locations.js';
import { formatVnd } from '../utils/formatters.js';
import LocationTreeSelect from '../components/Common/LocationTreeSelect.jsx';
import { FULFILLMENT_STATUS_META } from '../components/Fulfillment/Step3ClassificationPanel.jsx';

export default function AllocationsPage({
  project,
  allocations,
  products,
  partners,
  locations,
  searchQuery,
  onAddAllocation,
  onEditAllocation,
  onUpdateClassification
}) {
  const [categoryFilter, setCategoryFilter] = useState('');
  const [installFilter, setInstallFilter] = useState('all');
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [siteModalAlloc, setSiteModalAlloc] = useState(null);
  const [siteRows, setSiteRows] = useState([]);
  const [errorMsg, setErrorMsg] = useState('');

  const [newAlloc, setNewAlloc] = useState({
    productId: '',
    totalQty: 1,
    locationNodeId: '',
    note: ''
  });

  const productMap = new Map(products.map((p) => [p.id, p]));
  const projectLocations = locations.filter((l) => l.projectId === project.id && l.active !== false);
  const leafLocations = getLeafLocations(project.id, locations);
  const leafMap = new Map(leafLocations.map((l) => [l.id, l]));
  const contractors = partners.filter((p) => project.contractorIds?.includes(p.id));

  const filtered = allocations.filter((alloc) => {
    const prod = productMap.get(alloc.productId);
    if (!prod) return false;
    if (categoryFilter && prod.category !== categoryFilter) return false;
    if (installFilter === 'install' && !alloc.requiresInstallation) return false;
    if (installFilter === 'non_install' && alloc.requiresInstallation) return false;
    if (searchQuery) {
      const kw = searchQuery.toLowerCase();
      if (!`${prod.name} ${prod.sku} ${alloc.note || ''}`.toLowerCase().includes(kw)) {
        return false;
      }
    }
    return true;
  });

  const handleAssignProduct = (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const totalQty = Number(newAlloc.totalQty);
      onAddAllocation(project.id, {
        productId: newAlloc.productId,
        totalQty,
        siteAllocations: newAlloc.locationNodeId
          ? [{ locationNodeId: newAlloc.locationNodeId, qty: totalQty }]
          : [],
        note: newAlloc.note
      });
      setShowAssignModal(false);
      setNewAlloc({ productId: '', totalQty: 1, locationNodeId: '', note: '' });
    } catch (err) {
      setErrorMsg(err.message || 'Không thể gán sản phẩm vào dự án.');
    }
  };

  const openSiteModal = (alloc) => {
    setErrorMsg('');
    setSiteModalAlloc(alloc);
    setSiteRows(
      (alloc.siteAllocations || []).map((s) => ({
        locationNodeId: s.locationNodeId,
        qty: s.qty,
        note: s.note || ''
      }))
    );
  };

  const saveSiteAllocations = (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      onEditAllocation(siteModalAlloc.id, {
        siteAllocations: siteRows
          .filter((r) => r.locationNodeId && Number(r.qty) > 0)
          .map((r) => ({ ...r, qty: Number(r.qty) }))
      });
      setSiteModalAlloc(null);
    } catch (err) {
      setErrorMsg(err.message || 'Phân bổ không hợp lệ.');
    }
  };

  return (
    <div className="space-y-4">
      {errorMsg && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800">
          {errorMsg}
        </div>
      )}

      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs"
          >
            <option value="">Tất cả nhóm hàng ({allocations.length})</option>
            {Object.entries(PRODUCT_CATEGORIES).map(([k, label]) => (
              <option key={k} value={k}>[{k}] {label}</option>
            ))}
          </select>
          <select
            aria-label="Lọc theo phân loại lắp đặt"
            value={installFilter}
            onChange={(e) => setInstallFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs"
          >
            <option value="all">Tất cả (Có LĐ &amp; Không LĐ)</option>
            <option value="install">Chỉ hàng Có LĐ</option>
            <option value="non_install">Chỉ hàng Không LĐ</option>
          </select>
          <span className="text-xs text-slate-500">
            Hiển thị <strong>{filtered.length}</strong> / {allocations.length} thiết bị
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            setErrorMsg('');
            setShowAssignModal(true);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Gán sản phẩm từ Danh mục
        </button>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-2.5 px-3 font-semibold">Sản phẩm / Ký mã hiệu</th>
                <th className="py-2.5 px-3 font-semibold">Nguồn gốc &amp; Phân loại LĐ</th>
                <th className="py-2.5 px-3 font-semibold text-right">Tổng KL</th>
                {contractors.map((c) => (
                  <th key={c.id} className="py-2.5 px-3 font-semibold text-right">KL {c.code}</th>
                ))}
                <th className="py-2.5 px-3 font-semibold text-right">Thành tiền</th>
                <th className="py-2.5 px-3 font-semibold">Phân bổ nút lá</th>
                <th className="py-2.5 px-3 font-semibold">Trạng thái 5 Bước</th>
                <th className="py-2.5 px-3 font-semibold text-right">Đã giao / Đã lắp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((alloc) => {
                const prod = productMap.get(alloc.productId);
                return (
                  <tr key={alloc.id} className="hover:bg-slate-50">
                    <td className="py-2 px-3">
                      <div className="font-semibold text-slate-900">{prod?.name}</div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {prod?.sku} • {prod?.category} • {prod?.unit}
                      </div>
                    </td>
                    <td className="py-2 px-3">
                      <div className="flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateClassification?.(alloc.id, {
                              requiresInstallation: !alloc.requiresInstallation
                            })
                          }
                          className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold cursor-pointer ${
                            alloc.requiresInstallation
                              ? 'bg-blue-50 text-blue-700 border-blue-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}
                          title="Bấm để đổi Có LĐ / Không LĐ"
                        >
                          {alloc.requiresInstallation ? 'Có LĐ' : 'Không LĐ'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateClassification?.(alloc.id, {
                              originType: alloc.originType === ORIGIN_TYPES.IMPORTED ? ORIGIN_TYPES.DOMESTIC_VN : ORIGIN_TYPES.IMPORTED
                            })
                          }
                          className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold cursor-pointer ${
                            alloc.originType === ORIGIN_TYPES.IMPORTED
                              ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                              : 'bg-teal-50 text-teal-700 border-teal-200'
                          }`}
                          title="Bấm để đổi Nguồn gốc (CO-CQ / GTCNXX)"
                        >
                          {alloc.originType === ORIGIN_TYPES.IMPORTED ? 'Nhập khẩu' : 'SX VN'}
                        </button>
                      </div>
                    </td>
                    <td className="py-2 px-3 text-right font-bold tabular-nums">{alloc.totalQty}</td>
                    {contractors.map((c) => {
                      const sp = (alloc.contractorSplits || []).find((x) => x.contractorId === c.id);
                      return (
                        <td key={c.id} className="py-2 px-3 text-right tabular-nums text-slate-600">
                          {sp ? sp.qty : 0}
                        </td>
                      );
                    })}
                    <td className="py-2 px-3 text-right font-semibold tabular-nums">
                      {formatVnd(alloc.totalQty * alloc.unitPriceVat)}
                    </td>
                    <td className="py-2 px-3">
                      <button
                        type="button"
                        onClick={() => openSiteModal(alloc)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 bg-white hover:bg-blue-50 text-[11px] text-slate-700 cursor-pointer"
                      >
                        <MapPin className="w-3 h-3 text-blue-600" />
                        {(alloc.siteAllocations || []).length} điểm ({alloc.siteAllocations?.map((s) => `${leafMap.get(s.locationNodeId)?.code || s.locationNodeId}:${s.qty}`).slice(0, 2).join(', ')})
                      </button>
                    </td>
                    <td className="py-2 px-3">
                      {(() => {
                        const meta = FULFILLMENT_STATUS_META[alloc.fulfillmentStatus] || FULFILLMENT_STATUS_META.pending_purchase;
                        return (
                          <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${meta.cls}`}>
                            {meta.label}
                          </span>
                        );
                      })()}
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums text-xs">
                      <div className="font-semibold text-slate-800">Giao: {alloc.receivedQty || 0}/{alloc.totalQty}</div>
                      <div className="text-[11px] text-slate-500">
                        {alloc.requiresInstallation ? `Lắp: ${alloc.installedQty || 0}/${alloc.totalQty}` : 'Không cần LĐ'}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Assign Product Modal */}
      {showAssignModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form onSubmit={handleAssignProduct} className="w-full max-w-md bg-white rounded-xl p-5 space-y-3 shadow-xl border border-slate-200">
            <h3 className="text-base font-bold text-slate-900">Gán sản phẩm từ Danh mục vào Dự án</h3>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Chọn sản phẩm đã tạo *</label>
              <select
                required
                value={newAlloc.productId}
                onChange={(e) => setNewAlloc({ ...newAlloc, productId: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
              >
                <option value="">— Chọn sản phẩm —</option>
                {products.filter((p) => p.active !== false).map((p) => (
                  <option key={p.id} value={p.id}>[{p.sku}] {p.name} ({p.unit})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Số lượng gói thầu *</label>
              <input
                type="number"
                min="1"
                required
                value={newAlloc.totalQty}
                onChange={(e) => setNewAlloc({ ...newAlloc, totalQty: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Gán ngay vào cơ sở (nút lá)</label>
              <LocationTreeSelect
                locations={projectLocations}
                value={newAlloc.locationNodeId}
                onChange={(val) => setNewAlloc({ ...newAlloc, locationNodeId: val })}
                placeholder="— Phân bổ sau —"
                emptyLabel="— Phân bổ sau —"
                leafOnly
                ariaLabel="Gán ngay vào cơ sở"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAssignModal(false)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs cursor-pointer">Hủy</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer">Gán vào dự án</button>
            </div>
          </form>
        </div>
      )}

      {/* Site Allocations Modal */}
      {siteModalAlloc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form onSubmit={saveSiteAllocations} className="w-full max-w-lg bg-white rounded-xl p-5 space-y-3 shadow-xl border border-slate-200">
            <h3 className="text-base font-bold text-slate-900">
              Phân bổ xuống Cơ sở (Chỉ chọn nút lá) — Tổng tối đa: {siteModalAlloc.totalQty}
            </h3>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {siteRows.map((row, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <div className="col-span-6">
                    <LocationTreeSelect
                      locations={projectLocations}
                      value={row.locationNodeId}
                      onChange={(val) => {
                        const next = [...siteRows];
                        next[idx].locationNodeId = val;
                        setSiteRows(next);
                      }}
                      placeholder="— Chọn cơ sở (nút lá) —"
                      emptyLabel="— Bỏ chọn —"
                      leafOnly
                      ariaLabel={`Chọn cơ sở dòng ${idx + 1}`}
                    />
                  </div>
                  <input
                    type="number"
                    min="1"
                    value={row.qty}
                    onChange={(e) => {
                      const next = [...siteRows];
                      next[idx].qty = e.target.value;
                      setSiteRows(next);
                    }}
                    className="col-span-2 rounded-lg border border-slate-300 px-2 py-1.5 text-xs tabular-nums"
                  />
                  <input
                    type="text"
                    value={row.note}
                    onChange={(e) => {
                      const next = [...siteRows];
                      next[idx].note = e.target.value;
                      setSiteRows(next);
                    }}
                    placeholder="Ghi chú..."
                    className="col-span-3 rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setSiteRows(siteRows.filter((_, i) => i !== idx))}
                    className="col-span-1 text-rose-600 text-xs font-bold cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setSiteRows([...siteRows, { locationNodeId: '', qty: 1, note: '' }])}
              className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
            >
              + Thêm điểm nhận thiết bị
            </button>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setSiteModalAlloc(null)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs cursor-pointer">Đóng</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer">Lưu phân bổ</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
