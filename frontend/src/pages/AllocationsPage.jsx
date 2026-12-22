import React, { useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  Upload,
  Download,
  Plus,
  Search,
  AlertTriangle,
  Warehouse,
  CheckCircle2,
  X
} from 'lucide-react';
import {
  BOM_IMPORT_MODES,
  buildProjectBomCsvTemplate,
  parseProjectBomRows,
  parseProjectBomText
} from '../domain/project-bom-import.js';
import { ORIGIN_TYPES } from '../domain/products.js';
import { getLeafLocations } from '../domain/partners-locations.js';
import { readXlsxRowsFromArrayBuffer } from '../utils/xlsxReader.js';
import { downloadXlsxTemplate } from '../utils/xlsxWriter.js';
import { useAuth } from '../contexts/AuthContext.jsx';
import PaginationBar from '../components/Common/PaginationBar.jsx';
import { usePagination } from '../hooks/usePagination.js';

const FULFILLMENT_BADGE = {
  pending_purchase: { label: 'Chờ nhập mua', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  purchased: { label: 'Đã nhập kho', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  delivered: { label: 'Đang giao nhận', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  waiting_installation: { label: 'Chờ lắp đặt', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  installing: { label: 'Đang thi công', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  installation_failed: { label: 'Vướng mắc lắp đặt', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  completed: { label: 'Hoàn thành', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  accepted: { label: 'Đã nghiệm thu', cls: 'bg-teal-50 text-teal-800 border-teal-200' }
};

export default function AllocationsPage({
  project,
  allocations = [],
  products = [],
  deliveries = [],
  locations = [],
  searchQuery = '',
  onImportBom,
  onUpdateClassification
}) {
  const { isLeader } = useAuth();
  const [filterMode, setFilterMode] = useState('all'); // all | install | non_install | attention
  const [localSearch, setLocalSearch] = useState('');
  const [showImportModal, setShowImportModal] = useState(false);
  const [showAddSingle, setShowAddSingle] = useState(false);

  // Import modal state
  const [pasteText, setPasteText] = useState('');
  const [importMode, setImportMode] = useState(BOM_IMPORT_MODES.APPEND);
  const [preview, setPreview] = useState(null);
  const [importError, setImportError] = useState('');

  // Quick single-item form (no pricing / no global SKU catalog needed)
  const leafLocations = useMemo(() => getLeafLocations(project.id, locations), [project.id, locations]);
  const [singleForm, setSingleForm] = useState({
    name: '',
    sku: '',
    unit: 'Chiếc',
    qty: 1,
    originType: ORIGIN_TYPES.DOMESTIC_VN,
    requiresInstallation: true,
    locationNodeId: leafLocations[0]?.id || '',
    note: ''
  });

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const locMap = useMemo(() => new Map(locations.map((l) => [l.id, l])), [locations]);

  const offsiteByAlloc = useMemo(() => {
    const map = new Map();
    for (const del of deliveries) {
      for (const item of del.items || []) {
        const qty = Number(item.offsiteStoredQty) || 0;
        if (qty <= 0) continue;
        const prev = map.get(item.allocationId) || { qty: 0, note: '' };
        map.set(item.allocationId, {
          qty: prev.qty + qty,
          note: prev.note || item.offsiteWarehouseNote || del.offsiteWarehouseNote || del.incidentNote || ''
        });
      }
    }
    return map;
  }, [deliveries]);

  const query = (localSearch || searchQuery || '').trim().toLowerCase();

  const enrichedRows = useMemo(() => {
    return allocations.map((alloc) => {
      const prod = productMap.get(alloc.productId);
      const offsite = offsiteByAlloc.get(alloc.id) || { qty: 0, note: '' };
      const isDone = alloc.fulfillmentStatus === 'completed' || alloc.fulfillmentStatus === 'accepted';
      const needsAttention =
        alloc.fulfillmentStatus === 'installation_failed' ||
        offsite.qty > 0 ||
        (!isDone && (alloc.receivedQty || 0) < (alloc.totalQty || 0));
      const siteNames = (alloc.siteAllocations || [])
        .map((s) => locMap.get(s.locationNodeId)?.name)
        .filter(Boolean);

      return {
        ...alloc,
        productName: prod?.name || alloc.productId,
        sku: prod?.sku || '',
        unit: prod?.unit || 'Chiếc',
        offsiteQty: offsite.qty,
        offsiteNote: offsite.note,
        needsAttention,
        siteNames
      };
    });
  }, [allocations, productMap, offsiteByAlloc, locMap]);

  const filtered = useMemo(() => {
    return enrichedRows.filter((row) => {
      if (filterMode === 'install' && !row.requiresInstallation) return false;
      if (filterMode === 'non_install' && row.requiresInstallation) return false;
      if (filterMode === 'attention' && !row.needsAttention) return false;
      if (!query) return true;
      return (
        row.productName.toLowerCase().includes(query) ||
        row.sku.toLowerCase().includes(query) ||
        row.siteNames.some((s) => s.toLowerCase().includes(query))
      );
    });
  }, [enrichedRows, filterMode, query]);

  const pagination = usePagination(filtered, {
    defaultPageSize: 20,
    resetKey: `${project?.id || ''}|${filterMode}|${query}`
  });

  const totalQty = enrichedRows.reduce((s, r) => s + (r.totalQty || 0), 0);
  const installCount = enrichedRows.filter((r) => r.requiresInstallation).length;
  const nonInstallCount = enrichedRows.length - installCount;
  const attentionCount = enrichedRows.filter((r) => r.needsAttention).length;
  const offsiteItemCount = enrichedRows.filter((r) => r.offsiteQty > 0).length;

  const handleDownloadTemplate = () => {
    const csv = buildProjectBomCsvTemplate();
    downloadXlsxTemplate(csv, `mau-bang-ke-hang-hoa-${project.code || 'du-an'}.xlsx`, 'BangKeHangHoa');
  };

  const handleParsePaste = (text) => {
    setPasteText(text);
    setImportError('');
    if (!text.trim()) {
      setPreview(null);
      return;
    }
    try {
      const parsed = parseProjectBomText(text, { locations: leafLocations });
      setPreview(parsed);
    } catch (err) {
      setPreview(null);
      setImportError(err.message || 'Không thể phân tích nội dung bảng kê.');
    }
  };

  const handleFileUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setImportError('');
    try {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.xlsx')) {
        const buffer = await file.arrayBuffer();
        const rows = await readXlsxRowsFromArrayBuffer(buffer);
        const parsed = parseProjectBomRows(rows, { locations: leafLocations });
        setPreview(parsed);
      } else {
        const text = await file.text();
        setPasteText(text);
        const parsed = parseProjectBomText(text, { locations: leafLocations });
        setPreview(parsed);
      }
      event.target.value = '';
    } catch (err) {
      setPreview(null);
      setImportError(err.message || 'Không thể đọc file Excel/CSV.');
    }
  };

  const handleConfirmImport = () => {
    if (!preview || preview.validRows.length === 0) return;
    setImportError('');
    try {
      onImportBom(preview.validRows, { mode: importMode });
      setShowImportModal(false);
      setPasteText('');
      setPreview(null);
    } catch (err) {
      setImportError(err.message || 'Không thể lưu bảng kê.');
    }
  };

  const handleAddSingle = (e) => {
    e.preventDefault();
    try {
      onImportBom(
        [
          {
            name: singleForm.name,
            sku: singleForm.sku,
            unit: singleForm.unit,
            qty: Number(singleForm.qty),
            originType: singleForm.originType,
            requiresInstallation: singleForm.requiresInstallation,
            locationNodeId: singleForm.locationNodeId || null,
            note: singleForm.note
          }
        ],
        { mode: BOM_IMPORT_MODES.APPEND }
      );
      setShowAddSingle(false);
      setSingleForm({
        name: '',
        sku: '',
        unit: 'Chiếc',
        qty: 1,
        originType: ORIGIN_TYPES.DOMESTIC_VN,
        requiresInstallation: true,
        locationNodeId: leafLocations[0]?.id || '',
        note: ''
      });
    } catch (err) {
      setImportError(err.message || 'Không thể thêm mặt hàng.');
    }
  };

  return (
    <div className="space-y-4">
      {/* Operational Progress KPI Strip (No Accounting Price Fields) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Tổng Bảng kê Dự án</div>
          <div className="text-lg font-bold text-slate-900 mt-0.5 tabular-nums">
            {enrichedRows.length} <span className="text-xs font-normal text-slate-500">mặt hàng ({totalQty.toLocaleString('vi-VN')} ĐV)</span>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Nhánh Có LĐ / Không LĐ</div>
          <div className="text-lg font-bold text-blue-700 mt-0.5 tabular-nums">
            {installCount} Có LĐ <span className="text-xs font-semibold text-emerald-700">· {nonInstallCount} Không LĐ</span>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Mặt hàng đang gửi kho tạm</div>
          <div className={`text-lg font-bold mt-0.5 tabular-nums ${offsiteItemCount > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
            {offsiteItemCount} mặt hàng
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Cần theo dõi tiến độ</div>
          <div className={`text-lg font-bold mt-0.5 tabular-nums ${attentionCount > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
            {attentionCount} <span className="text-xs font-normal text-slate-500">mặt hàng tồn đọng</span>
          </div>
        </div>
      </div>

      {/* Action Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Bảng kê Hàng hóa Dự án (Phục vụ Tiến độ &amp; Bàn giao Điểm trường)</h2>
            <p className="text-xs text-slate-500">
              Nhập 1 lần bằng <strong>Import Excel (.xlsx / .csv) hoặc Copy–Paste thẳng từ Excel</strong> — không cần tạo danh mục kế toán rườm rà.
            </p>
          </div>
          {isLeader ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                File mẫu Excel (.xlsx)
              </button>
              <button
                type="button"
                onClick={() => {
                  setImportError('');
                  setPreview(null);
                setPasteText('');
                setShowImportModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Import từ Excel / Dán bảng
            </button>
            <button
              type="button"
              onClick={() => setShowAddSingle(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Thêm 1 mặt hàng
            </button>
          </div>
          ) : (
            <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-500 text-xs font-semibold">
              Chỉ xem
            </span>
          )}
        </div>

        {/* Filters & Search */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-1">
            {[
              { id: 'all', label: `Tất cả (${enrichedRows.length})` },
              { id: 'attention', label: `Cần theo dõi (${attentionCount})` },
              { id: 'install', label: `Có LĐ (${installCount})` },
              { id: 'non_install', label: `Không LĐ (${nonInstallCount})` }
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

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Lọc tên thiết bị, mã, điểm trường..."
              className="w-60 pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto border border-slate-200 rounded-lg max-h-[540px] overflow-y-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600 z-10">
              <tr>
                <th className="py-2.5 px-3 font-semibold">Tên hàng hóa / Thiết bị</th>
                <th className="py-2.5 px-3 font-semibold">ĐVT</th>
                <th className="py-2.5 px-3 font-semibold text-right">Đã giao / Tổng SL</th>
                <th className="py-2.5 px-3 font-semibold">Kho tạm (nếu có)</th>
                <th className="py-2.5 px-3 font-semibold">Nguồn gốc</th>
                <th className="py-2.5 px-3 font-semibold">Phân loại LĐ</th>
                <th className="py-2.5 px-3 font-semibold">Tiến độ</th>
                <th className="py-2.5 px-3 font-semibold">Điểm triển khai</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pagination.pageItems.map((row) => {
                const st = FULFILLMENT_BADGE[row.fulfillmentStatus] || FULFILLMENT_BADGE.pending_purchase;
                return (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="py-2 px-3">
                      <div className="font-semibold text-slate-900">{row.productName}</div>
                      {row.sku && <div className="text-[11px] font-mono text-slate-500">{row.sku}</div>}
                    </td>
                    <td className="py-2 px-3 text-slate-600">{row.unit}</td>
                    <td className="py-2 px-3 text-right tabular-nums">
                      <strong className={row.receivedQty >= row.totalQty ? 'text-emerald-700' : 'text-slate-900'}>
                        {row.receivedQty || 0}
                      </strong>{' '}
                      / {row.totalQty}
                    </td>
                    <td className="py-2 px-3">
                      {row.offsiteQty > 0 ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-semibold">
                          <Warehouse className="w-3 h-3" />
                          Gửi kho: {row.offsiteQty}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-2 px-3">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateClassification(row.id, {
                            originType: row.originType === ORIGIN_TYPES.IMPORTED ? ORIGIN_TYPES.DOMESTIC_VN : ORIGIN_TYPES.IMPORTED
                          })
                        }
                        className={`px-2 py-0.5 rounded border text-[11px] font-semibold cursor-pointer ${
                          row.originType === ORIGIN_TYPES.IMPORTED
                            ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                            : 'bg-teal-50 text-teal-700 border-teal-200'
                        }`}
                      >
                        {row.originType === ORIGIN_TYPES.IMPORTED ? 'Nhập khẩu' : 'SX tại VN'}
                      </button>
                    </td>
                    <td className="py-2 px-3">
                      <button
                        type="button"
                        onClick={() => onUpdateClassification(row.id, { requiresInstallation: !row.requiresInstallation })}
                        className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold cursor-pointer ${
                          row.requiresInstallation
                            ? 'bg-blue-50 text-blue-700 border-blue-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {row.requiresInstallation ? 'Có LĐ' : 'Không LĐ'}
                      </button>
                    </td>
                    <td className="py-2 px-3">
                      <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${st.cls}`}>
                        {st.label}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-slate-600 max-w-[180px] truncate" title={row.siteNames.join(', ')}>
                      {row.siteNames.length > 0 ? row.siteNames.join(', ') : '—'}
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    Chưa có mặt hàng nào khớp bộ lọc. Bấm <strong>Import từ Excel / Dán bảng</strong> để nạp nhanh danh sách.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <PaginationBar
        {...pagination}
        itemLabel="mặt hàng"
        onPageChange={pagination.setPage}
        onPageSizeChange={pagination.setPageSize}
      />

      {/* Modal Import Excel / CSV / Paste */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-3xl bg-white rounded-xl p-5 space-y-4 shadow-xl border border-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">Import Bảng kê Hàng hóa từ Excel / CSV</h3>
                <p className="text-xs text-slate-500">
                  Tải file <code>.xlsx</code> / <code>.csv</code> hoặc <strong>Copy trực tiếp bảng trong Excel rồi Dán (Ctrl+V)</strong> xuống dưới. Không cần cột đơn giá.
                </p>
              </div>
              <button type="button" onClick={() => setShowImportModal(false)} className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Chọn file Excel (.xlsx / .csv)
                <input type="file" accept=".xlsx,.csv,.tsv,.txt" className="hidden" onChange={handleFileUpload} />
              </label>

              <div className="flex items-center gap-3">
                <span className="font-semibold text-slate-700">Chế độ nhập:</span>
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="radio"
                    name="importMode"
                    checked={importMode === BOM_IMPORT_MODES.APPEND}
                    onChange={() => setImportMode(BOM_IMPORT_MODES.APPEND)}
                  />
                  Thêm / cập nhật
                </label>
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="radio"
                    name="importMode"
                    checked={importMode === BOM_IMPORT_MODES.REPLACE}
                    onChange={() => setImportMode(BOM_IMPORT_MODES.REPLACE)}
                  />
                  Thay toàn bộ bảng kê
                </label>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Hoặc dán trực tiếp dữ liệu copy từ Excel (cần tối thiểu cột Tên hàng hóa &amp; Số lượng):
              </label>
              <textarea
                rows={5}
                value={pasteText}
                onChange={(e) => handleParsePaste(e.target.value)}
                placeholder={'Tên hàng hóa\tĐVT\tSố lượng\tĐiểm triển khai\nSmart Tivi Samsung 65 inch\tChiếc\t10\tTrường MN Yên Bài\nChăn bông bán trú\tBộ\t50\tTrường TH Vân Hòa'}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {importError && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{importError}</span>
              </div>
            )}

            {preview && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Hợp lệ: {preview.summary.totalRows} mặt hàng ({preview.summary.totalQty} ĐV)
                  </span>
                  <span className="px-2 py-1 rounded-full bg-blue-50 text-blue-700 font-semibold">
                    {preview.summary.installCount} Có LĐ · {preview.summary.nonInstallCount} Không LĐ
                  </span>
                  {preview.errorRows.length > 0 && (
                    <span className="px-2 py-1 rounded-full bg-rose-50 text-rose-700 font-semibold">
                      Bỏ qua {preview.errorRows.length} dòng lỗi
                    </span>
                  )}
                </div>

                <div className="overflow-x-auto border border-slate-200 rounded-lg max-h-52 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-1.5 px-2.5 font-semibold">Tên hàng hóa</th>
                        <th className="py-1.5 px-2.5 font-semibold">Mã</th>
                        <th className="py-1.5 px-2.5 font-semibold text-right">SL</th>
                        <th className="py-1.5 px-2.5 font-semibold">Nguồn gốc (tự đoán)</th>
                        <th className="py-1.5 px-2.5 font-semibold">Phân loại LĐ</th>
                        <th className="py-1.5 px-2.5 font-semibold">Điểm trường</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {preview.validRows.slice(0, 50).map((r, i) => (
                        <tr key={i}>
                          <td className="py-1.5 px-2.5 font-medium text-slate-900">{r.name}</td>
                          <td className="py-1.5 px-2.5 font-mono text-slate-500">{r.sku}</td>
                          <td className="py-1.5 px-2.5 text-right font-bold tabular-nums">{r.qty} {r.unit}</td>
                          <td className="py-1.5 px-2.5">{r.originType === 'IMPORTED' ? 'Nhập khẩu' : 'SX tại VN'}</td>
                          <td className="py-1.5 px-2.5">{r.requiresInstallation ? 'Có LĐ' : 'Không LĐ'}</td>
                          <td className="py-1.5 px-2.5 text-slate-600">{r.locationLabel || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setShowImportModal(false)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs cursor-pointer">
                Hủy
              </button>
              <button
                type="button"
                disabled={!preview || preview.validRows.length === 0}
                onClick={handleConfirmImport}
                className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                Xác nhận nhập {preview?.validRows?.length || 0} mặt hàng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Add Single Item */}
      {showAddSingle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form onSubmit={handleAddSingle} className="w-full max-w-md bg-white rounded-xl p-5 space-y-3 shadow-xl border border-slate-200">
            <h3 className="text-base font-bold text-slate-900">Thêm nhanh 1 mặt hàng vào Dự án</h3>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tên hàng hóa / Thiết bị *</label>
              <input
                type="text"
                required
                value={singleForm.name}
                onChange={(e) => setSingleForm({ ...singleForm, name: e.target.value })}
                placeholder="VD: Smart Tivi Samsung 65 inch"
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mã (tùy chọn)</label>
                <input
                  type="text"
                  value={singleForm.sku}
                  onChange={(e) => setSingleForm({ ...singleForm, sku: e.target.value })}
                  placeholder="Tự sinh"
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ĐVT</label>
                <input
                  type="text"
                  value={singleForm.unit}
                  onChange={(e) => setSingleForm({ ...singleForm, unit: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Số lượng *</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={singleForm.qty}
                  onChange={(e) => setSingleForm({ ...singleForm, qty: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs tabular-nums"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nguồn gốc</label>
                <select
                  value={singleForm.originType}
                  onChange={(e) => setSingleForm({ ...singleForm, originType: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
                >
                  <option value={ORIGIN_TYPES.DOMESTIC_VN}>SX tại VN (GTCNXX)</option>
                  <option value={ORIGIN_TYPES.IMPORTED}>Nhập khẩu (CO-CQ)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Phân loại Lắp đặt</label>
                <select
                  value={singleForm.requiresInstallation ? 'yes' : 'no'}
                  onChange={(e) => setSingleForm({ ...singleForm, requiresInstallation: e.target.value === 'yes' })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
                >
                  <option value="yes">Có lắp đặt</option>
                  <option value="no">Không lắp đặt</option>
                </select>
              </div>
            </div>
            {leafLocations.length > 0 && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Điểm triển khai</label>
                <select
                  value={singleForm.locationNodeId}
                  onChange={(e) => setSingleForm({ ...singleForm, locationNodeId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
                >
                  {leafLocations.map((l) => (
                    <option key={l.id} value={l.id}>{l.name}</option>
                  ))}
                </select>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAddSingle(false)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs cursor-pointer">Hủy</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer">Thêm mặt hàng</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
