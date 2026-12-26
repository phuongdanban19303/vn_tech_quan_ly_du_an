import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Eye,
  FileCheck2,
  FileText,
  FolderKanban,
  Paperclip,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useFileViewer } from '../contexts/FileViewerContext.jsx';
import { useToast } from '../contexts/ToastContext.jsx';
import { useConfirm } from '../contexts/ConfirmContext.jsx';
import { isLeader as checkIsLeader } from '../domain/auth-rbac.js';
import {
  DOC_DEADLINE_STATUSES,
  DOC_UPLOAD_STATUSES,
  PROJECT_DOC_TYPE_LABELS,
  evaluateDocumentStatus,
  getLocalTodayIso,
  summarizeProjectDocuments
} from '../domain/project-documents.js';
import { PROJECT_TASK_STEP_LABELS, PROJECT_TASK_STEPS } from '../domain/project-tasks.js';
import { prepareUploadedFilePayload } from '../utils/fileStorage.js';
import { filterProjectScopedDocs } from '../utils/workspaceContext.js';
import { formatVnDateTime } from '../utils/biddingFormatters.js';
import SmartFileUploader from '../components/Common/SmartFileUploader.jsx';
import PaginationBar from '../components/Common/PaginationBar.jsx';
import { usePagination } from '../hooks/usePagination.js';

const STEP_OPTIONS = [
  PROJECT_TASK_STEPS.DT_B1,
  PROJECT_TASK_STEPS.DT_B2,
  PROJECT_TASK_STEPS.DT_B3,
  PROJECT_TASK_STEPS.DT_B4,
  PROJECT_TASK_STEPS.B1,
  PROJECT_TASK_STEPS.B2,
  PROJECT_TASK_STEPS.B3,
  PROJECT_TASK_STEPS.B4,
  PROJECT_TASK_STEPS.B5,
  PROJECT_TASK_STEPS.CHUNG
];

export default function ProjectDocumentsPage({
  documents = [],
  projects = [],
  bidPackages = [],
  scopedEntity = null,
  users = [],
  searchQuery = '',
  loading = false,
  todayIso = getLocalTodayIso(),
  onRefreshDocuments,
  onCreateDocument,
  onUpdateDocument,
  onDeleteDocument,
  onJumpToLocation
}) {
  const { currentUser } = useAuth();
  const { openFileViewer } = useFileViewer();
  const { toast } = useToast();
  const confirm = useConfirm();
  const isLeader = checkIsLeader(currentUser);

  const projectMap = useMemo(() => new Map((projects || []).map((p) => [p.id, p])), [projects]);
  const bidMap = useMemo(() => new Map((bidPackages || []).map((b) => [b.id, b])), [bidPackages]);
  const userMap = useMemo(() => new Map((users || []).map((u) => [u.id, u])), [users]);
  const activeUsers = useMemo(() => (users || []).filter((u) => u && u.active !== false), [users]);

  const [projectFilter, setProjectFilter] = useState('ALL');
  const [phaseFilter, setPhaseFilter] = useState('ALL');
  const [stepFilter, setStepFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL'); // ALL | PENDING | UPLOADED | OVERDUE | LATE

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createForm, setCreateForm] = useState({
    targetKey: '',
    stepCode: PROJECT_TASK_STEPS.B1,
    docType: 'CO',
    title: '',
    assigneeId: '',
    dueDate: ''
  });

  const [uploadTargetDoc, setUploadTargetDoc] = useState(null);
  const [uploadLateReason, setUploadLateReason] = useState('');
  const [uploadFileObj, setUploadFileObj] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const targetEntities = useMemo(() => {
    const list = [];
    for (const p of projects || []) {
      if (!p) continue;
      list.push({ key: `proj:${p.id}`, projectId: p.id, bidPackageId: null, label: `${p.code} · ${p.name}` });
    }
    for (const b of bidPackages || []) {
      if (!b) continue;
      list.push({ key: `bid:${b.id}`, projectId: null, bidPackageId: b.id, label: `${b.code} · ${b.displayName || b.baseName} (Đấu thầu)` });
    }
    return list;
  }, [projects, bidPackages]);

  const scopedDocs = useMemo(() => {
    const baseDocs = scopedEntity ? filterProjectScopedDocs(documents || [], scopedEntity) : (documents || []);
    const q = searchQuery.trim().toLowerCase();
    return baseDocs
      .filter((doc) => {
        if (!doc) return false;
        if (!scopedEntity && projectFilter !== 'ALL') {
          if (projectFilter.startsWith('proj:') && doc.projectId !== projectFilter.slice(5)) return false;
          if (projectFilter.startsWith('bid:') && doc.bidPackageId !== projectFilter.slice(4)) return false;
        }
        const phase = doc.phase || (String(doc.stepCode || '').startsWith('DT_') ? 'PRE_PROJECT' : 'EXECUTION');
        if (phaseFilter !== 'ALL' && phase !== phaseFilter) return false;
        if (stepFilter !== 'ALL' && doc.stepCode !== stepFilter) return false;

        if (q) {
          const proj = doc.projectId ? projectMap.get(doc.projectId) : null;
          const bid = doc.bidPackageId ? bidMap.get(doc.bidPackageId) : null;
          const owner = doc.assigneeId ? userMap.get(doc.assigneeId) : null;
          const text = [doc.title, doc.docType, doc.lateReason, proj?.code, proj?.name, bid?.code, owner?.fullName]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!text.includes(q)) return false;
        }
        return true;
      })
      .map((doc) => ({ doc, ev: evaluateDocumentStatus(doc, todayIso) }));
  }, [documents, scopedEntity, projectFilter, phaseFilter, stepFilter, searchQuery, todayIso, projectMap, bidMap, userMap]);

  const filteredDocs = useMemo(() => {
    if (statusFilter === 'ALL') return scopedDocs;
    return scopedDocs.filter(({ ev }) => {
      if (statusFilter === 'PENDING') return ev.uploadStatus === DOC_UPLOAD_STATUSES.PENDING;
      if (statusFilter === 'UPLOADED') return ev.uploadStatus === DOC_UPLOAD_STATUSES.UPLOADED;
      if (statusFilter === 'OVERDUE') return ev.deadlineStatus === DOC_DEADLINE_STATUSES.OVERDUE;
      if (statusFilter === 'LATE') return ev.deadlineStatus === DOC_DEADLINE_STATUSES.LATE;
      return true;
    });
  }, [scopedDocs, statusFilter]);

  const pagination = usePagination(filteredDocs, {
    defaultPageSize: 10,
    resetKey: `${projectFilter}|${phaseFilter}|${stepFilter}|${statusFilter}|${searchQuery}`
  });

  const summary = useMemo(
    () => summarizeProjectDocuments(scopedDocs.map((x) => x.doc), todayIso),
    [scopedDocs, todayIso]
  );

  const handleOpenUploadModal = (doc, ev) => {
    setUploadTargetDoc({ doc, isOverdue: ev.deadlineStatus === DOC_DEADLINE_STATUSES.OVERDUE, overdueDays: ev.overdueDays });
    setUploadLateReason(doc.lateReason || '');
    setUploadFileObj(null);
  };

  const handleUploadSingleDocFile = async (file, { relativePath } = {}) => {
    if (!uploadTargetDoc || !onUpdateDocument) return null;
    const payload = await prepareUploadedFilePayload(file, {
      uploadedBy: currentUser?.id || '',
      uploadedByName: currentUser?.fullName || '',
      relativePath: relativePath || ''
    });
    await onUpdateDocument(uploadTargetDoc.doc.id, {
      file: payload,
      uploadedAt: new Date().toISOString(),
      lateReason: uploadLateReason.trim()
    });
    setUploadFileObj(payload);
    return payload;
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!onCreateDocument) return;
    const chosenKey = createForm.targetKey || targetEntities[0]?.key || '';
    const target = targetEntities.find((t) => t.key === chosenKey);
    if (!target) {
      toast.error('Cần có ít nhất 1 Dự án hoặc Gói thầu.');
      return;
    }
    setSubmitting(true);
    try {
      await onCreateDocument({
        projectId: target.projectId,
        bidPackageId: target.bidPackageId,
        stepCode: createForm.stepCode,
        phase: String(createForm.stepCode).startsWith('DT_') ? 'PRE_PROJECT' : 'EXECUTION',
        docType: createForm.docType,
        title: createForm.title.trim(),
        assigneeId: createForm.assigneeId || null,
        dueDate: createForm.dueDate || null
      });
      toast.success('Đã thêm đầu mục tài liệu mới.');
      setShowCreateModal(false);
      setCreateForm({
        targetKey: '',
        stepCode: PROJECT_TASK_STEPS.B1,
        docType: 'CO',
        title: '',
        assigneeId: '',
        dueDate: ''
      });
    } catch (err) {
      toast.error(err?.message || 'Không thể thêm đầu mục tài liệu.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Overview Report KPI Cards (clickable to filter) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setStatusFilter('ALL')}
          className={`text-left bg-white border rounded-xl p-3.5 cursor-pointer transition-all ${
            statusFilter === 'ALL' ? 'border-slate-900 ring-2 ring-slate-900/10' : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Đã tải lên / Tổng số</div>
          <div className="text-xl font-bold text-slate-900 mt-0.5 tabular-nums">
            {summary.uploadedCount} / {summary.total}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Tất cả hồ sơ theo bộ lọc</div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter((prev) => (prev === 'PENDING' ? 'ALL' : 'PENDING'))}
          className={`text-left bg-white border bg-amber-50/40 rounded-xl p-3.5 cursor-pointer transition-all ${
            statusFilter === 'PENDING' ? 'border-amber-500 ring-2 ring-amber-500/20' : 'border-amber-200 hover:border-amber-400'
          }`}
        >
          <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-700">Tồn đọng (Chưa nộp)</div>
          <div className="text-xl font-bold text-amber-800 mt-0.5 tabular-nums">{summary.pendingCount} file</div>
          <div className="text-[11px] text-amber-700 mt-0.5">Bấm để lọc file tồn đọng</div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter((prev) => (prev === 'OVERDUE' ? 'ALL' : 'OVERDUE'))}
          className={`text-left bg-white border bg-rose-50/40 rounded-xl p-3.5 cursor-pointer transition-all ${
            statusFilter === 'OVERDUE' ? 'border-rose-500 ring-2 ring-rose-500/20' : 'border-rose-200 hover:border-rose-400'
          }`}
        >
          <div className="text-[11px] font-semibold uppercase tracking-wide text-rose-700">Đang bị quá hạn</div>
          <div className="text-xl font-bold text-rose-700 mt-0.5 tabular-nums">{summary.overduePendingCount} file</div>
          <div className="text-[11px] text-rose-600 mt-0.5">Bấm để lọc file quá hạn</div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter((prev) => (prev === 'UPLOADED' ? 'ALL' : 'UPLOADED'))}
          className={`text-left bg-white border bg-emerald-50/40 rounded-xl p-3.5 cursor-pointer transition-all ${
            statusFilter === 'UPLOADED' ? 'border-emerald-500 ring-2 ring-emerald-500/20' : 'border-emerald-200 hover:border-emerald-400'
          }`}
        >
          <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">Đã hoàn thành</div>
          <div className="text-sm font-bold text-emerald-800 mt-1 tabular-nums">
            {summary.completedOnTimeCount} đúng hạn · {summary.completedLateCount} trễ hạn
          </div>
          <div className="text-[11px] text-emerald-700 mt-0.5">Bấm để lọc file đã tải lên</div>
        </button>
      </div>

      {/* Header & Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <FileText className="w-4 h-4 text-blue-600" />
              Quản lý Tài liệu Dự án (Theo Giai đoạn &amp; Bước)
            </h2>
            <p className="text-xs text-slate-500">
              Theo dõi hồ sơ CO, CQ, Hóa đơn, Biên bản từng bước; cảnh báo quá hạn, ghi nhận lý do trễ và nhảy thẳng tới vị trí trong dự án.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {onRefreshDocuments && (
              <button
                type="button"
                onClick={onRefreshDocuments}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                Làm mới
              </button>
            )}
            {onCreateDocument && (
              <button
                type="button"
                onClick={() => {
                  setCreateForm((prev) => ({ ...prev, targetKey: targetEntities[0]?.key || '' }));
                  setShowCreateModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Thêm tài liệu
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {!scopedEntity && (
            <select
              aria-label="Lọc theo Dự án"
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="ALL">Tất cả Dự án / Gói thầu</option>
              {targetEntities.map((t) => (
                <option key={t.key} value={t.key}>{t.label}</option>
              ))}
            </select>
          )}

          <select
            aria-label="Lọc theo Giai đoạn"
            value={phaseFilter}
            onChange={(e) => setPhaseFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="ALL">Cả 2 giai đoạn</option>
            <option value="PRE_PROJECT">GĐ1 Đấu thầu</option>
            <option value="EXECUTION">GĐ2 Triển khai</option>
          </select>

          <select
            aria-label="Lọc theo Bước"
            value={stepFilter}
            onChange={(e) => setStepFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="ALL">Tất cả các bước</option>
            {STEP_OPTIONS.map((s) => (
              <option key={s} value={s}>{PROJECT_TASK_STEP_LABELS[s] || s}</option>
            ))}
          </select>

          <select
            aria-label="Lọc theo Trạng thái tài liệu"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="PENDING">Tồn đọng</option>
            <option value="OVERDUE">Đang bị quá hạn</option>
            <option value="UPLOADED">Đã tải lên</option>
            <option value="LATE">Hoàn thành trễ hạn</option>
          </select>
        </div>
      </div>

      {/* Document Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredDocs.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">
            Chưa có đầu mục tài liệu nào khớp bộ lọc. Tích chọn giấy tờ NCC ở Bước 1 hoặc bấm <strong>+ Thêm tài liệu</strong>.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">Tài liệu / Dự án</th>
                  <th className="py-2.5 px-3 font-semibold">Giai đoạn &amp; Bước</th>
                  <th className="py-2.5 px-3 font-semibold">Người phụ trách</th>
                  <th className="py-2.5 px-3 font-semibold">Hạn nộp</th>
                  <th className="py-2.5 px-3 font-semibold">Trạng thái &amp; Tiến độ</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagination.pageItems.map(({ doc, ev }) => {
                  const proj = doc.projectId ? projectMap.get(doc.projectId) : null;
                  const bid = doc.bidPackageId ? bidMap.get(doc.bidPackageId) : null;
                  const owner = doc.assigneeId ? userMap.get(doc.assigneeId) : null;
                  const isPre = doc.phase === 'PRE_PROJECT' || String(doc.stepCode || '').startsWith('DT_');
                  const originalFileName = doc.file?.fileName || doc.file?.name || '';
                  const docFieldLabel = (doc.docType && doc.docType !== 'KHAC' && PROJECT_DOC_TYPE_LABELS[doc.docType])
                    ? PROJECT_DOC_TYPE_LABELS[doc.docType]
                    : (doc.title && doc.title !== originalFileName ? doc.title : (PROJECT_DOC_TYPE_LABELS[doc.docType] || 'Tài liệu'));
                  const projectLabel = proj
                    ? `${proj.code} · ${proj.name}`
                    : (bid ? `${bid.code} · ${bid.displayName || bid.baseName}` : '—');

                  return (
                    <tr key={doc.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 font-bold text-slate-900">
                            <FileText className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                            <span>{docFieldLabel}</span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
                            <FolderKanban className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                            <span className="font-medium">{projectLabel}</span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px]">
                            <Paperclip className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            {originalFileName ? (
                              <span className="text-slate-700 font-mono truncate max-w-[280px]" title={originalFileName}>
                                {originalFileName}
                              </span>
                            ) : (
                              <span className="text-slate-400 italic">Chưa có tệp tải lên</span>
                            )}
                          </div>
                        </div>
                        {doc.lateReason && (
                          <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-0.5 mt-1 inline-block">
                            Lý do trễ: {doc.lateReason}
                          </div>
                        )}
                      </td>

                      <td className="py-2.5 px-3">
                        <div className="flex flex-col gap-1 items-start">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                            isPre ? 'bg-indigo-50 text-indigo-700 border-indigo-200' : 'bg-sky-50 text-sky-700 border-sky-200'
                          }`}>
                            {isPre ? 'GĐ1 Đấu thầu' : 'GĐ2 Triển khai'}
                          </span>
                          <span className="font-medium text-slate-700">
                            {PROJECT_TASK_STEP_LABELS[doc.stepCode] || doc.stepCode}
                          </span>
                        </div>
                      </td>

                      <td className="py-2.5 px-3">
                        {onUpdateDocument && !String(doc.id || '').startsWith('src-') ? (
                          <select
                            aria-label={`Phụ trách ${doc.title}`}
                            value={doc.assigneeId || ''}
                            onChange={(e) => onUpdateDocument(doc.id, { assigneeId: e.target.value || null })}
                            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                          >
                            <option value="">-- Chưa gán --</option>
                            {activeUsers.map((u) => (
                              <option key={u.id} value={u.id}>{u.fullName}</option>
                            ))}
                          </select>
                        ) : (
                          <span>{owner?.fullName || '—'}</span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 tabular-nums text-slate-700">
                        {doc.dueDate ? String(doc.dueDate).slice(0, 10) : '—'}
                      </td>

                      <td className="py-2.5 px-3">
                        <div className="flex flex-col gap-1 items-start">
                          {ev.uploadStatus === DOC_UPLOAD_STATUSES.UPLOADED ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                              <FileCheck2 className="w-3 h-3" />
                              Đã tải lên
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-semibold">
                              <Clock className="w-3 h-3" />
                              Chưa tải lên
                            </span>
                          )}

                          {ev.deadlineStatus === DOC_DEADLINE_STATUSES.OVERDUE && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600">
                              <AlertTriangle className="w-3 h-3" />
                              Quá hạn {ev.overdueDays} ngày
                            </span>
                          )}
                          {ev.deadlineStatus === DOC_DEADLINE_STATUSES.LATE && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                              <AlertTriangle className="w-3 h-3" />
                              Nộp trễ {ev.overdueDays} ngày
                            </span>
                          )}
                          {(ev.deadlineStatus === DOC_DEADLINE_STATUSES.ON_TIME || ev.deadlineStatus === DOC_DEADLINE_STATUSES.ON_TRACK) && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                              <CheckCircle2 className="w-3 h-3" />
                              Đúng hạn
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          {onJumpToLocation && (
                            <button
                              type="button"
                              onClick={() => onJumpToLocation(doc)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-semibold cursor-pointer"
                            >
                              Đi đến vị trí
                              <ArrowUpRight className="w-3 h-3" />
                            </button>
                          )}

                          {doc.file && (
                            <button
                              type="button"
                              onClick={() => openFileViewer(doc.file)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold cursor-pointer"
                            >
                              <Eye className="w-3 h-3" />
                              Xem file
                            </button>
                          )}

                          {onUpdateDocument && !String(doc.id || '').startsWith('src-') && (
                            <button
                              type="button"
                              onClick={() => handleOpenUploadModal(doc, ev)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              <Upload className="w-3 h-3" />
                              {doc.file ? 'Tải lại' : 'Tải file'}
                            </button>
                          )}

                          {isLeader && onDeleteDocument && !String(doc.id || '').startsWith('src-') && (
                            <button
                              type="button"
                              aria-label={`Xóa tài liệu ${doc.title}`}
                              onClick={async () => {
                                const ok = await confirm({
                                  title: 'Xác nhận xóa tài liệu',
                                  message: `Bạn có chắc chắn muốn xóa đầu mục tài liệu "${doc.title}"? Thao tác này không thể hoàn tác.`
                                });
                                if (ok) onDeleteDocument(doc.id);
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

      {/* Upload Modal (with optional late reason when overdue) */}
      {uploadTargetDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div
            className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-slate-200 p-5 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Tải lên tài liệu</h3>
              <button type="button" onClick={() => setUploadTargetDoc(null)} className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
              <div className="font-semibold text-slate-900">{uploadTargetDoc.doc.title}</div>
              {uploadTargetDoc.isOverdue && (
                <div className="text-rose-600 font-semibold mt-1">
                  Đang bị quá hạn {uploadTargetDoc.overdueDays} ngày (Hạn: {formatVnDateTime(uploadTargetDoc.doc.dueDate)})
                </div>
              )}
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Chọn nhiều tệp hoặc nguyên thư mục <span className="text-rose-500">*</span></label>
              <SmartFileUploader
                buttonLabel="Chọn nhiều file"
                onUploadFile={handleUploadSingleDocFile}
              />
            </div>

            {uploadTargetDoc.isOverdue && (
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Lý do quá hạn <span className="font-normal text-slate-500">(không bắt buộc)</span>
                </label>
                <textarea
                  rows={2}
                  value={uploadLateReason}
                  onChange={(e) => setUploadLateReason(e.target.value)}
                  placeholder="VD: Nhà cung cấp chưa gửi kịp bản gốc CO/CQ..."
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setUploadTargetDoc(null)} className="px-4 py-1.5 rounded-lg bg-slate-800 text-white font-semibold cursor-pointer">
                Hoàn tất
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Document Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleCreateSubmit}
            className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-slate-200 p-5 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Thêm đầu mục tài liệu dự án</h3>
              <button type="button" onClick={() => setShowCreateModal(false)} className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Dự án / Gói thầu <span className="text-rose-500">*</span></label>
              <select
                required
                value={createForm.targetKey}
                onChange={(e) => setCreateForm({ ...createForm, targetKey: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2"
              >
                {targetEntities.map((t) => (
                  <option key={t.key} value={t.key}>{t.label}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Bước <span className="text-rose-500">*</span></label>
                <select
                  value={createForm.stepCode}
                  onChange={(e) => setCreateForm({ ...createForm, stepCode: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2"
                >
                  {STEP_OPTIONS.map((s) => (
                    <option key={s} value={s}>{PROJECT_TASK_STEP_LABELS[s] || s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Loại tài liệu <span className="text-rose-500">*</span></label>
                <select
                  value={createForm.docType}
                  onChange={(e) => setCreateForm({ ...createForm, docType: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2"
                >
                  {Object.entries(PROJECT_DOC_TYPE_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>{lbl}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Tên tài liệu <span className="text-rose-500">*</span></label>
              <input
                type="text"
                required
                value={createForm.title}
                onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })}
                placeholder="VD: Chứng nhận CO lô Điều hòa..."
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Người phụ trách</label>
                <select
                  value={createForm.assigneeId}
                  onChange={(e) => setCreateForm({ ...createForm, assigneeId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2"
                >
                  <option value="">-- Chọn nhân sự --</option>
                  {activeUsers.map((u) => (
                    <option key={u.id} value={u.id}>{u.fullName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Hạn nộp</label>
                <input
                  type="date"
                  value={createForm.dueDate}
                  onChange={(e) => setCreateForm({ ...createForm, dueDate: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setShowCreateModal(false)} className="px-3 py-1.5 rounded-lg border border-slate-300 cursor-pointer">
                Hủy
              </button>
              <button type="submit" disabled={submitting} className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer disabled:opacity-50">
                {submitting ? 'Đang lưu...' : 'Lưu tài liệu'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
