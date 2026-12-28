import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  ChevronDown,
  ChevronRight,
  Download,
  FileSpreadsheet,
  MapPin,
  Search,
  Upload,
  Warehouse,
  X
} from 'lucide-react';
import {
  DELIVERY_DESTINATION_TYPES,
  ORIGIN_SCOPES,
  PROCUREMENT_ROLES
} from '../../domain/fulfillment-procurement.js';
import {
  buildProcurementItemsTemplateRows,
  parseProcurementItemsRows
} from '../../domain/excel-bulk-import.js';
import { getLeafLocations } from '../../domain/partners-locations.js';
import { formatVnd } from '../../utils/formatters.js';
import { readXlsxRowsFromArrayBuffer } from '../../utils/xlsxReader.js';
import { downloadXlsxTemplate } from '../../utils/xlsxWriter.js';
import LocationTreeSelect from '../Common/LocationTreeSelect.jsx';

const TAX_OPTIONS = [
  { id: 'VAT', label: 'Có thuế (VAT)' },
  { id: 'TRUC_TIEP', label: 'Thu trực tiếp' },
  { id: 'KHONG_CO', label: 'Không có thuế' }
];

const DOC_FLAG_OPTIONS = [
  { id: 'HD_VAO', label: 'HĐ đầu vào' },
  { id: 'CO_CQ', label: 'CO-CQ' },
  { id: 'GTCNXX', label: 'CN xuất xưởng' },
  { id: 'KHAC', label: 'Giấy tờ khác' }
];

function normalizeDocFlags(docs = []) {
  const result = new Set();
  for (const d of Array.isArray(docs) ? docs : []) {
    if (d === 'CO' || d === 'CQ' || d === 'CO_CQ') result.add('CO_CQ');
    else if (d) result.add(d);
  }
  return Array.from(result);
}

function computeNextPoCode(projectCode, procurements = []) {
  const existing = new Set((procurements || []).map((p) => String(p.code || '').toUpperCase()));
  let seq = (procurements || []).length + 1;
  let candidate = `NM-${projectCode}-${String(seq).padStart(2, '0')}`;
  while (existing.has(candidate.toUpperCase())) {
    seq += 1;
    candidate = `NM-${projectCode}-${String(seq).padStart(2, '0')}`;
  }
  return candidate;
}

export default function Step1OrderFormModal({
  open,
  editingBatch = null,
  project,
  procurements = [],
  products = [],
  allocations = [],
  partners = [],
  locations = [],
  users = [],
  shortageByProductId = new Map(),
  onSubmitOrder,
  onClose
}) {
  const supplierList = useMemo(() => (partners || []).filter((p) => p && p.type === 'SUPPLIER' && p.active !== false), [partners]);
  const activeUsers = useMemo(() => (users || []).filter((u) => u && u.active !== false), [users]);
  const projectLocations = useMemo(
    () => (locations || []).filter((l) => l && l.projectId === project.id && l.active !== false),
    [locations, project.id]
  );
  const leafLocations = useMemo(() => getLeafLocations(project.id, locations || []), [project.id, locations]);
  const activeProducts = useMemo(() => (products || []).filter((p) => p && p.active !== false), [products]);
  const allocByProductId = useMemo(
    () => new Map((allocations || []).filter((a) => a && a.productId).map((a) => [a.productId, a])),
    [allocations]
  );

  const initSelectedMap = () => {
    const map = {};
    if (editingBatch && Array.isArray(editingBatch.items)) {
      const legacyTax = editingBatch.taxType || 'VAT';
      const legacyDocs = Array.isArray(editingBatch.expectedDocTypes) ? editingBatch.expectedDocTypes : [];
      const legacyWarranty = Boolean(editingBatch.hasWarranty);
      for (const it of editingBatch.items) {
        const alloc = it.allocationId ? (allocations || []).find((a) => a.id === it.allocationId) : null;
        const pid = it.productId || alloc?.productId;
        if (!pid) continue;
        map[pid] = {
          qty: Number(it.qty) || 1,
          unitPrice: Number(it.unitPrice ?? 0),
          taxType: it.taxType || legacyTax,
          expectedDocTypes: normalizeDocFlags(Array.isArray(it.expectedDocTypes) ? it.expectedDocTypes : legacyDocs),
          hasWarranty: it.hasWarranty !== undefined ? Boolean(it.hasWarranty) : legacyWarranty
        };
      }
    }
    return map;
  };

  const [form, setForm] = useState(() => ({
    code: editingBatch?.code || computeNextPoCode(project.code, procurements),
    batchName: editingBatch?.batchName || '',
    assigneeId: editingBatch?.assigneeId || activeUsers[0]?.id || '',
    assigneeRole: editingBatch?.assigneeRole || PROCUREMENT_ROLES.NGUOI_MUA_HANG,
    supplierId: editingBatch?.supplierId || supplierList[0]?.id || '',
    orderedAt: editingBatch?.orderedAt || new Date().toISOString().slice(0, 10),
    supplierPromisedAt: editingBatch?.supplierPromisedAt || '',
    deliveryDestinationType: editingBatch?.deliveryDestinationType
      || (leafLocations.length > 0 ? DELIVERY_DESTINATION_TYPES.DIRECT_TO_SITE : DELIVERY_DESTINATION_TYPES.COMPANY_WAREHOUSE),
    destinationLocationNodeId: editingBatch?.destinationLocationNodeId || leafLocations[0]?.id || '',
    hubLocationNote: editingBatch?.hubLocationNote || 'Kho chính Công ty',
    destinationContactName: editingBatch?.destinationContactName || '',
    destinationContactPhone: editingBatch?.destinationContactPhone || '',
    routeNote: editingBatch?.routeNote || '',
    note: editingBatch?.note || ''
  }));

  const [selectedMap, setSelectedMap] = useState(initSelectedMap);
  const [productsOpen, setProductsOpen] = useState(false);
  const [itemSearch, setItemSearch] = useState('');
  const [itemFilter, setItemFilter] = useState('all'); // all | selected | shortage | imported | domestic
  const [importFeedback, setImportFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const itemExcelRef = useRef(null);

  if (!open) return null;

  const filteredProducts = activeProducts.filter((prod) => {
    if (itemFilter === 'selected' && !selectedMap[prod.id]) return false;
    if (itemFilter === 'shortage' && !(shortageByProductId.get(prod.id) > 0)) return false;
    if (itemFilter === 'imported' && prod.originType !== 'IMPORTED') return false;
    if (itemFilter === 'domestic' && prod.originType === 'IMPORTED') return false;
    if (itemSearch.trim()) {
      const q = itemSearch.trim().toLowerCase();
      return `${prod.sku || ''} ${prod.name || ''} ${prod.brand || ''}`.toLowerCase().includes(q);
    }
    return true;
  });

  const selectedEntries = Object.entries(selectedMap)
    .filter(([, v]) => Number(v?.qty) > 0)
    .map(([productId, v]) => {
      const prod = activeProducts.find((p) => p.id === productId);
      const alloc = allocByProductId.get(productId) || null;
      const qty = Math.max(1, Number(v.qty) || 1);
      const unitPrice = Math.max(0, Number(v.unitPrice) || 0);
      return {
        productId,
        allocationId: alloc?.id || null,
        sku: prod?.sku || '',
        productName: prod?.name || productId,
        unit: prod?.unit || 'Chiếc',
        qty,
        unitPrice,
        lineTotal: Math.round(qty * unitPrice * 100) / 100,
        originType: prod?.originType || 'DOMESTIC_VN',
        requiresInstallation: prod ? prod.defaultRequiresInstallation !== false : true,
        taxType: v.taxType || 'VAT',
        expectedDocTypes: Array.isArray(v.expectedDocTypes) ? [...v.expectedDocTypes] : [],
        hasWarranty: Boolean(v.hasWarranty)
      };
    });

  const totalUnits = selectedEntries.reduce((s, it) => s + it.qty, 0);
  const totalAmount = selectedEntries.reduce((s, it) => s + it.lineTotal, 0);

  const toggleProduct = (prod) => {
    setSelectedMap((prev) => {
      const next = { ...prev };
      if (next[prod.id]) {
        delete next[prod.id];
      } else {
        const shortage = shortageByProductId.get(prod.id);
        next[prod.id] = {
          qty: shortage && shortage > 0 ? shortage : 1,
          unitPrice: Number(prod.unitPriceVat || 0),
          taxType: 'VAT',
          expectedDocTypes: [],
          hasWarranty: false
        };
      }
      return next;
    });
  };

  const updateProductField = (prod, field, rawVal) => {
    setSelectedMap((prev) => {
      const current = prev[prod.id] || {
        qty: 1,
        unitPrice: Number(prod.unitPriceVat || 0),
        taxType: 'VAT',
        expectedDocTypes: [],
        hasWarranty: false
      };
      if (field === 'qty') {
        return { ...prev, [prod.id]: { ...current, qty: Math.max(1, Number(rawVal) || 1) } };
      }
      if (field === 'unitPrice') {
        return { ...prev, [prod.id]: { ...current, unitPrice: Math.max(0, Number(rawVal) || 0) } };
      }
      return { ...prev, [prod.id]: { ...current, [field]: rawVal } };
    });
  };

  const toggleProductDocType = (prod, docId, checked) => {
    setSelectedMap((prev) => {
      const current = prev[prod.id];
      if (!current) return prev;
      const docs = Array.isArray(current.expectedDocTypes) ? current.expectedDocTypes : [];
      const nextDocs = checked ? Array.from(new Set([...docs, docId])) : docs.filter((d) => d !== docId);
      return { ...prev, [prod.id]: { ...current, expectedDocTypes: nextDocs } };
    });
  };

  const handleDownloadItemsTemplate = () => {
    const rows = buildProcurementItemsTemplateRows(activeProducts);
    downloadXlsxTemplate(rows, `mau-mat-hang-don-${project.code || 'du-an'}.xlsx`, 'MAT_HANG_DON');
  };

  const handleImportItemsExcel = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setImportFeedback('');
    try {
      let rows = [];
      if (file.name.toLowerCase().endsWith('.xlsx')) {
        const buf = await file.arrayBuffer();
        rows = await readXlsxRowsFromArrayBuffer(buf);
      } else {
        const text = await file.text();
        rows = text
          .replace(/^\uFEFF/, '')
          .split(/\r?\n/)
          .map((line) => line.split(line.includes('\t') ? '\t' : (line.includes(';') ? ';' : ',')));
      }
      const parsed = parseProcurementItemsRows(rows, activeProducts, allocations);
      if (parsed.validItems.length === 0) {
        setErrorMsg(
          parsed.errorRows[0]?.reason || 'Không tìm thấy mặt hàng nào có Số lượng > 0 trong file Excel.'
        );
      } else {
        setSelectedMap((prev) => {
          const next = { ...prev };
          for (const it of parsed.validItems) {
            next[it.productId] = {
              qty: it.qty,
              unitPrice: it.unitPrice,
              taxType: it.taxType || 'KHONG_CO',
              expectedDocTypes: normalizeDocFlags(it.expectedDocTypes),
              hasWarranty: Boolean(it.hasWarranty)
            };
          }
          return next;
        });
        setImportFeedback(
          `Đã nạp ${parsed.validItems.length} mặt hàng từ Excel vào Đơn${parsed.errorRows.length > 0 ? ` (bỏ qua ${parsed.errorRows.length} dòng lỗi)` : ''}.`
        );
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể đọc file Excel mặt hàng.');
    } finally {
      event.target.value = '';
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (selectedEntries.length === 0) {
      setErrorMsg('Vui lòng tích chọn ít nhất 1 mặt hàng từ danh mục (hoặc Import Excel vào Đơn).');
      return;
    }

    const hasImported = selectedEntries.some((it) => it.originType === 'IMPORTED');
    const hasDomestic = selectedEntries.some((it) => it.originType !== 'IMPORTED');
    const originScope = hasImported && hasDomestic
      ? ORIGIN_SCOPES.MIXED
      : (hasImported ? ORIGIN_SCOPES.IMPORTED : ORIGIN_SCOPES.DOMESTIC_VN);
    const requiresInstallation = selectedEntries.some((it) => it.requiresInstallation !== false);
    const autoName = form.batchName.trim() || (
      selectedEntries.length <= 2
        ? `Đơn ${selectedEntries.map((i) => i.productName).join(', ')}`
        : `Đơn ${selectedEntries[0].productName} & ${selectedEntries.length - 1} MH khác`
    );

    const destType = form.deliveryDestinationType || DELIVERY_DESTINATION_TYPES.DIRECT_TO_SITE;
    if (destType === DELIVERY_DESTINATION_TYPES.DIRECT_TO_SITE && !form.destinationLocationNodeId) {
      setErrorMsg('TH1 (Điểm lắp đặt): vui lòng chọn điểm lắp đặt trên Cây địa điểm dự án.');
      return;
    }
    if (destType === DELIVERY_DESTINATION_TYPES.OTHER_HUB && !String(form.hubLocationNote || '').trim()) {
      setErrorMsg('TH3 (Điểm tập kết khác): vui lòng nhập tên & địa chỉ điểm tập kết.');
      return;
    }

    const payload = {
      code: form.code.trim().toUpperCase(),
      batchName: autoName,
      originScope,
      requiresInstallation,
      quantitySummary: `${selectedEntries.length} mặt hàng · ${totalUnits} SP`,
      assigneeId: form.assigneeId,
      assigneeRole: form.assigneeRole,
      supplierId: form.supplierId,
      orderedAt: form.orderedAt,
      supplierPromisedAt: form.supplierPromisedAt || null,
      deliveryDestinationType: destType,
      destinationLocationNodeId:
        destType === DELIVERY_DESTINATION_TYPES.DIRECT_TO_SITE
          ? (form.destinationLocationNodeId || null)
          : null,
      hubLocationNote:
        destType === DELIVERY_DESTINATION_TYPES.COMPANY_WAREHOUSE
          ? (String(form.hubLocationNote || '').trim() || 'Kho chính Công ty')
          : (destType === DELIVERY_DESTINATION_TYPES.OTHER_HUB ? String(form.hubLocationNote || '').trim() : ''),
      destinationContactName: '',
      destinationContactPhone: '',
      routeNote: form.routeNote.trim(),
      taxType: selectedEntries[0]?.taxType || 'VAT',
      expectedDocTypes: [],
      hasWarranty: selectedEntries.some((it) => it.hasWarranty),
      note: form.note.trim(),
      items: selectedEntries
    };

    setSubmitting(true);
    try {
      await onSubmitOrder(payload, editingBatch?.id || null);
      onClose();
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể lưu Đơn nhập mua.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-7xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto flex flex-col max-h-[92vh]"
      >
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {editingBatch ? `Chỉnh sửa Đơn nhập mua ${editingBatch.code}` : 'Tạo Đơn nhập mua mới (Bước 1)'}
            </h3>
            <p className="text-[11px] text-slate-500">
              Chọn 1 hoặc nhiều mặt hàng từ Danh mục SP ({activeProducts.length} mặt hàng), nhập SL &amp; Đơn giá, gán người phụ trách &amp; nơi NCC bàn giao.
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {errorMsg && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2 font-medium">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
          {importFeedback && (
            <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-medium">
              {importFeedback}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-5 space-y-3.5">
          {/* Row 1: General PO Info */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Mã đơn <span className="text-rose-500">*</span></label>
              <input
                type="text"
                required
                disabled={Boolean(editingBatch)}
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono disabled:bg-slate-100"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block font-semibold text-slate-700 mb-1">Tên đơn nhập mua (để trống sẽ tự đặt theo SP)</label>
              <input
                type="text"
                value={form.batchName}
                onChange={(e) => setForm({ ...form, batchName: e.target.value })}
                placeholder="VD: Đơn Điện máy Samsung (Đợt 1 - Minh phụ trách)"
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Người đảm nhận <span className="text-rose-500">*</span></label>
              <select
                required
                value={form.assigneeId}
                onChange={(e) => setForm({ ...form, assigneeId: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 bg-white"
              >
                {activeUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Nhà cung cấp <span className="text-rose-500">*</span></label>
              <select
                required
                value={form.supplierId}
                onChange={(e) => setForm({ ...form, supplierId: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 bg-white"
              >
                {supplierList.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Ngày đặt <span className="text-rose-500">*</span></label>
                <input
                  type="date"
                  required
                  value={form.orderedAt}
                  onChange={(e) => setForm({ ...form, orderedAt: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">NCC hẹn giao</label>
                <input
                  type="date"
                  value={form.supplierPromisedAt}
                  onChange={(e) => setForm({ ...form, supplierPromisedAt: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2 py-2"
                />
              </div>
            </div>
          </div>

          {/* 3-Case Supplier Delivery Destination (same flow as Step 2) */}
          <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-3.5 space-y-2.5">
            <div className="font-bold text-slate-900 flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-blue-600" />
              Địa điểm Nhà cung cấp bàn giao hàng (3 trường hợp) <span className="text-rose-500">*</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {[
                { type: DELIVERY_DESTINATION_TYPES.DIRECT_TO_SITE, label: 'TH1: Điểm lắp đặt', icon: MapPin },
                { type: DELIVERY_DESTINATION_TYPES.COMPANY_WAREHOUSE, label: 'TH2: Kho Công ty', icon: Building2 },
                { type: DELIVERY_DESTINATION_TYPES.OTHER_HUB, label: 'TH3: Điểm tập kết khác', icon: Warehouse }
              ].map((opt) => {
                const Icon = opt.icon;
                const active = (form.deliveryDestinationType || DELIVERY_DESTINATION_TYPES.DIRECT_TO_SITE) === opt.type;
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
                            : (opt.type === DELIVERY_DESTINATION_TYPES.OTHER_HUB && prev.hubLocationNote === 'Kho chính Công ty'
                              ? ''
                              : prev.hubLocationNote)
                      }))
                    }
                    className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold cursor-pointer ${active
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-blue-300'
                      }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-white rounded-lg p-3 border border-blue-100">
              {(form.deliveryDestinationType || DELIVERY_DESTINATION_TYPES.DIRECT_TO_SITE) === DELIVERY_DESTINATION_TYPES.DIRECT_TO_SITE && (
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Chọn Điểm lắp đặt / Điểm trường (Cây địa điểm dự án) <span className="text-rose-500">*</span>
                  </label>
                  <LocationTreeSelect
                    locations={projectLocations}
                    value={form.destinationLocationNodeId}
                    onChange={(locId) => setForm({ ...form, destinationLocationNodeId: locId })}
                    leafOnly
                  />
                </div>
              )}

              {form.deliveryDestinationType === DELIVERY_DESTINATION_TYPES.COMPANY_WAREHOUSE && (
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Kho Công ty nhận hàng
                  </label>
                  <input
                    type="text"
                    value={form.hubLocationNote || 'Kho chính Công ty'}
                    onChange={(e) => setForm({ ...form, hubLocationNote: e.target.value })}
                    placeholder="Kho chính Công ty"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
                  />
                </div>
              )}

              {form.deliveryDestinationType === DELIVERY_DESTINATION_TYPES.OTHER_HUB && (
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tên &amp; Địa chỉ Điểm tập kết khác <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={form.hubLocationNote}
                    onChange={(e) => setForm({ ...form, hubLocationNote: e.target.value })}
                    placeholder="VD: Kho tạm UBND xã Yên Bài..."
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
                  />
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Ghi chú địa điểm / giao nhận</label>
                <input
                  type="text"
                  value={form.routeNote}
                  onChange={(e) => setForm({ ...form, routeNote: e.target.value })}
                  placeholder="VD: Lắp tầng 2 phòng học..."
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
                />
              </div>
            </div>
          </div>

          {/* Optional Order Note */}
          <div>
            <label className="block font-semibold text-slate-800 mb-1">Ghi chú lô hàng</label>
            <input
              type="text"
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              placeholder="Ghi chú thêm cho đơn nhập mua (nếu có)..."
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2"
            />
          </div>
            </div>

          {/* 159-Item Product Picker + Direct Excel Import (collapsed until clicked) */}
          <div className="lg:col-span-7 rounded-xl border border-slate-200 overflow-hidden">
            <div className="p-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                aria-expanded={productsOpen}
                onClick={() => setProductsOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 font-bold text-slate-900 hover:text-blue-700 cursor-pointer text-left"
              >
                {productsOpen ? (
                  <ChevronDown className="w-4 h-4 text-blue-600 shrink-0" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                )}
                <span>
                  Chọn Mặt hàng từ Danh mục ({activeProducts.length} SP) — Đã chọn {selectedEntries.length} mặt hàng
                </span>
              </button>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleDownloadItemsTemplate}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  File mẫu Excel SP (.xlsx)
                </button>
                <button
                  type="button"
                  onClick={() => itemExcelRef.current?.click()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                >
                  <Upload className="w-3 h-3" />
                  Import Excel vào Đơn
                </button>
                <input
                  ref={itemExcelRef}
                  type="file"
                  accept=".xlsx,.csv,.txt"
                  className="hidden"
                  onChange={handleImportItemsExcel}
                />
              </div>
            </div>

            {!productsOpen && selectedEntries.length > 0 && (
              <div className="px-3.5 py-2 bg-white flex flex-wrap gap-1.5 text-[11px]">
                {selectedEntries.slice(0, 8).map((it) => (
                  <span
                    key={it.productId}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-blue-800 font-medium"
                  >
                    {it.sku || it.productName} × {it.qty}
                  </span>
                ))}
                {selectedEntries.length > 8 && (
                  <span className="px-2 py-0.5 text-slate-500">
                    +{selectedEntries.length - 8} mặt hàng khác...
                  </span>
                )}
              </div>
            )}

            {productsOpen && (
              <>
                <div className="p-2.5 border-b border-slate-100 flex flex-wrap items-center gap-2 bg-white">
                  <div className="relative flex-1 min-w-[180px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={itemSearch}
                      onChange={(e) => setItemSearch(e.target.value)}
                      placeholder="Tìm nhanh theo Mã SP hoặc Tên mặt hàng..."
                      className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white text-xs"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {[
                      { id: 'all', label: `Tất cả (${activeProducts.length})` },
                      { id: 'selected', label: `Đã chọn (${selectedEntries.length})` },
                      ...(allocations.length > 0 ? [{ id: 'shortage', label: 'Thiếu theo HĐ' }] : []),
                      { id: 'imported', label: 'Nhập khẩu' },
                      { id: 'domestic', label: 'SX VN' }
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setItemFilter(tab.id)}
                        className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${itemFilter === tab.id
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="max-h-[430px] overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600">
                      <tr>
                        <th className="py-2 px-2.5 w-8">Chọn</th>
                        <th className="py-2 px-2.5">Mã SP</th>
                        <th className="py-2 px-2.5">Tên sản phẩm</th>
                        <th className="py-2 px-2.5 w-24 text-right">Số lượng</th>
                        <th className="py-2 px-2.5 w-32 text-right">Đơn giá (đ)</th>
                        <th className="py-2 px-2.5 w-32 text-right">Thành tiền</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredProducts.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-6 text-center text-slate-400">
                            {activeProducts.length === 0
                              ? 'Chưa có sản phẩm trong Danh mục Sản phẩm chung. Hãy vào mục "Danh mục Sản phẩm" để import danh sách 159 SP trước.'
                              : 'Không tìm thấy mặt hàng nào khớp bộ lọc.'}
                          </td>
                        </tr>
                      ) : (
                        filteredProducts.map((prod) => {
                          const picked = selectedMap[prod.id];
                          const shortage = shortageByProductId.get(prod.id);
                          const lineTotal = picked ? (Number(picked.qty) || 0) * (Number(picked.unitPrice) || 0) : 0;
                          return (
                            <React.Fragment key={prod.id}>
                              <tr className={picked ? 'bg-blue-50/50' : 'hover:bg-slate-50'}>
                                <td className="py-1.5 px-2.5">
                                  <input
                                    type="checkbox"
                                    aria-label={`Chọn ${prod.sku}`}
                                    checked={Boolean(picked)}
                                    onChange={() => toggleProduct(prod)}
                                    className="cursor-pointer"
                                  />
                                </td>
                                <td className="py-1.5 px-2.5 font-mono font-semibold text-slate-700">{prod.sku}</td>
                                <td className="py-1.5 px-2.5">
                                  <div className="font-medium text-slate-900">{prod.name}</div>
                                  <div className="text-[10px] text-slate-500 flex flex-wrap gap-1.5">
                                    <span>{prod.unit || 'Chiếc'}</span>
                                    <span>· {prod.originType === 'IMPORTED' ? 'Nhập khẩu' : 'SX VN'}</span>
                                    {shortage > 0 && (
                                      <span className="text-amber-700 font-semibold">· HĐ còn thiếu {shortage}</span>
                                    )}
                                  </div>
                                </td>
                                <td className="py-1.5 px-2.5 text-right">
                                  {picked ? (
                                    <input
                                      type="number"
                                      min="1"
                                      aria-label={`Số lượng ${prod.sku}`}
                                      value={picked.qty}
                                      onChange={(e) => updateProductField(prod, 'qty', e.target.value)}
                                      className="w-20 text-right rounded border border-blue-300 bg-white px-2 py-1 text-xs font-semibold"
                                    />
                                  ) : (
                                    <span className="text-slate-300">—</span>
                                  )}
                                </td>
                                <td className="py-1.5 px-2.5 text-right">
                                  {picked ? (
                                    <input
                                      type="number"
                                      min="0"
                                      aria-label={`Đơn giá ${prod.sku}`}
                                      value={picked.unitPrice}
                                      onChange={(e) => updateProductField(prod, 'unitPrice', e.target.value)}
                                      className="w-28 text-right rounded border border-blue-300 bg-white px-2 py-1 text-xs tabular-nums"
                                    />
                                  ) : (
                                    <span className="text-slate-400 tabular-nums">{formatVnd(prod.unitPriceVat || 0)}</span>
                                  )}
                                </td>
                                <td className="py-1.5 px-2.5 text-right font-semibold tabular-nums text-blue-700">
                                  {picked ? formatVnd(lineTotal) : '—'}
                                </td>
                              </tr>
                              {picked && (
                                <tr className="bg-blue-50/40">
                                  <td />
                                  <td colSpan={5} className="px-2.5 pb-2 pt-0.5">
                                    <div className="flex flex-wrap items-center gap-2 text-[11px] bg-white/90 border border-blue-100 rounded-lg px-2.5 py-1.5">
                                      <select
                                        aria-label={`Thuế ${prod.sku}`}
                                        value={picked.taxType || 'VAT'}
                                        onChange={(e) => updateProductField(prod, 'taxType', e.target.value)}
                                        className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 cursor-pointer"
                                      >
                                        {TAX_OPTIONS.map((opt) => (
                                          <option key={opt.id} value={opt.id}>{opt.label}</option>
                                        ))}
                                      </select>
                                      <span className="text-slate-300">|</span>
                                      {DOC_FLAG_OPTIONS.map((docOpt) => {
                                        const checked = (picked.expectedDocTypes || []).includes(docOpt.id);
                                        return (
                                          <label
                                            key={docOpt.id}
                                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border cursor-pointer transition-colors ${checked
                                              ? 'bg-indigo-50 border-indigo-300 text-indigo-800 font-semibold'
                                              : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                                              }`}
                                          >
                                            <input
                                              type="checkbox"
                                              aria-label={`${docOpt.label} ${prod.sku}`}
                                              checked={checked}
                                              onChange={(e) => toggleProductDocType(prod, docOpt.id, e.target.checked)}
                                            />
                                            <span>{docOpt.label}</span>
                                          </label>
                                        );
                                      })}
                                      <span className="text-slate-300">|</span>
                                      <label
                                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border cursor-pointer transition-colors ${picked.hasWarranty
                                          ? 'bg-emerald-50 border-emerald-300 text-emerald-800 font-semibold'
                                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                                          }`}
                                      >
                                        <input
                                          type="checkbox"
                                          aria-label={`Bảo hành ${prod.sku}`}
                                          checked={Boolean(picked.hasWarranty)}
                                          onChange={(e) => updateProductField(prod, 'hasWarranty', e.target.checked)}
                                        />
                                        <span>Có bảo hành</span>
                                      </label>
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            <div className="px-3.5 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-600">
                Đã chọn <strong>{selectedEntries.length}</strong> mặt hàng · Tổng <strong>{totalUnits}</strong> SP
              </span>
              <span className="font-bold text-blue-700 text-sm tabular-nums">
                Tổng Thành tiền Đơn: {formatVnd(totalAmount)}
              </span>
            </div>
          </div>
          </div>
        </div>

        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
          >
            {submitting ? 'Đang lưu...' : (editingBatch ? 'Lưu thay đổi Đơn' : 'Tạo Đơn nhập mua')}
          </button>
        </div>
      </form>
    </div>
  );
}
