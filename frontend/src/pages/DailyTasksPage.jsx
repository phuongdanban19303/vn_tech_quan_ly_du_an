import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  FilePlus2,
  Hand,
  Kanban,
  LayoutList,
  ListTodo,
  NotebookPen,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useFileViewer } from '../contexts/FileViewerContext.jsx';
import { useConfirm } from '../contexts/ConfirmContext.jsx';
import { isLeader as checkIsLeader } from '../domain/auth-rbac.js';
import TaskAssigneeTabs from '../components/Common/TaskAssigneeTabs.jsx';
import UserAvatar from '../components/Common/UserAvatar.jsx';
import DateTimeInput from '../components/Common/DateTimeInput.jsx';
import { formatVnDateTime } from '../utils/biddingFormatters.js';
import {
  endOfDayDatetimeLocalVn,
  fromDatetimeLocalToIsoVn,
  nowDatetimeLocalVn,
  toDatetimeLocalVnWithDefault
} from '../utils/dateTimeDefaults.js';
import {
  DAILY_TASK_PRIORITIES,
  DAILY_TASK_PRIORITY_LABELS,
  DAILY_TASK_STATUSES,
  DAILY_TASK_STATUS_LABELS,
  canEditDailyTask,
  getDailyTaskDeadlineBadge,
  getTodayIsoVn,
  matchesDailyTaskDateRange
} from '../domain/daily-tasks.js';
import { splitContentWithMentions } from '../domain/daily-tickets.js';
import { prepareUploadedFilePayload } from '../utils/fileStorage.js';
import SmartFileUploader from '../components/Common/SmartFileUploader.jsx';
import AttachmentFolderTree from '../components/Common/AttachmentFolderTree.jsx';
import DailyTaskKanbanBoard from '../components/DailyTasks/DailyTaskKanbanBoard.jsx';
import DailyTaskDateFilter from '../components/DailyTasks/DailyTaskDateFilter.jsx';
import DailyHandoverDocsSection, { DailyHandoverDocsBadges } from '../components/DailyTasks/DailyHandoverDocsSection.jsx';
import PaginationBar from '../components/Common/PaginationBar.jsx';
import { usePagination } from '../hooks/usePagination.js';

const STATUS_BADGE = {
  backlog: 'bg-slate-100 text-slate-700 border-slate-200',
  in_progress: 'bg-amber-50 text-amber-800 border-amber-200',
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  cancelled: 'bg-rose-50 text-rose-700 border-rose-200'
};

export default function DailyTasksPage({
  tasks = [],
  dailyTickets = [],
  users = [],
  loading = false,
  searchQuery = '',
  onRefreshTasks,
  onCreateTask,
  onUpdateTask,
  onClaimTask,
  onDeleteTask
}) {
  const { currentUser } = useAuth();
  const { openFile } = useFileViewer();
  const confirm = useConfirm();
  const isLeader = checkIsLeader(currentUser);
  const activeUsers = useMemo(() => users.filter((u) => u && u.active !== false), [users]);
  const userMap = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const todayIso = getTodayIsoVn();

  // 4 tabs: all | kanban | backlog | completed
  const [activeSubTab, setActiveSubTab] = useState('all');
  const [scopeFilter, setScopeFilter] = useState('all'); // all | open | mine
  const [priorityFilter, setPriorityFilter] = useState('all'); // all | urgent | medium
  const [assigneeFilter, setAssigneeFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState({ mode: 'all', field: 'dueDate', from: '', to: '' });
  const [errorMsg, setErrorMsg] = useState('');

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createNotice, setCreateNotice] = useState('');
  const [creating, setCreating] = useState(false);
  const createFormRef = useRef(null);
  const createTitleInputRef = useRef(null);
  const [createForm, setCreateForm] = useState({
    title: '',
    description: '',
    assigneeId: '',
    secondaryAssigneeId: '',
    assigneeIds: [],
    priority: DAILY_TASK_PRIORITIES.MEDIUM,
    status: DAILY_TASK_STATUSES.BACKLOG,
    createdDate: nowDatetimeLocalVn(),
    dueDate: endOfDayDatetimeLocalVn(),
    attachments: [],
    handoverDocs: []
  });

  const [editingTask, setEditingTask] = useState(null);
  const [editForm, setEditForm] = useState({
    title: '',
    description: '',
    assigneeId: '',
    secondaryAssigneeId: '',
    assigneeIds: [],
    priority: DAILY_TASK_PRIORITIES.MEDIUM,
    status: DAILY_TASK_STATUSES.BACKLOG,
    createdDate: nowDatetimeLocalVn(),
    dueDate: '',
    resultNote: '',
    attachments: [],
    handoverDocs: []
  });

  const getTaskAssignees = (task) => {
    const out = [];
    if (Array.isArray(task?.assigneeIds)) {
      for (const uid of task.assigneeIds) {
        if (uid && !out.includes(uid)) out.push(uid);
      }
    }
    if (task?.assigneeId && !out.includes(task.assigneeId)) out.unshift(task.assigneeId);
    if (task?.secondaryAssigneeId && !out.includes(task.secondaryAssigneeId)) out.push(task.secondaryAssigneeId);
    return out;
  };

  const handleSubTabChange = (nextTab) => {
    setActiveSubTab(nextTab);
    if (nextTab !== 'backlog' && nextTab !== 'in_progress' && scopeFilter === 'overdue') {
      setScopeFilter('all');
    }
  };

  const isTaskOverdue = (task) => {
    if (!task || !task.dueDate) return false;
    if (task.status === DAILY_TASK_STATUSES.COMPLETED || task.status === DAILY_TASK_STATUSES.CANCELLED) {
      return false;
    }
    const badge = getDailyTaskDeadlineBadge(task.dueDate, task.status, todayIso);
    if (badge && String(badge.label || '').startsWith('Quá hạn')) return true;
    const dueMs = Date.parse(task.dueDate);
    if (Number.isFinite(dueMs) && String(task.dueDate).includes('T')) {
      return dueMs < Date.now();
    }
    return false;
  };

  const dateFilteredTasks = useMemo(
    () => tasks.filter((t) => t && matchesDailyTaskDateRange(t, dateFilter)),
    [tasks, dateFilter]
  );

  const counts = useMemo(() => {
    let backlog = 0;
    let inProgress = 0;
    let completed = 0;
    let cancelled = 0;
    let open = 0;
    let mine = 0;
    let urgent = 0;
    let overdue = 0;
    let backlogOverdue = 0;
    let inProgressOverdue = 0;
    for (const t of dateFilteredTasks) {
      if (!t) continue;
      if (t.status === DAILY_TASK_STATUSES.BACKLOG) backlog += 1;
      else if (t.status === DAILY_TASK_STATUSES.IN_PROGRESS) inProgress += 1;
      else if (t.status === DAILY_TASK_STATUSES.COMPLETED) completed += 1;
      else if (t.status === DAILY_TASK_STATUSES.CANCELLED) cancelled += 1;
      if (t.priority === DAILY_TASK_PRIORITIES.URGENT) urgent += 1;
      const taskOverdue = isTaskOverdue(t);
      if (taskOverdue) {
        overdue += 1;
        if (t.status === DAILY_TASK_STATUSES.BACKLOG) backlogOverdue += 1;
        else if (t.status === DAILY_TASK_STATUSES.IN_PROGRESS) inProgressOverdue += 1;
      }
      const assignees = getTaskAssignees(t);
      if (assignees.length === 0) open += 1;
      if (currentUser && assignees.includes(currentUser.id)) mine += 1;
    }
    return {
      total: dateFilteredTasks.length,
      backlog,
      inProgress,
      completed,
      cancelled,
      open,
      mine,
      urgent,
      overdue,
      backlogOverdue,
      inProgressOverdue
    };
  }, [dateFilteredTasks, currentUser, todayIso]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return dateFilteredTasks.filter((t) => {
      if (!t) return false;
      if (activeSubTab === 'backlog' && t.status !== DAILY_TASK_STATUSES.BACKLOG) return false;
      if (activeSubTab === 'urgent' && t.priority !== DAILY_TASK_PRIORITIES.URGENT) return false;
      if (activeSubTab === 'overdue' && !isTaskOverdue(t)) return false;
      if (activeSubTab === 'in_progress' && t.status !== DAILY_TASK_STATUSES.IN_PROGRESS) return false;
      if (activeSubTab === 'completed' && t.status !== DAILY_TASK_STATUSES.COMPLETED) return false;
      if (
        activeSubTab === 'done_or_cancelled'
        && t.status !== DAILY_TASK_STATUSES.COMPLETED
        && t.status !== DAILY_TASK_STATUSES.CANCELLED
      ) return false;
      if (scopeFilter === 'open' && t.assigneeId) return false;
      if (scopeFilter === 'mine' && (!currentUser || t.assigneeId !== currentUser.id)) return false;
      if ((activeSubTab === 'backlog' || activeSubTab === 'in_progress') && scopeFilter === 'overdue' && !isTaskOverdue(t)) return false;
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (assigneeFilter !== 'all' && t.assigneeId !== assigneeFilter) return false;
      if (q) {
        const ownerName = t.assigneeId ? (userMap.get(t.assigneeId)?.fullName || '') : '';
        const text = [t.title, t.description, t.resultNote, ownerName].filter(Boolean).join(' ').toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [dateFilteredTasks, activeSubTab, scopeFilter, priorityFilter, assigneeFilter, searchQuery, currentUser, userMap]);

  const pagination = usePagination(filteredTasks, {
    defaultPageSize: 10,
    resetKey: `${activeSubTab}|${scopeFilter}|${priorityFilter}|${assigneeFilter}|${dateFilter.mode}|${dateFilter.field}|${dateFilter.from}|${dateFilter.to}|${searchQuery}`
  });

  const runSafe = async (fn) => {
    setErrorMsg('');
    try {
      await fn();
    } catch (err) {
      setErrorMsg(err?.message || 'Thao tác công việc hàng ngày thất bại.');
    }
  };

  const openCreateWithStatus = (defaultStatus = DAILY_TASK_STATUSES.BACKLOG) => {
    setErrorMsg('');
    setCreateNotice('');
    setCreateForm({
      title: '',
      description: '',
      assigneeId: '',
      secondaryAssigneeId: '',
      assigneeIds: [],
      priority: DAILY_TASK_PRIORITIES.MEDIUM,
      status: defaultStatus,
      createdDate: nowDatetimeLocalVn(),
      dueDate: nowDatetimeLocalVn(),
      attachments: [],
      handoverDocs: []
    });
    setShowCreateModal(true);
  };

  const serializeHandoverDocs = (docs = []) =>
    (Array.isArray(docs) ? docs : []).map((doc) => ({
      id: doc.id,
      name: String(doc.name || '').trim(),
      status: doc.status === 'da_nhan' ? 'da_nhan' : 'chua_nhan',
      receivedAt: doc.receivedAt ? fromDatetimeLocalToIsoVn(doc.receivedAt) : '',
      note: String(doc.note || '').trim(),
      files: Array.isArray(doc.files) ? doc.files : []
    }));

  const handleOpenEdit = (task) => {
    setEditingTask(task);
    const assignees = getTaskAssignees(task);
    setEditForm({
      title: task.title || '',
      description: task.description || '',
      assigneeId: assignees[0] || '',
      secondaryAssigneeId: assignees[1] || '',
      assigneeIds: assignees,
      priority: task.priority || DAILY_TASK_PRIORITIES.MEDIUM,
      status: task.status || DAILY_TASK_STATUSES.BACKLOG,
      createdDate: toDatetimeLocalVnWithDefault(task.createdDate, true),
      dueDate: toDatetimeLocalVnWithDefault(task.dueDate, false),
      resultNote: task.resultNote || '',
      attachments: Array.isArray(task.attachments) ? [...task.attachments] : [],
      handoverDocs: Array.isArray(task.handoverDocs)
        ? task.handoverDocs.map((d, idx) => ({
            id: d?.id || `hdoc-${idx + 1}`,
            name: d?.name || '',
            status: d?.status === 'da_nhan' ? 'da_nhan' : 'chua_nhan',
            receivedAt: d?.receivedAt ? toDatetimeLocalVnWithDefault(d.receivedAt, false) : '',
            note: d?.note || '',
            files: Array.isArray(d?.files) ? [...d.files] : []
          }))
        : []
    });
    setErrorMsg('');
  };

  const handleUploadAttachmentFile = async (targetSetter, file, { relativePath } = {}) => {
    try {
      const attachment = await prepareUploadedFilePayload(file, {
        uploadedBy: currentUser?.id || '',
        uploadedByName: currentUser?.fullName || '',
        relativePath: relativePath || ''
      });
      targetSetter((prev) => ({
        ...prev,
        attachments: [...(prev.attachments || []), { ...attachment, id: attachment.fileId || `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` }]
      }));
      return attachment;
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể tải tệp đính kèm.');
      throw err;
    }
  };

  const submitCreateTask = async ({ cloneAfterSave = false } = {}) => {
    if (creating) return;
    if (createFormRef.current && !createFormRef.current.reportValidity()) return;
    const savedTitle = createForm.title.trim();
    if (!savedTitle) return;

    setCreating(true);
    setCreateNotice('');
    try {
      await runSafe(async () => {
        const nextIds = Array.isArray(createForm.assigneeIds) ? createForm.assigneeIds : [];
        await onCreateTask({
          title: createForm.title,
          description: createForm.description,
          assigneeId: nextIds[0] || createForm.assigneeId || null,
          secondaryAssigneeId: nextIds[1] || createForm.secondaryAssigneeId || null,
          assigneeIds: nextIds,
          priority: createForm.priority,
          status: createForm.status,
          createdDate: fromDatetimeLocalToIsoVn(createForm.createdDate),
          dueDate: fromDatetimeLocalToIsoVn(createForm.dueDate),
          attachments: createForm.attachments || [],
          handoverDocs: serializeHandoverDocs(createForm.handoverDocs)
        });
        if (cloneAfterSave) {
          setCreateForm((prev) => ({
            ...prev,
            title: '',
            description: '',
            attachments: [],
            handoverDocs: []
          }));
          setCreateNotice(`Đã lưu "${savedTitle}". Nhập tên mới để tạo tiếp.`);
          requestAnimationFrame(() => createTitleInputRef.current?.focus());
          return;
        }
        setCreateNotice('');
        setShowCreateModal(false);
      });
    } finally {
      setCreating(false);
    }
  };

  const handleSaveCreate = async (e) => {
    e.preventDefault();
    await submitCreateTask({ cloneAfterSave: false });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingTask) return;
    await runSafe(async () => {
      const nextIds = Array.isArray(editForm.assigneeIds) ? editForm.assigneeIds : [];
      const serializedHandoverDocs = serializeHandoverDocs(editForm.handoverDocs);
      const patch = isLeader || editingTask.createdBy === currentUser?.id
        ? {
            title: editForm.title,
            description: editForm.description,
            ...(isLeader
              ? {
                  assigneeId: nextIds[0] || editForm.assigneeId || null,
                  secondaryAssigneeId: nextIds[1] || editForm.secondaryAssigneeId || null,
                  assigneeIds: nextIds
                }
              : {}),
            priority: editForm.priority,
            status: editForm.status,
            createdDate: fromDatetimeLocalToIsoVn(editForm.createdDate),
            dueDate: fromDatetimeLocalToIsoVn(editForm.dueDate),
            resultNote: editForm.resultNote,
            attachments: editForm.attachments,
            handoverDocs: serializedHandoverDocs
          }
        : {
            status: editForm.status,
            resultNote: editForm.resultNote,
            attachments: editForm.attachments,
            handoverDocs: serializedHandoverDocs
          };
      await onUpdateTask(editingTask.id, patch);
      setEditingTask(null);
    });
  };

  return (
    <div className="space-y-4">
      {/* Sticky Header: Compact KPI Strip + Tabs + Filters */}
      <div className="sticky top-[65px] z-10 -mx-4 px-4 sm:-mx-6 sm:px-6 pt-1 pb-2.5 bg-slate-50/95 backdrop-blur-sm border-b border-slate-200/80 space-y-2.5">
        {/* KPI Strip (Clickable Filters) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <button
          type="button"
          onClick={() => handleSubTabChange('all')}
          className={`flex items-center justify-between gap-2 text-left bg-white border rounded-xl px-3 py-2 cursor-pointer transition hover:shadow-sm ${
            activeSubTab === 'all' ? 'border-blue-500 ring-2 ring-blue-500/20' : 'border-slate-200'
          }`}
        >
          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Tổng việc hàng ngày</span>
          <span className="text-sm font-bold text-slate-900 tabular-nums">{counts.total} việc</span>
        </button>
        <button
          type="button"
          onClick={() => handleSubTabChange('backlog')}
          className={`flex items-center justify-between gap-2 text-left bg-white border rounded-xl px-3 py-2 cursor-pointer transition hover:shadow-sm ${
            activeSubTab === 'backlog' ? 'border-blue-500 ring-2 ring-blue-500/20' : 'border-slate-200'
          }`}
        >
          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">Đang tồn đọng</span>
          <span className="text-sm font-bold text-slate-900 tabular-nums">{counts.backlog} việc</span>
        </button>
        <button
          type="button"
          onClick={() => handleSubTabChange('in_progress')}
          className={`flex items-center justify-between gap-2 text-left border bg-amber-50/40 rounded-xl px-3 py-2 cursor-pointer transition hover:shadow-sm ${
            activeSubTab === 'in_progress' ? 'border-amber-500 ring-2 ring-amber-500/20' : 'border-amber-200'
          }`}
        >
          <span className="text-[11px] font-semibold uppercase tracking-wide text-amber-700">Đang thực hiện</span>
          <span className="text-sm font-bold text-amber-800 tabular-nums">{counts.inProgress} việc</span>
        </button>
        <button
          type="button"
          onClick={() => handleSubTabChange('done_or_cancelled')}
          className={`flex items-center justify-between gap-2 text-left border bg-emerald-50/40 rounded-xl px-3 py-2 cursor-pointer transition hover:shadow-sm ${
            activeSubTab === 'done_or_cancelled' || activeSubTab === 'completed'
              ? 'border-emerald-500 ring-2 ring-emerald-500/20'
              : 'border-emerald-200'
          }`}
        >
          <span className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">Hoàn thành / Hủy</span>
          <span className="text-sm font-bold text-emerald-800 tabular-nums">
            {counts.completed} xong · {counts.cancelled} hủy
          </span>
        </button>
      </div>

      {/* Header + 4 Tabs + Filters */}
      <div className="bg-gradient-to-r from-blue-50/90 via-indigo-50/60 to-slate-50 border border-blue-200 rounded-xl p-4 space-y-3 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ListTodo className="w-4 h-4 text-blue-600" />
              Giao và nhận việc hàng ngày (Ngoài Dự án)
            </h2>
            <p className="text-xs text-slate-500">
              Quản lý các đầu việc phát sinh hàng ngày ngoài phạm vi dự án. Hỗ trợ 2 mức độ (Khẩn cấp / Trung bình) và 4 trạng thái.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onRefreshTasks && (
              <button
                type="button"
                onClick={onRefreshTasks}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                Làm mới
              </button>
            )}
            <button
              type="button"
              onClick={() => openCreateWithStatus(DAILY_TASK_STATUSES.BACKLOG)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Thêm việc hàng ngày
            </button>
          </div>
        </div>

        {/* Status Tabs (left) + View Switcher (right) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 -mx-4 px-4 pb-2.5">
          <div role="tablist" aria-label="Chế độ xem việc hàng ngày" className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              role="tab"
              aria-selected={activeSubTab === 'all'}
              onClick={() => handleSubTabChange('all')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeSubTab === 'all'
                  ? 'bg-blue-50 text-blue-700 border border-blue-200'
                  : 'text-slate-600 hover:bg-slate-100 border border-transparent'
              }`}
            >
              <LayoutList className="w-3.5 h-3.5" />
              Tất cả công việc
              <span className="px-1.5 py-0.5 rounded bg-white/80 text-slate-700 text-[10px] border border-slate-200">{counts.total}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeSubTab === 'urgent'}
              onClick={() => handleSubTabChange('urgent')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeSubTab === 'urgent'
                  ? 'bg-rose-50 text-rose-700 border border-rose-300'
                  : 'text-rose-700 hover:bg-rose-50 border border-transparent'
              }`}
            >
              <AlertCircle className="w-3.5 h-3.5" />
              Khẩn cấp
              <span className="px-1.5 py-0.5 rounded bg-white/80 text-rose-700 text-[10px] border border-rose-200">{counts.urgent}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeSubTab === 'backlog'}
              onClick={() => handleSubTabChange('backlog')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeSubTab === 'backlog'
                  ? 'bg-blue-50 text-blue-700 border border-blue-200'
                  : 'text-slate-600 hover:bg-slate-100 border border-transparent'
              }`}
            >
              <Archive className="w-3.5 h-3.5" />
              Tồn đọng
              <span className="px-1.5 py-0.5 rounded bg-white/80 text-slate-700 text-[10px] border border-slate-200">{counts.backlog}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeSubTab === 'in_progress'}
              onClick={() => handleSubTabChange('in_progress')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeSubTab === 'in_progress'
                  ? 'bg-amber-50 text-amber-700 border border-amber-300'
                  : 'text-amber-700 hover:bg-amber-50 border border-transparent'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              Đang làm
              <span className="px-1.5 py-0.5 rounded bg-white/80 text-amber-700 text-[10px] border border-amber-200">{counts.inProgress}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeSubTab === 'completed'}
              onClick={() => handleSubTabChange('completed')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeSubTab === 'completed'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'text-slate-600 hover:bg-slate-100 border border-transparent'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Hoàn thành
              <span className="px-1.5 py-0.5 rounded bg-white/80 text-emerald-700 text-[10px] border border-emerald-200">{counts.completed}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeSubTab === 'overdue'}
              onClick={() => handleSubTabChange('overdue')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeSubTab === 'overdue'
                  ? 'bg-rose-50 text-rose-700 border border-rose-300'
                  : 'text-rose-700 hover:bg-rose-50 border border-transparent'
              }`}
            >
              <AlertCircle className="w-3.5 h-3.5" />
              Quá hạn
              <span className="px-1.5 py-0.5 rounded bg-white/80 text-rose-700 text-[10px] border border-rose-200">{counts.overdue}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeSubTab === 'kanban'}
              onClick={() => handleSubTabChange(activeSubTab === 'kanban' ? 'all' : 'kanban')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                activeSubTab === 'kanban'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Kanban className="w-3.5 h-3.5" />
              Bảng công việc
            </button>
          </div>
        </div>

        {/* Scope & Dropdown Filters (separated clearly) */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1.5 text-xs">
          <div className="inline-flex flex-wrap items-center gap-1.5 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setScopeFilter('all')}
              className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition ${
                scopeFilter === 'all' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tất cả ({counts.total})
            </button>
            <button
              type="button"
              onClick={() => setScopeFilter('open')}
              className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition ${
                scopeFilter === 'open' ? 'bg-amber-500 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Chờ nhận việc ({counts.open})
            </button>
            <button
              type="button"
              onClick={() => setScopeFilter('mine')}
              className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition ${
                scopeFilter === 'mine' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Việc của tôi ({counts.mine})
            </button>
            {(activeSubTab === 'backlog' || activeSubTab === 'in_progress') && (
              <button
                type="button"
                onClick={() => setScopeFilter(scopeFilter === 'overdue' ? 'all' : 'overdue')}
                className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition ${
                  scopeFilter === 'overdue' ? 'bg-rose-600 text-white shadow-sm' : 'text-rose-700 hover:bg-rose-50'
                }`}
              >
                Quá hạn ({activeSubTab === 'backlog' ? counts.backlogOverdue : counts.inProgressOverdue})
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Lọc theo mức độ"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
            >
              <option value="all">Tất cả mức độ</option>
              <option value={DAILY_TASK_PRIORITIES.URGENT}>Khẩn cấp</option>
              <option value={DAILY_TASK_PRIORITIES.MEDIUM}>Trung bình</option>
            </select>

            <select
              aria-label="Lọc theo người thực hiện"
              value={assigneeFilter}
              onChange={(e) => setAssigneeFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
            >
              <option value="all">Tất cả nhân sự</option>
              {activeUsers.map((u) => (
                <option key={u.id} value={u.id}>{u.fullName}</option>
              ))}
            </select>

            <DailyTaskDateFilter
              mode={dateFilter.mode}
              dateField={dateFilter.field}
              dateFrom={dateFilter.from}
              dateTo={dateFilter.to}
              todayIso={todayIso}
              onChange={({ mode, from, to }) => setDateFilter((prev) => ({ ...prev, mode, from, to }))}
              onDateFieldChange={(field) => setDateFilter((prev) => ({ ...prev, field }))}
            />
          </div>
        </div>
      </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800">
          {errorMsg}
        </div>
      )}

      {/* Body View */}
      {activeSubTab === 'kanban' ? (
        <DailyTaskKanbanBoard
          tasks={filteredTasks}
          userMap={userMap}
          currentUser={currentUser}
          onInspectOrEdit={(task) => handleOpenEdit(task)}
          onClaimTask={onClaimTask ? (task) => runSafe(() => onClaimTask(task.id)) : null}
          onMoveStatus={(task, nextStatus) => runSafe(() => onUpdateTask(task.id, { status: nextStatus }))}
          onQuickAdd={(colStatus) => openCreateWithStatus(colStatus)}
        />
      ) : filteredTasks.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-xl p-8 text-center text-xs text-slate-500">
          Không có công việc hàng ngày nào khớp bộ lọc hiện tại.
        </div>
      ) : (
        <div className="space-y-2.5">
          {pagination.pageItems.map((task) => {
            const assignee = task.assigneeId ? userMap.get(task.assigneeId) : null;
            const editable = canEditDailyTask(currentUser, task);
            const isUrgent = task.priority === DAILY_TASK_PRIORITIES.URGENT;
            const stCls = STATUS_BADGE[task.status] || STATUS_BADGE.backlog;
            const deadlineBadge = getDailyTaskDeadlineBadge(task.dueDate, task.status, todayIso);
            const leftBorderCls = task.status === DAILY_TASK_STATUSES.COMPLETED
              ? 'border-l-emerald-500'
              : (task.status === DAILY_TASK_STATUSES.CANCELLED
                ? 'border-l-slate-300'
                : (isUrgent
                  ? 'border-l-rose-500'
                  : (task.status === DAILY_TASK_STATUSES.IN_PROGRESS ? 'border-l-amber-500' : 'border-l-slate-300')));

            return (
              <div
                key={task.id}
                className={`bg-white border border-slate-200 border-l-4 ${leftBorderCls} rounded-lg p-3.5 flex flex-wrap items-start justify-between gap-3 hover:shadow-sm transition`}
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(task)}
                      className="text-sm font-bold text-slate-900 hover:text-blue-700 text-left cursor-pointer hover:underline"
                    >
                      {task.title}
                    </button>
                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${stCls}`}>
                      <span aria-hidden="true" className="text-[9px]">●</span>
                      {DAILY_TASK_STATUS_LABELS[task.status] || task.status}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] ${
                        isUrgent ? 'font-bold text-rose-600' : 'font-medium text-slate-500'
                      }`}
                    >
                      {isUrgent && <AlertCircle className="w-3 h-3" />}
                      {isUrgent ? 'Khẩn cấp' : `Mức độ: ${DAILY_TASK_PRIORITY_LABELS[task.priority] || 'Trung bình'}`}
                    </span>
                  </div>

                  {task.description && (
                    <p className="text-xs text-slate-600 inline-flex items-start gap-1.5">
                      <Pencil className="w-3 h-3 text-slate-400 shrink-0 mt-0.5" />
                      <span>{task.description}</span>
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-slate-500 pt-0.5">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3" /> Tạo: {formatVnDateTime(task.createdDate)}
                    </span>
                    {task.dueDate && (
                      <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md">
                        Hạn: {formatVnDateTime(task.dueDate)}
                      </span>
                    )}
                    {deadlineBadge && (
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] ${deadlineBadge.cls}`}>
                        {deadlineBadge.label}
                      </span>
                    )}
                    <span className="inline-flex flex-wrap items-center gap-1.5">
                      <span>Người thực hiện:</span>
                      {(() => {
                        const ids = getTaskAssignees(task);
                        if (ids.length === 0) return <strong className="text-slate-700">Chờ nhận việc</strong>;
                        return ids.map((uid, i) => {
                          const name = userMap.get(uid)?.fullName || (i === 0 ? task.assigneeName : i === 1 ? task.secondaryAssigneeName : null) || uid;
                          return (
                            <span key={uid} className="inline-flex items-center gap-1 font-semibold text-slate-800">
                              <UserAvatar name={name} size="xs" />
                              <span>{name}</span>
                              {i < ids.length - 1 && <span className="text-slate-400">&amp;</span>}
                            </span>
                          );
                        });
                      })()}
                    </span>
                  </div>

                  {task.resultNote && (
                    <div className="flex items-start gap-1.5 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                      <NotebookPen className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                      <div><strong>Ghi chú / Kết quả:</strong> {task.resultNote}</div>
                    </div>
                  )}

                  {Array.isArray(task.attachments) && task.attachments.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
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

                  <DailyHandoverDocsBadges docs={task.handoverDocs} onClick={() => handleOpenEdit(task)} />
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {!task.assigneeId && onClaimTask && (
                    <button
                      type="button"
                      onClick={() => runSafe(() => onClaimTask(task.id))}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Hand className="w-3.5 h-3.5" />
                      Nhận việc
                    </button>
                  )}
                  {editable && (
                    <select
                      aria-label={`Trạng thái ${task.title}`}
                      value={task.status}
                      onChange={(e) => runSafe(() => onUpdateTask(task.id, { status: e.target.value }))}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700"
                    >
                      <option value={DAILY_TASK_STATUSES.BACKLOG}>Tồn đọng</option>
                      <option value={DAILY_TASK_STATUSES.IN_PROGRESS}>Đang làm</option>
                      <option value={DAILY_TASK_STATUSES.COMPLETED}>Hoàn thành</option>
                      <option value={DAILY_TASK_STATUSES.CANCELLED}>Hủy</option>
                    </select>
                  )}
                  {editable && (
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(task)}
                      title="Chỉnh sửa"
                      aria-label={`Chỉnh sửa việc ${task.title}`}
                      className="p-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {(isLeader || (!task.assigneeId && task.createdBy === currentUser?.id)) && onDeleteTask && (
                    <button
                      type="button"
                      aria-label={`Xóa việc ${task.title}`}
                      onClick={async () => {
                        const ok = await confirm({
                          title: 'Xác nhận xóa công việc',
                          message: `Bạn có chắc chắn muốn xóa công việc "${task.title}"? Thao tác này không thể hoàn tác.`
                        });
                        if (!ok) return;
                        runSafe(() => onDeleteTask(task.id));
                      }}
                      className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          <PaginationBar
            {...pagination}
            itemLabel="công việc"
            onPageChange={pagination.setPage}
            onPageSizeChange={pagination.setPageSize}
          />
        </div>
      )}

      {/* Modal: Create Daily Task */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 overflow-y-auto">
          <form ref={createFormRef} onSubmit={handleSaveCreate} className="w-full max-w-6xl bg-white rounded-xl p-5 space-y-4 shadow-xl border border-slate-200 my-6 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="text-base font-bold text-slate-900">Thêm Công việc Hàng ngày</h3>
              <button
                type="button"
                onClick={() => {
                  setCreateNotice('');
                  setShowCreateModal(false);
                }}
                className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {createNotice && (
              <div role="status" className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                <span>{createNotice}</span>
              </div>
            )}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-6 space-y-3">
            <div className="text-xs">
              <label className="block font-semibold text-slate-700 mb-1">Tên công việc <span className="text-rose-500">*</span></label>
              <input
                ref={createTitleInputRef}
                type="text"
                required
                value={createForm.title}
                onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })}
                placeholder="VD: Kiểm tra công nợ nhà cung cấp tuần này..."
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
              />
            </div>
            <div className="text-xs">
              <label className="block font-semibold text-slate-700 mb-1">Mô tả / Yêu cầu</label>
              <textarea
                aria-label="Mô tả / Yêu cầu"
                rows={2}
                value={createForm.description}
                onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
              />
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Mức độ</label>
                <select
                  aria-label="Mức độ công việc"
                  value={createForm.priority}
                  onChange={(e) => setCreateForm({ ...createForm, priority: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 bg-white"
                >
                  <option value={DAILY_TASK_PRIORITIES.MEDIUM}>Trung bình</option>
                  <option value={DAILY_TASK_PRIORITIES.URGENT}>Khẩn cấp</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Trạng thái</label>
                <select
                  aria-label="Trạng thái công việc"
                  value={createForm.status}
                  onChange={(e) => setCreateForm({ ...createForm, status: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 bg-white"
                >
                  <option value={DAILY_TASK_STATUSES.BACKLOG}>Tồn đọng</option>
                  <option value={DAILY_TASK_STATUSES.IN_PROGRESS}>Đang làm</option>
                  <option value={DAILY_TASK_STATUSES.COMPLETED}>Hoàn thành</option>
                  <option value={DAILY_TASK_STATUSES.CANCELLED}>Hủy</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Người thực hiện (có thể chọn nhiều người)</label>
              <TaskAssigneeTabs
                users={activeUsers}
                assigneeIds={createForm.assigneeIds}
                onChangeAssigneeIds={(ids) => setCreateForm((prev) => ({
                  ...prev,
                  assigneeIds: ids,
                  assigneeId: ids[0] || '',
                  secondaryAssigneeId: ids[1] || ''
                }))}
              />
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Ngày &amp; giờ tạo</label>
                <DateTimeInput
                  ariaLabel="Ngày tạo"
                  value={createForm.createdDate}
                  onChange={(val) => setCreateForm({ ...createForm, createdDate: val })}
                  className="border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Ngày &amp; giờ kết thúc</label>
                <DateTimeInput
                  ariaLabel="Ngày kết thúc"
                  defaultTime="endOfDay"
                  value={createForm.dueDate}
                  onChange={(val) => setCreateForm({ ...createForm, dueDate: val })}
                  className="border-slate-300"
                />
              </div>
            </div>
              </div>

              <div className="lg:col-span-6 space-y-3">
            <div className="text-xs space-y-2">
              <div className="font-semibold text-slate-700">Tệp đính kèm ({(createForm.attachments || []).length})</div>
              <SmartFileUploader
                buttonLabel="Tải file"
                existingFiles={createForm.attachments || []}
                onUploadFile={(file, meta) => handleUploadAttachmentFile(setCreateForm, file, meta)}
              />
              {(createForm.attachments || []).length > 0 && (
                <AttachmentFolderTree
                  files={createForm.attachments}
                  onOpenFile={openFile}
                  onRemoveFile={(target) =>
                    setCreateForm((p) => ({
                      ...p,
                      attachments: (p.attachments || []).filter((att) => (att.id || att.fileId || att.fileName) !== (target.id || target.fileId || target.fileName))
                    }))
                  }
                />
              )}
            </div>

            <DailyHandoverDocsSection
              docs={createForm.handoverDocs || []}
              currentUser={currentUser}
              onChangeDocs={(nextDocs) => setCreateForm((prev) => ({ ...prev, handoverDocs: nextDocs }))}
              onOpenFile={openFile}
              onError={setErrorMsg}
            />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                disabled={creating}
                onClick={() => submitCreateTask({ cloneAfterSave: true })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                <Copy className="w-3.5 h-3.5" />
                Lưu việc và nhân bản
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCreateNotice('');
                    setShowCreateModal(false);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  Lưu việc
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Edit / Inspect Daily Task */}
      {editingTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 overflow-y-auto">
          <form onSubmit={handleSaveEdit} className="w-full max-w-6xl bg-white rounded-xl p-5 space-y-4 shadow-xl border border-slate-200 my-6 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="text-base font-bold text-slate-900">Chi tiết &amp; Cập nhật Công việc</h3>
              <button type="button" onClick={() => setEditingTask(null)} className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-6 space-y-3">
            <div className="text-xs">
              <label className="block font-semibold text-slate-700 mb-1">Tên công việc <span className="text-rose-500">*</span></label>
              <input
                type="text"
                required
                disabled={!isLeader && editingTask.createdBy !== currentUser?.id}
                value={editForm.title}
                onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 disabled:bg-slate-50"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Mức độ</label>
                <select
                  disabled={!isLeader && editingTask.createdBy !== currentUser?.id}
                  value={editForm.priority}
                  onChange={(e) => setEditForm({ ...editForm, priority: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 bg-white disabled:bg-slate-50"
                >
                  <option value={DAILY_TASK_PRIORITIES.MEDIUM}>Trung bình</option>
                  <option value={DAILY_TASK_PRIORITIES.URGENT}>Khẩn cấp</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Trạng thái</label>
                <select
                  value={editForm.status}
                  onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 bg-white"
                >
                  <option value={DAILY_TASK_STATUSES.BACKLOG}>Tồn đọng</option>
                  <option value={DAILY_TASK_STATUSES.IN_PROGRESS}>Đang làm</option>
                  <option value={DAILY_TASK_STATUSES.COMPLETED}>Hoàn thành</option>
                  <option value={DAILY_TASK_STATUSES.CANCELLED}>Hủy</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Người thực hiện (có thể chọn nhiều người)</label>
              <TaskAssigneeTabs
                users={activeUsers}
                assigneeIds={editForm.assigneeIds}
                disabled={!isLeader}
                onChangeAssigneeIds={(ids) => setEditForm((prev) => ({
                  ...prev,
                  assigneeIds: ids,
                  assigneeId: ids[0] || '',
                  secondaryAssigneeId: ids[1] || ''
                }))}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Ngày &amp; giờ tạo</label>
                <DateTimeInput
                  ariaLabel="Ngày tạo"
                  disabled={!isLeader && editingTask.createdBy !== currentUser?.id}
                  value={editForm.createdDate}
                  onChange={(val) => setEditForm({ ...editForm, createdDate: val })}
                  className="border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Ngày &amp; giờ kết thúc</label>
                <DateTimeInput
                  ariaLabel="Ngày kết thúc"
                  defaultTime="endOfDay"
                  disabled={!isLeader && editingTask.createdBy !== currentUser?.id}
                  value={editForm.dueDate}
                  onChange={(val) => setEditForm({ ...editForm, dueDate: val })}
                  className="border-slate-300"
                />
              </div>
            </div>

            <div className="text-xs">
              <label className="block font-semibold text-slate-700 mb-1">Kết quả thực hiện / Ghi chú</label>
              <textarea
                rows={3}
                value={editForm.resultNote}
                onChange={(e) => setEditForm({ ...editForm, resultNote: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
              />
            </div>
              </div>

              <div className="lg:col-span-6 space-y-3">
            <div className="text-xs space-y-2">
              <div className="font-semibold text-slate-700">Tệp đính kèm ({editForm.attachments.length})</div>
              <SmartFileUploader
                buttonLabel="Tải file"
                existingFiles={editForm.attachments}
                onUploadFile={(file, meta) => handleUploadAttachmentFile(setEditForm, file, meta)}
              />
              {editForm.attachments.length > 0 && (
                <AttachmentFolderTree
                  files={editForm.attachments}
                  onOpenFile={openFile}
                  onRemoveFile={(target) =>
                    setEditForm((p) => ({
                      ...p,
                      attachments: p.attachments.filter((att) => (att.id || att.fileId || att.fileName) !== (target.id || target.fileId || target.fileName))
                    }))
                  }
                />
              )}
            </div>

            <DailyHandoverDocsSection
              docs={editForm.handoverDocs || []}
              currentUser={currentUser}
              onChangeDocs={(nextDocs) => setEditForm((prev) => ({ ...prev, handoverDocs: nextDocs }))}
              onOpenFile={openFile}
              onError={setErrorMsg}
            />

            {(editingTask.sourceTicketCode || editingTask.sourceTicketId) && (() => {
              const sourceTicket = (dailyTickets || []).find(
                (tk) => tk && (tk.id === editingTask.sourceTicketId || tk.code === editingTask.sourceTicketCode)
              );
              const ticketCode = sourceTicket?.code || editingTask.sourceTicketCode || 'TK';
              const ticketAuthor = sourceTicket?.createdByName
                || (sourceTicket?.createdBy ? userMap.get(sourceTicket.createdBy)?.fullName : '')
                || 'Thành viên';
              const ticketCreatedAt = sourceTicket?.createdAt || '';
              const ticketContent = sourceTicket?.content ?? editingTask.sourceTicketContent ?? '';
              const ticketAttachments = Array.isArray(sourceTicket?.attachments) && sourceTicket.attachments.length > 0
                ? sourceTicket.attachments
                : (Array.isArray(editingTask.sourceTicketAttachments) ? editingTask.sourceTicketAttachments : []);

              const relatedTasks = (tasks || []).filter(
                (t) => t && ((editingTask.sourceTicketId && t.sourceTicketId === editingTask.sourceTicketId)
                  || (editingTask.sourceTicketCode && t.sourceTicketCode === editingTask.sourceTicketCode))
              );
              const receiverNames = Array.from(new Set(
                relatedTasks.flatMap((t) => getTaskAssignees(t).map((uid) => userMap.get(uid)?.fullName || uid))
              )).filter(Boolean);
              const linkedCreators = Array.isArray(sourceTicket?.linkedTasks)
                ? sourceTicket.linkedTasks
                : relatedTasks.map((t) => ({
                    taskId: t.id,
                    taskTitle: t.title,
                    createdByName: (t.createdBy && userMap.get(t.createdBy)?.fullName) || 'Nhân sự'
                  }));

              return (
                <div className="space-y-1.5 pt-1">
                  <div className="text-xs font-semibold text-slate-700">Ticket liên quan đến công việc</div>
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-indigo-600 text-white font-mono text-[10px] font-bold">
                          {ticketCode}
                        </span>
                        <span className="inline-flex items-center gap-1 text-slate-700">
                          <UserAvatar name={ticketAuthor} size="xs" />
                          <strong className="text-slate-900">{ticketAuthor}</strong>
                        </span>
                        {ticketCreatedAt && (
                          <span className="text-[11px] text-slate-500">· {formatVnDateTime(ticketCreatedAt) || ticketCreatedAt}</span>
                        )}
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-white border border-indigo-200 text-indigo-700 text-[10px] font-semibold">
                        {linkedCreators.length} việc
                      </span>
                    </div>

                    {ticketContent ? (
                      <div className="rounded-lg bg-white border border-indigo-100 px-3 py-2 text-xs text-slate-800 whitespace-pre-wrap leading-relaxed max-h-36 overflow-y-auto">
                        {splitContentWithMentions(ticketContent, users).map((seg, idx) => (
                          seg.isMention ? (
                            <span
                              key={`tm-${idx}`}
                              className="inline-block px-1 rounded bg-blue-50 text-blue-700 font-semibold border border-blue-200/70"
                            >
                              {seg.text}
                            </span>
                          ) : (
                            <React.Fragment key={`tt-${idx}`}>{seg.text}</React.Fragment>
                          )
                        ))}
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-500 italic">(Ticket chỉ gồm ảnh / tệp đính kèm)</div>
                    )}

                    {ticketAttachments.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {ticketAttachments.map((att, idx) => (
                          <button
                            key={att.id || `${att.fileName}-${idx}`}
                            type="button"
                            onClick={() => openFile(att)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white hover:bg-indigo-100 border border-indigo-200 text-[11px] text-indigo-800 cursor-pointer"
                          >
                            <Paperclip className="w-3 h-3" />
                            <span className="max-w-[180px] truncate">{att.fileName || 'Tệp đính kèm'}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="pt-1.5 border-t border-indigo-200/60 text-[11px] text-slate-700">
                      Đang nhận xử lý:{' '}
                      <strong className="text-emerald-700">
                        {receiverNames.length > 0
                          ? receiverNames.join(', ')
                          : (linkedCreators.map((lt) => lt.createdByName).filter(Boolean).join(', ') || 'Chưa phân công')}
                      </strong>
                    </div>
                  </div>
                </div>
              );
            })()}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button type="button" onClick={() => setEditingTask(null)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs cursor-pointer">Đóng</button>
              {canEditDailyTask(currentUser, editingTask) && (
                <button type="submit" className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer">Lưu cập nhật</button>
              )}
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
