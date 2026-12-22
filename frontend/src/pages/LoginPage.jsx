import React, { useState } from 'react';
import {
  ShieldCheck,
  Lock,
  LogIn,
  Building2,
  Mail,
  KeyRound,
  Eye,
  EyeOff,
  CheckCircle2,
  Layers,
  FileLock2,
  ArrowRight,
  Database
} from 'lucide-react';
import { SYSTEM_ROLES, SYSTEM_ROLE_LABELS } from '../domain/auth-rbac.js';

export const REMEMBERED_LOGIN_ID_KEY = 'yb04_remembered_login_id_v1';

function readRememberedLoginId() {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(REMEMBERED_LOGIN_ID_KEY) || '';
  } catch {
    return '';
  }
}

function getInitials(fullName = '') {
  const parts = String(fullName).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'NV';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function LoginPage({ users = [], onLogin, onQuickLogin, backendMode = 'live' }) {
  const activeUsers = (users || []).filter((u) => u && u.active !== false);
  const [identifier, setIdentifier] = useState(() => readRememberedLoginId());
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(() => Boolean(readRememberedLoginId()));
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const normalizedId = identifier.trim();
      await onLogin(normalizedId, password, rememberMe);
      try {
        if (rememberMe && normalizedId) {
          window.localStorage.setItem(REMEMBERED_LOGIN_ID_KEY, normalizedId);
        } else {
          window.localStorage.removeItem(REMEMBERED_LOGIN_ID_KEY);
        }
      } catch {
        // Ignore storage errors
      }
    } catch (err) {
      setError(err?.message || 'Đăng nhập thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickClick = async (userId) => {
    setError('');
    setSubmitting(true);
    try {
      await onQuickLogin(userId);
    } catch (err) {
      setError(err?.message || 'Đăng nhập nhanh thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-slate-50">
      {/* Left Brand / Hero Panel */}
      <div className="relative lg:col-span-5 bg-gradient-to-br from-slate-900 via-blue-950 to-indigo-950 text-white p-8 sm:p-10 lg:p-12 flex flex-col justify-between overflow-hidden">
        {/* Ambient Glow Decorations */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-24 w-72 h-72 rounded-full bg-blue-500/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-28 -right-20 w-80 h-80 rounded-full bg-indigo-500/25 blur-3xl"
        />

        <div className="relative z-10 space-y-8">
          {/* Brand Badge */}
          <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 backdrop-blur-sm text-xs font-semibold text-blue-100">
            <span className="w-6 h-6 rounded-full bg-blue-500/30 flex items-center justify-center text-blue-200">
              <Building2 className="w-3.5 h-3.5" />
            </span>
            VN Tech — Quản lý Công việc &amp; Dự án
          </div>

          <div className="space-y-3">
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
              Điều phối Dự án{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-300 to-emerald-300">
                Minh bạch &amp; Chuẩn xác
              </span>
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed max-w-md">
              Quản trị trọn vòng đời từ Đấu thầu nhận dự án đến Nhập mua, Giao nhận, Thi công và Bàn giao Nghiệm thu trên một không gian làm việc thống nhất.
            </p>
          </div>

          {/* Feature Highlights */}
          <div className="space-y-3 pt-2">
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-white/5 border border-white/10 backdrop-blur-sm">
              <div className="w-8 h-8 rounded-lg bg-blue-500/20 border border-blue-400/20 flex items-center justify-center shrink-0">
                <Layers className="w-4 h-4 text-blue-300" />
              </div>
              <div>
                <div className="text-xs font-bold text-white">Quy trình Đấu thầu 4 Bước &amp; Cấp hàng 5 Bước</div>
                <div className="text-[11px] text-slate-300 mt-0.5">
                  Kiểm soát tiến độ theo lô hàng, kho tạm, chi phí ngoài và hạn nội bộ rõ ràng.
                </div>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-white/5 border border-white/10 backdrop-blur-sm">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-400/20 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-300" />
              </div>
              <div>
                <div className="text-xs font-bold text-white">Phân quyền 2 Vai trò Rõ ràng</div>
                <div className="text-[11px] text-slate-300 mt-0.5">
                  <strong>Leader dự án</strong> toàn quyền điều phối · <strong>Nhân viên</strong> chỉ thao tác trên dự án và đầu việc được giao.
                </div>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-white/5 border border-white/10 backdrop-blur-sm">
              <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-400/20 flex items-center justify-center shrink-0">
                <FileLock2 className="w-4 h-4 text-amber-300" />
              </div>
              <div>
                <div className="text-xs font-bold text-white">Khóa Tài liệu Sau Phê duyệt</div>
                <div className="text-[11px] text-slate-300 mt-0.5">
                  Hồ sơ đã được Leader duyệt tự động khóa chỉnh sửa để đảm bảo tính toàn vẹn pháp lý.
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 mt-8 pt-6 border-t border-white/10 flex items-center justify-between text-[11px] text-slate-400">
          <span>Project Workspace · YB04</span>
          <span className="inline-flex items-center gap-1.5">
            <Database className="w-3.5 h-3.5 text-emerald-400" />
            <span className="text-emerald-300 font-semibold">
              {backendMode === 'live' ? 'Backend Live · PostgreSQL + JWT' : 'Xác thực RBAC'}
            </span>
          </span>
        </div>
      </div>

      {/* Right Login & Quick Switch Panel */}
      <div className="lg:col-span-7 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-xl space-y-6">
          {/* Main Login Card */}
          <div className="bg-white rounded-2xl shadow-xl shadow-slate-200/70 border border-slate-200/80 p-6 sm:p-8">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Đăng nhập hệ thống</h1>
                <p className="text-xs text-slate-500 mt-1">
                  {activeUsers.length > 0
                    ? 'Nhập thông tin tài khoản hoặc chọn nhanh tài khoản mẫu bên dưới.'
                    : 'Nhập thông tin tài khoản để truy cập hệ thống.'}
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5 text-blue-600" />
              </div>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label htmlFor="login-identifier" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Email hoặc Tên đăng nhập
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-identifier"
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="vd: minh.nv@vntech.vn hoặc huong.tt"
                    className="w-full rounded-xl border border-slate-300 bg-slate-50/60 focus:bg-white pl-10 pr-3.5 py-2.5 text-sm text-slate-900 transition focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Mật khẩu
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu"
                    className="w-full rounded-xl border border-slate-300 bg-slate-50/60 focus:bg-white pl-10 pr-10 py-2.5 text-sm text-slate-900 transition focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-0.5">
                <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500/30 cursor-pointer"
                  />
                  <span>Ghi nhớ đăng nhập</span>
                </label>
              </div>

              {error && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700 font-medium">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 disabled:opacity-60 text-white text-sm font-semibold shadow-md shadow-blue-600/20 transition cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                {submitting ? 'Đang xác thực...' : 'Đăng nhập'}
              </button>
            </form>
          </div>

          {/* Quick Demo Accounts Grid (Only rendered when demo users are provided) */}
          {activeUsers.length > 0 && (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Đăng nhập nhanh tài khoản mẫu
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Chọn 1 chạm để kiểm thử trực tiếp quyền Leader dự án và từng Nhân viên
                </p>
              </div>
              <span className="text-[11px] font-medium text-slate-400">{activeUsers.length} tài khoản</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {activeUsers.map((user) => {
                const leader = String(user.systemRole || '').toUpperCase() === SYSTEM_ROLES.LEADER;
                return (
                  <button
                    key={user.id}
                    type="button"
                    disabled={submitting}
                    onClick={() => handleQuickClick(user.id)}
                    className={`group text-left p-2.5 rounded-xl border transition flex items-center justify-between gap-2.5 cursor-pointer ${
                      leader
                        ? 'bg-blue-50/60 border-blue-200 hover:border-blue-400 hover:bg-blue-50'
                        : 'bg-slate-50/70 border-slate-200 hover:border-emerald-400 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-lg flex items-center justify-center text-[11px] font-bold shrink-0 ${
                          leader
                            ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/30'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {leader ? <ShieldCheck className="w-4 h-4" /> : getInitials(user.fullName)}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">{user.fullName}</div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {user.email || user.username}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                          leader
                            ? 'bg-blue-100/80 text-blue-800 border-blue-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {leader ? SYSTEM_ROLE_LABELS.LEADER : SYSTEM_ROLE_LABELS.STAFF}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-700 group-hover:translate-x-0.5 transition" />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
          )}
        </div>
      </div>
    </div>
  );
}
