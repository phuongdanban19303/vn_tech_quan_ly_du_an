import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Hand,
  NotebookPen,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2
} from 'lucide-react';
import type { AppUser } from '../contexts/AuthContext';
import { formatVnDateTime } from '../utils/dateFormat';
import {
  type DailyTaskItem,
  getTaskAssignees,
  getTodayIsoVn,
  isTaskOverdue,
  openAttachmentFile,
  toVnDateKey
} from '../utils/taskHelpers';
import { HandoverDocsBadges } from '../components/DailyTasks/HandoverDocsEditor';
import TaskFormModal from '../components/DailyTasks/TaskFormModal';

interface DailyTasksPageProps {
  user?: AppUser | null;
  users?: Array<AppUser & { active?: boolean }>;
  tasks: DailyTaskItem[];
  loading?: boolean;
  onRefreshTasks?: () => Promise<void> | void;
  onClaimTask: (id: string) => Promise<void>;
  onCreateTask: (payload: Record<string, unknown>) => Promise<unknown>;
  onUpdateTask: (id: string, patch: Record<string, unknown>) => Promise<unknown>;
  onDeleteTask?: (id: string) => Promise<unknown>;
}

const STATUS_LABELS: Record<string, string> = {
  backlog: 'Tồn đọng',
  in_progress: 'Đang làm',
  completed: 'Hoàn thành',
  cancelled: 'Hủy'
};

const STATUS_CLS: Record<string, string> = {
  backlog: 'bg-slate-100 text-slate-700 border-slate-200',
  in_progress: 'bg-amber-50 text-amber-800 border-amber-200',
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  cancelled: 'bg-rose-50 text-rose-700 border-rose-200'
};

export default function DailyTasksPage({
  user = null,
  users = [],
  tasks,
  loading = false,
  onRefreshTasks,
  onClaimTask,
  onCreateTask,
  onUpdateTask,
  onDeleteTask
}: DailyTasksPageProps) {
  const isLeader = user?.systemRole === 'LEADER' || user?.role === 'LEADER';
  const userMap = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const todayIso = getTodayIsoVn();

  const [search, setSearch] = useState('');
  const [statusTab, setStatusTab] = useState<'all' | 'urgent' | 'backlog' | 'in_progress' | 'completed' | 'overdue'>('all');
  const [scope, setScope] = useState<'all' | 'open' | 'mine'>('all');
  const [assigneeFilter, setAssigneeFilter] = useState('all');
  const [dateQuick, setDateQuick] = useState<'all' | 'today'>('all');

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingTask, setEditingTask] = useState<DailyTaskItem | null>(null);

  const counts = useMemo(() => {
    const open = tasks.filter((t) => getTaskAssignees(t).length === 0).length;
    const mine = user ? tasks.filter((t) => getTaskAssignees(t).includes(user.id)).length : 0;
    const urgent = tasks.filter((t) => t.priority === 'urgent').length;
    const overdue = tasks.filter((t) => isTaskOverdue(t)).length;
    return { all: tasks.length, open, mine, urgent, overdue };
  }, [tasks, user]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      const assignees = getTaskAssignees(t);
      if (scope === 'open' && assignees.length > 0) return false;
      if (scope === 'mine' && (!user || !assignees.includes(user.id))) return false;
      if (statusTab === 'urgent' && t.priority !== 'urgent') return false;
      if (statusTab === 'overdue' && !isTaskOverdue(t)) return false;
      if ((statusTab === 'backlog' || statusTab === 'in_progress' || statusTab === 'completed') && t.status !== statusTab) {
        return false;
      }
      if (assigneeFilter !== 'all' && !assignees.includes(assigneeFilter)) return false;
      if (dateQuick === 'today') {
        const key = toVnDateKey(t.dueDate) || toVnDateKey(t.createdDate);
        if (key !== todayIso) return false;
      }
      if (q) {
        const haystack = [t.title, t.description, t.resultNote].filter(Boolean).join(' ').toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [tasks, scope, statusTab, assigneeFilter, dateQuick, todayIso, search, user]);

  return (
    <div className="space-y-3">
      {/* Header Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-blue-50 via-indigo-50/70 to-slate-50 border border-blue-200 p-3.5 space-y-2.5 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Giao và nhận việc hàng ngày</h2>
            <p className="text-[11px] text-slate-500">Đầy đủ tạo việc, nhận việc, giấy tờ nhận lại</p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {onRefreshTasks && (
              <button
                type="button"
                aria-label="Làm mới"
                onClick={() => onRefreshTasks()}
                className="p-2 rounded-xl border border-slate-200 bg-white text-slate-700 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Thêm việc
            </button>
          </div>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm tên việc, mô tả, ghi chú..."
            className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs"
          />
        </div>

        {/* Scope pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {[
            { id: 'all', label: `Tất cả (${counts.all})` },
            { id: 'open', label: `Chờ nhận (${counts.open})` },
            { id: 'mine', label: `Việc của tôi (${counts.mine})` }
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setScope(item.id as 'all' | 'open' | 'mine')}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap border cursor-pointer ${
                scope === item.id
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white text-slate-700 border-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Status & Quick filters */}
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {[
            { id: 'all', label: 'Mọi trạng thái' },
            { id: 'urgent', label: `Khẩn cấp (${counts.urgent})` },
            { id: 'overdue', label: `Quá hạn (${counts.overdue})` },
            { id: 'backlog', label: 'Tồn đọng' },
            { id: 'in_progress', label: 'Đang làm' },
            { id: 'completed', label: 'Hoàn thành' }
          ].map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setStatusTab(st.id as typeof statusTab)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap border cursor-pointer ${
                statusTab === st.id
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white/80 text-slate-600 border-slate-200'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2 text-[11px]">
          <select
            aria-label="Lọc nhân sự"
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5"
          >
            <option value="all">Tất cả nhân sự</option>
            {users.filter((u) => u.active !== false).map((u) => (
              <option key={u.id} value={u.id}>{u.fullName}</option>
            ))}
          </select>
          <select
            aria-label="Lọc ngày"
            value={dateQuick}
            onChange={(e) => setDateQuick(e.target.value as 'all' | 'today')}
            className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5"
          >
            <option value="all">Tất cả ngày</option>
            <option value="today">Hôm nay</option>
          </select>
        </div>
      </div>

      {/* Task Cards */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-400">
          Không có công việc nào phù hợp bộ lọc.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((task) => {
            const assignees = getTaskAssignees(task);
            const isOpenPool = assignees.length === 0;
            const overdue = isTaskOverdue(task);
            const stCls = STATUS_CLS[task.status] || STATUS_CLS.backlog;
            const assigneeNames = assignees
              .map((uid) => userMap.get(uid)?.fullName || task.assigneeName || uid)
              .join(' & ');

            return (
              <div
                key={task.id}
                className={`bg-white border border-slate-200 border-l-4 ${
                  task.priority === 'urgent' ? 'border-l-rose-500' : task.status === 'completed' ? 'border-l-emerald-500' : 'border-l-blue-500'
                } rounded-2xl p-3.5 space-y-2 shadow-xs`}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingTask(task)}
                    className="font-bold text-sm text-slate-900 text-left hover:text-blue-700 cursor-pointer"
                  >
                    {task.title}
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    {task.priority === 'urgent' && (
                      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold">
                        <AlertCircle className="w-2.5 h-2.5" /> Khẩn
                      </span>
                    )}
                    <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${stCls}`}>
                      {STATUS_LABELS[task.status] || task.status}
                    </span>
                  </div>
                </div>

                {task.description && (
                  <p className="text-xs text-slate-600">{task.description}</p>
                )}

                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                  {task.createdDate && (
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3" /> Tạo: {formatVnDateTime(task.createdDate)}
                    </span>
                  )}
                  {task.dueDate && (
                    <span className={`px-2 py-0.5 rounded-md border font-semibold ${overdue ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-slate-100 text-slate-800 border-slate-200'}`}>
                      Hạn: {formatVnDateTime(task.dueDate)}
                    </span>
                  )}
                  <span>
                    Phụ trách: <strong className="text-slate-700">{assigneeNames || 'Chờ nhận việc'}</strong>
                  </span>
                </div>

                {task.resultNote && (
                  <div className="flex items-start gap-1.5 text-[11px] text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
                    <NotebookPen className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                    <span>{task.resultNote}</span>
                  </div>
                )}

                {Array.isArray(task.attachments) && task.attachments.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {task.attachments.map((att, idx) => (
                      <button
                        key={att.id || att.fileId || idx}
                        type="button"
                        onClick={() => openAttachmentFile(att)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 border border-slate-200 text-[11px] text-slate-700 cursor-pointer"
                      >
                        <Paperclip className="w-3 h-3" />
                        {att.fileName || att.originalFileName || 'Tài liệu'}
                      </button>
                    ))}
                  </div>
                )}

                <HandoverDocsBadges docs={task.handoverDocs} onClick={() => setEditingTask(task)} />

                <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1.5 border-t border-slate-100">
                  {isOpenPool && (
                    <button
                      type="button"
                      onClick={() => onClaimTask(task.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-500 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Hand className="w-3.5 h-3.5" />
                      Nhận việc
                    </button>
                  )}
                  <select
                    aria-label={`Trạng thái ${task.title}`}
                    value={task.status}
                    onChange={(e) => onUpdateTask(task.id, { status: e.target.value })}
                    className="rounded-xl border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700"
                  >
                    <option value="backlog">Tồn đọng</option>
                    <option value="in_progress">Đang làm</option>
                    <option value="completed">Hoàn thành</option>
                    <option value="cancelled">Hủy</option>
                  </select>
                  <button
                    type="button"
                    aria-label={`Chỉnh sửa ${task.title}`}
                    onClick={() => setEditingTask(task)}
                    className="p-1.5 rounded-xl border border-blue-200 bg-blue-50 text-blue-700 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  {onDeleteTask && (isLeader || (isOpenPool && task.createdBy === user?.id)) && (
                    <button
                      type="button"
                      aria-label={`Xóa ${task.title}`}
                      onClick={() => onDeleteTask(task.id)}
                      className="p-1.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <TaskFormModal
        open={showCreateModal}
        mode="create"
        users={users}
        currentUser={user}
        onClose={() => setShowCreateModal(false)}
        onSubmit={async (payload) => {
          await onCreateTask(payload);
        }}
      />

      <TaskFormModal
        open={Boolean(editingTask)}
        mode="edit"
        initialTask={editingTask}
        users={users}
        currentUser={user}
        onClose={() => setEditingTask(null)}
        onSubmit={async (payload) => {
          if (!editingTask) return;
          await onUpdateTask(editingTask.id, payload);
        }}
      />
    </div>
  );
}
