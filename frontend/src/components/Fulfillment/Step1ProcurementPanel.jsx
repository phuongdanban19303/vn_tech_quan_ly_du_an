import React, { useState } from 'react';
import { Plus, Upload, CheckCircle2, Clock, Truck, AlertTriangle, FileText } from 'lucide-react';
import {
  PROCUREMENT_DOC_TYPES,
  PROCUREMENT_ROLES,
  PROCUREMENT_STATUSES,
  getRequiredProcurementDocTypes
} from '../../domain/fulfillment-procurement.js';

const ROLE_LABELS = {
  [PROCUREMENT_ROLES.NGUOI_MUA_HANG]: 'Người mua hàng',
  [PROCUREMENT_ROLES.KE_TOAN_MUA_HANG]: 'Kế toán mua hàng'
};

const STATUS_META = {
  [PROCUREMENT_STATUSES.ORDERED]: { label: 'Đã đặt mua', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  [PROCUREMENT_STATUSES.IN_TRANSIT]: { label: 'Đang về từ NCC', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  [PROCUREMENT_STATUSES.RECEIVED]: { label: 'Đã nhập hàng', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
};

const DOC_LABELS = {
  [PROCUREMENT_DOC_TYPES.HD_VAO]: 'Hóa đơn đầu vào (HĐ vào)',
  [PROCUREMENT_DOC_TYPES.CO_CQ]: 'CO - CQ (Hàng nhập khẩu)',
  [PROCUREMENT_DOC_TYPES.GTCNXX]: 'Giấy CN xuất xưởng (Hàng VN)'
};

export default function Step1ProcurementPanel({
  project,
  procurements,
  allocations,
  products,
  partners,
  users,
  onCreateProcurement,
  onUpdateProcurement,
  onAddProcurementFile
}) {
  const [showCreate, setShowCreate] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [form, setForm] = useState({
    code: `NM-${project.code}-${String(procurements.length + 1).padStart(2, '0')}`,
    assigneeId: users[0]?.id || '',
    assigneeRole: PROCUREMENT_ROLES.NGUOI_MUA_HANG,
    supplierId: partners.find((p) => p.type === 'SUPPLIER')?.id || '',
    orderedAt: new Date().toISOString().slice(0, 10),
    supplierPromisedAt: '',
    routeNote: '',
    allocationId: allocations[0]?.id || '',
    qty: allocations[0]?.totalQty || 1,
    note: ''
  });

  const userMap = new Map(users.map((u) => [u.id, u]));
  const supplierList = partners.filter((p) => p.type === 'SUPPLIER');
  const supplierMap = new Map(supplierList.map((s) => [s.id, s]));
  const productMap = new Map(products.map((p) => [p.id, p]));
  const allocMap = new Map(allocations.map((a) => [a.id, a]));

  const handleCreate = (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      onCreateProcurement({
        code: form.code,
        assigneeId: form.assigneeId,
        assigneeRole: form.assigneeRole,
        supplierId: form.supplierId,
        orderedAt: form.orderedAt,
        supplierPromisedAt: form.supplierPromisedAt || null,
        routeNote: form.routeNote,
        items: [{ allocationId: form.allocationId, qty: Number(form.qty) }],
        note: form.note
      });
      setShowCreate(false);
    } catch (err) {
      setErrorMsg(err.message || 'Không thể tạo đợt nhập mua.');
    }
  };

  const handleUploadDoc = (batchId, docType, fileEvent) => {
    const file = fileEvent.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    try {
      onAddProcurementFile(batchId, {
        docType,
        fileName: file.name,
        sizeBytes: Math.max(file.size || 1024, 1),
        uploadedBy: users[0]?.id
      });
      fileEvent.target.value = '';
    } catch (err) {
      setErrorMsg(err.message || 'Không thể tải chứng từ.');
    }
  };

  const handleQuickAttachSampleDoc = (batchId, docType) => {
    setErrorMsg('');
    try {
      onAddProcurementFile(batchId, {
        docType,
        fileName: `${docType}-${batchId}.pdf`,
        sizeBytes: 204800,
        uploadedBy: users[0]?.id
      });
    } catch (err) {
      setErrorMsg(err.message || 'Không thể đính kèm chứng từ.');
    }
  };

  const handleStatusChange = (batch, nextStatus) => {
    setErrorMsg('');
    try {
      const patch = { status: nextStatus };
      if (nextStatus === PROCUREMENT_STATUSES.RECEIVED) {
        patch.receivedAt = batch.receivedAt || new Date().toISOString().slice(0, 10);
      }
      onUpdateProcurement(batch.id, patch);
    } catch (err) {
      setErrorMsg(err.message || 'Không thể cập nhật trạng thái đợt nhập mua.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Bước 1: Nhập mua & Kiểm soát Chứng từ Đầu vào</h3>
          <p className="text-xs text-slate-500">
            Mỗi đợt chỉ cần <strong>1 người đảm nhiệm</strong> (Người mua hàng hoặc Kế toán). Hàng nhập khẩu bắt buộc có <strong>CO-CQ</strong>, hàng SX tại VN bắt buộc có <strong>Giấy chứng nhận xuất xưởng</strong> + <strong>HĐ vào</strong> trước khi chốt nhập.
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
          Tạo đợt nhập mua
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {procurements.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-xl p-8 text-center text-xs text-slate-500">
          Chưa có đợt nhập mua nào. Bấm <strong>Tạo đợt nhập mua</strong> để bắt đầu Bước 1.
        </div>
      ) : (
        <div className="space-y-3">
          {procurements.map((batch) => {
            const supplier = supplierMap.get(batch.supplierId);
            const assignee = userMap.get(batch.assigneeId);
            const requiredDocs = getRequiredProcurementDocTypes(batch.items || []);
            const uploadedTypes = new Set((batch.documents || []).map((d) => d.docType));
            const statusInfo = STATUS_META[batch.status] || STATUS_META.ordered;
            const isLate = batch.status !== 'received' && batch.supplierPromisedAt && batch.supplierPromisedAt < '2026-12-16';

            return (
              <div key={batch.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-900">{batch.code}</span>
                      <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${statusInfo.cls}`}>
                        {statusInfo.label}
                      </span>
                      {isLate && (
                        <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-semibold">
                          Trễ hạn NCC hứa giao
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-600">
                      <strong>NCC:</strong> {supplier?.name || batch.supplierId} •{' '}
                      <span className="text-slate-500">
                        Đầu mối: {batch.supplierContactName || '—'} ({batch.supplierContactPhone || '—'})
                      </span>
                    </div>
                    <div className="text-xs text-slate-600">
                      <strong>Phụ trách:</strong> {assignee?.fullName || batch.assigneeId}{' '}
                      <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-[11px] font-medium">
                        {ROLE_LABELS[batch.assigneeRole] || batch.assigneeRole}
                      </span>
                      {batch.routeNote && <span className="ml-2 text-slate-500">• Lộ trình: {batch.routeNote}</span>}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="text-[11px] text-slate-500 text-right">
                      <div>Đặt mua: <strong className="text-slate-700">{batch.orderedAt}</strong></div>
                      <div>NCC hứa giao: <strong className={isLate ? 'text-rose-700' : 'text-slate-700'}>{batch.supplierPromisedAt || '—'}</strong></div>
                      {batch.receivedAt && <div>Đã nhập: <strong className="text-emerald-700">{batch.receivedAt}</strong></div>}
                    </div>
                    {batch.status !== PROCUREMENT_STATUSES.RECEIVED && (
                      <div className="flex items-center gap-1.5">
                        {batch.status === PROCUREMENT_STATUSES.ORDERED && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(batch, PROCUREMENT_STATUSES.IN_TRANSIT)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold cursor-pointer"
                          >
                            <Truck className="w-3.5 h-3.5" />
                            Đang về
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleStatusChange(batch, PROCUREMENT_STATUSES.RECEIVED)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Chốt Đã nhập hàng
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Items in batch */}
                <div className="flex flex-wrap gap-1.5">
                  {(batch.items || []).map((item, idx) => {
                    const alloc = allocMap.get(item.allocationId);
                    const prod = alloc ? productMap.get(alloc.productId) : null;
                    return (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700"
                      >
                        <span className="font-semibold">{prod?.name || item.allocationId}</span>
                        <span className="font-mono text-[11px] text-slate-500">×{item.qty}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                            item.originType === 'IMPORTED'
                              ? 'bg-indigo-50 text-indigo-700'
                              : 'bg-teal-50 text-teal-700'
                          }`}
                        >
                          {item.originType === 'IMPORTED' ? 'Nhập khẩu' : 'SX tại VN'}
                        </span>
                      </span>
                    );
                  })}
                </div>

                {/* Dynamic Required Documents */}
                <div className="border-t border-slate-100 pt-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-2">
                    Chứng từ bắt buộc theo nguồn gốc hàng ({requiredDocs.filter((t) => uploadedTypes.has(t)).length}/{requiredDocs.length})
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                    {requiredDocs.map((docType) => {
                      const files = (batch.documents || []).filter((d) => d.docType === docType);
                      const hasDoc = files.length > 0;
                      return (
                        <div
                          key={docType}
                          className={`rounded-lg border p-2.5 flex items-center justify-between gap-2 text-xs ${
                            hasDoc ? 'bg-emerald-50/60 border-emerald-200' : 'bg-amber-50/50 border-amber-200'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-800 flex items-center gap-1">
                              {hasDoc ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              ) : (
                                <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                              )}
                              <span className="truncate">{DOC_LABELS[docType]}</span>
                            </div>
                            {hasDoc ? (
                              <div className="text-[11px] text-emerald-700 truncate flex items-center gap-1 mt-0.5">
                                <FileText className="w-3 h-3 shrink-0" />
                                {files[files.length - 1].fileName}
                              </div>
                            ) : (
                              <div className="text-[11px] text-amber-700 mt-0.5">Chưa có file</div>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <label className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white border border-slate-300 hover:bg-slate-50 text-[11px] font-medium text-slate-700 cursor-pointer">
                              <Upload className="w-3 h-3" />
                              Tải
                              <input
                                type="file"
                                className="hidden"
                                onChange={(e) => handleUploadDoc(batch.id, docType, e)}
                              />
                            </label>
                            {!hasDoc && (
                              <button
                                type="button"
                                onClick={() => handleQuickAttachSampleDoc(batch.id, docType)}
                                className="px-2 py-1 rounded bg-blue-600 text-white text-[11px] font-medium cursor-pointer"
                                title="Đính kèm nhanh bản PDF"
                              >
                                +PDF
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form onSubmit={handleCreate} className="w-full max-w-lg bg-white rounded-xl p-5 space-y-3 shadow-xl border border-slate-200">
            <h3 className="text-base font-bold text-slate-900">Tạo đợt Nhập mua mới (Bước 1)</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mã đợt nhập *</label>
                <input
                  type="text"
                  required
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nhà cung cấp *</label>
                <select
                  required
                  value={form.supplierId}
                  onChange={(e) => setForm({ ...form, supplierId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
                >
                  {supplierList.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Người đảm nhiệm (1 người) *</label>
                <select
                  required
                  value={form.assigneeId}
                  onChange={(e) => setForm({ ...form, assigneeId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
                >
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>{u.fullName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Vai trò đảm nhiệm</label>
                <select
                  value={form.assigneeRole}
                  onChange={(e) => setForm({ ...form, assigneeRole: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
                >
                  <option value={PROCUREMENT_ROLES.NGUOI_MUA_HANG}>Người mua hàng</option>
                  <option value={PROCUREMENT_ROLES.KE_TOAN_MUA_HANG}>Kế toán mua hàng</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ngày đặt mua *</label>
                <input
                  type="date"
                  required
                  value={form.orderedAt}
                  onChange={(e) => setForm({ ...form, orderedAt: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ngày NCC hứa bàn giao</label>
                <input
                  type="date"
                  value={form.supplierPromisedAt}
                  onChange={(e) => setForm({ ...form, supplierPromisedAt: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mặt hàng đặt mua *</label>
                <select
                  required
                  value={form.allocationId}
                  onChange={(e) => {
                    const al = allocMap.get(e.target.value);
                    setForm({ ...form, allocationId: e.target.value, qty: al?.totalQty || 1 });
                  }}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
                >
                  {allocations.map((a) => {
                    const p = productMap.get(a.productId);
                    return (
                      <option key={a.id} value={a.id}>
                        {p?.name || a.id} ({a.originType === 'IMPORTED' ? 'Nhập khẩu' : 'VN'} • KL {a.totalQty})
                      </option>
                    );
                  })}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Số lượng *</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={form.qty}
                  onChange={(e) => setForm({ ...form, qty: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs tabular-nums"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Lộ trình từ NCC & ghi chú</label>
              <input
                type="text"
                value={form.routeNote}
                onChange={(e) => setForm({ ...form, routeNote: e.target.value })}
                placeholder="VD: Giao từ kho Bắc Ninh về kho Ba Vì..."
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCreate(false)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs cursor-pointer">Hủy</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer">Tạo đợt nhập mua</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
