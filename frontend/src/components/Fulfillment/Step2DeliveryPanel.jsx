import React, { useState } from 'react';
import { Plus, Upload, CheckCircle2, AlertTriangle, Warehouse, MapPin, FileText } from 'lucide-react';
import { DELIVERY_STATUSES } from '../../domain/fulfillment-delivery.js';
import { getLeafLocations } from '../../domain/partners-locations.js';
import { formatVnd } from '../../utils/formatters.js';
import LocationTreeSelect from '../Common/LocationTreeSelect.jsx';

const STATUS_META = {
  [DELIVERY_STATUSES.SCHEDULED]: { label: 'Lên lịch giao', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  [DELIVERY_STATUSES.IN_DELIVERY]: { label: 'Đang giao hàng', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  [DELIVERY_STATUSES.DELIVERED]: { label: 'Đã giao nhận', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
};

export default function Step2DeliveryPanel({
  project,
  deliveries,
  allocations,
  products,
  locations,
  users,
  onCreateDelivery,
  onUpdateDelivery,
  onAddDeliveryFile
}) {
  const projectLocations = locations.filter((l) => l.projectId === project.id && l.active !== false);
  const leafLocations = getLeafLocations(project.id, locations);
  const locMap = new Map(projectLocations.map((l) => [l.id, l]));
  const userMap = new Map(users.map((u) => [u.id, u]));
  const productMap = new Map(products.map((p) => [p.id, p]));
  const allocMap = new Map(allocations.map((a) => [a.id, a]));

  const [showCreate, setShowCreate] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [form, setForm] = useState({
    code: `GN-${project.code}-${String(deliveries.length + 1).padStart(2, '0')}`,
    assigneeId: users[0]?.id || '',
    locationNodeId: leafLocations[0]?.id || '',
    plannedDeliveryAt: new Date().toISOString().slice(0, 10),
    deliveryTermsNote: '',
    incidentNote: '',
    allocationId: allocations[0]?.id || '',
    totalDeliveredQty: allocations[0]?.totalQty || 1,
    siteReceivedQty: allocations[0]?.totalQty || 1,
    offsiteStoredQty: 0,
    offsiteWarehouseNote: '',
    shippingCost: 0,
    extraCostName: '',
    extraCostAmount: 0
  });

  const handleCreate = (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const extraCosts = form.extraCostName.trim()
        ? [{ name: form.extraCostName.trim(), amount: Number(form.extraCostAmount || 0) }]
        : [];
      onCreateDelivery({
        code: form.code,
        assigneeId: form.assigneeId,
        locationNodeId: form.locationNodeId,
        plannedDeliveryAt: form.plannedDeliveryAt || null,
        deliveryTermsNote: form.deliveryTermsNote,
        incidentNote: form.incidentNote,
        shippingCost: Number(form.shippingCost || 0),
        extraCosts,
        items: [
          {
            allocationId: form.allocationId,
            totalDeliveredQty: Number(form.totalDeliveredQty),
            siteReceivedQty: Number(form.siteReceivedQty),
            offsiteStoredQty: Number(form.offsiteStoredQty),
            offsiteWarehouseNote: form.offsiteWarehouseNote
          }
        ]
      });
      setShowCreate(false);
    } catch (err) {
      setErrorMsg(err.message || 'Không thể tạo đợt giao nhận.');
    }
  };

  const handleUploadReceipt = (batchId, fileEvent) => {
    const file = fileEvent.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    try {
      onAddDeliveryFile(batchId, {
        fileName: file.name,
        sizeBytes: Math.max(file.size || 1024, 1),
        uploadedBy: users[0]?.id
      });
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
          <h3 className="text-sm font-bold text-slate-900">Bước 2: Giao nhận, Phát sinh Kho tạm & Chi phí Vận chuyển</h3>
          <p className="text-xs text-slate-500">
            Ghi nhận phát sinh thực tế (VD: điểm trường chỉ chứa 50%, 50% gửi kho phụ), tự cộng <strong>Tổng chi phí giao nhận</strong> và yêu cầu <strong>Biên bản giao nhận</strong> trước khi rẽ nhánh Bước 3.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setErrorMsg('');
            setShowCreate(true);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Tạo đợt giao nhận
        </button>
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
            const statusInfo = STATUS_META[del.status] || STATUS_META.scheduled;
            const totalOffsite = (del.items || []).reduce((s, it) => s + (it.offsiteStoredQty || 0), 0);
            const extraSum = (del.extraCosts || []).reduce((s, c) => s + (c.amount || 0), 0);

            return (
              <div key={del.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-900">{del.code}</span>
                      <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${statusInfo.cls}`}>
                        {statusInfo.label}
                      </span>
                      {totalOffsite > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-semibold">
                          <Warehouse className="w-3 h-3" />
                          Gửi kho tạm: {totalOffsite} SP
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

                {del.incidentNote && (
                  <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
                    <strong>Phát sinh thực tế tại điểm nhận:</strong> {del.incidentNote}
                  </div>
                )}

                {/* Items split table */}
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="py-1.5 px-2.5 font-semibold">Mặt hàng</th>
                        <th className="py-1.5 px-2.5 font-semibold">Nhóm LĐ</th>
                        <th className="py-1.5 px-2.5 font-semibold text-right">Tổng giao</th>
                        <th className="py-1.5 px-2.5 font-semibold text-right">Tại điểm nhận</th>
                        <th className="py-1.5 px-2.5 font-semibold text-right">Gửi kho tạm</th>
                        <th className="py-1.5 px-2.5 font-semibold">Ghi chú kho tạm</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(del.items || []).map((item, idx) => {
                        const alloc = allocMap.get(item.allocationId);
                        const prod = alloc ? productMap.get(alloc.productId) : null;
                        return (
                          <tr key={idx}>
                            <td className="py-1.5 px-2.5 font-medium text-slate-900">{prod?.name || item.allocationId}</td>
                            <td className="py-1.5 px-2.5">
                              <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${alloc?.requiresInstallation ? 'bg-blue-50 text-blue-700' : 'bg-emerald-50 text-emerald-700'}`}>
                                {alloc?.requiresInstallation ? 'Có LĐ → B4' : 'Không LĐ → Xong ngay'}
                              </span>
                            </td>
                            <td className="py-1.5 px-2.5 text-right font-bold tabular-nums">{item.totalDeliveredQty}</td>
                            <td className="py-1.5 px-2.5 text-right tabular-nums text-emerald-700 font-semibold">{item.siteReceivedQty}</td>
                            <td className="py-1.5 px-2.5 text-right tabular-nums text-amber-700 font-semibold">{item.offsiteStoredQty}</td>
                            <td className="py-1.5 px-2.5 text-slate-500">{item.offsiteWarehouseNote || '—'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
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
                      <span className="inline-flex items-center gap-1 text-xs text-emerald-700 font-medium">
                        <FileText className="w-3.5 h-3.5" />
                        {del.handoverReceiptFiles[del.handoverReceiptFiles.length - 1].fileName}
                      </span>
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">Điểm nhận hàng (Nút lá trên Cây địa điểm) *</label>
              <LocationTreeSelect
                locations={projectLocations}
                value={form.locationNodeId}
                onChange={(val) => setForm({ ...form, locationNodeId: val })}
                leafOnly
                ariaLabel="Điểm nhận hàng"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Mặt hàng giao nhận *</label>
              <select
                required
                value={form.allocationId}
                onChange={(e) => {
                  const al = allocMap.get(e.target.value);
                  const qty = al?.totalQty || 1;
                  setForm({ ...form, allocationId: e.target.value, totalDeliveredQty: qty, siteReceivedQty: qty, offsiteStoredQty: 0 });
                }}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
              >
                {allocations.map((a) => {
                  const p = productMap.get(a.productId);
                  return <option key={a.id} value={a.id}>{p?.name || a.id} (KL {a.totalQty})</option>;
                })}
              </select>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tổng giao *</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={form.totalDeliveredQty}
                  onChange={(e) => {
                    const total = Number(e.target.value || 0);
                    setForm({ ...form, totalDeliveredQty: total, siteReceivedQty: total, offsiteStoredQty: 0 });
                  }}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nhận tại điểm</label>
                <input
                  type="number"
                  min="0"
                  value={form.siteReceivedQty}
                  onChange={(e) => {
                    const site = Number(e.target.value || 0);
                    setForm({ ...form, siteReceivedQty: site, offsiteStoredQty: Math.max(0, Number(form.totalDeliveredQty) - site) });
                  }}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Gửi kho tạm</label>
                <input
                  type="number"
                  min="0"
                  value={form.offsiteStoredQty}
                  onChange={(e) => setForm({ ...form, offsiteStoredQty: Number(e.target.value || 0) })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs tabular-nums"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Ghi chú phát sinh / Kho tạm (bắt buộc nếu gửi kho tạm &gt; 0)</label>
              <input
                type="text"
                value={form.incidentNote}
                onChange={(e) => setForm({ ...form, incidentNote: e.target.value })}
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
    </div>
  );
}
