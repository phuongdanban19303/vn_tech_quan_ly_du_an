import React, { useState } from 'react';
import { Plus, ShieldCheck, FileSpreadsheet, Pencil, X } from 'lucide-react';
import { JOB_TITLE_SUGGESTIONS } from '../domain/users-roles.js';
import { IMPORT_ENTITY_TYPES } from '../domain/excel-bulk-import.js';
import ExcelImportModal from '../components/Common/ExcelImportModal.jsx';
import { SYSTEM_ROLES, SYSTEM_ROLE_LABELS } from '../domain/auth-rbac.js';

const EMPTY_FORM = {
  fullName: '',
  phone: '',
  email: '',
  department: 'Kế toán',
  systemRole: SYSTEM_ROLES.STAFF,
  password: ''
};

export default function UsersPage({
  users,
  projects = [],
  procurements = [],
  deliveries = [],
  constructions = [],
  acceptances = [],
  projectTasks = [],
  onAddUser,
  onUpdateUser,
  onUpdateUserRole,
  onBulkImportUsers
}) {
  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [showImport, setShowImport] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);

  const openCreateModal = () => {
    setEditingUser(null);
    setForm(EMPTY_FORM);
    setErrorMsg('');
    setShowModal(true);
  };

  const openEditModal = (user) => {
    setEditingUser(user);
    setForm({
      fullName: user.fullName || '',
      phone: user.phone || '',
      email: user.email || '',
      department: user.department || '',
      systemRole: user.systemRole || SYSTEM_ROLES.STAFF,
      password: ''
    });
    setErrorMsg('');
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      if (editingUser && onUpdateUser) {
        const patch = {
          fullName: form.fullName,
          phone: form.phone,
          email: form.email,
          department: form.department,
          systemRole: form.systemRole
        };
        if (form.password.trim()) {
          patch.password = form.password.trim();
        }
        await onUpdateUser(editingUser.id, patch);
      } else {
        await onAddUser(form);
      }
      setShowModal(false);
      setEditingUser(null);
      setForm(EMPTY_FORM);
    } catch (err) {
      setErrorMsg(err.message || 'Không thể lưu thông tin nhân sự.');
    }
  };

  const projectMap = new Map((projects || []).map((p) => [p.id, p]));

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
          <span>
            Gán trực tiếp <strong>Quyền hệ thống</strong> (Leader / Nhân viên) và <strong>Chức danh</strong> (Quản lý dự án, Kế toán, Mua hàng, Kho vận...) ngay trên tài khoản — không cần gán lại vai trò động ở từng bước.
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onBulkImportUsers && (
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
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Thêm nhân sự
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {users.map((u) => {
          const roleAssignments = [
            ...(projectTasks || [])
              .filter((t) => t && t.assigneeId === u.id)
              .map((t) => ({
                projectName: projectMap.get(t.projectId)?.name || t.projectId,
                targetName: `${t.stepCode} · ${t.title}`,
                statusLabel: t.status === 'completed' ? 'Hoàn thành' : (t.status === 'in_progress' ? 'Đang làm' : 'Chờ làm')
              })),
            ...procurements
              .filter((b) => b && b.assigneeId === u.id)
              .map((b) => ({
                projectName: projectMap.get(b.projectId)?.name || b.projectId,
                targetName: `B1 Đơn nhập mua (${b.code})`,
                statusLabel: b.status === 'received' ? 'Đã nhập' : 'Đang xử lý'
              })),
            ...deliveries
              .filter((d) => d && d.assigneeId === u.id)
              .map((d) => ({
                projectName: projectMap.get(d.projectId)?.name || d.projectId,
                targetName: `B2 Giao nhận (${d.code})`,
                statusLabel: d.status === 'delivered' ? 'Đã giao' : 'Đang giao'
              })),
            ...constructions
              .filter((c) => c && c.assigneeId === u.id)
              .map((c) => ({
                projectName: projectMap.get(c.projectId)?.name || c.projectId,
                targetName: `B4 Thi công (${c.code})`,
                statusLabel: c.constructionStatus === 'da_xong' ? 'Đã xong' : 'Đang thi công'
              })),
            ...acceptances
              .filter((a) => a && a.assigneeId === u.id)
              .map((a) => ({
                projectName: projectMap.get(a.projectId)?.name || a.projectId,
                targetName: 'B5 Bàn giao Nghiệm thu',
                statusLabel: a.acceptanceStatus === 'completed' ? 'Hoàn tất' : 'Đang xử lý'
              }))
          ];

          return (
            <div key={u.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900">{u.fullName}</h3>
                    {u.department && (
                      <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-semibold">
                        {u.department}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {u.phone || '—'} • {u.email || u.username || '—'}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {onUpdateUserRole ? (
                    <select
                      aria-label={`Vai trò hệ thống ${u.fullName}`}
                      value={u.systemRole || SYSTEM_ROLES.STAFF}
                      onChange={(e) => onUpdateUserRole(u.id, e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700"
                    >
                      <option value={SYSTEM_ROLES.LEADER}>{SYSTEM_ROLE_LABELS.LEADER}</option>
                      <option value={SYSTEM_ROLES.STAFF}>{SYSTEM_ROLE_LABELS.STAFF}</option>
                    </select>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-semibold">
                      {SYSTEM_ROLE_LABELS[u.systemRole] || SYSTEM_ROLE_LABELS.STAFF}
                    </span>
                  )}
                  {onUpdateUser && (
                    <button
                      type="button"
                      onClick={() => openEditModal(u)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-medium text-slate-700 cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                      Sửa
                    </button>
                  )}
                </div>
              </div>

              <div className="border-t border-slate-100 pt-2.5 space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Đầu việc đang đảm nhiệm ({roleAssignments.length})
                </div>
                {roleAssignments.length === 0 ? (
                  <div className="text-xs text-slate-400">
                    Chưa có đầu việc — nhân sự có thể tự nhận việc mở trong từng dự án.
                  </div>
                ) : (
                  <div className="space-y-1 max-h-40 overflow-y-auto">
                    {roleAssignments.map((a, idx) => (
                      <div key={idx} className="flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-50 rounded-lg px-2.5 py-1.5">
                        <span className="text-slate-700 truncate">
                          <strong>{a.projectName}</strong> &rarr; {a.targetName}
                        </span>
                        <span className="px-2 py-0.5 rounded border border-slate-200 bg-white text-slate-700 text-[11px] font-medium">
                          {a.statusLabel}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form onSubmit={handleSubmit} className="w-full max-w-md bg-white rounded-xl p-5 space-y-3 shadow-xl border border-slate-200">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editingUser ? `Cập nhật nhân sự: ${editingUser.fullName}` : 'Thêm nhân sự mới'}
              </h3>
              <button type="button" onClick={() => setShowModal(false)} className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            {errorMsg && <div className="p-2.5 rounded bg-rose-50 text-xs text-rose-700">{errorMsg}</div>}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Họ và tên *</label>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Quyền tài khoản *</label>
                <select
                  aria-label="Quyền tài khoản"
                  value={form.systemRole}
                  onChange={(e) => setForm({ ...form, systemRole: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
                >
                  <option value={SYSTEM_ROLES.STAFF}>{SYSTEM_ROLE_LABELS.STAFF}</option>
                  <option value={SYSTEM_ROLES.LEADER}>{SYSTEM_ROLE_LABELS.LEADER}</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Chức danh / Vị trí *</label>
                <input
                  type="text"
                  list="job-title-suggestions"
                  value={form.department}
                  onChange={(e) => setForm({ ...form, department: e.target.value })}
                  placeholder="Kế toán, Quản lý dự án..."
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
                <datalist id="job-title-suggestions">
                  {JOB_TITLE_SUGGESTIONS.map((title) => (
                    <option key={title} value={title} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="flex flex-wrap gap-1">
              {JOB_TITLE_SUGGESTIONS.map((title) => (
                <button
                  key={title}
                  type="button"
                  onClick={() => setForm({ ...form, department: title })}
                  className={`px-2 py-0.5 rounded-full text-[11px] border cursor-pointer ${
                    form.department === title
                      ? 'bg-indigo-50 border-indigo-300 text-indigo-700 font-semibold'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {title}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Số điện thoại</label>
                <input
                  type="text"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email (Đăng nhập)</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {editingUser ? 'Mật khẩu mới (để trống nếu giữ nguyên)' : 'Mật khẩu khởi tạo (mặc định 123456)'}
              </label>
              <input
                type="text"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="123456"
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowModal(false)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs cursor-pointer">Hủy</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer">Lưu nhân sự</button>
            </div>
          </form>
        </div>
      )}

      {onBulkImportUsers && (
        <ExcelImportModal
          open={showImport}
          entityType={IMPORT_ENTITY_TYPES.USER}
          title="Import Danh mục Nhân sự từ Excel / CSV"
          subtitle="Nạp hàng loạt nhân sự (Họ tên, SĐT, Email, Chức danh, Ghi chú)."
          templateFilePrefix="danh-muc-nhan-su"
          previewColumns={[
            { key: 'fullName', label: 'Họ và tên' },
            { key: 'phone', label: 'SĐT' },
            { key: 'email', label: 'Email' },
            { key: 'defaultRole', label: 'Chức danh' }
          ]}
          onConfirmImport={(rows) => onBulkImportUsers(rows)}
          onClose={() => setShowImport(false)}
        />
      )}
    </div>
  );
}
