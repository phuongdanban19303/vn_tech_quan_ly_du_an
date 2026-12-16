import React, { useState } from 'react';
import { Plus, Upload, CheckCircle2, Clock, Truck, AlertTriangle, FileText, FileSpreadsheet, ChevronDown, ChevronRight, Eye } from 'lucide-react';
import {
  ORIGIN_SCOPES,
  PROCUREMENT_DOC_TYPES,
  PROCUREMENT_ROLES,
  PROCUREMENT_STATUSES,
  getRequiredProcurementDocTypes
} from '../../domain/fulfillment-procurement.js';
import { IMPORT_ENTITY_TYPES } from '../../domain/excel-bulk-import.js';
import { useFileViewer } from '../../contexts/FileViewerContext.jsx';
import { prepareUploadedFilePayload } from '../../utils/fileStorage.js';
import ExcelImportModal from '../Common/ExcelImportModal.jsx';

const ROLE_LABELS = {
  [PROCUREMENT_ROLES.NGUOI_MUA_HANG]: 'Người mua hàng',
  [PROCUREMENT_ROLES.KE_TOAN_MUA_HANG]: 'Kế toán mua hàng'
};

const ORIGIN_SCOPE_META = {
  [ORIGIN_SCOPES.IMPORTED]: { label: 'Nhập khẩu (CO-CQ)', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  [ORIGIN_SCOPES.DOMESTIC_VN]: { label: 'SX tại VN (GTCNXX)', cls: 'bg-teal-50 text-teal-700 border-teal-200' },
  [ORIGIN_SCOPES.MIXED]: { label: 'Hỗn hợp (CO-CQ + GTCNXX)', cls: 'bg-purple-50 text-purple-700 border-purple-200' }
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
  allocations = [],
  products = [],
  partners,
  users,
  onCreateProcurement,
  onBulkImportProcurements,
  onUpdateProcurement,
  onAddProcurementFile
}) {
  const { openFileViewer } = useFileViewer();
  const supplierList = partners.filter((p) => p.type === 'SUPPLIER');
  const [showCreate, setShowCreate] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showItemPicker, setShowItemPicker] = useState(false);
  const [selectedAllocIds, setSelectedAllocIds] = useState([]);
  const [expandedBatchIds, setExpandedBatchIds] = useState(() => new Set());
  const [errorMsg, setErrorMsg] = useState('');
  const [form, setForm] = useState({
    code: `NM-${project.code}-${String(procurements.length + 1).padStart(2, '0')}`,
    batchName: '',
    originScope: ORIGIN_SCOPES.IMPORTED,
    requiresInstallation: true,
    quantitySummary: '',
    itemListFileName: '',
    assigneeId: users[0]?.id || '',
    assigneeRole: PROCUREMENT_ROLES.NGUOI_MUA_HANG,
    supplierId: supplierList[0]?.id || '',
    orderedAt: new Date().toISOString().slice(0, 10),
    supplierPromisedAt: '',
    routeNote: '',
    note: ''
  });

  const userMap = new Map(users.map((u) => [u.id, u]));
  const supplierMap = new Map(supplierList.map((s) => [s.id, s]));
  const productMap = new Map(products.map((p) => [p.id, p]));
  const allocMap = new Map(allocations.map((a) => [a.id, a]));

  const toggleExpandBatch = (batchId) => {
    setExpandedBatchIds((prev) => {
      const next = new Set(prev);
      if (next.has(batchId)) next.delete(batchId);
      else next.add(batchId);
      return next;
    });
  };

  const togglePickAlloc = (allocId) => {
    setSelectedAllocIds((prev) =>
      prev.includes(allocId) ? prev.filter((id) => id !== allocId) : [...prev, allocId]
    );
  };

  const handleOpenCreate = () => {
    setErrorMsg('');
    setShowItemPicker(false);
    setSelectedAllocIds([]);
    setForm((prev) => ({
      ...prev,
      code: `NM-${project.code}-${String(procurements.length + 1).padStart(2, '0')}`,
      batchName: '',
      quantitySummary: '',
      itemListFileName: '',
      routeNote: '',
      note: ''
    }));
    setShowCreate(true);
  };

  const handleCreate = (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const pickedItems = selectedAllocIds
        .map((id) => allocMap.get(id))
        .filter(Boolean)
        .map((al) => ({ allocationId: al.id, qty: al.totalQty, originType: al.originType }));
      const autoSummary = !form.quantitySummary.trim() && pickedItems.length > 0
        ? `${pickedItems.length} mặt hàng (${pickedItems.reduce((s, i) => s + i.qty, 0)} ĐV)`
        : form.quantitySummary;

      onCreateProcurement({
        code: form.code,
        batchName: form.batchName,
        originScope: form.originScope,
        requiresInstallation: form.requiresInstallation,
        quantitySummary: autoSummary,
        itemListFile: form.itemListFileName.trim()
          ? { fileName: form.itemListFileName.trim(), sizeBytes: 51200, uploadedBy: form.assigneeId }
          : null,
        assigneeId: form.assigneeId,
        assigneeRole: form.assigneeRole,
        supplierId: form.supplierId,
        orderedAt: form.orderedAt,
        supplierPromisedAt: form.supplierPromisedAt || null,
        routeNote: form.routeNote,
        items: pickedItems,
        note: form.note
      });
      setShowCreate(false);
    } catch (err) {
      setErrorMsg(err.message || 'Không thể tạo lô nhập mua.');
    }
  };

  const handleUploadDoc = async (batchId, docType, fileEvent) => {
    const file = fileEvent.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    try {
      const payload = await prepareUploadedFilePayload(file, {
        docType,
        uploadedBy: users[0]?.id
      });
      onAddProcurementFile(batchId, payload);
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
      setErrorMsg(err.message || 'Không thể cập nhật trạng thái lô nhập mua.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Bước 1: Nhập mua theo Lô hàng &amp; Kiểm soát Chứng từ Đầu vào</h3>
          <p className="text-xs text-slate-500">
            Quản lý gọn theo <strong>Lô hàng</strong> (không cần nhập lẻ từng mã thiết bị). Chứng từ bắt buộc tự động bật theo nguồn gốc lô: <strong>HĐ vào + CO-CQ</strong> (Nhập khẩu) / <strong>GTCNXX</strong> (SX tại VN).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onBulkImportProcurements && (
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
            Tạo lô nhập mua
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {procurements.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-xl p-8 text-center text-xs text-slate-500">
          Chưa có lô nhập mua nào. Bấm <strong>Tạo lô nhập mua</strong> để bắt đầu Bước 1.
        </div>
      ) : (
        <div className="space-y-3">
          {procurements.map((batch) => {
            const supplier = supplierMap.get(batch.supplierId);
            const assignee = userMap.get(batch.assigneeId);
            const scope = batch.originScope || ORIGIN_SCOPES.DOMESTIC_VN;
            const scopeInfo = ORIGIN_SCOPE_META[scope] || ORIGIN_SCOPE_META.DOMESTIC_VN;
            const requiredDocs = getRequiredProcurementDocTypes(batch.items || [], scope);
            const uploadedTypes = new Set((batch.documents || []).map((d) => d.docType));
            const statusInfo = STATUS_META[batch.status] || STATUS_META.ordered;
            const isLate = batch.status !== 'received' && batch.supplierPromisedAt && batch.supplierPromisedAt < '2026-12-16';
            const needsInstall = batch.requiresInstallation !== false;

            return (
              <div key={batch.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-500">{batch.code}</span>
                      <span className="text-sm font-bold text-slate-900">{batch.batchName || `Lô nhập mua ${batch.code}`}</span>
                      <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${statusInfo.cls}`}>
                        {statusInfo.label}
                      </span>
                      {isLate && (
                        <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-semibold">
                          Trễ hạn NCC hứa giao
                        </span>
                      )}
                    </div>

                    {/* Batch Classification Pills */}
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className={`px-2 py-0.5 rounded border font-semibold ${scopeInfo.cls}`}>
                        {scopeInfo.label}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded border font-semibold ${
                          needsInstall
                            ? 'bg-blue-50 text-blue-700 border-blue-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {needsInstall ? 'Có LĐ (Qua Bước 4)' : 'Không LĐ (Xong ngay sau B2)'}
                      </span>
                      {batch.quantitySummary && (
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                          Quy mô: {batch.quantitySummary}
                        </span>
                      )}
                      {batch.itemListFile?.fileName && (
                        <button
                          type="button"
                          onClick={() => openFileViewer(batch.itemListFile)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-medium cursor-pointer"
                          title="Bấm để xem file bảng kê"
                        >
                          <FileSpreadsheet className="w-3 h-3" />
                          {batch.itemListFile.fileName}
                          <Eye className="w-3 h-3 opacity-70" />
                        </button>
                      )}
                      {(batch.items || []).length > 0 && (
                        <button
                          type="button"
                          onClick={() => toggleExpandBatch(batch.id)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer"
                        >
                          {expandedBatchIds.has(batch.id) ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                          Xem SP trong lô ({batch.items.length})
                        </button>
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

                {/* Contextual Expandable Items List */}
                {expandedBatchIds.has(batch.id) && (batch.items || []).length > 0 && (
                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5 flex flex-wrap gap-1.5">
                    {batch.items.map((item, idx) => {
                      const alloc = allocMap.get(item.allocationId);
                      const prod = alloc ? productMap.get(alloc.productId) : null;
                      return (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-white border border-slate-200 text-xs text-slate-700"
                        >
                          <span className="font-semibold">{prod?.name || item.allocationId}</span>
                          <span className="font-mono text-[11px] text-slate-500">×{item.qty}</span>
                        </span>
                      );
                    })}
                  </div>
                )}

                {/* Dynamic Required Documents */}
                <div className="border-t border-slate-100 pt-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-2">
                    Chứng từ bắt buộc theo nguồn gốc lô ({requiredDocs.filter((t) => uploadedTypes.has(t)).length}/{requiredDocs.length})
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
                              <button
                                type="button"
                                onClick={() => openFileViewer(files[files.length - 1])}
                                className="text-[11px] text-emerald-700 hover:text-emerald-900 hover:underline truncate flex items-center gap-1 mt-0.5 cursor-pointer max-w-full"
                                title="Bấm để xem file chứng từ"
                              >
                                <FileText className="w-3 h-3 shrink-0" />
                                <span className="truncate">{files[files.length - 1].fileName}</span>
                                <Eye className="w-3 h-3 shrink-0 opacity-70" />
                              </button>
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
          <form onSubmit={handleCreate} className="w-full max-w-lg bg-white rounded-xl p-5 space-y-3 shadow-xl border border-slate-200 max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-bold text-slate-900">Tạo Lô Nhập mua mới (Bước 1)</h3>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mã lô *</label>
                <input
                  type="text"
                  required
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tên lô hàng nhập mua *</label>
                <input
                  type="text"
                  required
                  value={form.batchName}
                  onChange={(e) => setForm({ ...form, batchName: e.target.value })}
                  placeholder="VD: Lô Smart TV 65 inch & Giá treo"
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nguồn gốc lô hàng *</label>
                <select
                  value={form.originScope}
                  onChange={(e) => setForm({ ...form, originScope: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
                >
                  <option value={ORIGIN_SCOPES.IMPORTED}>Nhập khẩu (HĐ vào + CO-CQ)</option>
                  <option value={ORIGIN_SCOPES.DOMESTIC_VN}>SX tại VN (HĐ vào + GTCNXX)</option>
                  <option value={ORIGIN_SCOPES.MIXED}>Hỗn hợp (Đủ CO-CQ &amp; GTCNXX)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Phân loại Lắp đặt</label>
                <select
                  value={form.requiresInstallation ? 'yes' : 'no'}
                  onChange={(e) => setForm({ ...form, requiresInstallation: e.target.value === 'yes' })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
                >
                  <option value="yes">Có LĐ (Bắt buộc qua Bước 4)</option>
                  <option value="no">Không LĐ (Xong ngay sau Bước 2)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Quy mô / Số lượng tóm tắt</label>
                <input
                  type="text"
                  value={form.quantitySummary}
                  onChange={(e) => setForm({ ...form, quantitySummary: e.target.value })}
                  placeholder="VD: 77 chiếc TV, 379 bộ chăn màn..."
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

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Lộ trình từ NCC</label>
                <input
                  type="text"
                  value={form.routeNote}
                  onChange={(e) => setForm({ ...form, routeNote: e.target.value })}
                  placeholder="VD: Kho Bắc Ninh về Xuân Mai..."
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">File bảng kê chi tiết (tùy chọn)</label>
                <input
                  type="file"
                  accept=".xlsx,.xls,.pdf,.doc,.docx"
                  onChange={(e) => setForm({ ...form, itemListFileName: e.target.files?.[0]?.name || '' })}
                  className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs bg-white"
                />
              </div>
            </div>

            {allocations.length > 0 && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-2">
                <button
                  type="button"
                  onClick={() => setShowItemPicker((v) => !v)}
                  className="w-full flex items-center justify-between text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  <span>Gắn mặt hàng từ Bảng kê Dự án (tùy chọn — đã chọn {selectedAllocIds.length})</span>
                  {showItemPicker ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </button>
                {showItemPicker && (
                  <div className="max-h-36 overflow-y-auto space-y-1 pt-1 border-t border-slate-200">
                    {allocations.map((al) => {
                      const p = productMap.get(al.productId);
                      return (
                        <label key={al.id} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer hover:bg-white px-1.5 py-1 rounded">
                          <input
                            type="checkbox"
                            checked={selectedAllocIds.includes(al.id)}
                            onChange={() => togglePickAlloc(al.id)}
                          />
                          <span className="truncate flex-1">{p?.name || al.id}</span>
                          <span className="font-mono text-[11px] text-slate-500 shrink-0">SL {al.totalQty}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCreate(false)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs cursor-pointer">Hủy</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer">Tạo lô nhập mua</button>
            </div>
          </form>
        </div>
      )}
      {onBulkImportProcurements && (
        <ExcelImportModal
          open={showImport}
          entityType={IMPORT_ENTITY_TYPES.PROCUREMENT}
          title="Import Lô Nhập mua (Bước 1) từ Excel / CSV"
          subtitle="Tải file mẫu CSV để nhập nhanh nhiều Lô hàng (Mã lô, Tên lô, Nguồn gốc, Có LĐ/Không LĐ, NCC, Người phụ trách, Ngày đặt/hứa giao)."
          templateFilePrefix={`b1-nhap-mua-${project.code}`}
          context={{ users, partners }}
          previewColumns={[
            { key: 'code', label: 'Mã lô' },
            { key: 'batchName', label: 'Tên lô hàng' },
            { key: 'originScope', label: 'Nguồn gốc' },
            { key: 'requiresInstallation', label: 'Phân loại LĐ', render: (r) => (r.requiresInstallation ? 'Có LĐ' : 'Không LĐ') },
            { key: 'supplierLabel', label: 'NCC' },
            { key: 'assigneeLabel', label: 'Phụ trách' }
          ]}
          onConfirmImport={(rows) => onBulkImportProcurements(rows)}
          onClose={() => setShowImport(false)}
        />
      )}
    </div>
  );
}
