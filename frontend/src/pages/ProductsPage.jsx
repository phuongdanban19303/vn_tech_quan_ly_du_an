import React, { useMemo, useState } from 'react';
import { Plus, FileSpreadsheet, Package, Search, Pencil, ChevronDown, ChevronRight, FolderKanban, Wand2 } from 'lucide-react';
import { IMPORT_ENTITY_TYPES } from '../domain/excel-bulk-import.js';
import { formatVnd } from '../utils/formatters.js';
import ExcelImportModal from '../components/Common/ExcelImportModal.jsx';
import { generateSequentialCode } from '../utils/codeGenerator.js';
import { useAuth } from '../contexts/AuthContext.jsx';

const CATEGORY_OPTIONS = [
  { value: 'DIEN_TU_CNTT', label: 'Điện tử & CNTT' },
  { value: 'NOI_THAT', label: 'Nội thất & Bàn ghế' },
  { value: 'DIEN_LANH', label: 'Điện lạnh' },
  { value: 'BEP_INOX', label: 'Thiết bị Bếp Inox' },
  { value: 'HOC_CU', label: 'Học cụ & Thiết bị GD' },
  { value: 'KHAC', label: 'Khác' }
];

const EMPTY_FORM = {
  projectId: '',
  sku: '',
  name: '',
  unit: 'Chiếc',
  category: 'KHAC',
  unitPriceVat: 0,
  originType: 'DOMESTIC_VN',
  defaultRequiresInstallation: true,
  brand: '',
  note: ''
};

export default function ProductsPage({
  products = [],
  projects = [],
  activeProjectId = '',
  searchQuery = '',
  onAddProduct,
  onEditProduct,
  onBulkImportProducts
}) {
  const { isLeader } = useAuth();
  const [localSearch, setLocalSearch] = useState('');
  const [originFilter, setOriginFilter] = useState('all');
  const [installFilter, setInstallFilter] = useState('all');
  const [expandedProjectKeys, setExpandedProjectKeys] = useState(() => {
    const initial = new Set();
    if (activeProjectId) initial.add(activeProjectId);
    return initial;
  });
  const [showModal, setShowModal] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errorMsg, setErrorMsg] = useState('');

  const onUpdateProduct = onEditProduct;
  const effectiveQuery = (localSearch || searchQuery || '').trim().toLowerCase();

  const filtered = useMemo(() => {
    return (products || []).filter((p) => {
      if (!p || p.active === false) return false;
      if (originFilter !== 'all' && (p.originType || 'DOMESTIC_VN') !== originFilter) return false;
      if (installFilter === 'install' && p.defaultRequiresInstallation === false) return false;
      if (installFilter === 'non_install' && p.defaultRequiresInstallation !== false) return false;
      if (effectiveQuery) {
        const haystack = `${p.sku || ''} ${p.name || ''} ${p.brand || ''} ${p.unit || ''}`.toLowerCase();
        if (!haystack.includes(effectiveQuery)) return false;
      }
      return true;
    });
  }, [products, originFilter, installFilter, effectiveQuery]);

  const projectGroups = useMemo(() => {
    const safeProjects = Array.isArray(projects) ? projects.filter(Boolean) : [];
    const byProjectId = new Map();
    const unassigned = [];

    for (const p of filtered) {
      if (p.projectId) {
        if (!byProjectId.has(p.projectId)) byProjectId.set(p.projectId, []);
        byProjectId.get(p.projectId).push(p);
      } else {
        unassigned.push(p);
      }
    }

    const groups = safeProjects.map((proj) => ({
      key: proj.id,
      projectId: proj.id,
      code: proj.code || '',
      name: proj.name || proj.code || 'Dự án',
      items: byProjectId.get(proj.id) || []
    }));

    // Include products whose projectId wasn't in the projects list
    for (const [pid, items] of byProjectId.entries()) {
      if (!safeProjects.some((pr) => pr.id === pid)) {
        groups.push({
          key: pid,
          projectId: pid,
          code: pid,
          name: `Dự án (${pid})`,
          items
        });
      }
    }

    if (unassigned.length > 0 || safeProjects.length === 0) {
      groups.push({
        key: '__UNASSIGNED__',
        projectId: '',
        code: '',
        name: 'Chưa gắn dự án (dữ liệu cũ)',
        items: unassigned
      });
    }

    return groups;
  }, [filtered, projects]);

  const toggleProjectGroup = (key) => {
    setExpandedProjectKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const openCreate = (presetProjectId = '') => {
    setEditing(null);
    setErrorMsg('');
    setForm({
      ...EMPTY_FORM,
      projectId: presetProjectId || activeProjectId || projects[0]?.id || '',
      sku: ''
    });
    setShowModal(true);
  };

  const openEdit = (prod) => {
    setEditing(prod);
    setErrorMsg('');
    setForm({
      projectId: prod.projectId || '',
      sku: prod.sku || '',
      name: prod.name || '',
      unit: prod.unit || 'Chiếc',
      category: prod.category || 'KHAC',
      unitPriceVat: Number(prod.unitPriceVat || 0),
      originType: prod.originType || 'DOMESTIC_VN',
      defaultRequiresInstallation: prod.defaultRequiresInstallation !== false,
      brand: prod.brand || '',
      note: prod.note || ''
    });
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const payload = {
        ...form,
        projectId: form.projectId || null,
        sku: form.sku.trim().toUpperCase(),
        name: form.name.trim(),
        unit: form.unit.trim() || 'Chiếc',
        unitPriceVat: Number(form.unitPriceVat || 0)
      };
      if (editing) {
        await onEditProduct(editing.id, payload);
      } else {
        await onAddProduct(payload);
        if (payload.projectId) {
          setExpandedProjectKeys((prev) => new Set(prev).add(payload.projectId));
        }
      }
      setShowModal(false);
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể lưu sản phẩm.');
    }
  };

  const activeCount = (products || []).filter((p) => p && p.active !== false).length;

  return (
    <div className="space-y-4">
      {/* Header Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600">
            <Package className="w-4 h-4" />
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900">
              Danh mục Sản phẩm theo Dự án ({activeCount} mặt hàng)
            </div>
            <div className="text-[11px] text-slate-500">
              Bấm vào từng dự án để xem danh sách sản phẩm riêng của dự án đó.
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onBulkImportProducts && (
            <button
              type="button"
              onClick={() => setShowImport(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Import Excel (Danh mục SP)
            </button>
          )}
          <button
            type="button"
            onClick={() => openCreate()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Thêm sản phẩm
          </button>
        </div>
      </div>

      {/* Search + attribute filters (no project filter dropdown) */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center gap-2.5 text-xs">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Tìm theo Mã SP (SKU), Tên sản phẩm, Hãng SX..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white"
          />
        </div>
        <select
          aria-label="Lọc nguồn gốc"
          value={originFilter}
          onChange={(e) => setOriginFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
        >
          <option value="all">Tất cả nguồn gốc</option>
          <option value="IMPORTED">Nhập khẩu (CO-CQ)</option>
          <option value="DOMESTIC_VN">SX tại VN (GTCNXX)</option>
        </select>
        <select
          aria-label="Lọc lắp đặt"
          value={installFilter}
          onChange={(e) => setInstallFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
        >
          <option value="all">Tất cả lắp đặt</option>
          <option value="install">Có lắp đặt (Có LĐ)</option>
          <option value="non_install">Không lắp đặt (Không LĐ)</option>
        </select>
        <span className="text-[11px] text-slate-500 font-medium">
          Đang hiện {filtered.length} / {activeCount} SP
        </span>
      </div>

      {/* Collapsible per-project groups */}
      <div className="space-y-3">
        {projectGroups.map((group) => {
          const isOpen = expandedProjectKeys.has(group.key) || Boolean(effectiveQuery && group.items.length > 0);
          return (
            <div key={group.key} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => toggleProjectGroup(group.key)}
                  className="flex-1 flex items-center gap-2 text-left cursor-pointer min-w-0"
                >
                  {isOpen ? (
                    <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                  )}
                  <FolderKanban className="w-4 h-4 text-blue-600 shrink-0" />
                  {group.code && (
                    <span className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 font-mono text-[11px] font-bold text-blue-700 shrink-0">
                      {group.code}
                    </span>
                  )}
                  <span className="text-sm font-bold text-slate-900 truncate">{group.name}</span>
                  <span className="ml-1 px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-slate-600 shrink-0">
                    {group.items.length} mặt hàng
                  </span>
                </button>

                {group.projectId && (
                  <button
                    type="button"
                    onClick={() => openCreate(group.projectId)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-blue-200 bg-white hover:bg-blue-50 text-blue-700 text-[11px] font-semibold cursor-pointer shrink-0"
                  >
                    <Plus className="w-3 h-3" />
                    Thêm SP
                  </button>
                )}
              </div>

              {isOpen && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-2 px-3 font-semibold">Mã SP (SKU)</th>
                        <th className="py-2 px-3 font-semibold">Tên sản phẩm</th>
                        <th className="py-2 px-3 font-semibold">ĐVT</th>
                        <th className="py-2 px-3 font-semibold text-right">Đơn giá tham khảo</th>
                        <th className="py-2 px-3 font-semibold">Nguồn gốc</th>
                        <th className="py-2 px-3 font-semibold">Lắp đặt</th>
                        <th className="py-2 px-3 font-semibold text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {group.items.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-6 text-center text-slate-400">
                            Dự án này chưa có sản phẩm nào.
                          </td>
                        </tr>
                      ) : (
                        group.items.map((p) => (
                          <tr key={p.id} className="hover:bg-slate-50/70">
                            <td className="py-2 px-3 font-mono font-semibold text-slate-700">{p.sku}</td>
                            <td className="py-2 px-3">
                              <div className="font-semibold text-slate-900">{p.name}</div>
                              {(p.brand || p.note) && (
                                <div className="text-[11px] text-slate-500">
                                  {[p.brand, p.note].filter(Boolean).join(' · ')}
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-3 text-slate-600">{p.unit}</td>
                            <td className="py-2 px-3 text-right font-semibold tabular-nums text-slate-800">
                              {formatVnd(p.unitPriceVat || 0)}
                            </td>
                            <td className="py-2 px-3">
                              <button
                                type="button"
                                disabled={!isLeader}
                                onClick={() => isLeader && onUpdateProduct?.(p.id, { originType: p.originType === 'IMPORTED' ? 'DOMESTIC_VN' : 'IMPORTED' })}
                                title={isLeader ? 'Bấm để đổi nhanh Nhập khẩu / SX tại VN' : undefined}
                                className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                                  isLeader ? 'cursor-pointer hover:opacity-80' : 'cursor-default'
                                } ${
                                  p.originType === 'IMPORTED'
                                    ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                    : 'bg-teal-50 text-teal-700 border-teal-200'
                                }`}
                              >
                                {p.originType === 'IMPORTED' ? 'Nhập khẩu' : 'SX tại VN'}
                              </button>
                            </td>
                            <td className="py-2 px-3">
                              <button
                                type="button"
                                disabled={!isLeader}
                                onClick={() => isLeader && onUpdateProduct?.(p.id, { defaultRequiresInstallation: p.defaultRequiresInstallation === false })}
                                title={isLeader ? 'Bấm để đổi nhanh Có LĐ / Không LĐ' : undefined}
                                className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                                  isLeader ? 'cursor-pointer hover:opacity-80' : 'cursor-default'
                                } ${
                                  p.defaultRequiresInstallation !== false
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : 'bg-slate-100 text-slate-600 border-slate-200'
                                }`}
                              >
                                {p.defaultRequiresInstallation !== false ? 'Có LĐ' : 'Không LĐ'}
                              </button>
                            </td>
                            <td className="py-2 px-3 text-right">
                              {isLeader && (
                                <button
                                  type="button"
                                  onClick={() => openEdit(p)}
                                  className="inline-flex items-center gap-1 text-blue-600 hover:underline font-medium cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3" />
                                  Sửa
                                </button>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Create / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form onSubmit={handleSubmit} className="w-full max-w-lg bg-white rounded-xl p-5 space-y-3 shadow-xl border border-slate-200">
            <h3 className="text-base font-bold text-slate-900">
              {editing ? `Cập nhật sản phẩm ${editing.sku}` : 'Thêm sản phẩm theo Dự án'}
            </h3>
            {errorMsg && <div className="p-2.5 rounded bg-rose-50 text-xs text-rose-700">{errorMsg}</div>}
            {projects.length > 0 && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Thuộc dự án <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={form.projectId}
                  onChange={(e) => setForm({ ...form, projectId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
                >
                  <option value="">-- Chọn dự án --</option>
                  {projects.map((pr) => (
                    <option key={pr.id} value={pr.id}>
                      {pr.code} — {pr.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mã SP (SKU) <span className="text-rose-500">*</span></label>
                <div className="flex items-center gap-1">
                  <input
                    type="text"
                    required
                    value={form.sku}
                    onChange={(e) => setForm({ ...form, sku: e.target.value })}
                    placeholder="VD: UA65U8500H"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono"
                  />
                  {!editing && (
                    <button
                      type="button"
                      title="Tự sinh mã"
                      aria-label="Tự sinh mã"
                      onClick={() => setForm((prev) => ({
                        ...prev,
                        sku: generateSequentialCode('SP', (products || []).map((p) => p?.sku))
                      }))}
                      className="p-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 text-slate-600 hover:text-blue-600 cursor-pointer shrink-0"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tên sản phẩm <span className="text-rose-500">*</span></label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Đơn vị tính <span className="text-rose-500">*</span></label>
                <input
                  type="text"
                  required
                  value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Đơn giá tham khảo (đ)</label>
                <input
                  type="number"
                  min="0"
                  value={form.unitPriceVat}
                  onChange={(e) => setForm({ ...form, unitPriceVat: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nguồn gốc</label>
                <select
                  value={form.originType}
                  onChange={(e) => setForm({ ...form, originType: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
                >
                  <option value="DOMESTIC_VN">SX tại VN (GTCNXX)</option>
                  <option value="IMPORTED">Nhập khẩu (CO-CQ)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Hãng SX</label>
                <input
                  type="text"
                  value={form.brand}
                  onChange={(e) => setForm({ ...form, brand: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.defaultRequiresInstallation}
                    onChange={(e) => setForm({ ...form, defaultRequiresInstallation: e.target.checked })}
                  />
                  Cần thi công lắp đặt
                </label>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Ghi chú</label>
              <input
                type="text"
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowModal(false)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs cursor-pointer">Hủy</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer">Lưu sản phẩm</button>
            </div>
          </form>
        </div>
      )}

      {onBulkImportProducts && (
        <ExcelImportModal
          open={showImport}
          entityType={IMPORT_ENTITY_TYPES.PRODUCT}
          context={{ projects, activeProjectId }}
          title="Import Danh mục Sản phẩm theo Dự án từ Excel"
          subtitle="Tải file Excel mẫu (.xlsx) gồm: Mã dự án, Mã SP (SKU), Tên sản phẩm, ĐVT, Đơn giá tham khảo, Nguồn gốc, Có lắp đặt."
          templateFilePrefix="danh-muc-san-pham-du-an"
          previewColumns={[
            { key: 'projectCode', label: 'Mã dự án' },
            { key: 'sku', label: 'Mã SP' },
            { key: 'name', label: 'Tên sản phẩm' },
            { key: 'unit', label: 'ĐVT' },
            { key: 'unitPriceVat', label: 'Đơn giá', render: (r) => formatVnd(r.unitPriceVat || 0) },
            { key: 'originType', label: 'Nguồn gốc', render: (r) => (r.originType === 'IMPORTED' ? 'Nhập khẩu' : 'SX tại VN') }
          ]}
          onConfirmImport={(rows) => onBulkImportProducts(rows)}
          onClose={() => setShowImport(false)}
        />
      )}
    </div>
  );
}
