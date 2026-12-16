import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { ORIGIN_TYPES, PRODUCT_CATEGORIES, filterProducts } from '../domain/products.js';
import { formatVnd } from '../utils/formatters.js';

export default function ProductsPage({ products, partners, searchQuery, onAddProduct, onEditProduct }) {
  const [category, setCategory] = useState('');
  const [manufacturerId, setManufacturerId] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [form, setForm] = useState({
    sku: '',
    name: '',
    category: 'TV',
    brand: '',
    manufacturerId: '',
    origin: 'Việt Nam',
    originType: ORIGIN_TYPES.DOMESTIC_VN,
    defaultRequiresInstallation: true,
    unit: 'Chiếc',
    unitPriceVat: 0,
    note: ''
  });

  const suppliers = partners.filter((p) => p.type === 'SUPPLIER');
  const supplierMap = new Map(suppliers.map((s) => [s.id, s]));

  const filtered = filterProducts(products, {
    category: category || undefined,
    manufacturerId: manufacturerId || undefined,
    keyword: searchQuery || undefined
  });

  const openCreate = () => {
    setEditing(null);
    setErrorMsg('');
    setForm({
      sku: '',
      name: '',
      category: 'TV',
      brand: '',
      manufacturerId: '',
      origin: 'Việt Nam',
      originType: ORIGIN_TYPES.DOMESTIC_VN,
      defaultRequiresInstallation: true,
      unit: 'Chiếc',
      unitPriceVat: 0,
      note: ''
    });
    setShowModal(true);
  };

  const openEdit = (prod) => {
    setEditing(prod);
    setErrorMsg('');
    setForm({
      sku: prod.sku,
      name: prod.name,
      category: prod.category,
      brand: prod.brand || '',
      manufacturerId: prod.manufacturerId || '',
      origin: prod.origin || '',
      originType: prod.originType || ORIGIN_TYPES.DOMESTIC_VN,
      defaultRequiresInstallation: prod.defaultRequiresInstallation !== undefined ? Boolean(prod.defaultRequiresInstallation) : true,
      unit: prod.unit,
      unitPriceVat: prod.unitPriceVat,
      note: prod.note || ''
    });
    setShowModal(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const payload = {
        ...form,
        manufacturerId: form.manufacturerId || null,
        unitPriceVat: Number(form.unitPriceVat || 0)
      };
      if (editing) {
        onEditProduct(editing.id, payload);
      } else {
        onAddProduct(payload);
      }
      setShowModal(false);
    } catch (err) {
      setErrorMsg(err.message || 'Không thể lưu sản phẩm.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Lọc theo nhóm hàng"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs"
          >
            <option value="">Tất cả nhóm hàng ({products.length})</option>
            {Object.entries(PRODUCT_CATEGORIES).map(([k, label]) => (
              <option key={k} value={k}>[{k}] {label}</option>
            ))}
          </select>

          <select
            aria-label="Lọc theo hãng sản xuất"
            value={manufacturerId}
            onChange={(e) => setManufacturerId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs"
          >
            <option value="">Tất cả hãng sản xuất</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <span className="text-xs text-slate-500">Hiển thị {filtered.length} mặt hàng</span>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Thêm sản phẩm mới
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-2.5 px-3 font-semibold">Ký mã hiệu</th>
                <th className="py-2.5 px-3 font-semibold">Tên hàng hóa</th>
                <th className="py-2.5 px-3 font-semibold">Nhóm</th>
                <th className="py-2.5 px-3 font-semibold">Hãng SX / NCC</th>
                <th className="py-2.5 px-3 font-semibold">Xuất xứ &amp; Nguồn gốc</th>
                <th className="py-2.5 px-3 font-semibold">Mặc định LĐ</th>
                <th className="py-2.5 px-3 font-semibold">ĐVT</th>
                <th className="py-2.5 px-3 font-semibold text-right">Đơn giá (VAT)</th>
                <th className="py-2.5 px-3 font-semibold text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((prod) => (
                <tr key={prod.id} className="hover:bg-slate-50">
                  <td className="py-2 px-3 font-mono font-semibold text-slate-700">{prod.sku}</td>
                  <td className="py-2 px-3 font-medium text-slate-900">
                    <div>{prod.name}</div>
                    {prod.note && <div className="text-[11px] text-amber-700">{prod.note}</div>}
                  </td>
                  <td className="py-2 px-3">
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">{prod.category}</span>
                  </td>
                  <td className="py-2 px-3 text-slate-600">
                    {supplierMap.get(prod.manufacturerId)?.name || prod.brand || '—'}
                  </td>
                  <td className="py-2 px-3 text-slate-600">
                    <div>{prod.origin || '—'}</div>
                    <span className={`inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold ${prod.originType === 'IMPORTED' ? 'bg-indigo-50 text-indigo-700' : 'bg-teal-50 text-teal-700'}`}>
                      {prod.originType === 'IMPORTED' ? 'Nhập khẩu (CO-CQ)' : 'SX tại VN (GTCNXX)'}
                    </span>
                  </td>
                  <td className="py-2 px-3">
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${prod.defaultRequiresInstallation !== false ? 'bg-blue-50 text-blue-700' : 'bg-emerald-50 text-emerald-700'}`}>
                      {prod.defaultRequiresInstallation !== false ? 'Có LĐ' : 'Không LĐ'}
                    </span>
                  </td>
                  <td className="py-2 px-3">{prod.unit}</td>
                  <td className="py-2 px-3 text-right font-semibold tabular-nums">{formatVnd(prod.unitPriceVat)}</td>
                  <td className="py-2 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => openEdit(prod)}
                      className="text-blue-600 hover:underline font-medium cursor-pointer"
                    >
                      Sửa
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form onSubmit={handleSubmit} className="w-full max-w-lg bg-white rounded-xl p-5 space-y-3 shadow-xl border border-slate-200">
            <h3 className="text-base font-bold text-slate-900">
              {editing ? `Cập nhật sản phẩm ${editing.sku}` : 'Thêm sản phẩm vào Danh mục gốc'}
            </h3>
            {errorMsg && <div className="p-2.5 rounded bg-rose-50 text-xs text-rose-700">{errorMsg}</div>}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ký mã hiệu (SKU) *</label>
                <input
                  type="text"
                  required
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nhóm hàng</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
                >
                  {Object.entries(PRODUCT_CATEGORIES).map(([k, label]) => (
                    <option key={k} value={k}>[{k}] {label}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tên hàng hóa *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ĐVT *</label>
                <input
                  type="text"
                  required
                  value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Đơn giá VAT (đ)</label>
                <input
                  type="number"
                  min="0"
                  required
                  value={form.unitPriceVat}
                  onChange={(e) => setForm({ ...form, unitPriceVat: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Xuất xứ</label>
                <input
                  type="text"
                  value={form.origin}
                  onChange={(e) => setForm({ ...form, origin: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nguồn gốc (Bước 1 Nhập mua)</label>
                <select
                  value={form.originType}
                  onChange={(e) => setForm({ ...form, originType: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
                >
                  <option value={ORIGIN_TYPES.DOMESTIC_VN}>SX tại Việt Nam (Yêu cầu GTCNXX)</option>
                  <option value={ORIGIN_TYPES.IMPORTED}>Hàng nhập khẩu (Yêu cầu CO-CQ)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Phân loại mặc định (Bước 3)</label>
                <select
                  value={form.defaultRequiresInstallation ? 'true' : 'false'}
                  onChange={(e) => setForm({ ...form, defaultRequiresInstallation: e.target.value === 'true' })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
                >
                  <option value="true">Có lắp đặt (Có LĐ → qua Bước 4)</option>
                  <option value="false">Không lắp đặt (Không LĐ → xong sau Bước 2)</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Hãng sản xuất / Nhà cung cấp</label>
              <select
                value={form.manufacturerId}
                onChange={(e) => setForm({ ...form, manufacturerId: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
              >
                <option value="">— Chưa gán —</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowModal(false)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs cursor-pointer">Hủy</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer">Lưu sản phẩm</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
