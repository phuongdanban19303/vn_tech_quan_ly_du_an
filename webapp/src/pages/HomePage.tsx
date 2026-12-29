import React, { useMemo, useState } from 'react';
import { BarChart3, CheckCircle2, ChevronDown, ChevronRight, Clock, FileText, ListTodo } from 'lucide-react';
import type { AppUser } from '../contexts/AuthContext';
import type { AppTabId } from '../components/Layout/BottomTabBar';
import { formatVnDateTime } from '../utils/dateFormat';
import { type DailyTaskItem, getTaskAssignees, isTaskOverdue } from '../utils/taskHelpers';

interface HomePageProps {
  user: AppUser | null;
  users?: Array<AppUser & { active?: boolean }>;
  tasks: DailyTaskItem[];
  unreadCount: number;
  onNavigate: (tab: AppTabId) => void;
}

const STATUS_META = [
  { id: 'backlog', label: 'Tồn đọng', barCls: 'bg-slate-400', cardCls: 'border-slate-300 bg-slate-50/70 text-slate-800' },
  { id: 'in_progress', label: 'Đang làm', barCls: 'bg-amber-400', cardCls: 'border-amber-300 bg-amber-50/70 text-amber-900' },
  { id: 'completed', label: 'Hoàn thành', barCls: 'bg-emerald-500', cardCls: 'border-emerald-300 bg-emerald-50/70 text-emerald-900' },
  { id: 'cancelled', label: 'Hủy', barCls: 'bg-rose-500', cardCls: 'border-rose-300 bg-rose-50/70 text-rose-900' }
];

export default function HomePage({
  user,
  users = [],
  tasks,
  unreadCount,
  onNavigate
}: HomePageProps) {
  const [selectedStatus, setSelectedStatus] = useState<string | null>(null);
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null);

  const counts = useMemo(() => {
    const map: Record<string, DailyTaskItem[]> = {
      backlog: [],
      in_progress: [],
      completed: [],
      cancelled: []
    };
    for (const t of tasks) {
      const st = map[t.status] ? t.status : 'backlog';
      map[st].push(t);
    }
    return map;
  }, [tasks]);

  const userProgress = useMemo(() => {
    const activeUsers = users.filter((u) => u && u.active !== false);
    return activeUsers.map((u) => {
      const assigned = tasks.filter((t) => getTaskAssignees(t).includes(u.id));
      const done = assigned.filter((t) => t.status === 'completed').length;
      const overdue = assigned.filter((t) => isTaskOverdue(t)).length;
      return {
        user: u,
        total: assigned.length,
        done,
        overdue,
        tasks: assigned
      };
    });
  }, [users, tasks]);

  const myTasks = useMemo(
    () => (user ? tasks.filter((t) => getTaskAssignees(t).includes(user.id)) : []),
    [tasks, user]
  );

  const totalTasks = tasks.length;
  const activeStatusTasks = selectedStatus ? (counts[selectedStatus] || []) : [];

  return (
    <div className="space-y-4">
      {/* Banner */}
      <div className="rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white p-4 shadow-md space-y-2">
        <div className="text-xs opacity-85">Xin chào,</div>
        <div className="text-lg font-bold">{user?.fullName || 'Nhân sự VN Tech'}</div>
        <div className="text-xs opacity-90">
          Bạn có <strong>{myTasks.length}</strong> việc được giao · <strong>{unreadCount}</strong> thông báo chưa đọc
        </div>
        <div className="grid grid-cols-3 gap-2 pt-1.5 text-[11px]">
          <button
            type="button"
            onClick={() => onNavigate('my_tasks')}
            className="px-2 py-2 rounded-xl bg-white/15 hover:bg-white/25 font-semibold text-center cursor-pointer"
          >
            Việc của tôi
          </button>
          <button
            type="button"
            onClick={() => onNavigate('daily_tasks')}
            className="px-2 py-2 rounded-xl bg-white/15 hover:bg-white/25 font-semibold text-center cursor-pointer"
          >
            Tạo việc mới
          </button>
          <button
            type="button"
            onClick={() => onNavigate('daily_documents')}
            className="px-2 py-2 rounded-xl bg-white/15 hover:bg-white/25 font-semibold text-center cursor-pointer"
          >
            Giấy tờ &amp; File
          </button>
        </div>
      </div>

      {/* Section 1: Status Summary */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <ListTodo className="w-4 h-4 text-blue-600" />
              Tổng quan trạng thái
            </h2>
            <p className="text-[11px] text-slate-500">Chạm vào từng ô để xem nhanh danh sách</p>
          </div>
          <span className="text-xs font-bold text-slate-900 tabular-nums">{totalTasks} việc</span>
        </div>

        <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
          {totalTasks > 0 &&
            STATUS_META.map((meta) => {
              const n = counts[meta.id].length;
              if (n === 0) return null;
              return (
                <div
                  key={meta.id}
                  style={{ width: `${(n / totalTasks) * 100}%` }}
                  className={`${meta.barCls} h-full`}
                />
              );
            })}
        </div>

        <div className="grid grid-cols-2 gap-2">
          {STATUS_META.map((meta) => {
            const n = counts[meta.id].length;
            const isSelected = selectedStatus === meta.id;
            return (
              <button
                key={meta.id}
                type="button"
                onClick={() => setSelectedStatus(isSelected ? null : meta.id)}
                className={`rounded-xl border p-3 text-left transition cursor-pointer ${meta.cardCls} ${
                  isSelected ? 'ring-2 ring-blue-500' : ''
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold">{meta.label}</span>
                  <span className="text-base font-bold tabular-nums">{n}</span>
                </div>
              </button>
            );
          })}
        </div>

        {selectedStatus && (
          <div className="pt-2 border-t border-slate-100 space-y-1.5">
            {activeStatusTasks.length === 0 ? (
              <div className="text-[11px] text-slate-400 text-center py-2">Không có công việc ở trạng thái này.</div>
            ) : (
              activeStatusTasks.map((t) => (
                <div key={t.id} className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs">
                  <div className="font-semibold text-slate-900">{t.title}</div>
                  {t.dueDate && (
                    <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                      <Clock className="w-3 h-3" /> Hạn: {formatVnDateTime(t.dueDate)}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </section>

      {/* Section 2: Personnel Progress */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <h2 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
          <BarChart3 className="w-4 h-4 text-indigo-600" />
          Tiến độ theo nhân sự ({userProgress.length})
        </h2>

        {userProgress.length === 0 ? (
          <div className="text-xs text-slate-400 text-center py-3">Chưa có dữ liệu nhân sự.</div>
        ) : (
          <div className="space-y-2">
            {userProgress.map(({ user: person, total, done, overdue, tasks: personTasks }) => {
              const pct = total > 0 ? Math.round((done / total) * 100) : 0;
              const expanded = expandedUserId === person.id;
              return (
                <div key={person.id} className="rounded-xl border border-slate-200 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setExpandedUserId(expanded ? null : person.id)}
                    className="w-full px-3 py-2.5 bg-slate-50/70 flex items-center justify-between gap-2 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      {expanded ? <ChevronDown className="w-3.5 h-3.5 text-slate-500" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-500" />}
                      <span className="text-xs font-bold text-slate-900 truncate">{person.fullName}</span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] shrink-0">
                      {overdue > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 font-semibold">
                          {overdue} trễ
                        </span>
                      )}
                      <span className="font-bold text-blue-700 tabular-nums">
                        {done}/{total} ({pct}%)
                      </span>
                    </div>
                  </button>
                  {expanded && (
                    <div className="p-2.5 space-y-1.5 bg-white border-t border-slate-100">
                      {personTasks.length === 0 ? (
                        <div className="text-[11px] text-slate-400">Chưa có việc được giao.</div>
                      ) : (
                        personTasks.map((pt) => (
                          <div key={pt.id} className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="text-slate-800 truncate">{pt.title}</span>
                            {pt.status === 'completed' ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            ) : (
                              <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
