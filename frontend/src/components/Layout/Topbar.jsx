import React from 'react';
import { Menu, Search, RotateCcw, LogOut, ShieldCheck, UserCheck, Database, WifiOff } from 'lucide-react';
import { SYSTEM_ROLE_LABELS } from '../../domain/auth-rbac.js';

const TAB_TITLES = {
  portfolio: 'Báo cáo tổng Các dự án (Toàn Công ty)',
  bidding: 'Quy trình Đấu thầu & Nhận Dự án (4 Bước)',
  dashboard: 'Tổng quan Dự án',
  fulfillment: 'Quy trình Cấp hàng & Thi công (5 Bước theo Lô hàng)',
  allocations: 'Bảng kê Hàng hóa Dự án (Tiến độ & Import Excel)',
  locations: 'Cây Địa điểm Triển khai',
  partners: 'Danh mục Nhà thầu, NCC & Thợ thi công',
  users: 'Danh mục Nhân sự & Vai trò động'
};

export default function Topbar({
  activeProject,
  activeTab,
  searchQuery,
  onSearchChange,
  onResetSeed,
  onOpenMobileMenu,
  currentUser = null,
  isLeader = true,
  onLogout = null,
  backendMode = 'offline'
}) {
  return (
    <header className="no-print sticky top-0 z-20 bg-white border-b border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700"
          aria-label="Mở menu"
        >
          <Menu className="w-4 h-4" />
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs text-slate-500 truncate">
            {activeTab === 'portfolio' || activeTab === 'bidding' ? (
              <span>Toàn Công ty &amp; Tiền Dự án</span>
            ) : (
              <>
                <span>{activeProject?.code || 'DA'}</span>
                <span>/</span>
                <span className="truncate">{activeProject?.name || 'Dự án'}</span>
              </>
            )}
          </div>
          <h1 className="text-base font-bold text-slate-900 truncate">
            {TAB_TITLES[activeTab] || 'Hệ thống Quản lý Dự án'}
          </h1>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span
          title={
            backendMode === 'live'
              ? 'Đang kết nối dữ liệu thực với Backend Java 21 + PostgreSQL (JWT)'
              : 'Đang chạy chế độ dữ liệu mẫu trên trình duyệt (chưa bật Backend)'
          }
          className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-semibold border ${
            backendMode === 'live'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-slate-100 text-slate-600 border-slate-200'
          }`}
        >
          {backendMode === 'live' ? (
            <>
              <Database className="w-3 h-3" />
              Backend Live
            </>
          ) : (
            <>
              <WifiOff className="w-3 h-3" />
              Offline mẫu
            </>
          )}
        </span>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Tìm nhanh bước, thiết bị..."
            className="w-44 sm:w-56 pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {isLeader && (
          <button
            type="button"
            onClick={onResetSeed}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-xs font-medium text-amber-800 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Khôi phục mẫu YB04
          </button>
        )}

        {currentUser && (
          <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
            <div className="flex items-center gap-1.5">
              {isLeader ? (
                <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
              ) : (
                <UserCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              )}
              <div className="text-left leading-tight">
                <div className="text-xs font-semibold text-slate-800 max-w-[130px] truncate">
                  {currentUser.fullName}
                </div>
                <span
                  className={`inline-block text-[10px] font-semibold ${
                    isLeader ? 'text-blue-600' : 'text-emerald-600'
                  }`}
                >
                  {isLeader ? SYSTEM_ROLE_LABELS.LEADER : SYSTEM_ROLE_LABELS.STAFF}
                </span>
              </div>
            </div>
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-xs font-medium text-slate-700 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Đăng xuất
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
