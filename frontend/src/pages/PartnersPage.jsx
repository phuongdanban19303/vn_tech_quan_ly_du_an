import React, { useState } from 'react';
import { Plus, Phone, CreditCard, FileSpreadsheet } from 'lucide-react';
import { PARTNER_TYPES } from '../domain/partners-locations.js';
import { IMPORT_ENTITY_TYPES } from '../domain/excel-bulk-import.js';
import ExcelImportModal from '../components/Common/ExcelImportModal.jsx';
import PaginationBar from '../components/Common/PaginationBar.jsx';
import { usePagination } from '../hooks/usePagination.js';
import { generateSequentialCode } from '../utils/codeGenerator.js';
import { useAuth } from '../contexts/AuthContext.jsx';

const TABS = [
  { type: PARTNER_TYPES.CONTRACTOR, label: 'Nhà thầu / Liên danh' },
  { type: PARTNER_TYPES.SUPPLIER, label: 'Nhà cung cấp / Hãng SX' },
  { type: PARTNER_TYPES.INSTALLER, label: 'Thợ thi công / Đội lắp' }
];

export default function PartnersPage({ partners, searchQuery, onAddPartner, onEditPartner, onBulkImportPartners }) {
  const { isLeader } = useAuth();
  const [activeType, setActiveType] = useState(PARTNER_TYPES.CONTRACTOR);
  const [showModal, setShowModal] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [editing, setEditing] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [form, setForm] = useState({
    code: '',
    name: '',
    contactName: '',
    contactRole: '',
    phone: '',
    paymentAccount: '',
    address: '',
    note: ''
  });

  const filtered = partners.filter((p) => {
    if (p.type !== activeType) return false;
    if (searchQuery) {
      const kw = searchQuery.toLowerCase();
      if (!`${p.code} ${p.name} ${p.address || ''}`.toLowerCase().includes(kw)) return false;
    }
    return true;
  });

  const pagination = usePagination(filtered, {
    defaultPageSize: 10,
    resetKey: `${activeType}|${searchQuery || ''}`
  });

  const openCreate = () => {
    setEditing(null);
    setErrorMsg('');
    const autoCode = generateSequentialCode('DT', (partners || []).map((p) => p?.code));
    setForm({ code: autoCode, name: '', contactName: '', contactRole: '', phone: '', paymentAccount: '', address: '', note: '' });
    setShowModal(true);
  };

  const openEdit = (p) => {
    setEditing(p);
    setErrorMsg('');
    const c = p.contacts?.[0] || {};
    setForm({
      code: p.code,
      name: p.name,
      contactName: c.contactName || '',
      contactRole: c.contactRole || '',
      phone: c.phone || '',
      paymentAccount: p.paymentAccount || '',
      address: p.address || '',
      note: p.note || ''
    });
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const payload = {
        code: form.code,
        name: form.name,
        type: editing ? editing.type : activeType,
        contacts: form.contactName
          ? [{ contactName: form.contactName, contactRole: form.contactRole, phone: form.phone }]
          : [],
        paymentAccount: form.paymentAccount,
        address: form.address,
        note: form.note
      };
      if (editing) {
        await onEditPartner(editing.id, payload);
      } else {
        await onAddPartner(payload);
      }
      setShowModal(false);
    } catch (err) {
      setErrorMsg(err.message || 'Không thể lưu đối tác.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {TABS.map((t) => {
            const count = partners.filter((p) => p.type === t.type).length;
            return (
              <button
                key={t.type}
                type="button"
                onClick={() => setActiveType(t.type)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  activeType === t.type ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {t.label} ({count})
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onBulkImportPartners && (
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
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Thêm đối tác mới
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {pagination.pageItems.map((p) => (
          <div key={p.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5 flex flex-col justify-between">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2 py-0.5 rounded bg-slate-100 font-mono text-xs font-bold text-slate-700">
                  {p.code}
                </span>
                {isLeader && (
                <button
                  type="button"
                  onClick={() => openEdit(p)}
                  className="text-xs text-blue-600 hover:underline font-medium cursor-pointer"
                >
                  Sửa
                </button>
                )}
              </div>
              <h3 className="text-sm font-bold text-slate-900">{p.name}</h3>
              {p.address && <div className="text-xs text-slate-500">{p.address}</div>}
              {p.note && <div className="text-xs text-slate-600">{p.note}</div>}
            </div>

            <div className="pt-2.5 border-t border-slate-100 space-y-1 text-xs text-slate-600">
              {p.contacts?.[0] ? (
                <div className="flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span>
                    <strong>{p.contacts[0].contactName}</strong> {p.contacts[0].phone ? `(${p.contacts[0].phone})` : ''}
                  </span>
                </div>
              ) : (
                <div className="text-slate-400">Chưa cập nhật người liên hệ</div>
              )}
              {p.paymentAccount && (
                <div className="flex items-center gap-1.5">
                  <CreditCard className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span className="truncate">{p.paymentAccount}</span>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      <PaginationBar
        {...pagination}
        itemLabel="đối tác"
        onPageChange={pagination.setPage}
        onPageSizeChange={pagination.setPageSize}
      />

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form onSubmit={handleSubmit} className="w-full max-w-md bg-white rounded-xl p-5 space-y-3 shadow-xl border border-slate-200">
            <h3 className="text-base font-bold text-slate-900">
              {editing ? `Cập nhật ${editing.name}` : `Thêm mới vào ${TABS.find((t) => t.type === activeType)?.label}`}
            </h3>
            {errorMsg && <div className="p-2.5 rounded bg-rose-50 text-xs text-rose-700">{errorMsg}</div>}
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mã <span className="text-rose-500">*</span></label>
                <input
                  type="text"
                  required
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tên đối tác / Đội thợ <span className="text-rose-500">*</span></label>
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
                <label className="block text-xs font-semibold text-slate-700 mb-1">Người liên hệ</label>
                <input
                  type="text"
                  value={form.contactName}
                  onChange={(e) => setForm({ ...form, contactName: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">SĐT liên hệ</label>
                <input
                  type="text"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tài khoản ngân hàng / Đối tiền</label>
              <input
                type="text"
                value={form.paymentAccount}
                onChange={(e) => setForm({ ...form, paymentAccount: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Địa chỉ</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowModal(false)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs cursor-pointer">Hủy</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer">Lưu đối tác</button>
            </div>
          </form>
        </div>
      )}
      {onBulkImportPartners && (
        <ExcelImportModal
          open={showImport}
          entityType={IMPORT_ENTITY_TYPES.PARTNER}
          title="Import Danh mục Đối tác (Nhà thầu / NCC / Đội thợ) từ Excel"
          subtitle="Tải file mẫu CSV để xem cột chuẩn (Mã đối tác, Tên, Loại CONTRACTOR/SUPPLIER/INSTALLER, Đầu mối, SĐT)."
          templateFilePrefix="danh-muc-doi-tac"
          previewColumns={[
            { key: 'code', label: 'Mã' },
            { key: 'name', label: 'Tên đối tác' },
            { key: 'type', label: 'Loại' },
            { key: 'contacts', label: 'Đầu mối', render: (r) => r.contacts?.[0] ? `${r.contacts[0].contactName} (${r.contacts[0].phone || '—'})` : '—' }
          ]}
          onConfirmImport={(rows) => onBulkImportPartners(rows)}
          onClose={() => setShowImport(false)}
        />
      )}
    </div>
  );
}
