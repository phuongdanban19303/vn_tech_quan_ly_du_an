import React, { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, Menu, Search, LogOut, ShieldCheck, UserCheck, X } from 'lucide-react';
import { SYSTEM_ROLE_LABELS } from '../../domain/auth-rbac.js';
import { formatNotificationMeta } from '../../domain/notifications.js';
import { formatVnDateTime } from '../../utils/biddingFormatters.js';
import UserAvatar from '../Common/UserAvatar.jsx';

function formatNotificationMessageDates(message) {
  if (!message) return '';
  return String(message).replace(
    /\b\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?\b/g,
    (match) => formatVnDateTime(match) || match
  );
}

const TAB_TITLES = {
  portfolio: 'Báo cáo tổng Các dự án (Toàn Công ty)',
  bidding: 'Quy trình Đấu thầu & Nhận Dự án (4 Bước)',
  daily_tasks: 'Giao và nhận việc hàng ngày (Ngoài Dự án)',
  daily_tickets: 'Tổng hợp Ticket Hàng ngày',
  my_daily_tasks: 'Việc hàng ngày của tôi',
  daily_overview: 'Tổng quan công việc hàng ngày',
  daily_documents: 'Quản lý Tài liệu Công việc Hàng ngày',
  dashboard: 'Tổng quan Dự án',
  tasks: 'Theo dõi công việc (Đấu thầu & Triển khai)',
  order_tracking: 'Theo dõi Hành trình Đơn hàng',
  documents: 'Quản lý Tài liệu & Hồ sơ Dự án',
  fulfillment: 'Quy trình Cấp hàng & Thi công (4 Bước)',
  locations: 'Cây Địa điểm Triển khai',
  products: 'Danh mục Sản phẩm gốc (Kho SP chung)',
  partners: 'Danh mục Nhà thầu, NCC & Thợ thi công',
  users: 'Nhân sự, Chức danh & Phân quyền Tài khoản'
};

export default function Topbar({
  activeProject,
  activeTab,
  searchQuery,
  onSearchChange,
  onOpenMobileMenu,
  currentUser = null,
  isLeader = true,
  onLogout = null,
  backendMode = 'offline',
  notifications = [],
  unreadCount = 0,
  onMarkNotificationRead = null,
  onMarkAllNotificationsRead = null,
  onSelectNotification = null,
  popupNotif = null,
  onDismissPopup = null
}) {
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef(null);

  useEffect(() => {
    if (!notifOpen) return undefined;
    const handleOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [notifOpen]);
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
            {activeTab === 'tasks' || activeTab === 'portfolio' || activeTab === 'bidding' ? (
              <span>Toàn Công ty &amp; Tiền Dự án</span>
            ) : ['daily_tasks', 'my_daily_tasks', 'daily_overview'].includes(activeTab) ? (
              <span>Công việc Hàng ngày</span>
            ) : ['products', 'partners', 'users'].includes(activeTab) ? (
              <span>Danh mục Nền</span>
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
        {currentUser && (
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              aria-label="Thông báo"
              onClick={() => {
                setNotifOpen((prev) => !prev);
                if (onDismissPopup) onDismissPopup();
              }}
              className="relative inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>

            {popupNotif && (() => {
              const meta = formatNotificationMeta(popupNotif.eventType);
              const toneStyles = {
                indigo: {
                  border: 'border-indigo-300',
                  iconBox: 'bg-indigo-50 border-indigo-200 text-indigo-600',
                  label: 'text-indigo-700'
                },
                rose: {
                  border: 'border-rose-300',
                  iconBox: 'bg-rose-50 border-rose-200 text-rose-600',
                  label: 'text-rose-700'
                },
                amber: {
                  border: 'border-amber-300',
                  iconBox: 'bg-amber-50 border-amber-200 text-amber-600',
                  label: 'text-amber-700'
                },
                blue: {
                  border: 'border-blue-300',
                  iconBox: 'bg-blue-50 border-blue-200 text-blue-600',
                  label: 'text-blue-700'
                }
              }[meta.tone] || {
                border: 'border-blue-300',
                iconBox: 'bg-blue-50 border-blue-200 text-blue-600',
                label: 'text-blue-700'
              };
              return (
                <div
                  role="status"
                  aria-live="polite"
                  className={`fixed bottom-5 right-5 w-80 sm:w-96 rounded-xl border-2 ${toneStyles.border} bg-white shadow-2xl p-4 z-[90] flex items-start gap-3 animate-in fade-in slide-in-from-bottom-3`}
                >
                  <div className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${toneStyles.iconBox}`}>
                    <Bell className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-[11px] font-bold uppercase tracking-wide ${toneStyles.label}`}>
                        {meta.label}
                      </span>
                      <button
                        type="button"
                        aria-label="Đóng thông báo"
                        onClick={() => onDismissPopup && onDismissPopup()}
                        className="text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="text-xs font-bold text-slate-900">{popupNotif.title}</div>
                    {popupNotif.message && (
                      <div className="text-[11px] text-slate-600 line-clamp-3">
                        {formatNotificationMessageDates(popupNotif.message)}
                      </div>
                    )}
                    <div className="pt-1 flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          if (onMarkNotificationRead && !(popupNotif.isRead ?? popupNotif.read)) {
                            onMarkNotificationRead(popupNotif.id);
                          }
                          if (onSelectNotification) {
                            onSelectNotification(popupNotif);
                          }
                          if (onDismissPopup) {
                            onDismissPopup();
                          }
                        }}
                        className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                      >
                        Xem chi tiết →
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-slate-200 bg-white shadow-xl z-50 overflow-hidden">
                <div className="px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">
                    Thông báo ({unreadCount} chưa đọc)
                  </span>
                  {unreadCount > 0 && onMarkAllNotificationsRead && (
                    <button
                      type="button"
                      onClick={() => onMarkAllNotificationsRead()}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      Đọc tất cả
                    </button>
                  )}
                </div>

                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                  {notifications.length === 0 ? (
                    <div className="px-4 py-8 text-center text-xs text-slate-500">
                      Chưa có thông báo nào.
                    </div>
                  ) : (
                    notifications.map((item) => {
                      const meta = formatNotificationMeta(item.eventType);
                      const isUnread = !(item.isRead ?? item.read);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            if (isUnread && onMarkNotificationRead) {
                              onMarkNotificationRead(item.id);
                            }
                            if (onSelectNotification) {
                              onSelectNotification(item);
                            }
                            setNotifOpen(false);
                          }}
                          className={`w-full text-left px-3.5 py-2.5 hover:bg-slate-50 transition-colors cursor-pointer flex items-start gap-2.5 ${
                            isUnread ? 'bg-blue-50/40' : 'bg-white'
                          }`}
                        >
                          <span
                            className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                              isUnread ? 'bg-blue-600' : 'bg-slate-200'
                            }`}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-slate-700 truncate">
                                {meta.label}
                              </span>
                              {item.createdAt && (
                                <span className="text-[10px] text-slate-400 shrink-0">
                                  {formatVnDateTime(item.createdAt)}
                                </span>
                              )}
                            </div>
                            <div className="text-xs font-semibold text-slate-900 truncate mt-0.5">
                              {item.title}
                            </div>
                            {item.message && (
                              <div className="text-[11px] text-slate-600 line-clamp-2 mt-0.5">
                                {formatNotificationMessageDates(item.message)}
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        )}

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

        {currentUser && (
          <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
            <div className="flex items-center gap-2">
              <UserAvatar name={currentUser.fullName} size="lg" />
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
