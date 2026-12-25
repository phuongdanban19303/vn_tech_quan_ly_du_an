import React, { useEffect, useMemo, useState } from 'react';
import { Check, Sparkles, X } from 'lucide-react';
import {
  DEFAULT_BIDDING_TASK_TEMPLATE,
  DEFAULT_EXECUTION_TASK_TEMPLATE,
  PROJECT_TASK_PHASES,
  isBiddingStepCode
} from '../../domain/project-tasks.js';

function buildInitialRows(includeBidding, existingTitlesSet) {
  const source = includeBidding
    ? [...DEFAULT_BIDDING_TASK_TEMPLATE, ...DEFAULT_EXECUTION_TASK_TEMPLATE]
    : [...DEFAULT_EXECUTION_TASK_TEMPLATE];

  const hasMissing = source.some((tpl) => !existingTitlesSet.has(tpl.title.trim().toLowerCase()));
  return source.map((tpl, idx) => {
    const alreadyExists = existingTitlesSet.has(tpl.title.trim().toLowerCase());
    return {
      key: `${tpl.stepCode}-${idx}`,
      phase: tpl.phase,
      stepCode: tpl.stepCode,
      sortOrder: idx + 1,
      title: tpl.title,
      description: tpl.description,
      alreadyExists,
      checked: hasMissing ? !alreadyExists : true,
      assigneeId: '',
      dueDate: ''
    };
  });
}

export default function TaskTemplateModal({
  isOpen,
  onClose,
  isUnifiedWorkspace = false,
  scopeEntities = [],
  defaultScopeKey = '',
  defaultIncludeBidding = true,
  allTasks = [],
  users = [],
  onConfirmApply
}) {
  const activeUsers = useMemo(() => users.filter((u) => u && u.active !== false), [users]);
  const [targetScopeKey, setTargetScopeKey] = useState(defaultScopeKey || scopeEntities[0]?.key || '');
  const [rows, setRows] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState('');

  const selectedScope = useMemo(
    () => (isUnifiedWorkspace ? (scopeEntities.find((s) => s.key === targetScopeKey) || scopeEntities[0] || null) : null),
    [isUnifiedWorkspace, scopeEntities, targetScopeKey]
  );

  const includeBidding = useMemo(() => {
    if (!isUnifiedWorkspace) return defaultIncludeBidding;
    return Boolean(selectedScope?.bidPackageId);
  }, [isUnifiedWorkspace, defaultIncludeBidding, selectedScope]);

  const existingTitleSet = useMemo(() => {
    const scoped = isUnifiedWorkspace && selectedScope
      ? allTasks.filter(
          (t) =>
            t &&
            ((selectedScope.bidPackageId && t.bidPackageId === selectedScope.bidPackageId) ||
              (selectedScope.projectId && t.projectId === selectedScope.projectId))
        )
      : allTasks;
    return new Set(scoped.filter((t) => t?.title).map((t) => String(t.title).trim().toLowerCase()));
  }, [allTasks, isUnifiedWorkspace, selectedScope]);

  useEffect(() => {
    if (!isOpen) return;
    setModalError('');
    setTargetScopeKey(defaultScopeKey || scopeEntities[0]?.key || '');
  }, [isOpen, defaultScopeKey]);

  useEffect(() => {
    if (!isOpen) return;
    setRows(buildInitialRows(includeBidding, existingTitleSet));
  }, [isOpen, includeBidding, targetScopeKey, existingTitleSet]);

  if (!isOpen) return null;

  const selectedRows = rows.filter((r) => r.checked);
  const biddingRows = rows.filter((r) => r.phase === PROJECT_TASK_PHASES.PRE_PROJECT || isBiddingStepCode(r.stepCode));
  const execRows = rows.filter((r) => r.phase !== PROJECT_TASK_PHASES.PRE_PROJECT && !isBiddingStepCode(r.stepCode));

  const toggleRow = (key, checked) => {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, checked } : r)));
  };

  const updateRowField = (key, field, value) => {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, [field]: value } : r)));
  };

  const handleConfirm = async (e) => {
    e.preventDefault();
    if (selectedRows.length === 0) return;
    setSubmitting(true);
    setModalError('');
    try {
      const hasMissingSelected = selectedRows.some((r) => !r.alreadyExists);
      const mode = hasMissingSelected ? 'fill_missing' : 'append';
      const items = selectedRows.map((r, idx) => ({
        stepCode: r.stepCode,
        phase: r.phase,
        sortOrder: idx + 1,
        title: r.title,
        description: r.description,
        assigneeId: r.assigneeId || null,
        dueDate: r.dueDate || null
      }));
      await onConfirmApply({ mode, items }, selectedScope);
      onClose();
    } catch (err) {
      setModalError(err?.message || 'Không thể nạp khung mẫu. Vui lòng kiểm tra lại Backend hoặc kết nối.');
    } finally {
      setSubmitting(false);
    }
  };

  const renderGroup = (title, badgeCls, groupRows) => {
    if (groupRows.length === 0) return null;
    return (
      <div className="space-y-1.5">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-800 pt-1">
          <span className={`px-2 py-0.5 rounded border text-[10px] ${badgeCls}`}>{title}</span>
          <span className="text-[11px] font-normal text-slate-500">
            ({groupRows.filter((r) => r.checked).length}/{groupRows.length} việc được chọn)
          </span>
        </div>
        <div className="space-y-1.5">
          {groupRows.map((row) => (
            <div
              key={row.key}
              className={`rounded-lg border p-2.5 flex flex-col md:flex-row md:items-center gap-2 transition ${
                row.checked ? 'bg-white border-slate-200' : 'bg-slate-50 border-slate-200/60 opacity-65'
              }`}
            >
              <label className="flex items-start gap-2 flex-1 min-w-0 cursor-pointer">
                <input
                  type="checkbox"
                  checked={row.checked}
                  onChange={(e) => toggleRow(row.key, e.target.checked)}
                  className="mt-0.5 rounded border-slate-300"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white text-[10px] font-bold">
                      {row.stepCode}
                    </span>
                    <span className="text-xs font-semibold text-slate-900">{row.title}</span>
                    {row.alreadyExists && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold">
                        <Check className="w-2.5 h-2.5" /> Đã có
                      </span>
                    )}
                  </div>
                  {row.description && (
                    <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">{row.description}</div>
                  )}
                </div>
              </label>

              <div className="flex items-center gap-1.5 shrink-0">
                <select
                  aria-label={`Giao phụ trách mẫu ${row.title}`}
                  value={row.assigneeId}
                  onChange={(e) => updateRowField(row.key, 'assigneeId', e.target.value)}
                  className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] max-w-[150px]"
                >
                  <option value="">-- Chờ nhận việc --</option>
                  {activeUsers.map((u) => (
                    <option key={u.id} value={u.id}>{u.fullName}</option>
                  ))}
                </select>
                <input
                  type="date"
                  aria-label={`Hạn mẫu ${row.title}`}
                  value={row.dueDate}
                  onChange={(e) => updateRowField(row.key, 'dueDate', e.target.value)}
                  className="rounded border border-slate-200 bg-white px-1.5 py-1 text-[11px]"
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
      <form
        onSubmit={handleConfirm}
        data-testid="task-template-modal"
        className="w-full max-w-3xl bg-white rounded-xl border border-slate-200 shadow-xl p-5 space-y-4 my-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-600" />
              Khung mẫu Đầu việc 2 Giai đoạn
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Chọn các đầu việc từ khung mẫu chuẩn, gán nhanh người phụ trách/hạn (tùy chọn) và xác nhận nạp vào kế hoạch.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isUnifiedWorkspace && scopeEntities.length > 0 && (
          <div className="text-xs">
            <label className="block font-semibold text-slate-700 mb-1">Nạp khung mẫu cho Gói thầu / Dự án <span className="text-rose-500">*</span></label>
            <select
              aria-label="Chọn gói thầu hoặc dự án nạp khung mẫu"
              value={selectedScope?.key || targetScopeKey}
              onChange={(e) => setTargetScopeKey(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium"
            >
              {scopeEntities.map((s) => (
                <option key={s.key} value={s.key}>{s.label}</option>
              ))}
            </select>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 text-xs">
          <div className="text-slate-600 font-medium">
            Đang chọn <strong>{selectedRows.length}</strong>/{rows.length} đầu việc mẫu
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setRows((prev) => prev.map((r) => ({ ...r, checked: !r.alreadyExists })))}
              className="px-2.5 py-1 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-[11px] font-semibold cursor-pointer"
            >
              Chỉ chọn việc còn thiếu
            </button>
            <button
              type="button"
              onClick={() => setRows((prev) => prev.map((r) => ({ ...r, checked: true })))}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-medium cursor-pointer"
            >
              Chọn tất cả
            </button>
            <button
              type="button"
              onClick={() => setRows((prev) => prev.map((r) => ({ ...r, checked: false })))}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-medium cursor-pointer"
            >
              Bỏ chọn
            </button>
          </div>
        </div>

        <div className="max-h-[50vh] overflow-y-auto space-y-3 pr-1">
          {renderGroup('GĐ1 · Đấu thầu', 'bg-indigo-50 text-indigo-700 border-indigo-200', biddingRows)}
          {renderGroup('GĐ2 · Triển khai', 'bg-sky-50 text-sky-700 border-sky-200', execRows)}
        </div>

        {modalError && (
          <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800">
            {modalError}
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={selectedRows.length === 0 || submitting}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {submitting ? 'Đang nạp khung mẫu...' : `Xác nhận nạp ${selectedRows.length} đầu việc`}
          </button>
        </div>
      </form>
    </div>
  );
}
