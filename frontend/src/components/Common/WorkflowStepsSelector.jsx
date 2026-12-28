import React from 'react';
import {
  CONTRACT_ALLOWED_STEPS,
  RECORD_TYPES,
  WORKFLOW_STEP_CATALOG,
  normalizeEnabledSteps
} from '../../domain/record-workflow.js';

/**
 * Shared checkbox selector for choosing which workflow steps apply to a Contract.
 * DT_B3 (Bidding) is excluded for contracts.
 */
export default function WorkflowStepsSelector({
  selectedSteps = CONTRACT_ALLOWED_STEPS,
  onChange,
  compact = false
}) {
  const normalized = normalizeEnabledSteps(selectedSteps, RECORD_TYPES.CONTRACT);
  const selectedSet = new Set(normalized);
  const g1Steps = WORKFLOW_STEP_CATALOG.filter((s) => s.phase === 'G1' && !s.projectOnly);
  const g2Steps = WORKFLOW_STEP_CATALOG.filter((s) => s.phase === 'G2');

  const toggleStep = (code) => {
    if (!onChange) return;
    const next = new Set(selectedSet);
    if (next.has(code)) {
      if (next.size <= 1) return; // keep at least 1 step
      next.delete(code);
    } else {
      next.add(code);
    }
    onChange(normalizeEnabledSteps(Array.from(next), RECORD_TYPES.CONTRACT));
  };

  const renderGroup = (title, items) => (
    <div className="space-y-1.5">
      <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{title}</div>
      <div className={`grid gap-1.5 ${compact ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'}`}>
        {items.map((step) => {
          const checked = selectedSet.has(step.code);
          const isLastRemaining = checked && selectedSet.size === 1;
          return (
            <label
              key={step.code}
              className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-xs transition ${
                checked
                  ? 'border-blue-400 bg-blue-50/70 text-slate-900'
                  : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
              } ${isLastRemaining ? 'cursor-not-allowed opacity-80' : 'cursor-pointer'}`}
            >
              <input
                type="checkbox"
                checked={checked}
                disabled={isLastRemaining}
                onChange={() => toggleStep(step.code)}
                className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span className="min-w-0 leading-snug">
                <span className="font-semibold block">{step.label}</span>
                {!compact && (
                  <span className="text-[11px] text-slate-500 block">{step.description}</span>
                )}
              </span>
            </label>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-bold text-slate-800">
          Chọn các bước áp dụng cho Hợp đồng ({normalized.length}/{CONTRACT_ALLOWED_STEPS.length})
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onChange?.([...CONTRACT_ALLOWED_STEPS])}
            className="px-2 py-0.5 rounded border border-blue-200 bg-white hover:bg-blue-50 text-[11px] font-medium text-blue-700 cursor-pointer"
          >
            Chọn tất cả (7 bước)
          </button>
        </div>
      </div>
      {renderGroup('GĐ1 · Chuẩn bị & Ký hợp đồng (bỏ qua Đấu thầu)', g1Steps)}
      {renderGroup('GĐ2 · Triển khai thực hiện', g2Steps)}
    </div>
  );
}
