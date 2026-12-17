import React, { useState } from 'react';
import { Plus, ShieldCheck, FileSpreadsheet } from 'lucide-react';
import { getUserRoleAssignments } from '../domain/users-roles.js';
import { IMPORT_ENTITY_TYPES } from '../domain/excel-bulk-import.js';
import { ROLE_BADGE_CLASSES } from '../utils/formatters.js';
import ExcelImportModal from '../components/Common/ExcelImportModal.jsx';
import { SYSTEM_ROLES, SYSTEM_ROLE_LABELS } from '../domain/auth-rbac.js';

export default function UsersPage({
  users,
  projects,
  steps = [],
  procurements = [],
  deliveries = [],
  constructions = [],
  acceptances = [],
  onAddUser,
  onUpdateUserRole,
  onUpdateProjectMembers,
  onBulkImportUsers
}) {
  const [showModal, setShowModal] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [form, setForm] = useState({ fullName: '', phone: '', email: '', department: '' });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      await onAddUser(form);
      setShowModal(false);
      setForm({ fullName: '', phone: '', email: '', department: '' });
    } catch (err) {
      setErrorMsg(err.message || 'Không thể thêm nhân sự.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <ShieldCheck className="w-4 h-4 text-blue-600" />
          <span>
            Tài khoản nhân sự <strong>không gắn vai trò cố định</strong> — vai trò được Leader phân linh hoạt ở từng bước &amp; từng dự án.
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
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Thêm nhân sự
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {users.map((u) => {
          const projectMap = new Map(projects.map((p) => [p.id, p]));
          const legacyAssignments = getUserRoleAssignments(u.id, projects, steps);
          const fulfillmentAssignments = [
            ...procurements.filter((b) => b.assigneeId === u.id).map((b) => ({
              projectName: projectMap.get(b.projectId)?.name || b.projectId,
              targetName: `B1 Nhập mua (${b.code})`,
              roleCode: 'MUA_HANG',
              roleLabel: b.assigneeRole === 'KE_TOAN_MUA_HANG' ? 'Kế toán mua hàng' : 'Người mua hàng'
            })),
            ...deliveries.filter((d) => d.assigneeId === u.id).map((d) => ({
              projectName: projectMap.get(d.projectId)?.name || d.projectId,
              targetName: `B2 Giao nhận (${d.code})`,
              roleCode: 'VAN_CHUYEN',
              roleLabel: 'Phụ trách Giao nhận'
            })),
            ...constructions.filter((c) => c.assigneeId === u.id).map((c) => ({
              projectName: projectMap.get(c.projectId)?.name || c.projectId,
              targetName: `B4 Thi công (${c.code})`,
              roleCode: 'KY_THUAT',
              roleLabel: 'Giám sát Thi công'
            })),
            ...acceptances.filter((a) => a.assigneeId === u.id).map((a) => ({
              projectName: projectMap.get(a.projectId)?.name || a.projectId,
              targetName: 'B5 Bàn giao Nghiệm thu',
              roleCode: 'KE_TOAN',
              roleLabel: a.assigneeRole === 'KE_TOAN' ? 'Kế toán BGNThu' : 'Phụ trách DA'
            }))
          ];
          const assignments = fulfillmentAssignments.length > 0 ? fulfillmentAssignments : legacyAssignments;
          return (
            <div key={u.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{u.fullName}</h3>
                  <div className="text-xs text-slate-500">
                    {u.department || 'Nhân sự dự án'} • {u.phone || '—'} • {u.email || '—'}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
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
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-medium">
                    Đang hoạt động
                  </span>
                </div>
              </div>

              {onUpdateProjectMembers && (u.systemRole || SYSTEM_ROLES.STAFF) !== SYSTEM_ROLES.LEADER && projects.length > 0 && (
                <div className="border-t border-slate-100 pt-2.5 space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Dự án được phân quyền truy cập
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {projects.map((proj) => {
                      const assigned = Array.isArray(proj.memberIds) && proj.memberIds.includes(u.id);
                      return (
                        <button
                          key={proj.id}
                          type="button"
                          onClick={() => {
                            const currentMembers = Array.isArray(proj.memberIds) ? proj.memberIds : [];
                            const nextMembers = assigned
                              ? currentMembers.filter((id) => id !== u.id)
                              : [...currentMembers, u.id];
                            onUpdateProjectMembers(proj.id, nextMembers);
                          }}
                          className={`px-2 py-1 rounded-lg border text-[11px] font-medium cursor-pointer transition ${
                            assigned
                              ? 'bg-blue-50 border-blue-300 text-blue-800'
                              : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100'
                          }`}
                        >
                          {assigned ? '✓ ' : '+ '}[{proj.code}] {proj.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="border-t border-slate-100 pt-2.5 space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Ma trận vai trò động đang đảm nhiệm ({assignments.length})
                </div>
                {assignments.length === 0 ? (
                  <div className="text-xs text-slate-400">Chưa được phân công bước nào.</div>
                ) : (
                  <div className="space-y-1">
                    {assignments.map((a, idx) => (
                      <div key={idx} className="flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-50 rounded-lg px-2.5 py-1.5">
                        <span className="text-slate-700 truncate">
                          <strong>{a.projectName}</strong> &rarr; {a.targetName}
                        </span>
                        <span className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${ROLE_BADGE_CLASSES[a.roleCode] || ''}`}>
                          {a.roleLabel}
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
            <h3 className="text-base font-bold text-slate-900">Thêm nhân sự mới</h3>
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
                <label className="block text-xs font-semibold text-slate-700 mb-1">Số điện thoại</label>
                <input
                  type="text"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Phòng ban</label>
                <input
                  type="text"
                  value={form.department}
                  onChange={(e) => setForm({ ...form, department: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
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
          subtitle="Nạp hàng loạt nhân sự (Họ tên, SĐT, Email, Vai trò mặc định, Ghi chú)."
          templateFilePrefix="danh-muc-nhan-su"
          previewColumns={[
            { key: 'fullName', label: 'Họ và tên' },
            { key: 'phone', label: 'SĐT' },
            { key: 'email', label: 'Email' },
            { key: 'defaultRole', label: 'Vai trò mặc định' }
          ]}
          onConfirmImport={(rows) => onBulkImportUsers(rows)}
          onClose={() => setShowImport(false)}
        />
      )}
    </div>
  );
}
