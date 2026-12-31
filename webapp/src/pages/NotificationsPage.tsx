import React from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { formatNotificationMessageDates, formatVnDateTime } from '../utils/dateFormat';

export interface NotificationItem {
  id: string;
  title: string;
  message?: string;
  eventType?: string;
  targetType?: string;
  targetId?: string;
  createdAt?: string;
  read?: boolean;
  isRead?: boolean;
}

interface NotificationsPageProps {
  notifications: NotificationItem[];
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onSelectNotification?: (item: NotificationItem) => void;
}

export default function NotificationsPage({
  notifications,
  onMarkRead,
  onMarkAllRead,
  onSelectNotification
}: NotificationsPageProps) {
  const unreadCount = notifications.filter((n) => !(n.isRead ?? n.read)).length;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between bg-white border border-slate-200 rounded-2xl px-3.5 py-2.5">
        <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
          <Bell className="w-4 h-4 text-blue-600" />
          Thông báo ({notifications.length})
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={onMarkAllRead}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            Đọc tất cả
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-400">
          Chưa có thông báo nào.
        </div>
      ) : (
        <div className="space-y-2">
          {notifications.map((item) => {
            const unread = !(item.isRead ?? item.read);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (unread) onMarkRead(item.id);
                  onSelectNotification?.(item);
                }}
                className={`w-full text-left rounded-2xl border p-3.5 space-y-1 transition cursor-pointer ${
                  unread ? 'bg-blue-50/70 border-blue-200' : 'bg-white border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900">{item.title}</span>
                  <span className="text-[10px] text-slate-400 shrink-0">
                    {formatVnDateTime(item.createdAt)}
                  </span>
                </div>
                {item.message && (
                  <p className="text-xs text-slate-600">
                    {formatNotificationMessageDates(item.message)}
                  </p>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
