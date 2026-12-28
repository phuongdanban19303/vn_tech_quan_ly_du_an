import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  FilePlus2,
  FolderKanban,
  Gavel,
  Hand,
  Kanban,
  LayoutList,
  ListTodo,
  Lock,
  NotebookPen,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  Settings2,
  Sparkles,
  Trash2,
  Users,
  X
} from 'lucide-react';
import { buildStepTrackingMap, isLegacySeededTask } from '../domain/step-tracking.js';
import {
  getEnabledStepsForRecord,
  hasStepRealData,
  isContractRecord,
  isStepEnabled,
  removeEnabledStep
} from '../domain/record-workflow.js';
import WorkflowStepsSelector from '../components/Common/WorkflowStepsSelector.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useFileViewer } from '../contexts/FileViewerContext.jsx';
import { useToast } from '../contexts/ToastContext.jsx';
import { useConfirm } from '../contexts/ConfirmContext.jsx';
import { SYSTEM_ROLE_LABELS, isLeader as checkIsLeader } from '../domain/auth-rbac.js';
import TaskAssigneeTabs from '../components/Common/TaskAssigneeTabs.jsx';
import DateTimeInput from '../components/Common/DateTimeInput.jsx';
import { formatVnDateTime } from '../utils/biddingFormatters.js';
import {
  endOfDayDatetimeLocalVn,
  fromDatetimeLocalToIsoVn,
  nowDatetimeLocalVn,
  toDatetimeLocalVnWithDefault
} from '../utils/dateTimeDefaults.js';
import {
  PROJECT_TASK_PHASES,
  PROJECT_TASK_STATUSES,
  PROJECT_TASK_STEPS,
  PROJECT_TASK_STEP_LABELS,
  canEditProjectTask,
  isBiddingStepCode,
  resolveTaskExecutionTarget
} from '../domain/project-tasks.js';
import { prepareUploadedFilePayload } from '../utils/fileStorage.js';
import SmartFileUploader from '../components/Common/SmartFileUploader.jsx';
import AttachmentFolderTree from '../components/Common/AttachmentFolderTree.jsx';
import TaskKanbanBoard from '../components/Tasks/TaskKanbanBoard.jsx';
import TaskTemplateModal from '../components/Tasks/TaskTemplateModal.jsx';
import TaskDetailModal from '../components/Tasks/TaskDetailModal.jsx';
import PaginationBar from '../components/Common/PaginationBar.jsx';
import { usePagination } from '../hooks/usePagination.js';

const STEP_ORDER = [
  PROJECT_TASK_STEPS.DT_B1,
  PROJECT_TASK_STEPS.DT_B2,
  PROJECT_TASK_STEPS.DT_B3,
  PROJECT_TASK_STEPS.DT_B4,
  PROJECT_TASK_STEPS.B1,
  PROJECT_TASK_STEPS.B2,
  PROJECT_TASK_STEPS.B3,
  PROJECT_TASK_STEPS.B4,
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
  project = null,
  bidPackage = null,
  executionUnlocked = true,
  projects = [],
  bidPackages = [],
  procurements = [],
  deliveries = [],
  constructions = [],
  acceptance = null,
  locations = [],
  partners = [],
  initialEntityFilter = 'ALL',
  loading = false,
  tasks = [],
  users = [],
  searchQuery = '',
  onRefreshTasks,
  onCreateTask,
  onApplyTemplate,
  onUpdateTask,
  onClaimTask,
  onDeleteTask,
  onOpenBidPackage,
  onOpenProject,
  onJumpToBiddingStep,
  onJumpToFulfillmentStep,
  onUpdateWorkflowSteps
}) {
  const { currentUser } = useAuth();
  const { openFile } = useFileViewer();
  const { toast } = useToast();
  const confirm = useConfirm();
  const isLeader = checkIsLeader(currentUser);
  const activeUsers = useMemo(() => users.filter((u) => u && u.active !== false), [users]);
  const userMap = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const isBidContext = Boolean(bidPackage && !project);
  const isUnifiedWorkspace = !project && !bidPackage;
  const activeRecord = project || bidPackage || null;
  const isContractMode = !isUnifiedWorkspace && isContractRecord(activeRecord);
  const enabledStepsForActive = isUnifiedWorkspace ? null : getEnabledStepsForRecord(activeRecord);
  const [showStepsConfigModal, setShowStepsConfigModal] = useState(false);
  const [draftEnabledSteps, setDraftEnabledSteps] = useState([]);
  const [savingSteps, setSavingSteps] = useState(false);
  const defaultCreateStep = (isBidContext || isUnifiedWorkspace)
    ? PROJECT_TASK_STEPS.DT_B1
    : (enabledStepsForActive?.find((s) => s.startsWith('B')) || PROJECT_TASK_STEPS.B1);

  const stepTrackingMap = useMemo(
    () =>
      buildStepTrackingMap({
        bidPackage,
        project,
        procurements,
        deliveries,
        constructions,
        acceptance,
        locations,
        users,
        partners
      }),
    [bidPackage, project, procurements, deliveries, constructions, acceptance, locations, users, partners]
  );

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const bidMap = useMemo(() => new Map(bidPackages.map((b) => [b.id, b])), [bidPackages]);

  const scopeEntities = useMemo(() => {
    const items = [];
    const linkedProjIds = new Set();
    for (const b of bidPackages) {
      if (!b) continue;
      if (b.linkedProjectId) linkedProjIds.add(b.linkedProjectId);
      const linkedProj = b.linkedProjectId ? projectMap.get(b.linkedProjectId) : null;
      items.push({
        key: `bid:${b.id}`,
        bidPackageId: b.id,
        projectId: linkedProj?.id || b.linkedProjectId || null,
        label: `${b.code} · ${b.displayName || b.baseName}${linkedProj ? ` → DA ${linkedProj.code}` : ' (Đấu thầu)'}`
      });
    }
    for (const p of projects) {
      if (!p || linkedProjIds.has(p.id) || p.sourceBidPackageId) continue;
      items.push({
        key: `proj:${p.id}`,
        bidPackageId: null,
        projectId: p.id,
        label: `${p.code} · ${p.name} (Dự án trực tiếp)`
      });
    }
    return items;
  }, [bidPackages, projects, projectMap]);

  const [entityFilter, setEntityFilter] = useState(initialEntityFilter);
  useEffect(() => {
    if (!initialEntityFilter) return;
    setEntityFilter(initialEntityFilter);
  }, [initialEntityFilter]);

  const selectedScope = useMemo(
    () => (entityFilter === 'ALL' ? null : (scopeEntities.find((s) => s.key === entityFilter) || null)),
    [entityFilter, scopeEntities]
  );

  const [scopeFilter, setScopeFilter] = useState('all'); // all | open | mine
  const [phaseFilter, setPhaseFilter] = useState('ALL'); // ALL | PRE_PROJECT | EXECUTION
  const [stepFilter, setStepFilter] = useState('ALL');
  const [viewMode, setViewMode] = useState('steps'); // steps (Tất cả công việc) | kanban (Bảng Kanban)
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [inspectingTask, setInspectingTask] = useState(null);
  const [editingTask, setEditingTask] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const [createForm, setCreateForm] = useState({
    targetScopeKey: '',
    stepCode: defaultCreateStep,
    title: '',
    description: '',
    assigneeId: '',
    secondaryAssigneeId: '',
    assigneeIds: [],
    dueDate: endOfDayDatetimeLocalVn()
  });

  const [editForm, setEditForm] = useState({
    stepCode: PROJECT_TASK_STEPS.B1,
    title: '',
    description: '',
    assigneeId: '',
    secondaryAssigneeId: '',
    assigneeIds: [],
    dueDate: '',
    status: PROJECT_TASK_STATUSES.IN_PROGRESS,
    resultNote: '',
    attachments: []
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

  const accessibleTasks = useMemo(() => {
    if (!isUnifiedWorkspace || (bidMap.size === 0 && projectMap.size === 0)) return tasks;
    return tasks.filter(
      (t) =>
        t &&
        ((t.bidPackageId && bidMap.has(t.bidPackageId)) ||
          (t.projectId && projectMap.has(t.projectId)))
    );
  }, [tasks, isUnifiedWorkspace, bidMap, projectMap]);

  const scopedTasks = useMemo(() => {
    if (!isUnifiedWorkspace) return tasks;
    if (!selectedScope) return accessibleTasks;
    return accessibleTasks.filter((t) => {
      if (selectedScope.bidPackageId && t.bidPackageId === selectedScope.bidPackageId) return true;
      if (selectedScope.projectId && t.projectId === selectedScope.projectId) return true;
      return false;
    });
  }, [tasks, isUnifiedWorkspace, selectedScope, accessibleTasks]);

  const counts = useMemo(() => {
    let open = 0;
    let inProgress = 0;
    let completed = 0;
    let mine = 0;
    for (const t of scopedTasks) {
      const assignees = getTaskAssignees(t);
      if (assignees.length === 0) open += 1;
      if (currentUser && assignees.includes(currentUser.id)) mine += 1;
      if (t.status === PROJECT_TASK_STATUSES.COMPLETED) completed += 1;
      else if (t.status === PROJECT_TASK_STATUSES.IN_PROGRESS) inProgress += 1;
    }
    return { total: scopedTasks.length, open, inProgress, completed, mine };
  }, [scopedTasks, currentUser]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedTasks.filter((t) => {
      if (!t) return false;
      const assignees = getTaskAssignees(t);
      if (scopeFilter === 'open' && assignees.length > 0) return false;
      if (scopeFilter === 'mine' && (!currentUser || !assignees.includes(currentUser.id))) return false;
      const taskPhase = t.phase || (isBiddingStepCode(t.stepCode) ? PROJECT_TASK_PHASES.PRE_PROJECT : PROJECT_TASK_PHASES.EXECUTION);
      if (phaseFilter !== 'ALL' && taskPhase !== phaseFilter) return false;
      if (stepFilter !== 'ALL' && t.stepCode !== stepFilter) return false;
      if (q) {
        const ownerName = t.assigneeId ? (userMap.get(t.assigneeId)?.fullName || '') : '';
        const bidObj = t.bidPackageId ? bidMap.get(t.bidPackageId) : null;
        const projObj = t.projectId ? projectMap.get(t.projectId) : null;
        const text = [
          t.title, t.description, t.resultNote, ownerName,
          t.bidCode, bidObj?.code, t.bidDisplayName, bidObj?.displayName,
          t.projectCode, projObj?.code, t.projectName, projObj?.name
        ].filter(Boolean).join(' ').toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [scopedTasks, scopeFilter, phaseFilter, stepFilter, searchQuery, currentUser, userMap, bidMap, projectMap]);

  const orderedFilteredTasks = useMemo(() => {
    return [...filteredTasks].sort((a, b) => {
      const idxA = STEP_ORDER.indexOf(a.stepCode);
      const idxB = STEP_ORDER.indexOf(b.stepCode);
      const safeA = idxA === -1 ? STEP_ORDER.length : idxA;
      const safeB = idxB === -1 ? STEP_ORDER.length : idxB;
      if (safeA !== safeB) return safeA - safeB;
      return (a.sortOrder || 0) - (b.sortOrder || 0);
    });
  }, [filteredTasks]);

  const pagination = usePagination(orderedFilteredTasks, {
    defaultPageSize: 20,
    resetKey: `${scopeFilter}|${phaseFilter}|${stepFilter}|${searchQuery}|${viewMode}`
  });

  const groupedByStep = useMemo(() => {
    const map = new Map(STEP_ORDER.map((s) => [s, []]));
    for (const task of pagination.pageItems) {
      if (isLegacySeededTask(task)) continue;
      const key = map.has(task.stepCode) ? task.stepCode : PROJECT_TASK_STEPS.CHUNG;
      map.get(key).push(task);
    }
    return STEP_ORDER
      .map((stepCode) => {
        const items = map.get(stepCode).sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
        const realItems = stepTrackingMap[stepCode]?.realItems || [];
        return {
          stepCode,
          label: PROJECT_TASK_STEP_LABELS[stepCode] || stepCode,
          items,
          realItems
        };
      })
      .filter((g) => {
        if (!isUnifiedWorkspace && !isStepEnabled(activeRecord, g.stepCode)) return false;
        const isPre = isBiddingStepCode(g.stepCode);
        if (phaseFilter === 'PRE_PROJECT' && !isPre) return false;
        if (phaseFilter === 'EXECUTION' && isPre) return false;
        if (stepFilter !== 'ALL' && g.stepCode !== stepFilter) return false;
        if (g.stepCode === PROJECT_TASK_STEPS.CHUNG || g.stepCode === PROJECT_TASK_STEPS.B5) {
          return g.items.length > 0;
        }
        if (!isUnifiedWorkspace && scopeFilter === 'all' && !searchQuery.trim()) {
          return true;
        }
        return g.realItems.length > 0 || g.items.length > 0;
      });
  }, [pagination.pageItems, stepTrackingMap, phaseFilter, stepFilter, scopeFilter, searchQuery, isUnifiedWorkspace, activeRecord]);

  const runSafe = async (fn) => {
    setErrorMsg('');
    try {
      await fn();
    } catch (err) {
      const msg = err?.message || 'Thao tác đầu việc thất bại.';
      setErrorMsg(msg);
      toast.error(msg);
    }
  };

  const handleOpenEdit = (task) => {
    setEditingTask(task);
    const assignees = getTaskAssignees(task);
    setEditForm({
      stepCode: task.stepCode || PROJECT_TASK_STEPS.CHUNG,
      title: task.title || '',
      description: task.description || '',
      assigneeId: assignees[0] || '',
      secondaryAssigneeId: assignees[1] || '',
      assigneeIds: assignees,
      dueDate: toDatetimeLocalVnWithDefault(task.dueDate, false),
      status: task.status || PROJECT_TASK_STATUSES.PENDING,
      resultNote: task.resultNote || '',
      attachments: Array.isArray(task.attachments) ? [...task.attachments] : []
    });
    setErrorMsg('');
  };

  const handleUploadAttachmentFile = async (file, { relativePath } = {}) => {
    try {
      const attachment = await prepareUploadedFilePayload(file, {
        uploadedBy: currentUser?.id || '',
        uploadedByName: currentUser?.fullName || '',
        relativePath: relativePath || ''
      });
      setEditForm((prev) => ({
        ...prev,
        attachments: [...(prev.attachments || []), { ...attachment, id: attachment.fileId || `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` }]
      }));
      return attachment;
    } catch (err) {
      const msg = err?.message || 'Không thể tải tệp đính kèm.';
      setErrorMsg(msg);
      toast.error(msg);
      throw err;
    }
  };

  const handleSaveCreate = async (e) => {
    e.preventDefault();
    await runSafe(async () => {
      const allowMultiCreate = createForm.stepCode === 'DT_B1' || createForm.stepCode === 'DT_B2';
      const nextIds = allowMultiCreate
        ? (Array.isArray(createForm.assigneeIds) ? createForm.assigneeIds : [])
        : (createForm.assigneeId ? [createForm.assigneeId] : []);
      const payload = {
        stepCode: createForm.stepCode,
        title: createForm.title,
        description: createForm.description,
        assigneeId: nextIds[0] || createForm.assigneeId || null,
        secondaryAssigneeId: allowMultiCreate ? (nextIds[1] || createForm.secondaryAssigneeId || null) : null,
        assigneeIds: nextIds,
        dueDate: fromDatetimeLocalToIsoVn(createForm.dueDate)
      };
      if (isUnifiedWorkspace) {
        const chosenKey = createForm.targetScopeKey
          || (entityFilter !== 'ALL' ? entityFilter : scopeEntities[0]?.key || '');
        const resolvedTarget = scopeEntities.find((s) => s.key === chosenKey);
        if (!resolvedTarget) {
          throw new Error('Cần có ít nhất 1 Gói thầu hoặc Dự án để thêm đầu việc.');
        }
        await onCreateTask(payload, resolvedTarget);
      } else {
        await onCreateTask(payload);
      }
      setShowCreateModal(false);
      setCreateForm({
        targetScopeKey: entityFilter !== 'ALL' ? entityFilter : (scopeEntities[0]?.key || ''),
        stepCode: defaultCreateStep,
        title: '',
        description: '',
        assigneeId: '',
        secondaryAssigneeId: '',
        assigneeIds: [],
        dueDate: endOfDayDatetimeLocalVn()
      });
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingTask) return;
    await runSafe(async () => {
      const allowMultiEdit = editForm.stepCode === 'DT_B1' || editForm.stepCode === 'DT_B2';
      const nextIds = allowMultiEdit
        ? (Array.isArray(editForm.assigneeIds) ? editForm.assigneeIds : [])
        : (editForm.assigneeId ? [editForm.assigneeId] : []);
      const patch = isLeader
        ? {
            stepCode: editForm.stepCode,
            title: editForm.title,
            description: editForm.description,
            assigneeId: nextIds[0] || editForm.assigneeId || null,
            secondaryAssigneeId: allowMultiEdit ? (nextIds[1] || editForm.secondaryAssigneeId || null) : null,
            assigneeIds: nextIds,
            dueDate: fromDatetimeLocalToIsoVn(editForm.dueDate),
            status: editForm.status,
            resultNote: editForm.resultNote,
            attachments: editForm.attachments
          }
        : {
            status: editForm.status,
            resultNote: editForm.resultNote,
            attachments: editForm.attachments
          };
      if (isUnifiedWorkspace) {
        await onUpdateTask(editingTask.id, patch, editingTask);
      } else {
        await onUpdateTask(editingTask.id, patch);
      }
      setEditingTask(null);
    });
  };

  const templateTargetScope = selectedScope || (scopeEntities.length > 0 ? scopeEntities[0] : null);
  const canApplyTemplateInCurrentMode = !isUnifiedWorkspace || scopeEntities.length > 0;

  const openCreateModalWithDefaults = () => {
    setErrorMsg('');
    setCreateForm((prev) => ({
      ...prev,
      targetScopeKey: entityFilter !== 'ALL' ? entityFilter : (scopeEntities[0]?.key || '')
    }));
    setShowCreateModal(true);
  };

  const resolveTaskTarget = (task) => resolveTaskExecutionTarget(
    task,
    bidPackage ? [bidPackage] : bidPackages,
    project ? [project] : projects
  );

  const handleExecuteTask = (task, precomputedTarget = null) => {
    const target = precomputedTarget || resolveTaskTarget(task);
    setInspectingTask(null);
    if (
      task?.assigneeId &&
      task.status === PROJECT_TASK_STATUSES.PENDING &&
      canEditProjectTask(currentUser, task) &&
      onUpdateTask
    ) {
      runSafe(() => (
        isUnifiedWorkspace
          ? onUpdateTask(task.id, { status: PROJECT_TASK_STATUSES.IN_PROGRESS }, task)
          : onUpdateTask(task.id, { status: PROJECT_TASK_STATUSES.IN_PROGRESS })
      ));
    }
    if (target.targetView === 'bidding' && target.stepNumber && onJumpToBiddingStep) {
      if (isUnifiedWorkspace) onJumpToBiddingStep(target.stepNumber, target.bidPackageId);
      else onJumpToBiddingStep(target.stepNumber);
      return;
    }
    if (target.targetView === 'fulfillment' && target.stepNumber && onJumpToFulfillmentStep) {
      if (isUnifiedWorkspace) onJumpToFulfillmentStep(target.stepNumber, target.projectId);
      else onJumpToFulfillmentStep(target.stepNumber);
      return;
    }
    handleOpenEdit(task);
  };

  const renderUserLabel = (u) => u?.fullName || '';

  return (
    <div className="space-y-4">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            {isUnifiedWorkspace ? 'Tổng đầu việc khả dụng' : 'Tổng đầu việc Dự án'}
          </div>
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
              {isUnifiedWorkspace
                ? 'Theo dõi công việc (Đấu thầu & Triển khai)'
                : isContractMode
                  ? `Theo dõi công việc (${activeRecord?.code || 'HĐ'}) — Chuẩn bị HĐ & Triển khai`
                  : isBidContext
                    ? `Theo dõi công việc (${bidPackage?.code || 'ĐT'}) — Đấu thầu & Triển khai`
                    : `Theo dõi công việc (${project?.code || 'DA'}) — Đấu thầu & Triển khai`}
            </h2>
            <p className="text-xs text-slate-500">
              Hiển thị trạng thái thực tế của từng bước trong 2 giai đoạn và nhân sự đang phụ trách công việc tại mỗi bước. Có thể bấm <strong>+ Thêm đầu việc</strong> để ghi chú bổ sung.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
            {onApplyTemplate && canApplyTemplateInCurrentMode && (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setShowTemplateModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-semibold cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {scopedTasks.length === 0 ? 'Nạp khung mẫu 2 Giai đoạn' : 'Bổ sung từ khung mẫu'}
              </button>
            )}
            {isContractMode && isLeader && onUpdateWorkflowSteps && (
              <button
                type="button"
                onClick={() => {
                  setDraftEnabledSteps(getEnabledStepsForRecord(activeRecord));
                  setShowStepsConfigModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs font-semibold cursor-pointer"
              >
                <Settings2 className="w-3.5 h-3.5" />
                Cấu hình bước
              </button>
            )}
            <button
              type="button"
              disabled={isUnifiedWorkspace && scopeEntities.length === 0}
              onClick={openCreateModalWithDefaults}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              Thêm đầu việc
            </button>
          </div>
        </div>

        {/* Removed Kanban tab & template seed button — Theo dõi công việc shows real step status & items */}

        {/* Filter Chips */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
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

          <div className="flex flex-wrap items-center gap-2">
            {isUnifiedWorkspace && scopeEntities.length > 0 && (
              <select
                aria-label="Lọc theo gói thầu hoặc dự án"
                value={entityFilter}
                onChange={(e) => setEntityFilter(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 max-w-[260px]"
              >
                <option value="ALL">Tất cả Gói thầu &amp; Dự án ({accessibleTasks.length})</option>
                {scopeEntities.map((s) => (
                  <option key={s.key} value={s.key}>{s.label}</option>
                ))}
              </select>
            )}

            {isUnifiedWorkspace && (
              <select
                aria-label="Lọc theo giai đoạn"
                value={phaseFilter}
                onChange={(e) => setPhaseFilter(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
              >
                <option value="ALL">Cả 2 giai đoạn</option>
                <option value={PROJECT_TASK_PHASES.PRE_PROJECT}>
                  {isContractMode ? 'GĐ1 · Chuẩn bị & Ký HĐ' : 'GĐ1 · Đấu thầu'}
                </option>
                <option value={PROJECT_TASK_PHASES.EXECUTION}>GĐ2 · Triển khai</option>
              </select>
            )}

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

      {/* Task Views: Kanban Board vs Grouped by Step */}
      {viewMode === 'kanban' ? (
        <TaskKanbanBoard
          tasks={filteredTasks}
          userMap={userMap}
          bidMap={bidMap}
          projectMap={projectMap}
          currentUser={currentUser}
          isLeader={isLeader}
          isUnifiedWorkspace={isUnifiedWorkspace}
          onInspectTask={(task) => setInspectingTask(task)}
          onExecuteTask={(task) => handleExecuteTask(task)}
          onClaimTask={
            onClaimTask
              ? (task) => runSafe(() => (isUnifiedWorkspace ? onClaimTask(task.id, task) : onClaimTask(task.id)))
              : null
          }
          onUnclaimTask={(task) =>
            runSafe(() => (
              isUnifiedWorkspace
                ? onUpdateTask(task.id, { assigneeId: null, status: PROJECT_TASK_STATUSES.PENDING }, task)
                : onUpdateTask(task.id, { assigneeId: null, status: PROJECT_TASK_STATUSES.PENDING })
            ))
          }
          onUpdateStatus={(task, nextStatus) =>
            runSafe(() => (
              isUnifiedWorkspace
                ? onUpdateTask(task.id, { status: nextStatus }, task)
                : onUpdateTask(task.id, { status: nextStatus })
            ))
          }
          onOpenProject={onOpenProject}
          onQuickAdd={openCreateModalWithDefaults}
        />
      ) : groupedByStep.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-xl p-8 text-center text-xs text-slate-500">
          Không có đầu việc nào khớp bộ lọc hiện tại.
          {tasks.length === 0 && ' Hãy bấm "Nạp khung mẫu 2 Giai đoạn" hoặc "Thêm đầu việc".'}
        </div>
      ) : (
        (() => {
          const isSoftLockedG2 = !isUnifiedWorkspace && !executionUnlocked;
          const renderStepGroup = (group) => {
            const dtNumMatch = /^DT_B([1-4])$/.exec(group.stepCode);
            const dtNum = dtNumMatch ? Number(dtNumMatch[1]) : null;
            const stepNumMatch = /^B([1-5])$/.exec(group.stepCode);
            const stepNum = stepNumMatch ? Number(stepNumMatch[1]) : null;
            const isPreGroup = Boolean(dtNum);
            const groupSoftLocked = isSoftLockedG2 && !isPreGroup;
            const liveStepInfo = stepTrackingMap[group.stepCode] || null;
            const liveToneCls = liveStepInfo?.status?.tone === 'emerald'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : liveStepInfo?.status?.tone === 'blue'
                ? 'bg-blue-50 text-blue-700 border-blue-200'
                : 'bg-slate-100 text-slate-600 border-slate-200';

            return (
              <div key={group.stepCode} className={`bg-white border rounded-xl overflow-hidden shadow-xs ${groupSoftLocked ? 'border-amber-200/90' : 'border-slate-200'}`}>
                <div className={`px-3.5 py-2 border-b flex flex-wrap items-center justify-between gap-2 ${groupSoftLocked ? 'bg-amber-50/60 border-amber-200/80' : 'bg-slate-50 border-slate-200'}`}>
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white text-[10px] font-bold shrink-0">
                      {group.stepCode}
                    </span>
                    <span className="text-xs font-bold text-slate-900 truncate">{group.label}</span>
                    {liveStepInfo?.status && (
                      <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${liveToneCls}`}>
                        {liveStepInfo.status.label}
                      </span>
                    )}
                    <span className="text-[11px] text-slate-500 shrink-0">({group.items.length})</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {isContractMode && isLeader && onUpdateWorkflowSteps && group.stepCode !== PROJECT_TASK_STEPS.CHUNG && (
                      <button
                        type="button"
                        title={`Xóa bước ${group.label} khỏi hợp đồng`}
                        aria-label={`Xóa bước ${group.stepCode}`}
                        onClick={async () => {
                          const currentSteps = getEnabledStepsForRecord(activeRecord);
                          if (currentSteps.length <= 1) {
                            toast?.('Phải giữ lại ít nhất 1 bước trong hợp đồng.', 'warning');
                            return;
                          }
                          const hasData = hasStepRealData(group.stepCode, {
                            bidPackage,
                            procurements,
                            deliveries,
                            constructions,
                            acceptance
                          });
                          const ok = await confirm({
                            title: `Bỏ bước "${group.label}"`,
                            message: hasData
                              ? `Bước "${group.label}" đã có dữ liệu thật. Khi bỏ bước, hệ thống sẽ ẨN bước khỏi quy trình (dữ liệu cũ vẫn được giữ nguyên để có thể bật lại qua "Cấu hình bước"). Tiếp tục bỏ bước này?`
                              : `Xác nhận bỏ bước "${group.label}" khỏi hợp đồng này? (Có thể bật lại bất cứ lúc nào qua nút "Cấu hình bước".)`,
                            confirmLabel: 'Xóa bước'
                          });
                          if (!ok) return;
                          await runSafe(async () => {
                            const nextSteps = removeEnabledStep(currentSteps, group.stepCode, 'contract');
                            await onUpdateWorkflowSteps(nextSteps);
                          });
                        }}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 text-[11px] font-semibold cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                        Xóa bước
                      </button>
                    )}
                    {dtNum && onJumpToBiddingStep && (selectedScope || !isUnifiedWorkspace || group.items.some((x) => x.bidPackageId)) && (
                      <button
                        type="button"
                        onClick={() => (
                          isUnifiedWorkspace
                            ? onJumpToBiddingStep(dtNum, selectedScope?.bidPackageId || group.items.find((x) => x.bidPackageId)?.bidPackageId)
                            : onJumpToBiddingStep(dtNum)
                        )}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-indigo-200 bg-white hover:bg-indigo-50 text-indigo-700 text-[11px] font-semibold cursor-pointer shrink-0"
                      >
                        Đi đến bước này
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                    {stepNum && onJumpToFulfillmentStep && !groupSoftLocked && (selectedScope?.projectId || !isUnifiedWorkspace || group.items.some((x) => x.projectId)) && (
                      <button
                        type="button"
                        onClick={() => (
                          isUnifiedWorkspace
                            ? onJumpToFulfillmentStep(stepNum, selectedScope?.projectId || group.items.find((x) => x.projectId)?.projectId)
                            : onJumpToFulfillmentStep(stepNum)
                        )}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-blue-200 bg-white hover:bg-blue-50 text-blue-700 text-[11px] font-semibold cursor-pointer shrink-0"
                      >
                        Đi đến bước này
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                {liveStepInfo && (
                  <div className="px-3.5 py-2 bg-slate-50/50 border-b border-slate-100 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
                      <Users className="w-3 h-3 text-slate-500" />
                      Nhân sự trong bước:
                    </span>
                    {liveStepInfo.participants.length > 0 ? (
                      liveStepInfo.participants.map((p, pIdx) => (
                        <span
                          key={`${group.stepCode}-p-${pIdx}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700"
                        >
                          <strong>{p.name}</strong>
                          <span className="text-slate-400">·</span>
                          <span>{p.role}</span>
                        </span>
                      ))
                    ) : (
                      <span className="text-slate-400 italic">Chưa có nhân sự tham gia bước này</span>
                    )}
                  </div>
                )}

                <div className="divide-y divide-slate-100">
                  {(group.realItems || []).length === 0 && group.items.length === 0 && (
                    <div className="px-3.5 py-3 text-[11px] text-slate-400 italic bg-white">
                      Chưa phát sinh phiếu/đơn hoặc đầu việc nào trong bước này.
                    </div>
                  )}
                  {(group.realItems || []).map((rItem) => {
                    const rTone = rItem.status?.tone === 'emerald'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : rItem.status?.tone === 'blue'
                        ? 'bg-blue-50 text-blue-700 border-blue-200'
                        : 'bg-slate-100 text-slate-600 border-slate-200';
                    return (
                      <div key={rItem.id} className="p-3 space-y-1 bg-white hover:bg-slate-50/70">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            {rItem.code && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] font-bold text-slate-700">
                                {rItem.code}
                              </span>
                            )}
                            <span className="text-xs font-bold text-slate-900">{rItem.title}</span>
                          </div>
                          {rItem.status && (
                            <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold shrink-0 ${rTone}`}>
                              {rItem.status.label}
                            </span>
                          )}
                        </div>
                        {rItem.meta && (
                          <p className="text-[11px] text-slate-600 leading-relaxed">{rItem.meta}</p>
                        )}
                      </div>
                    );
                  })}

                  {group.items.map((task) => {
                    const st = STATUS_META[task.status] || STATUS_META.pending;
                    const assignee = task.assigneeId ? userMap.get(task.assigneeId) : null;
                    const editable = canEditProjectTask(currentUser, task);
                    const isUnclaimed = !task.assigneeId;
                    const staffLocked = groupSoftLocked && !isLeader;
                    const taskBid = task.bidPackageId ? bidMap.get(task.bidPackageId) : null;
                    const taskProj = task.projectId ? projectMap.get(task.projectId) : null;

                    return (
                      <div key={task.id} className="p-3 space-y-2 hover:bg-slate-50/70">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setInspectingTask(task)}
                              className="text-xs font-bold text-slate-900 hover:text-blue-700 text-left cursor-pointer hover:underline"
                            >
                              {task.title}
                            </button>
                            <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${st.cls}`}>
                              {st.label}
                            </span>
                            {isUnclaimed ? (
                              <span className="px-2 py-0.5 rounded-full border border-amber-200 bg-amber-50 text-amber-800 text-[10px] font-semibold">
                                Chờ nhận việc
                              </span>
                            ) : !isLeader && (
                              <span
                                className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${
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
                                <Clock className="w-3 h-3" /> {formatVnDateTime(task.dueDate)}
                              </span>
                            )}
                          </div>

                          {isUnifiedWorkspace && (task.bidPackageId || task.projectId) && (
                            <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
                              {task.bidPackageId && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-50/70 text-indigo-800 border border-indigo-200/60">
                                  <Gavel className="w-2.5 h-2.5" />
                                  {task.bidDisplayName || taskBid?.displayName || task.bidCode || taskBid?.code || task.bidPackageId}
                                </span>
                              )}
                              {task.projectId && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-50/70 text-sky-800 border border-sky-200/60">
                                  <FolderKanban className="w-2.5 h-2.5" />
                                  {task.projectName || taskProj?.name || task.projectCode || taskProj?.code || task.projectId}
                                </span>
                              )}
                            </div>
                          )}

                          {task.description && (
                            <p className="text-[11px] text-slate-600 leading-relaxed">{task.description}</p>
                          )}

                          {task.resultNote && (
                            <div className="flex items-start gap-1.5 text-[11px] text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1">
                              <NotebookPen className="w-3 h-3 text-blue-600 shrink-0 mt-0.5" />
                              <div><strong>Ghi chú / Kết quả:</strong> {task.resultNote}</div>
                            </div>
                          )}

                          {Array.isArray(task.attachments) && task.attachments.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              {task.attachments.map((att, idx) => (
                                <button
                                  key={att.id || att.fileId || idx}
                                  type="button"
                                  onClick={() => openFile(att)}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 hover:bg-blue-50 border border-slate-200 text-[10px] text-slate-700 cursor-pointer"
                                >
                                  <Paperclip className="w-2.5 h-2.5" />
                                  {att.fileName || att.originalFileName || 'Tài liệu'}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Compact Read-Only Tracking Footer (only navigation + leader delete) */}
                        {(isUnifiedWorkspace || (isLeader && onDeleteTask)) && (
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-100/80">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {isUnifiedWorkspace && task.bidPackageId && !task.projectId && onOpenBidPackage && (
                                <button
                                  type="button"
                                  onClick={() => onOpenBidPackage(task.bidPackageId)}
                                  className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-700 cursor-pointer"
                                >
                                  Mở Gói thầu <ArrowUpRight className="w-3 h-3" />
                                </button>
                              )}
                              {isUnifiedWorkspace && task.projectId && onOpenProject && (
                                <button
                                  type="button"
                                  onClick={() => onOpenProject(task.projectId)}
                                  className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-700 cursor-pointer"
                                >
                                  Mở Dự án <ArrowUpRight className="w-3 h-3" />
                                </button>
                              )}
                            </div>

                            {isLeader && onDeleteTask && (
                              <button
                                type="button"
                                aria-label={`Xóa đầu việc ${task.title}`}
                                onClick={async () => {
                                  const ok = await confirm({
                                    title: 'Xác nhận xóa đầu việc',
                                    message: `Bạn có chắc chắn muốn xóa đầu việc "${task.title}"? Thao tác này không thể hoàn tác.`
                                  });
                                  if (!ok) return;
                                  runSafe(() => (isUnifiedWorkspace ? onDeleteTask(task.id, task) : onDeleteTask(task.id)));
                                }}
                                className="p-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          };

          if (!isUnifiedWorkspace) {
            const preGroups = groupedByStep.filter((g) => isBiddingStepCode(g.stepCode));
            const execGroups = groupedByStep.filter((g) => !isBiddingStepCode(g.stepCode));

            return (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
                {/* LEFT COLUMN: GĐ1 ĐẤU THẦU */}
                <section className="space-y-3 rounded-2xl border border-indigo-200/80 bg-indigo-50/30 p-3.5">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-indigo-200/70">
                    <div className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
                        <Gavel className="w-3.5 h-3.5" />
                      </span>
                      <div>
                        <h3 className="text-xs font-bold text-indigo-950">
                          {isContractMode ? 'GĐ1: Chuẩn bị & Ký HĐ' : 'GĐ1: Đấu thầu (DT_B1–DT_B4)'}
                        </h3>
                        <p className="text-[11px] text-indigo-700/80">
                          {preGroups.reduce((s, g) => s + (g.realItems?.length || 0) + g.items.length, 0)} mục theo dõi
                        </p>
                      </div>
                    </div>
                  </div>
                  {preGroups.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-indigo-200 bg-white/70 p-6 text-center text-xs text-slate-500">
                      {isContractMode ? 'Không có bước GĐ1 nào được chọn.' : 'Không có đầu việc Đấu thầu nào.'}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {preGroups.map(renderStepGroup)}
                    </div>
                  )}
                </section>

                {/* RIGHT COLUMN: GĐ2 TRIỂN KHAI (SOFT LOCK WHEN GĐ1 NOT SIGNED) */}
                <section className={`space-y-3 rounded-2xl border p-3.5 ${isSoftLockedG2 ? 'border-amber-300 bg-amber-50/30' : 'border-sky-200/80 bg-sky-50/30'}`}>
                  <div className={`flex flex-wrap items-center justify-between gap-2 pb-2 border-b ${isSoftLockedG2 ? 'border-amber-200' : 'border-sky-200/70'}`}>
                    <div className="flex items-center gap-2">
                      <span className={`w-7 h-7 rounded-lg text-white flex items-center justify-center shrink-0 ${isSoftLockedG2 ? 'bg-amber-500' : 'bg-sky-600'}`}>
                        {isSoftLockedG2 ? <Lock className="w-3.5 h-3.5" /> : <FolderKanban className="w-3.5 h-3.5" />}
                      </span>
                      <div>
                        <h3 className={`text-xs font-bold ${isSoftLockedG2 ? 'text-amber-950' : 'text-sky-950'}`}>
                          GĐ2: Triển khai (B1–B4)
                        </h3>
                        <p className={`text-[11px] ${isSoftLockedG2 ? 'text-amber-800' : 'text-sky-700/80'}`}>
                          {execGroups.reduce((s, g) => s + (g.realItems?.length || 0) + g.items.length, 0)} mục theo dõi
                        </p>
                      </div>
                    </div>
                    {isSoftLockedG2 && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-900 text-[10px] font-bold">
                        <Lock className="w-2.5 h-2.5" />
                        Đang khóa mềm
                      </span>
                    )}
                  </div>

                  {isSoftLockedG2 && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900 flex items-start gap-2">
                      <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                      <span>
                        GĐ1 chưa ký hợp đồng — <strong>{isLeader ? 'Admin vẫn có thể gán người chuẩn bị trước' : 'đang chờ GĐ1 hoàn tất để mở khóa nhận việc'}.</strong>
                      </span>
                    </div>
                  )}

                  {execGroups.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-sky-200 bg-white/70 p-6 text-center text-xs text-slate-500">
                      Không có đầu việc Triển khai nào.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {execGroups.map(renderStepGroup)}
                    </div>
                  )}
                </section>
              </div>
            );
          }

          return (
            <div className="space-y-4">
              {groupedByStep.map(renderStepGroup)}
              <PaginationBar
                {...pagination}
                itemLabel="đầu việc"
                onPageChange={pagination.setPage}
                onPageSizeChange={pagination.setPageSize}
              />
            </div>
          );
        })()
      )}

      {/* Modal: Create Task (Leader) */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form onSubmit={handleSaveCreate} className="w-full max-w-lg bg-white rounded-xl p-5 space-y-3 shadow-xl border border-slate-200">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {isUnifiedWorkspace ? 'Thêm đầu việc mới (Gói thầu / Dự án)' : 'Thêm đầu việc mới cho Dự án'}
              </h3>
              <button type="button" onClick={() => setShowCreateModal(false)} className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            {isUnifiedWorkspace && (
              <div className="text-xs">
                <label className="block font-semibold text-slate-700 mb-1">Gắn vào Gói thầu / Dự án <span className="text-rose-500">*</span></label>
                <select
                  aria-label="Gắn vào Gói thầu hoặc Dự án"
                  required
                  value={createForm.targetScopeKey}
                  onChange={(e) => setCreateForm({ ...createForm, targetScopeKey: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 bg-white"
                >
                  {scopeEntities.map((s) => (
                    <option key={s.key} value={s.key}>{s.label}</option>
                  ))}
                </select>
              </div>
            )}
            <div className="text-xs">
              <label className="block font-semibold text-slate-700 mb-1">Thuộc Bước <span className="text-rose-500">*</span></label>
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {createForm.stepCode === 'DT_B1' || createForm.stepCode === 'DT_B2'
                  ? 'Người thực hiện (có thể chọn nhiều người)'
                  : 'Người thực hiện (hoặc bỏ trống)'}
              </label>
              {createForm.stepCode === 'DT_B1' || createForm.stepCode === 'DT_B2' ? (
                <TaskAssigneeTabs
                  users={activeUsers}
                  assigneeIds={createForm.assigneeIds}
                  onChangeAssigneeIds={(ids) => setCreateForm((prev) => ({
                    ...prev,
                    assigneeIds: ids,
                    assigneeId: ids[0] || '',
                    secondaryAssigneeId: ids[1] || ''
                  }))}
                  renderUserLabel={renderUserLabel}
                />
              ) : (
                <select
                  value={createForm.assigneeId}
                  onChange={(e) => setCreateForm({
                    ...createForm,
                    assigneeId: e.target.value,
                    secondaryAssigneeId: '',
                    assigneeIds: e.target.value ? [e.target.value] : []
                  })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 bg-white text-xs"
                >
                  <option value="">-- Để trống (Chờ nhận việc) --</option>
                  {activeUsers.map((u) => (
                    <option key={u.id} value={u.id}>{renderUserLabel(u)}</option>
                  ))}
                </select>
              )}
            </div>
            <div className="text-xs">
              <label className="block font-semibold text-slate-700 mb-1">Tên đầu việc <span className="text-rose-500">*</span></label>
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
              <label className="block font-semibold text-slate-700 mb-1">Hạn dự kiến (Ngày &amp; giờ)</label>
              <DateTimeInput
                ariaLabel="Hạn dự kiến"
                defaultTime="endOfDay"
                value={createForm.dueDate}
                onChange={(val) => setCreateForm({ ...createForm, dueDate: val })}
                className="border-slate-300"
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
                <div className="text-xs">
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
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {editForm.stepCode === 'DT_B1' || editForm.stepCode === 'DT_B2'
                      ? 'Người thực hiện (có thể chọn nhiều người)'
                      : 'Người thực hiện'}
                  </label>
                  {editForm.stepCode === 'DT_B1' || editForm.stepCode === 'DT_B2' ? (
                    <TaskAssigneeTabs
                      users={activeUsers}
                      assigneeIds={editForm.assigneeIds}
                      onChangeAssigneeIds={(ids) => setEditForm((prev) => ({
                        ...prev,
                        assigneeIds: ids,
                        assigneeId: ids[0] || '',
                        secondaryAssigneeId: ids[1] || ''
                      }))}
                      renderUserLabel={renderUserLabel}
                    />
                  ) : (
                    <select
                      value={editForm.assigneeId}
                      onChange={(e) => setEditForm({
                        ...editForm,
                        assigneeId: e.target.value,
                        secondaryAssigneeId: '',
                        assigneeIds: e.target.value ? [e.target.value] : []
                      })}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 bg-white text-xs"
                    >
                      <option value="">-- Chờ nhận việc --</option>
                      {activeUsers.map((u) => (
                        <option key={u.id} value={u.id}>{renderUserLabel(u)}</option>
                      ))}
                    </select>
                  )}
                </div>
                <div className="text-xs">
                  <label className="block font-semibold text-slate-700 mb-1">Tên đầu việc <span className="text-rose-500">*</span></label>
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
                    <label className="block font-semibold text-slate-700 mb-1">Hạn dự kiến (Ngày &amp; giờ)</label>
                    <DateTimeInput
                      ariaLabel="Hạn dự kiến"
                      defaultTime="endOfDay"
                      value={editForm.dueDate}
                      onChange={(val) => setEditForm({ ...editForm, dueDate: val })}
                      className="border-slate-300"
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

            <div className="text-xs space-y-2">
              <div className="font-semibold text-slate-700">File minh chứng đính kèm ({editForm.attachments.length})</div>
              <SmartFileUploader
                buttonLabel="Tải file lên"
                existingFiles={editForm.attachments}
                onUploadFile={handleUploadAttachmentFile}
              />
              {editForm.attachments.length > 0 && (
                <AttachmentFolderTree
                  files={editForm.attachments}
                  onOpenFile={openFileViewer}
                  onRemoveFile={(target) =>
                    setEditForm((prev) => ({
                      ...prev,
                      attachments: prev.attachments.filter((att) => (att.id || att.fileId || att.fileName) !== (target.id || target.fileId || target.fileName))
                    }))
                  }
                />
              )}
            </div>

              <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingTask(null)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs cursor-pointer">Hủy</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer">Lưu cập nhật</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Template Preview & Selection (2 Phases) */}
      <TaskTemplateModal
        isOpen={showTemplateModal}
        onClose={() => setShowTemplateModal(false)}
        isUnifiedWorkspace={isUnifiedWorkspace}
        scopeEntities={scopeEntities}
        defaultScopeKey={entityFilter !== 'ALL' ? entityFilter : (templateTargetScope?.key || '')}
        defaultIncludeBidding={Boolean(bidPackage || project?.sourceBidPackageId)}
        allTasks={tasks}
        users={users}
        onConfirmApply={async (payload, chosenScope) => {
          setErrorMsg('');
          if (isUnifiedWorkspace) {
            await onApplyTemplate(payload, chosenScope);
            if (chosenScope?.key) {
              setEntityFilter(chosenScope.key);
            }
          } else {
            await onApplyTemplate(payload);
          }
          setPhaseFilter('ALL');
          setStepFilter('ALL');
          setScopeFilter('all');
        }}
      />

      {/* Modal: Inspect Task Detail & Execute Action */}
      <TaskDetailModal
        task={inspectingTask}
        currentUser={currentUser}
        userMap={userMap}
        bidMap={bidMap}
        projectMap={projectMap}
        executionTarget={inspectingTask ? resolveTaskTarget(inspectingTask) : null}
        onClose={() => setInspectingTask(null)}
        onExecuteTask={(task, target) => handleExecuteTask(task, target)}
        onClaimTask={
          onClaimTask
            ? (task) => runSafe(() => (isUnifiedWorkspace ? onClaimTask(task.id, task) : onClaimTask(task.id)))
            : null
        }
        onOpenEdit={(task) => handleOpenEdit(task)}
        onOpenFile={(att) => openFile(att)}
      />

      {showStepsConfigModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-white rounded-xl p-5 space-y-4 shadow-xl border border-slate-200">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Cấu hình bước áp dụng cho Hợp đồng</h3>
              <button
                type="button"
                onClick={() => setShowStepsConfigModal(false)}
                className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
                aria-label="Đóng cấu hình bước"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Bỏ tích bước nào sẽ <strong>ẩn</strong> bước đó khỏi quy trình (dữ liệu cũ nếu có vẫn được giữ nguyên). Bạn có thể bật lại bất cứ lúc nào.
            </p>
            <WorkflowStepsSelector
              selectedSteps={draftEnabledSteps}
              onChange={setDraftEnabledSteps}
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowStepsConfigModal(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={savingSteps || draftEnabledSteps.length === 0}
                onClick={async () => {
                  setSavingSteps(true);
                  try {
                    await onUpdateWorkflowSteps?.(draftEnabledSteps);
                    setShowStepsConfigModal(false);
                  } finally {
                    setSavingSteps(false);
                  }
                }}
                className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {savingSteps ? 'Đang lưu...' : 'Lưu cấu hình bước'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
