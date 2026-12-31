import React, { useState } from 'react';
import { Lock, LogOut, ShieldAlert } from 'lucide-react';

export default function ForceChangePasswordModal({
  user,
  requireCurrentPassword = false,
  onSubmit,
  onLogout
}) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (requireCurrentPassword && !currentPassword.trim()) {
      setErrorMsg('Vui lòng nhập mật khẩu hiện tại.');
      return;
    }
    if (!newPassword.trim()) {
      setErrorMsg('Vui lòng nhập mật khẩu mới.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Mật khẩu mới và nhập lại không khớp.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit(requireCurrentPassword ? currentPassword : '', newPassword);
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể đổi mật khẩu. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 space-y-4"
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-bold text-slate-900">
              Bắt buộc đổi mật khẩu lần đầu
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Xin chào <strong>{user?.fullName || 'bạn'}</strong>. Để tiếp tục sử dụng hệ thống, vui lòng đổi mật khẩu khởi tạo sang mật khẩu riêng của bạn (đặt ký tự tùy ý).
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700 font-medium">
            {errorMsg}
          </div>
        )}

        <div className="space-y-3">
          {requireCurrentPassword && (
            <div>
              <label htmlFor="force-current-pw" className="block text-xs font-semibold text-slate-700 mb-1">
                Mật khẩu hiện tại *
              </label>
              <input
                id="force-current-pw"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Nhập mật khẩu vừa đăng nhập"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                autoFocus
              />
            </div>
          )}

          <div>
            <label htmlFor="force-new-pw" className="block text-xs font-semibold text-slate-700 mb-1">
              Mật khẩu mới *
            </label>
            <input
              id="force-new-pw"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Nhập mật khẩu mới tùy ý"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
              autoFocus={!requireCurrentPassword}
            />
          </div>

          <div>
            <label htmlFor="force-confirm-pw" className="block text-xs font-semibold text-slate-700 mb-1">
              Nhập lại mật khẩu mới *
            </label>
            <input
              id="force-confirm-pw"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Nhập lại mật khẩu mới"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2">
          <button
            type="button"
            onClick={onLogout}
            disabled={submitting}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer disabled:opacity-50"
          >
            <LogOut className="w-3.5 h-3.5" />
            Đăng xuất
          </button>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <Lock className="w-3.5 h-3.5" />
            {submitting ? 'Đang lưu...' : 'Đổi mật khẩu & Tiếp tục'}
          </button>
        </div>
      </form>
    </div>
  );
}
