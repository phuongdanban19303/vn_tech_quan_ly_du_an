import React from 'react';
import { Bell, FileText, LogOut, UserCheck, X } from 'lucide-react';
import type { AppUser } from '../../contexts/AuthContext';
import type { AppTabId } from './BottomTabBar';

interface MoreMenuDrawerProps {
  open: boolean;
  user: AppUser | null;
  unreadCount?: number;
  onClose: () => void;
  onNavigate: (tab: AppTabId) => void;
  onLogout: () => void;
}

export default function MoreMenuDrawer({
  open,
  user,
  unreadCount = 0,
  onClose,
  onNavigate,
  onLogout
}: MoreMenuDrawerProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-end justify-center" onClick={onClose}>
      <div
        className="w-full max-w-md bg-white rounded-t-2xl p-4 space-y-3 shadow-2xl safe-bottom"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-sm">
              {(user?.fullName || 'U').slice(0, 1).toUpperCase()}
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900">{user?.fullName || 'Nhân sự'}</div>
              <div className="text-[11px] text-slate-500">
                {user?.systemRole === 'LEADER' ? 'Leader dự án' : 'Nhân viên'}
              </div>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => {
              onNavigate('notifications');
              onClose();
            }}
            className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-slate-50 hover:bg-blue-50 text-xs font-semibold text-slate-800 cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-blue-600" />
              Thông báo của tôi
            </span>
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold">
                {unreadCount} mới
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              onNavigate('daily_documents');
              onClose();
            }}
            className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl bg-slate-50 hover:bg-blue-50 text-xs font-semibold text-slate-800 cursor-pointer"
          >
            <FileText className="w-4 h-4 text-indigo-600" />
            Tài liệu & Giấy tờ hàng ngày
          </button>

          <button
            type="button"
            onClick={() => {
              onNavigate('my_tasks');
              onClose();
            }}
            className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl bg-slate-50 hover:bg-blue-50 text-xs font-semibold text-slate-800 cursor-pointer"
          >
            <UserCheck className="w-4 h-4 text-emerald-600" />
            Việc hàng ngày của tôi
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Đăng xuất tài khoản
          </button>
        </div>
      </div>
    </div>
  );
}
