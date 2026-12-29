import React from 'react';
import { CheckSquare, FileText, Home, ListTodo, Menu } from 'lucide-react';

export type AppTabId = 'home' | 'my_tasks' | 'daily_tasks' | 'daily_documents' | 'notifications' | 'more';

interface BottomTabBarProps {
  activeTab: AppTabId;
  onChange: (tab: AppTabId) => void;
  unreadCount?: number;
}

const TABS: Array<{ id: AppTabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'home', label: 'Tổng quan', icon: Home },
  { id: 'my_tasks', label: 'Việc của tôi', icon: CheckSquare },
  { id: 'daily_tasks', label: 'Giao việc', icon: ListTodo },
  { id: 'daily_documents', label: 'Tài liệu', icon: FileText },
  { id: 'more', label: 'Thêm', icon: Menu }
];

export default function BottomTabBar({ activeTab, onChange, unreadCount = 0 }: BottomTabBarProps) {
  return (
    <nav
      aria-label="Điều hướng ứng dụng"
      className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur border-t border-slate-200 safe-bottom"
    >
      <div className="max-w-md mx-auto grid grid-cols-5">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChange(tab.id)}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-2 min-h-[54px] text-[11px] font-medium transition cursor-pointer ${
                isActive ? 'text-blue-600 font-semibold' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="w-5 h-5 shrink-0" />
              <span className="truncate max-w-[68px]">{tab.label}</span>
              {tab.id === 'more' && unreadCount > 0 && (
                <span className="absolute top-1.5 right-3 inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-bold">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
