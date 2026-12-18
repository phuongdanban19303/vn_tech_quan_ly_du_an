import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FilePlus2,
  Hand,
  ListTodo,
  Paperclip,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useFileViewer } from '../contexts/FileViewerContext.jsx';
import { isLeader as checkIsLeader } from '../domain/auth-rbac.js';
import {
  PROJECT_TASK_STATUSES,
  PROJECT_TASK_STEPS,
  PROJECT_TASK_STEP_LABELS,
  canEditProjectTask
} from '../domain/project-tasks.js';
import { prepareUploadedFilePayload } from '../utils/fileStorage.js';

const STEP_ORDER = [
  PROJECT_TASK_STEPS.B1,
  PROJECT_TASK_STEPS.B2,
  PROJECT_TASK_STEPS.B3,
  PROJECT_TASK_STEPS.B4,
  PROJECT_TASK_STEPS.B5,
  PROJECT_TASK_STEPS.CHUNG
];

const STATUS_META = {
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

export default function ProjectTasksPage({
  project,
  tasks = [],
  users = [],
  searchQuery = '',
  onCreateTask,
  onApplyTemplate,
  onUpdateTask,
  onClaimTask,
  onDeleteTask,
  onJumpToFulfillmentStep
}) {
  const { currentUser } = useAuth();
  const { openFile } = useFileViewer();
  const isLeader = checkIsLeader(currentUser);
  const activeUsers = useMemo(() => users.filter((u) => u && u.active !== false), [users]);
  const userMap = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);

  const [scopeFilter, setScopeFilter] = useState('all'); // all | open | mine
  const [stepFilter, setStepFilter] = useState('ALL');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const [createForm, setCreateForm] = useState({
    stepCode: PROJECT_TASK_STEPS.B1,
    title: '',
    description: '',
    assigneeId: '',
    dueDate: ''
  });

  const [editForm, setEditForm] = useState({
    stepCode: PROJECT_TASK_STEPS.B1,
    title: '',
    description: '',
    assigneeId: '',
    dueDate: '',
    status: PROJECT_TASK_STATUSES.IN_PROGRESS,
    resultNote: '',
    attachments: []
  });

  const counts = useMemo(() => {
    let open = 0;
    let inProgress = 0;
    let completed = 0;
    let mine = 0;
    for (const t of tasks) {
      if (!t.assigneeId) open += 1;
      if (t.assigneeId && currentUser && t.assigneeId === currentUser.id) mine += 1;
      if (t.status === PROJECT_TASK_STATUSES.COMPLETED) completed += 1;
      else if (t.status === PROJECT_TASK_STATUSES.IN_PROGRESS) inProgress += 1;
    }
    return { total: tasks.length, open, inProgress, completed, mine };
  }, [tasks, currentUser]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((t) => {
      if (!t) return false;
      if (scopeFilter === 'open' && t.assigneeId) return false;
      if (scopeFilter === 'mine' && (!currentUser || t.assigneeId !== currentUser.id)) return false;
      if (stepFilter !== 'ALL' && t.stepCode !== stepFilter) return false;
      if (q) {
        const ownerName = t.assigneeId ? (userMap.get(t.assigneeId)?.fullName || '') : '';
        const text = `${t.title || ''} ${t.description || ''} ${t.resultNote || ''} ${ownerName}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [tasks, scopeFilter, stepFilter, searchQuery, currentUser, userMap]);

  const groupedByStep = useMemo(() => {
    const map = new Map(STEP_ORDER.map((s) => [s, []]));
    for (const task of filteredTasks) {
      const key = map.has(task.stepCode) ? task.stepCode : PROJECT_TASK_STEPS.CHUNG;
      map.get(key).push(task);
    }
    return STEP_ORDER
      .map((stepCode) => ({
        stepCode,
        label: PROJECT_TASK_STEP_LABELS[stepCode] || stepCode,
        items: map.get(stepCode).sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
      }))
      .filter((g) => g.items.length > 0);
  }, [filteredTasks]);

  const runSafe = async (fn) => {
    setErrorMsg('');
    try {
      await fn();
    } catch (err) {
      setErrorMsg(err?.message || 'Thao tác đầu việc thất bại.');
    }
  };

  const handleOpenEdit = (task) => {
    setEditingTask(task);
    setEditForm({
      stepCode: task.stepCode || PROJECT_TASK_STEPS.CHUNG,
      title: task.title || '',
      description: task.description || '',
      assigneeId: task.assigneeId || '',
      dueDate: task.dueDate || '',
      status: task.status || PROJECT_TASK_STATUSES.PENDING,
      resultNote: task.resultNote || '',
      attachments: Array.isArray(task.attachments) ? [...task.attachments] : []
    });
    setErrorMsg('');
  };

  const handleUploadAttachment = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const attachment = await prepareUploadedFilePayload(file, {
        uploadedBy: currentUser?.id || '',
        uploadedByName: currentUser?.fullName || ''
      });
      setEditForm((prev) => ({
        ...prev,
        attachments: [...(prev.attachments || []), { ...attachment, id: attachment.fileId || `att-${Date.now()}` }]
      }));
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể tải tệp đính kèm.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveCreate = async (e) => {
    e.preventDefault();
    await runSafe(async () => {
      await onCreateTask({
        stepCode: createForm.stepCode,
        title: createForm.title,
        description: createForm.description,
        assigneeId: createForm.assigneeId || null,
        dueDate: createForm.dueDate || null
      });
      setShowCreateModal(false);
      setCreateForm({
        stepCode: PROJECT_TASK_STEPS.B1,
        title: '',
        description: '',
        assigneeId: '',
        dueDate: ''
      });
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingTask) return;
    await runSafe(async () => {
      const patch = isLeader
        ? {
            stepCode: editForm.stepCode,
            title: editForm.title,
            description: editForm.description,
            assigneeId: editForm.assigneeId || null,
            dueDate: editForm.dueDate || null,
            status: editForm.status,
            resultNote: editForm.resultNote,
            attachments: editForm.attachments
          }
        : {
            status: editForm.status,
            resultNote: editForm.resultNote,
            attachments: editForm.attachments
          };
      await onUpdateTask(editingTask.id, patch);
      setEditingTask(null);
    });
  };

  const renderUserLabel = (u) => `${u.fullName}${u.department ? ` (${u.department})` : ''}`;

  return (
    <div className="space-y-4">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Tổng đầu việc Dự án</div>
          <div className="text-lg font-bold text-slate-900 mt-0.5 tabular-nums">{counts.total} việc</div>
        </div>
        <div className="bg-white border border-amber-200 bg-amber-50/40 rounded-xl p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-700">Đang chờ nhận việc</div>
          <div className="text-lg font-bold text-amber-800 mt-0.5 tabular-nums">{counts.open} việc</div>
        </div>
        <div className="bg-white border border-blue-200 bg-blue-50/40 rounded-xl p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-blue-700">Đang thực hiện</div>
          <div className="text-lg font-bold text-blue-800 mt-0.5 tabular-nums">{counts.inProgress} việc</div>
        </div>
        <div className="bg-white border border-emerald-200 bg-emerald-50/40 rounded-xl p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">Đã hoàn thành</div>
          <div className="text-lg font-bold text-emerald-800 mt-0.5 tabular-nums">
            {counts.completed}/{counts.total} việc
          </div>
        </div>
      </div>

      {/* Header & Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ListTodo className="w-4 h-4 text-blue-600" />
              Kế hoạch Đầu việc tập trung ({project?.code || 'DA'}) — Khung 5 Bước &amp; Tự nhận việc
            </h2>
            <p className="text-xs text-slate-500">
              Leader thêm/sửa/xóa đầu việc của mọi bước ngay tại đây hoặc dùng khung mẫu. Nhân sự vào tự bấm <strong>Nhận việc</strong> trên các việc đang trống và điền kết quả.
            </p>
          </div>

          {isLeader && (
            <div className="flex flex-wrap items-center gap-2">
              {onApplyTemplate && (
                <button
                  type="button"
                  onClick={() => runSafe(() => onApplyTemplate(tasks.length === 0 ? 'skip_if_exists' : 'append'))}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-semibold cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {tasks.length === 0 ? 'Nạp khung mẫu 5 Bước' : 'Bổ sung từ khung mẫu'}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setShowCreateModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Thêm đầu việc
              </button>
            </div>
          )}
        </div>

        {/* Filter Chips */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setScopeFilter('all')}
              className={`px-2.5 py-1 rounded-full font-semibold cursor-pointer ${
                scopeFilter === 'all' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Tất cả ({counts.total})
            </button>
            <button
              type="button"
              onClick={() => setScopeFilter('open')}
              className={`px-2.5 py-1 rounded-full font-semibold cursor-pointer ${
                scopeFilter === 'open' ? 'bg-amber-600 text-white' : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
              }`}
            >
              Chờ nhận việc ({counts.open})
            </button>
            <button
              type="button"
              onClick={() => setScopeFilter('mine')}
              className={`px-2.5 py-1 rounded-full font-semibold cursor-pointer ${
                scopeFilter === 'mine' ? 'bg-blue-600 text-white' : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
              }`}
            >
              Việc của tôi ({counts.mine})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            <select
              aria-label="Lọc theo bước"
              value={stepFilter}
              onChange={(e) => setStepFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
            >
              <option value="ALL">Tất cả các bước</option>
              {STEP_ORDER.map((s) => (
                <option key={s} value={s}>{PROJECT_TASK_STEP_LABELS[s]}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800">
          {errorMsg}
        </div>
      )}

      {/* Grouped Task List */}
      {groupedByStep.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-xl p-8 text-center text-xs text-slate-500">
          Không có đầu việc nào khớp bộ lọc hiện tại.
          {isLeader && tasks.length === 0 && ' Hãy bấm "Nạp khung mẫu 5 Bước" hoặc "Thêm đầu việc".'}
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByStep.map((group) => {
            const stepNumMatch = /^B([1-5])$/.exec(group.stepCode);
            const stepNum = stepNumMatch ? Number(stepNumMatch[1]) : null;

            return (
              <div key={group.stepCode} className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-[11px] font-bold">
                      {group.stepCode}
                    </span>
                    <span className="text-xs font-bold text-slate-900">{group.label}</span>
                    <span className="text-[11px] text-slate-500">({group.items.length} đầu việc)</span>
                  </div>
                  {stepNum && onJumpToFulfillmentStep && (
                    <button
                      type="button"
                      onClick={() => onJumpToFulfillmentStep(stepNum)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-blue-200 bg-white hover:bg-blue-50 text-blue-700 text-[11px] font-semibold cursor-pointer"
                    >
                      Mở Bước {group.stepCode}
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <div className="divide-y divide-slate-100">
                  {group.items.map((task) => {
                    const st = STATUS_META[task.status] || STATUS_META.pending;
                    const assignee = task.assigneeId ? userMap.get(task.assigneeId) : null;
                    const editable = canEditProjectTask(currentUser, task);
                    const isUnclaimed = !task.assigneeId;

                    return (
                      <div key={task.id} className="p-3.5 flex flex-wrap items-start justify-between gap-3 hover:bg-slate-50/70">
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-slate-900">{task.title}</span>
                            <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${st.cls}`}>
                              {st.label}
                            </span>
                            {isUnclaimed ? (
                              <span className="px-2 py-0.5 rounded-full border border-amber-200 bg-amber-50 text-amber-800 text-[11px] font-semibold">
                                Chờ nhận việc
                              </span>
                            ) : !isLeader && (
                              <span
                                className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${
                                  editable
                                    ? 'bg-blue-50 text-blue-700 border-blue-200'
                                    : 'bg-slate-100 text-slate-600 border-slate-200'
                                }`}
                              >
                                {editable ? 'Việc của bạn' : 'Chỉ xem'}
                              </span>
                            )}
                            {task.dueDate && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                                <Clock className="w-3 h-3" /> Hạn: {task.dueDate}
                              </span>
                            )}
                          </div>

                          {task.description && (
                            <p className="text-xs text-slate-600">{task.description}</p>
                          )}

                          {task.resultNote && (
                            <div className="text-xs text-emerald-800 bg-emerald-50/60 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                              <strong>Kết quả / Ghi chú:</strong> {task.resultNote}
                            </div>
                          )}

                          {Array.isArray(task.attachments) && task.attachments.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                              {task.attachments.map((att, idx) => (
                                <button
                                  key={att.id || att.fileId || idx}
                                  type="button"
                                  onClick={() => openFile(att)}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 hover:bg-blue-50 border border-slate-200 text-[11px] text-slate-700 cursor-pointer"
                                >
                                  <Paperclip className="w-3 h-3" />
                                  {att.fileName || att.originalFileName || 'Tài liệu'}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Right Controls */}
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {/* Assignee */}
                          {isLeader ? (
                            <select
                              aria-label={`Phân công ${task.title}`}
                              value={task.assigneeId || ''}
                              onChange={(e) => runSafe(() => onUpdateTask(task.id, { assigneeId: e.target.value || null }))}
                              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800"
                            >
                              <option value="">-- Chờ nhận việc --</option>
                              {activeUsers.map((u) => (
                                <option key={u.id} value={u.id}>{renderUserLabel(u)}</option>
                              ))}
                            </select>
                          ) : assignee ? (
                            <span className="text-xs text-slate-700 font-medium px-2 py-1 rounded bg-slate-100">
                              {renderUserLabel(assignee)}
                            </span>
                          ) : null}

                          {/* Self-Claim Button */}
                          {isUnclaimed && onClaimTask && (
                            <button
                              type="button"
                              onClick={() => runSafe(() => onClaimTask(task.id))}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold cursor-pointer"
                            >
                              <Hand className="w-3.5 h-3.5" />
                              Nhận việc
                            </button>
                          )}

                          {/* Quick Complete / Update Info */}
                          {editable && (
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(task)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              Điền thông tin
                            </button>
                          )}

                          {editable && task.status !== PROJECT_TASK_STATUSES.COMPLETED && (
                            <button
                              type="button"
                              onClick={() => runSafe(() => onUpdateTask(task.id, { status: PROJECT_TASK_STATUSES.COMPLETED }))}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Xong
                            </button>
                          )}

                          {isLeader && onDeleteTask && (
                            <button
                              type="button"
                              aria-label={`Xóa đầu việc ${task.title}`}
                              onClick={() => runSafe(() => onDeleteTask(task.id))}
                              className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: Create Task (Leader) */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form onSubmit={handleSaveCreate} className="w-full max-w-lg bg-white rounded-xl p-5 space-y-3 shadow-xl border border-slate-200">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Thêm đầu việc mới cho Dự án</h3>
              <button type="button" onClick={() => setShowCreateModal(false)} className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Thuộc Bước *</label>
                <select
                  value={createForm.stepCode}
                  onChange={(e) => setCreateForm({ ...createForm, stepCode: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 bg-white"
                >
                  {STEP_ORDER.map((s) => (
                    <option key={s} value={s}>{PROJECT_TASK_STEP_LABELS[s]}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Giao nhân sự (hoặc bỏ trống)</label>
                <select
                  value={createForm.assigneeId}
                  onChange={(e) => setCreateForm({ ...createForm, assigneeId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 bg-white"
                >
                  <option value="">-- Để trống (Chờ nhận việc) --</option>
                  {activeUsers.map((u) => (
                    <option key={u.id} value={u.id}>{renderUserLabel(u)}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="text-xs">
              <label className="block font-semibold text-slate-700 mb-1">Tên đầu việc *</label>
              <input
                type="text"
                required
                value={createForm.title}
                onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })}
                placeholder="VD: Xin xác nhận lịch giao hàng của BGH Trường A..."
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
              />
            </div>
            <div className="text-xs">
              <label className="block font-semibold text-slate-700 mb-1">Hướng dẫn / Ghi chú</label>
              <textarea
                rows={2}
                value={createForm.description}
                onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
              />
            </div>
            <div className="text-xs">
              <label className="block font-semibold text-slate-700 mb-1">Hạn dự kiến</label>
              <input
                type="date"
                value={createForm.dueDate}
                onChange={(e) => setCreateForm({ ...createForm, dueDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCreateModal(false)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs cursor-pointer">Hủy</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer">Lưu đầu việc</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Update Task / Fill Information */}
      {editingTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form onSubmit={handleSaveEdit} className="w-full max-w-lg bg-white rounded-xl p-5 space-y-3 shadow-xl border border-slate-200">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Điền thông tin &amp; Cập nhật Đầu việc</h3>
              <button type="button" onClick={() => setEditingTask(null)} className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {isLeader && (
              <>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Bước</label>
                    <select
                      value={editForm.stepCode}
                      onChange={(e) => setEditForm({ ...editForm, stepCode: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 bg-white"
                    >
                      {STEP_ORDER.map((s) => (
                        <option key={s} value={s}>{PROJECT_TASK_STEP_LABELS[s]}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Người phụ trách</label>
                    <select
                      value={editForm.assigneeId}
                      onChange={(e) => setEditForm({ ...editForm, assigneeId: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 bg-white"
                    >
                      <option value="">-- Chờ nhận việc --</option>
                      {activeUsers.map((u) => (
                        <option key={u.id} value={u.id}>{renderUserLabel(u)}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="text-xs">
                  <label className="block font-semibold text-slate-700 mb-1">Tên đầu việc *</label>
                  <input
                    type="text"
                    required
                    value={editForm.title}
                    onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Hướng dẫn</label>
                    <input
                      type="text"
                      value={editForm.description}
                      onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Hạn dự kiến</label>
                    <input
                      type="date"
                      value={editForm.dueDate}
                      onChange={(e) => setEditForm({ ...editForm, dueDate: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
                    />
                  </div>
                </div>
              </>
            )}

            {!isLeader && (
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                <div className="font-bold text-slate-900">{editingTask.title}</div>
                {editingTask.description && <div className="text-slate-600 mt-0.5">{editingTask.description}</div>}
              </div>
            )}

            <div className="text-xs">
              <label className="block font-semibold text-slate-700 mb-1">Trạng thái thực hiện</label>
              <select
                value={editForm.status}
                onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 bg-white"
              >
                <option value={PROJECT_TASK_STATUSES.PENDING}>Chờ làm</option>
                <option value={PROJECT_TASK_STATUSES.IN_PROGRESS}>Đang thực hiện</option>
                <option value={PROJECT_TASK_STATUSES.COMPLETED}>Hoàn thành</option>
              </select>
            </div>

            <div className="text-xs">
              <label className="block font-semibold text-slate-700 mb-1">Thông tin / Kết quả thực hiện</label>
              <textarea
                rows={3}
                value={editForm.resultNote}
                onChange={(e) => setEditForm({ ...editForm, resultNote: e.target.value })}
                placeholder="Điền số liệu, đầu mối đã làm việc, tình trạng vướng mắc hoặc kết quả bàn giao..."
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
              />
            </div>

            <div className="text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-700">File minh chứng đính kèm ({editForm.attachments.length})</span>
                <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 cursor-pointer font-medium text-slate-700">
                  <FilePlus2 className="w-3.5 h-3.5" />
                  Tải file lên
                  <input type="file" className="hidden" onChange={handleUploadAttachment} />
                </label>
              </div>
              {editForm.attachments.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {editForm.attachments.map((att, idx) => (
                    <span
                      key={att.id || att.fileId || idx}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-[11px]"
                    >
                      <span>{att.fileName || att.originalFileName}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setEditForm((prev) => ({
                            ...prev,
                            attachments: prev.attachments.filter((_, i) => i !== idx)
                          }))
                        }
                        className="text-rose-600 hover:text-rose-800 cursor-pointer"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingTask(null)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs cursor-pointer">Hủy</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer">Lưu cập nhật</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
