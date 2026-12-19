import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  FolderKanban,
  Gavel,
  Hand,
  Paperclip,
  Pencil,
  User,
  X
} from 'lucide-react';
import {
  PROJECT_TASK_STATUSES,
  PROJECT_TASK_STEP_LABELS,
  canEditProjectTask
} from '../../domain/project-tasks.js';

const STATUS_BADGE = {
  [PROJECT_TASK_STATUSES.PENDING]: {
    label: 'Chờ làm',
    cls: 'bg-slate-100 text-slate-700 border-slate-200'
  },
  [PROJECT_TASK_STATUSES.IN_PROGRESS]: {
    label: 'Đang làm',
    cls: 'bg-blue-50 text-blue-700 border-blue-200'
  },
  [PROJECT_TASK_STATUSES.COMPLETED]: {
    label: 'Hoàn thành',
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200'
  }
};

export default function TaskDetailModal({
  task,
  currentUser,
  userMap = new Map(),
  bidMap = new Map(),
  projectMap = new Map(),
  executionTarget,
  onClose,
  onExecuteTask,
  onClaimTask,
  onOpenEdit,
  onOpenFile
}) {
  if (!task) return null;

  const st = STATUS_BADGE[task.status] || STATUS_BADGE.pending;
  const assignee = task.assigneeId ? userMap.get(task.assigneeId) : null;
  const bid = task.bidPackageId ? bidMap.get(task.bidPackageId) : null;
  const proj = task.projectId ? projectMap.get(task.projectId) : null;
  const editable = canEditProjectTask(currentUser, task);

  const executeLabel = executionTarget?.canJumpToStep
    ? (executionTarget.targetView === 'bidding'
      ? `Thực hiện công việc này (ĐT · Bước ${executionTarget.stepNumber})`
      : `Thực hiện công việc này (Triển khai · Bước ${executionTarget.stepNumber})`)
    : executionTarget?.fallbackToBidStep4
      ? 'Mở Đấu thầu Bước 4 (Chuyển giao Dự án)'
      : 'Thực hiện & Cập nhật kết quả';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
      <div
        data-testid="task-detail-modal"
        className="w-full max-w-xl bg-white rounded-xl border border-slate-200 shadow-xl p-5 space-y-4 my-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-[11px] font-bold">
                {task.stepCode}
              </span>
              <span className="text-xs font-semibold text-slate-600">
                {PROJECT_TASK_STEP_LABELS[task.stepCode] || task.stepCode}
              </span>
              <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${st.cls}`}>
                {st.label}
              </span>
            </div>
            <h3 className="text-base font-bold text-slate-900 leading-snug">{task.title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Source & Meta */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl p-3">
          {(bid || task.bidDisplayName || task.bidCode) && (
            <div className="flex items-center gap-1.5 text-indigo-800">
              <Gavel className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate font-medium">
                {task.bidDisplayName || bid?.displayName || task.bidCode || bid?.code}
              </span>
            </div>
          )}
          {(proj || task.projectName || task.projectCode) && (
            <div className="flex items-center gap-1.5 text-sky-800">
              <FolderKanban className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate font-medium">
                {task.projectName || proj?.name || task.projectCode || proj?.code}
              </span>
            </div>
          )}
          <div className="flex items-center gap-1.5 text-slate-700">
            <User className="w-3.5 h-3.5 shrink-0 text-slate-400" />
            <span>
              <strong>Phụ trách:</strong> {assignee ? assignee.fullName : 'Chưa giao (Đang mở)'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-700">
            <Clock className="w-3.5 h-3.5 shrink-0 text-slate-400" />
            <span>
              <strong>Hạn dự kiến:</strong> {task.dueDate || 'Chưa đặt hạn'}
            </span>
          </div>
        </div>

        {task.description && (
          <div className="text-xs space-y-1">
            <div className="font-semibold text-slate-700">Hướng dẫn nghiệp vụ</div>
            <p className="text-slate-600 bg-white border border-slate-200 rounded-lg p-2.5 leading-relaxed">
              {task.description}
            </p>
          </div>
        )}

        {task.resultNote && (
          <div className="text-xs space-y-1">
            <div className="font-semibold text-emerald-800">Kết quả / Ghi chú thực hiện</div>
            <p className="text-emerald-900 bg-emerald-50/70 border border-emerald-200 rounded-lg p-2.5">
              {task.resultNote}
            </p>
          </div>
        )}

        {Array.isArray(task.attachments) && task.attachments.length > 0 && (
          <div className="text-xs space-y-1.5">
            <div className="font-semibold text-slate-700">Tài liệu đính kèm ({task.attachments.length})</div>
            <div className="flex flex-wrap gap-1.5">
              {task.attachments.map((att, idx) => (
                <button
                  key={att.id || att.fileId || idx}
                  type="button"
                  onClick={() => onOpenFile && onOpenFile(att)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 border border-slate-200 text-xs text-slate-700 cursor-pointer"
                >
                  <Paperclip className="w-3.5 h-3.5" />
                  {att.fileName || att.originalFileName || 'Tài liệu'}
                </button>
              ))}
            </div>
          </div>
        )}

        {executionTarget?.blockedReason && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
            <span>{executionTarget.blockedReason}</span>
          </div>
        )}

        {/* Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            {!task.assigneeId && onClaimTask && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onClaimTask(task);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-semibold cursor-pointer"
              >
                <Hand className="w-3.5 h-3.5" />
                Nhận việc này
              </button>
            )}
            {editable && onOpenEdit && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenEdit(task);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                Cập nhật kết quả
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => onExecuteTask(task, executionTarget)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer ml-auto"
          >
            {executeLabel}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
