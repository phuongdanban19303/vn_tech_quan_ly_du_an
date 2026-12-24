import React, { useEffect, useState } from 'react';
import { Plus, ShieldCheck, FileSpreadsheet, Pencil, X, Send, MessageSquare } from 'lucide-react';
import { IMPORT_ENTITY_TYPES } from '../domain/excel-bulk-import.js';
import ExcelImportModal from '../components/Common/ExcelImportModal.jsx';
import { SYSTEM_ROLES, SYSTEM_ROLE_LABELS } from '../domain/auth-rbac.js';
import { useToast } from '../contexts/ToastContext.jsx';
import PaginationBar from '../components/Common/PaginationBar.jsx';
import { usePagination } from '../hooks/usePagination.js';

const EMPTY_FORM = {
  fullName: '',
  phone: '',
  email: '',
  telegramUsername: '',
  telegramChatId: '',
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
  isLeader = true,
  onAddUser,
  onUpdateUser,
  onUpdateUserRole,
  onBulkImportUsers,
  onFetchTelegramStatus,
  onSendTelegramTest
}) {
  const { toast } = useToast();
  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [showImport, setShowImport] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);
  const [tgStatus, setTgStatus] = useState(null);
  const [tgLoading, setTgLoading] = useState(false);
  const [tgTestMessage, setTgTestMessage] = useState('');
  const [tgSending, setTgSending] = useState(false);
  const pagination = usePagination(users, { defaultPageSize: 10 });

  useEffect(() => {
    if (!isLeader || !onFetchTelegramStatus) return;
    let cancelled = false;
    setTgLoading(true);
    Promise.resolve(onFetchTelegramStatus())
      .then((res) => {
        if (!cancelled) setTgStatus(res || null);
      })
      .catch(() => {
        if (!cancelled) setTgStatus(null);
      })
      .finally(() => {
        if (!cancelled) setTgLoading(false);
      });
    return () => { cancelled = true; };
  }, [isLeader, onFetchTelegramStatus]);

  const handleSendTelegramTest = async () => {
    if (!onSendTelegramTest) return;
    setTgSending(true);
    try {
      await onSendTelegramTest(tgTestMessage.trim());
      toast.success('Đã gửi tin nhắn thử nghiệm tới Group Telegram!');
      setTgTestMessage('');
    } catch (err) {
      toast.error(err.message || 'Không gửi được tin nhắn Telegram.');
    } finally {
      setTgSending(false);
    }
  };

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
      telegramUsername: user.telegramUsername || '',
      telegramChatId: user.telegramChatId || '',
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
          telegramUsername: form.telegramUsername,
          systemRole: form.systemRole
        };
        const nextChatId = String(form.telegramChatId || '').trim();
        const prevChatId = String(editingUser.telegramChatId || '').trim();
        if (nextChatId !== prevChatId) {
          patch.telegramChatId = nextChatId;
        }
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
      const msg = err.message || 'Không thể lưu thông tin nhân sự.';
      setErrorMsg(msg);
      toast.error(msg);
    }
  };

  const projectMap = new Map((projects || []).map((p) => [p.id, p]));

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
          <span>
            Gán trực tiếp <strong>Quyền hệ thống</strong> (Leader / Nhân viên) ngay trên tài khoản — không cần gán lại vai trò động ở từng bước.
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
        {pagination.pageItems.map((u) => {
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
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                    <span>{u.phone || '—'} • {u.email || u.username || '—'}</span>
                    {u.telegramUsername && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200 text-[10px] font-medium">
                        @{u.telegramUsername}
                      </span>
                    )}
                    {u.telegramChatId && (
                      <span
                        title={`Chat ID: ${u.telegramChatId}`}
                        className="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-medium"
                      >
                        Đã liên kết Bot
                      </span>
                    )}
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

      <PaginationBar
        {...pagination}
        itemLabel="nhân sự"
        onPageChange={pagination.setPage}
        onPageSizeChange={pagination.setPageSize}
      />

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
              <label className="block text-xs font-semibold text-slate-700 mb-1">Họ và tên <span className="text-rose-500">*</span></label>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Quyền tài khoản <span className="text-rose-500">*</span></label>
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">@username Telegram</label>
                <input
                  type="text"
                  aria-label="Username Telegram"
                  value={form.telegramUsername}
                  onChange={(e) => setForm({ ...form, telegramUsername: e.target.value })}
                  placeholder="vd: nam_vntech"
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Telegram Chat ID (tuỳ chọn)</label>
                <input
                  type="text"
                  aria-label="Telegram Chat ID"
                  value={form.telegramChatId}
                  onChange={(e) => setForm({ ...form, telegramChatId: e.target.value })}
                  placeholder="vd: 123456789"
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
            </div>
            <p className="text-[11px] text-slate-500 -mt-1.5">
              Nhập <strong>@username</strong> (rồi bảo nhân sự nhắn <code>/start</code> cho Bot) hoặc nhập thẳng <strong>Chat ID</strong> số nếu nhân sự không dùng @username.
            </p>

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

      {isLeader && (onFetchTelegramStatus || onSendTelegramTest) && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-sky-600 shrink-0" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">Kênh Telegram Công ty &amp; Bot Thông báo (Miễn phí)</h3>
                <p className="text-xs text-slate-500">
                  Bot tự đẩy thông báo khi có việc mới, tổng hợp sáng (08:00 T2–T7) và trả lời lệnh <code>/tondong</code>, <code>/viectoi</code>, <code>/quahan</code>, <code>/homnay</code>.
                </p>
              </div>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                tgStatus?.ready
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}
            >
              {tgLoading ? 'Đang kiểm tra...' : (tgStatus?.ready ? 'Bot đang bật' : 'Chưa bật Bot')}
            </span>
          </div>

          {tgStatus && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-100">
                <div className="text-[11px] text-slate-500">Token Bot</div>
                <div className="font-semibold text-slate-800">{tgStatus.tokenConfigured ? 'Đã cấu hình' : 'Chưa có'}</div>
              </div>
              <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-100">
                <div className="text-[11px] text-slate-500">Group Chat ID</div>
                <div className="font-semibold text-slate-800 truncate">{tgStatus.groupChatId || 'Chưa cấu hình'}</div>
              </div>
              <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-100">
                <div className="text-[11px] text-slate-500">Nhân sự có @username</div>
                <div className="font-semibold text-slate-800">{tgStatus.linkedUsersCount ?? 0}/{tgStatus.totalActiveUsers ?? 0}</div>
              </div>
              <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-100">
                <div className="text-[11px] text-slate-500">Đã chat /start</div>
                <div className="font-semibold text-slate-800">{tgStatus.chatLinkedCount ?? 0} người</div>
              </div>
            </div>
          )}

          {onSendTelegramTest && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                type="text"
                aria-label="Nội dung tin nhắn thử nghiệm Telegram"
                value={tgTestMessage}
                onChange={(e) => setTgTestMessage(e.target.value)}
                placeholder="Nhập nội dung test (hoặc để trống dùng tin nhắn mặc định)..."
                className="flex-1 min-w-[220px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                disabled={tgSending}
                onClick={handleSendTelegramTest}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                {tgSending ? 'Đang gửi...' : 'Gửi tin nhắn thử tới Group'}
              </button>
            </div>
          )}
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
