import React from 'react';
import { Bell, LogOut } from 'lucide-react';
import type { AppUser } from '../../contexts/AuthContext';

interface MobileHeaderProps {
  title: string;
  subtitle?: string;
  user: AppUser | null;
  unreadCount?: number;
  onOpenNotifications: () => void;
  onLogout: () => void;
}

export default function MobileHeader({
  title,
  subtitle,
  user,
  unreadCount = 0,
  onOpenNotifications,
  onLogout
}: MobileHeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
      <div className="max-w-md mx-auto px-4 py-2.5 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-blue-600">
            VN Tech App
          </div>
          <h1 className="text-sm font-bold text-slate-900 truncate">{title}</h1>
          {subtitle && <p className="text-[11px] text-slate-500 truncate">{subtitle}</p>}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            aria-label="Thông báo"
            onClick={onOpenNotifications}
            className="relative p-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-bold flex items-center justify-center">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>
          {user && (
            <button
              type="button"
              aria-label="Đăng xuất"
              onClick={onLogout}
              title={`Đăng xuất (${user.fullName})`}
              className="p-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-600 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
