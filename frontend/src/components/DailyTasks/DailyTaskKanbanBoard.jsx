import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Hand,
  Paperclip,
  Play,
  Plus,
  XCircle
} from 'lucide-react';
import {
  DAILY_TASK_PRIORITIES,
  DAILY_TASK_STATUSES,
  canEditDailyTask,
  getTodayIsoVn
} from '../../domain/daily-tasks.js';

const KANBAN_COLUMNS = [
  {
    id: DAILY_TASK_STATUSES.BACKLOG,
    title: 'Tồn đọng',
    dotCls: 'bg-slate-400',
    headerBg: 'bg-slate-100/90 border-slate-200'
  },
  {
    id: DAILY_TASK_STATUSES.IN_PROGRESS,
    title: 'Đang làm',
    dotCls: 'bg-amber-500',
    headerBg: 'bg-amber-50/80 border-amber-200'
  },
  {
    id: DAILY_TASK_STATUSES.COMPLETED,
    title: 'Hoàn thành',
    dotCls: 'bg-emerald-500',
    headerBg: 'bg-emerald-50/80 border-emerald-200'
  },
  {
    id: DAILY_TASK_STATUSES.CANCELLED,
    title: 'Hủy',
    dotCls: 'bg-rose-500',
    headerBg: 'bg-rose-50/80 border-rose-200'
  }
];

function getInitials(fullName) {
  const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'NV';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function DailyTaskKanbanBoard({
  tasks = [],
  userMap = new Map(),
  currentUser = null,
  onInspectOrEdit,
  onClaimTask,
  onMoveStatus,
  onQuickAdd
}) {
  const todayIso = getTodayIsoVn();
  const [draggingId, setDraggingId] = useState(null);
  const [dragOverCol, setDragOverCol] = useState(null);

  const columns = useMemo(() => {
    const grouped = new Map(KANBAN_COLUMNS.map((c) => [c.id, []]));
    for (const task of tasks) {
      if (!task) continue;
      const colId = grouped.has(task.status) ? task.status : DAILY_TASK_STATUSES.BACKLOG;
      grouped.get(colId).push(task);
    }
    return KANBAN_COLUMNS.map((c) => ({ ...c, items: grouped.get(c.id) || [] }));
  }, [tasks]);

  const handleDropOnColumn = (colId) => {
    setDragOverCol(null);
    if (!draggingId) return;
    const task = tasks.find((t) => t && t.id === draggingId);
    setDraggingId(null);
    if (!task || task.status === colId) return;
    if (!canEditDailyTask(currentUser, task)) return;
    if (onMoveStatus) onMoveStatus(task, colId);
  };

  return (
    <div
      data-testid="daily-task-kanban-board"
      className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5 items-start"
    >
      {columns.map((col) => {
        const isOver = dragOverCol === col.id;
        return (
          <div
            key={col.id}
            data-testid={`daily-kanban-col-${col.id}`}
            onDragOver={(e) => {
              e.preventDefault();
              if (dragOverCol !== col.id) setDragOverCol(col.id);
            }}
            onDragLeave={() => {
              if (dragOverCol === col.id) setDragOverCol(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              handleDropOnColumn(col.id);
            }}
            className={`rounded-xl border flex flex-col max-h-[75vh] transition ${
              isOver
                ? 'bg-blue-50/70 border-blue-400 ring-2 ring-blue-200'
                : 'bg-slate-100/80 border-slate-200/90'
            }`}
          >
            {/* Header */}
            <div className={`px-3 py-2.5 rounded-t-xl border-b flex items-center justify-between gap-2 ${col.headerBg}`}>
              <div className="flex items-center gap-2 min-w-0">
                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${col.dotCls}`} />
                <span className="text-xs font-bold text-slate-800 truncate">{col.title}</span>
                <span className="text-xs font-semibold text-slate-500 tabular-nums">{col.items.length}</span>
              </div>
              {onQuickAdd && (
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

            {/* Cards */}
            <div className="p-2.5 space-y-2.5 overflow-y-auto flex-1">
              {col.items.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-400">Không có việc</div>
              ) : (
                col.items.map((task) => {
                  const assignee = task.assigneeId ? userMap.get(task.assigneeId) : null;
                  const editable = canEditDailyTask(currentUser, task);
                  const isUrgent = task.priority === DAILY_TASK_PRIORITIES.URGENT;
                  const isOverdue =
                    task.dueDate &&
                    task.dueDate < todayIso &&
                    task.status !== DAILY_TASK_STATUSES.COMPLETED &&
                    task.status !== DAILY_TASK_STATUSES.CANCELLED;

                  return (
                    <article
                      key={task.id}
                      draggable={editable}
                      onDragStart={() => setDraggingId(task.id)}
                      onDragEnd={() => {
                        setDraggingId(null);
                        setDragOverCol(null);
                      }}
                      onClick={() => onInspectOrEdit && onInspectOrEdit(task)}
                      className={`bg-white rounded-xl border border-slate-200 hover:border-blue-300 hover:shadow-sm transition p-3 space-y-2 cursor-pointer ${
                        draggingId === task.id ? 'opacity-50' : ''
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                            isUrgent
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-sky-50 text-sky-700 border-sky-200'
                          }`}
                        >
                          {isUrgent && <AlertCircle className="w-3 h-3" />}
                          {isUrgent ? 'Khẩn cấp' : 'Trung bình'}
                        </span>
                        {Array.isArray(task.attachments) && task.attachments.length > 0 && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] text-slate-500">
                            <Paperclip className="w-3 h-3" />
                            {task.attachments.length}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (onInspectOrEdit) onInspectOrEdit(task);
                        }}
                        className="block w-full text-left text-xs font-bold text-slate-900 hover:text-blue-700 leading-snug line-clamp-2 cursor-pointer"
                      >
                        {task.title}
                      </button>

                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        {assignee ? (
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                              {getInitials(assignee.fullName)}
                            </span>
                            <span className="font-medium text-slate-700 truncate">{assignee.fullName}</span>
                          </div>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-semibold">
                            Chờ nhận việc
                          </span>
                        )}

                        {task.dueDate && (
                          <span
                            className={`inline-flex items-center gap-1 shrink-0 ${
                              isOverdue ? 'text-rose-600 font-semibold' : 'text-slate-500'
                            }`}
                          >
                            <CalendarClock className="w-3 h-3" />
                            {task.dueDate}
                          </span>
                        )}
                      </div>

                      <div
                        className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-end gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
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
                        {editable && task.status === DAILY_TASK_STATUSES.BACKLOG && onMoveStatus && (
                          <button
                            type="button"
                            onClick={() => onMoveStatus(task, DAILY_TASK_STATUSES.IN_PROGRESS)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer"
                          >
                            <Play className="w-3 h-3" />
                            Làm ngay
                          </button>
                        )}
                        {editable && task.status === DAILY_TASK_STATUSES.IN_PROGRESS && onMoveStatus && (
                          <>
                            <button
                              type="button"
                              onClick={() => onMoveStatus(task, DAILY_TASK_STATUSES.COMPLETED)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              Hoàn thành
                            </button>
                            <button
                              type="button"
                              onClick={() => onMoveStatus(task, DAILY_TASK_STATUSES.CANCELLED)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-semibold cursor-pointer"
                            >
                              <XCircle className="w-3 h-3" />
                              Hủy
                            </button>
                          </>
                        )}
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
