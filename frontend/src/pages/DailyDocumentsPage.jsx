import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CalendarClock,
  ClipboardCheck,
  Eye,
  FileText,
  Paperclip,
  Plus,
  RefreshCw,
  Trash2,
  UserCheck,
  X
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useFileViewer } from '../contexts/FileViewerContext.jsx';
import { useToast } from '../contexts/ToastContext.jsx';
import { useConfirm } from '../contexts/ConfirmContext.jsx';
import { isLeader as checkIsLeader } from '../domain/auth-rbac.js';
import { prepareUploadedFilePayload } from '../utils/fileStorage.js';
import SmartFileUploader from '../components/Common/SmartFileUploader.jsx';
import PaginationBar from '../components/Common/PaginationBar.jsx';
import { usePagination } from '../hooks/usePagination.js';
import { formatVnDateTime } from '../utils/biddingFormatters.js';

const DAILY_STATUS_META = {
  backlog: { label: 'Tồn đọng', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  in_progress: { label: 'Đang làm', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  completed: { label: 'Hoàn thành', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  cancelled: { label: 'Đã hủy', cls: 'bg-rose-50 text-rose-700 border-rose-200' }
};

export default function DailyDocumentsPage({
  tasks = [],
  users = [],
  searchQuery = '',
  loading = false,
  onRefreshTasks,
  onUpdateTask,
  onOpenDailyTasks
}) {
  const { currentUser } = useAuth();
  const { openFileViewer } = useFileViewer();
  const { toast } = useToast();
  const confirm = useConfirm();
  const isLeader = checkIsLeader(currentUser);

  const userMap = useMemo(() => new Map((users || []).map((u) => [u.id, u])), [users]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [assigneeFilter, setAssigneeFilter] = useState('ALL');
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState('');
  const [uploadFileObj, setUploadFileObj] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const allAttachments = useMemo(() => {
    const rows = [];
    for (const task of tasks || []) {
      if (!task || !Array.isArray(task.attachments)) continue;
      for (let i = 0; i < task.attachments.length; i += 1) {
        const att = task.attachments[i];
        if (!att) continue;
        rows.push({
          key: `${task.id}::${att.id || att.fileId || i}`,
          task,
          attachment: att,
          index: i
        });
      }
    }
    return rows;
  }, [tasks]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allAttachments.filter(({ task, attachment }) => {
      if (statusFilter !== 'ALL' && task.status !== statusFilter) return false;
      if (assigneeFilter !== 'ALL') {
        if (assigneeFilter === 'UNASSIGNED' && task.assigneeId) return false;
        if (assigneeFilter !== 'UNASSIGNED' && task.assigneeId !== assigneeFilter) return false;
      }
      if (q) {
        const owner = task.assigneeId ? userMap.get(task.assigneeId) : null;
        const text = [
          attachment.fileName || attachment.name,
          task.title,
          owner?.fullName,
          attachment.uploadedByName
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [allAttachments, statusFilter, assigneeFilter, searchQuery, userMap]);

  const pagination = usePagination(filteredRows, {
    defaultPageSize: 10,
    resetKey: `${statusFilter}|${assigneeFilter}|${searchQuery}`
  });

  const stats = useMemo(() => {
    const taskIdsWithFiles = new Set();
    let inProgressFiles = 0;
    let completedFiles = 0;
    for (const { task } of allAttachments) {
      taskIdsWithFiles.add(task.id);
      if (task.status === 'in_progress') inProgressFiles += 1;
      if (task.status === 'completed') completedFiles += 1;
    }
    return {
      totalFiles: allAttachments.length,
      tasksWithFiles: taskIdsWithFiles.size,
      inProgressFiles,
      completedFiles
    };
  }, [allAttachments]);

  const handleUploadSingleToTask = async (file, { relativePath } = {}) => {
    if (!selectedTaskId || !onUpdateTask) return null;
    const task = (tasks || []).find((t) => t && t.id === selectedTaskId);
    if (!task) return null;
    const payload = await prepareUploadedFilePayload(file, {
      uploadedBy: currentUser?.id || '',
      uploadedByName: currentUser?.fullName || '',
      relativePath: relativePath || ''
    });
    const nextAttachments = [
      ...(Array.isArray(task.attachments) ? task.attachments : []),
      { ...payload, id: payload.fileId || `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` }
    ];
    await onUpdateTask(task.id, { attachments: nextAttachments });
    return payload;
  };

  const handleDeleteAttachment = async (task, attIndex) => {
    if (!onUpdateTask) return;
    const nextAttachments = (task.attachments || []).filter((_, i) => i !== attIndex);
    try {
      await onUpdateTask(task.id, { attachments: nextAttachments });
      toast.success('Đã xóa tệp đính kèm.');
    } catch (err) {
      toast.error(err?.message || 'Không thể xóa tệp.');
    }
  };

  return (
    <div className="space-y-4">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Tổng tài liệu hàng ngày</div>
          <div className="text-xl font-bold text-slate-900 mt-0.5 tabular-nums">{stats.totalFiles} file</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Đính kèm trong các việc ngoài dự án</div>
        </div>
        <div className="bg-white border border-indigo-200 bg-indigo-50/40 rounded-xl p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-indigo-700">Số việc có tài liệu</div>
          <div className="text-xl font-bold text-indigo-800 mt-0.5 tabular-nums">{stats.tasksWithFiles} việc</div>
          <div className="text-[11px] text-indigo-700 mt-0.5">Trên tổng {(tasks || []).length} việc hàng ngày</div>
        </div>
        <div className="bg-white border border-blue-200 bg-blue-50/40 rounded-xl p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-blue-700">Thuộc việc đang làm</div>
          <div className="text-xl font-bold text-blue-800 mt-0.5 tabular-nums">{stats.inProgressFiles} file</div>
          <div className="text-[11px] text-blue-700 mt-0.5">Đang xử lý</div>
        </div>
        <div className="bg-white border border-emerald-200 bg-emerald-50/40 rounded-xl p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">Thuộc việc hoàn thành</div>
          <div className="text-xl font-bold text-emerald-800 mt-0.5 tabular-nums">{stats.completedFiles} file</div>
          <div className="text-[11px] text-emerald-700 mt-0.5">Đã lưu trữ xong</div>
        </div>
      </div>

      {/* Header & Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <FileText className="w-4 h-4 text-blue-600" />
              Quản lý Tài liệu Công việc Hàng ngày
            </h2>
            <p className="text-xs text-slate-500">
              Tổng hợp toàn bộ tệp tin đính kèm trong mục Giao &amp; nhận việc hàng ngày để tra cứu, xem nhanh và tải thêm.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {onRefreshTasks && (
              <button
                type="button"
                onClick={onRefreshTasks}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                Làm mới
              </button>
            )}
            {onUpdateTask && (tasks || []).length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedTaskId(tasks[0]?.id || '');
                  setShowUploadModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tải file vào việc
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            aria-label="Lọc theo Trạng thái việc"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="ALL">Tất cả trạng thái việc</option>
            <option value="backlog">Tồn đọng</option>
            <option value="in_progress">Đang làm</option>
            <option value="completed">Hoàn thành</option>
            <option value="cancelled">Đã hủy</option>
          </select>

          <select
            aria-label="Lọc theo Người phụ trách"
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="ALL">Tất cả nhân sự</option>
            <option value="UNASSIGNED">Chưa có người nhận</option>
            {(users || []).filter((u) => u && u.active !== false).map((u) => (
              <option key={u.id} value={u.id}>{u.fullName}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Files Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredRows.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">
            Chưa có tài liệu nào trong Công việc hàng ngày khớp bộ lọc.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">Tài liệu / Công việc</th>
                  <th className="py-2.5 px-3 font-semibold">Người phụ trách</th>
                  <th className="py-2.5 px-3 font-semibold">Trạng thái việc</th>
                  <th className="py-2.5 px-3 font-semibold">Ngày tải / Hạn</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagination.pageItems.map(({ key, task, attachment, index }) => {
                  const owner = task.assigneeId ? userMap.get(task.assigneeId) : null;
                  const st = DAILY_STATUS_META[task.status] || DAILY_STATUS_META.backlog;
                  const fileName = attachment.fileName || attachment.name || 'Tệp đính kèm';
                  const canDelete = Boolean(onUpdateTask && (isLeader || (currentUser && task.assigneeId === currentUser.id)));

                  return (
                    <tr key={key} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 font-bold text-slate-900">
                            <Paperclip className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                            <span>{fileName}</span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
                            <ClipboardCheck className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                            <span className="font-medium">{task.title}</span>
                          </div>
                        </div>
                      </td>

                      <td className="py-2.5 px-3">
                        <div className="inline-flex items-center gap-1 text-slate-700">
                          <UserCheck className="w-3.5 h-3.5 text-slate-400" />
                          <span>{owner?.fullName || 'Chưa nhận việc'}</span>
                        </div>
                      </td>

                      <td className="py-2.5 px-3">
                        <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${st.cls}`}>
                          {st.label}
                        </span>
                      </td>

                      <td className="py-2.5 px-3 text-[11px] text-slate-600 tabular-nums space-y-0.5">
                        <div>Tải: {formatVnDateTime(attachment.uploadedAt || task.createdDate)}</div>
                        {task.dueDate && (
                          <div className="inline-flex items-center gap-1 text-slate-500">
                            <CalendarClock className="w-3 h-3" />
                            Hạn: {formatVnDateTime(task.dueDate)}
                          </div>
                        )}
                      </td>

                      <td className="py-2.5 px-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openFileViewer(attachment)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            Xem file
                          </button>

                          {onOpenDailyTasks && (
                            <button
                              type="button"
                              onClick={() => onOpenDailyTasks(task)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-semibold cursor-pointer"
                            >
                              Đi đến việc
                              <ArrowUpRight className="w-3 h-3" />
                            </button>
                          )}

                          {canDelete && (
                            <button
                              type="button"
                              aria-label={`Xóa tệp ${fileName}`}
                              onClick={async () => {
                                const ok = await confirm({
                                  title: 'Xác nhận xóa tệp',
                                  message: `Bạn có chắc chắn muốn xóa tệp "${fileName}"? Thao tác này không thể hoàn tác.`
                                });
                                if (ok) handleDeleteAttachment(task, index);
                              }}
                              className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <PaginationBar
        {...pagination}
        itemLabel="tài liệu"
        onPageChange={pagination.setPage}
        onPageSizeChange={pagination.setPageSize}
      />

      {/* Upload Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div
            className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-slate-200 p-5 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Tải tài liệu vào Công việc hàng ngày</h3>
              <button type="button" onClick={() => setShowUploadModal(false)} className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Chọn công việc hàng ngày <span className="text-rose-500">*</span></label>
              <select
                required
                value={selectedTaskId}
                onChange={(e) => setSelectedTaskId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2"
              >
                {(tasks || []).map((t) => (
                  <option key={t.id} value={t.id}>{t.title}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Chọn nhiều tệp hoặc nguyên thư mục <span className="text-rose-500">*</span></label>
              <SmartFileUploader
                buttonLabel="Chọn nhiều file"
                disabled={!selectedTaskId}
                existingFiles={(tasks || []).find((t) => t && t.id === selectedTaskId)?.attachments || []}
                onUploadFile={handleUploadSingleToTask}
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setShowUploadModal(false)} className="px-4 py-1.5 rounded-lg bg-slate-800 text-white font-semibold cursor-pointer">
                Hoàn tất
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
