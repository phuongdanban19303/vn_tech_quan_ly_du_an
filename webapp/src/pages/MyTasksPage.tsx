import React, { useMemo, useState } from 'react';
import { CheckCircle2, Clock, Paperclip, Pencil } from 'lucide-react';
import type { AppUser } from '../contexts/AuthContext';
import { formatVnDateTime } from '../utils/dateFormat';
import {
  type DailyTaskItem,
  getTaskAssignees,
  isTaskOverdue,
  openAttachmentFile
} from '../utils/taskHelpers';
import { HandoverDocsBadges } from '../components/DailyTasks/HandoverDocsEditor';
import TaskFormModal from '../components/DailyTasks/TaskFormModal';

interface MyTasksPageProps {
  user: AppUser | null;
  users?: Array<AppUser & { active?: boolean }>;
  tasks: DailyTaskItem[];
  onUpdateTask: (id: string, patch: Record<string, unknown>) => Promise<unknown>;
}

const STATUS_LABELS: Record<string, string> = {
  backlog: 'Tồn đọng',
  in_progress: 'Đang làm',
  completed: 'Hoàn thành',
  cancelled: 'Hủy'
};

export default function MyTasksPage({
  user,
  users = [],
  tasks,
  onUpdateTask
}: MyTasksPageProps) {
  const [filter, setFilter] = useState<'all' | 'open' | 'overdue' | 'completed'>('all');
  const [editingTask, setEditingTask] = useState<DailyTaskItem | null>(null);

  const myTasks = useMemo(() => {
    if (!user) return [];
    return tasks.filter((t) => getTaskAssignees(t).includes(user.id));
  }, [tasks, user]);

  const visibleTasks = useMemo(() => {
    if (filter === 'open') return myTasks.filter((t) => t.status !== 'completed' && t.status !== 'cancelled');
    if (filter === 'overdue') return myTasks.filter((t) => isTaskOverdue(t));
    if (filter === 'completed') return myTasks.filter((t) => t.status === 'completed');
    return myTasks;
  }, [myTasks, filter]);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          { id: 'all', label: `Tất cả (${myTasks.length})` },
          { id: 'open', label: 'Đang mở' },
          { id: 'overdue', label: 'Trễ hạn' },
          { id: 'completed', label: 'Hoàn thành' }
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id as typeof filter)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border cursor-pointer ${
              filter === tab.id
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white text-slate-700 border-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {visibleTasks.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-400">
          Không có công việc nào trong mục này.
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleTasks.map((task) => {
            const overdue = isTaskOverdue(task);
            return (
              <div
                key={task.id}
                className={`bg-white border border-slate-200 border-l-4 ${
                  overdue ? 'border-l-rose-500' : task.status === 'completed' ? 'border-l-emerald-500' : 'border-l-blue-500'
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
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-semibold shrink-0">
                    {STATUS_LABELS[task.status] || task.status}
                  </span>
                </div>

                {task.dueDate && (
                  <div className={`text-[11px] flex items-center gap-1 ${overdue ? 'text-rose-700 font-semibold' : 'text-slate-600'}`}>
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    Hạn: <strong>{formatVnDateTime(task.dueDate)}</strong>
                    {overdue && <span className="ml-1 px-1.5 py-0.5 rounded bg-rose-50 border border-rose-200 text-[10px]">Quá hạn</span>}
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

                <div className="flex items-center justify-end gap-2 pt-1.5 border-t border-slate-100">
                  <select
                    aria-label={`Trạng thái ${task.title}`}
                    value={task.status}
                    onChange={(e) => onUpdateTask(task.id, { status: e.target.value })}
                    className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
                  >
                    <option value="backlog">Tồn đọng</option>
                    <option value="in_progress">Đang làm</option>
                    <option value="completed">Hoàn thành</option>
                    <option value="cancelled">Hủy</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setEditingTask(task)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-blue-200 bg-blue-50 text-blue-700 text-xs font-semibold cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Chỉnh sửa
                  </button>
                  {task.status !== 'completed' && (
                    <button
                      type="button"
                      onClick={() => onUpdateTask(task.id, { status: 'completed' })}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Xong
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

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
