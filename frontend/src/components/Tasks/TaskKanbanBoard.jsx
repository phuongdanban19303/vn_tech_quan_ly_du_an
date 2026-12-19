import React, { useMemo } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  Hand,
  Paperclip,
  Play,
  Plus
} from 'lucide-react';
import {
  PROJECT_TASK_STATUSES,
  canEditProjectTask
} from '../../domain/project-tasks.js';

const KANBAN_COLUMNS = [
  {
    id: 'unclaimed',
    title: 'Chờ nhận việc',
    dotCls: 'bg-slate-400',
    headerBg: 'bg-slate-100/80 border-slate-200',
    defaultStatus: PROJECT_TASK_STATUSES.PENDING
  },
  {
    id: 'todo',
    title: 'Cần làm',
    dotCls: 'bg-indigo-500',
    headerBg: 'bg-indigo-50/70 border-indigo-200',
    defaultStatus: PROJECT_TASK_STATUSES.PENDING
  },
  {
    id: 'in_progress',
    title: 'Đang làm',
    dotCls: 'bg-amber-500',
    headerBg: 'bg-amber-50/70 border-amber-200',
    defaultStatus: PROJECT_TASK_STATUSES.IN_PROGRESS
  },
  {
    id: 'completed',
    title: 'Hoàn thành',
    dotCls: 'bg-emerald-500',
    headerBg: 'bg-emerald-50/70 border-emerald-200',
    defaultStatus: PROJECT_TASK_STATUSES.COMPLETED
  }
];

const AVATAR_TONES = [
  'bg-emerald-600 text-white',
  'bg-blue-600 text-white',
  'bg-violet-600 text-white',
  'bg-amber-600 text-white',
  'bg-teal-600 text-white'
];

function getInitials(fullName) {
  const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'NV';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getAvatarTone(userId) {
  const str = String(userId || '');
  let sum = 0;
  for (let i = 0; i < str.length; i += 1) sum += str.charCodeAt(i);
  return AVATAR_TONES[sum % AVATAR_TONES.length];
}

function getLocalTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function diffDays(laterIso, earlierIso) {
  const a = new Date(`${laterIso}T00:00:00`);
  const b = new Date(`${earlierIso}T00:00:00`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 0;
  return Math.max(1, Math.round((a.getTime() - b.getTime()) / (1000 * 60 * 60 * 24)));
}

function formatDeadlineInfo(task, todayIso) {
  if (!task?.dueDate) return null;
  const dueIso = String(task.dueDate).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueIso)) {
    return { label: String(task.dueDate), overdue: false };
  }
  const [, mm, dd] = dueIso.split('-');
  const shortDate = `${dd}-${mm}`;

  if (task.status === PROJECT_TASK_STATUSES.COMPLETED) {
    const doneIso = task.completedAt ? String(task.completedAt).slice(0, 10) : '';
    if (doneIso && /^\d{4}-\d{2}-\d{2}$/.test(doneIso) && doneIso > dueIso) {
      return { label: `Xong trễ ${diffDays(doneIso, dueIso)} ngày`, overdue: true };
    }
    return { label: shortDate, overdue: false };
  }

  if (todayIso > dueIso) {
    return { label: `Quá hạn ${diffDays(todayIso, dueIso)} ngày`, overdue: true };
  }
  return { label: shortDate, overdue: false };
}

function classifyColumnId(task) {
  if (!task) return 'unclaimed';
  if (task.status === PROJECT_TASK_STATUSES.COMPLETED) return 'completed';
  if (task.status === PROJECT_TASK_STATUSES.IN_PROGRESS) return 'in_progress';
  return task.assigneeId ? 'todo' : 'unclaimed';
}

export default function TaskKanbanBoard({
  tasks = [],
  userMap = new Map(),
  bidMap = new Map(),
  projectMap = new Map(),
  currentUser = null,
  isLeader = false,
  isUnifiedWorkspace = false,
  onInspectTask,
  onExecuteTask,
  onClaimTask,
  onUpdateStatus,
  onOpenBidPackage,
  onOpenProject,
  onQuickAdd
}) {
  const todayIso = getLocalTodayIso();

  const columns = useMemo(() => {
    const grouped = new Map(KANBAN_COLUMNS.map((c) => [c.id, []]));
    for (const task of tasks) {
      const colId = classifyColumnId(task);
      grouped.get(colId).push(task);
    }
    return KANBAN_COLUMNS.map((c) => ({
      ...c,
      items: grouped.get(c.id) || []
    }));
  }, [tasks]);

  return (
    <div
      data-testid="task-kanban-board"
      className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5 items-start"
    >
      {columns.map((col) => (
        <div
          key={col.id}
          data-testid={`kanban-col-${col.id}`}
          className="rounded-xl bg-slate-100/80 border border-slate-200/90 flex flex-col max-h-[75vh]"
        >
          {/* Column Header */}
          <div className={`px-3 py-2.5 rounded-t-xl border-b flex items-center justify-between gap-2 ${col.headerBg}`}>
            <div className="flex items-center gap-2 min-w-0">
              <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${col.dotCls}`} />
              <span className="text-xs font-bold text-slate-800 truncate">{col.title}</span>
              <span className="text-xs font-semibold text-slate-500 tabular-nums">{col.items.length}</span>
            </div>
            {isLeader && onQuickAdd && (
              <button
                type="button"
                aria-label={`Thêm việc vào cột ${col.title}`}
                onClick={() => onQuickAdd(col.id)}
                className="p-1 rounded-md hover:bg-white/80 text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Column Cards */}
          <div className="p-2.5 space-y-2.5 overflow-y-auto flex-1">
            {col.items.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">
                Không có việc
              </div>
            ) : (
              col.items.map((task) => {
                const assignee = task.assigneeId ? userMap.get(task.assigneeId) : null;
                const bid = task.bidPackageId ? bidMap.get(task.bidPackageId) : null;
                const proj = task.projectId ? projectMap.get(task.projectId) : null;
                const sourceCode = proj?.code || task.projectCode || bid?.code || task.bidCode || '';
                const isPre = /^DT_B[1-4]$/.test(String(task.stepCode || '')) || task.phase === 'PRE_PROJECT';
                const deadline = formatDeadlineInfo(task, todayIso);
                const editable = canEditProjectTask(currentUser, task);

                return (
                  <article
                    key={task.id}
                    onClick={() => onInspectTask && onInspectTask(task)}
                    className="bg-white rounded-xl border border-slate-200 hover:border-blue-300 hover:shadow-sm transition p-3 space-y-2.5 cursor-pointer text-left"
                  >
                    {/* Top meta */}
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1">
                        <CheckSquare className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                        {isUnifiedWorkspace && sourceCode && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-mono font-bold">
                            {sourceCode}
                          </span>
                        )}
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                            isPre
                              ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                              : 'bg-sky-50 text-sky-700 border-sky-200'
                          }`}
                        >
                          {task.stepCode}
                        </span>
                      </div>
                      {Array.isArray(task.attachments) && task.attachments.length > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] text-slate-500">
                          <Paperclip className="w-3 h-3" />
                          {task.attachments.length}
                        </span>
                      )}
                    </div>

                    {/* Title */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (onInspectTask) onInspectTask(task);
                      }}
                      className="block w-full text-left text-xs font-bold text-slate-900 hover:text-blue-700 leading-snug line-clamp-2 cursor-pointer"
                    >
                      {task.title}
                    </button>

                    {/* Assignee + Deadline */}
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      {assignee ? (
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 ${getAvatarTone(assignee.id)}`}
                          >
                            {getInitials(assignee.fullName)}
                          </span>
                          <span className="text-[11px] font-medium text-slate-700 truncate">
                            {assignee.fullName}
                          </span>
                        </div>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-semibold">
                          Chờ nhận việc
                        </span>
                      )}

                      {deadline && (
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] shrink-0 ${
                            deadline.overdue ? 'text-rose-600 font-semibold' : 'text-slate-500'
                          }`}
                        >
                          <CalendarClock className="w-3 h-3" />
                          {deadline.label}
                        </span>
                      )}
                    </div>

                    {/* Card Quick Actions */}
                    <div
                      className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {onExecuteTask && (
                        <button
                          type="button"
                          onClick={() => onExecuteTask(task)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 text-[11px] font-semibold cursor-pointer"
                        >
                          Thực hiện
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      )}
                      {isUnifiedWorkspace && task.bidPackageId && !task.projectId && onOpenBidPackage && (
                        <button
                          type="button"
                          onClick={() => onOpenBidPackage(task.bidPackageId)}
                          className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[10px] font-medium text-slate-600 cursor-pointer"
                        >
                          Mở Gói thầu
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                      )}
                      {isUnifiedWorkspace && task.projectId && onOpenProject && (
                        <button
                          type="button"
                          onClick={() => onOpenProject(task.projectId)}
                          className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[10px] font-medium text-slate-600 cursor-pointer"
                        >
                          Mở Dự án
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                      )}

                      <div className="flex items-center gap-1 ml-auto">
                        {!task.assigneeId && onClaimTask && (
                          <button
                            type="button"
                            onClick={() => onClaimTask(task)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-[11px] font-semibold cursor-pointer"
                          >
                            <Hand className="w-3 h-3" />
                            Nhận việc
                          </button>
                        )}
                        {editable && task.status === PROJECT_TASK_STATUSES.PENDING && task.assigneeId && onUpdateStatus && (
                          <button
                            type="button"
                            onClick={() => onUpdateStatus(task, PROJECT_TASK_STATUSES.IN_PROGRESS)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer"
                          >
                            <Play className="w-3 h-3" />
                            Bắt đầu
                          </button>
                        )}
                        {editable && task.status === PROJECT_TASK_STATUSES.IN_PROGRESS && onUpdateStatus && (
                          <button
                            type="button"
                            onClick={() => onUpdateStatus(task, PROJECT_TASK_STATUSES.COMPLETED)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            Xong
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
