import React, { useEffect, useMemo, useState } from 'react';
import { Clock, AlertTriangle, CheckCircle2, XCircle, ShieldAlert } from 'lucide-react';
import { evaluateStep3Bidding } from '../../domain/bidding-step3-sla.js';
import {
  SLA_RATING_LABELS,
  formatDurationDaysHours,
  formatVnDateTime,
  fromDatetimeLocalVn,
  toDatetimeLocalVn
} from '../../utils/biddingFormatters.js';
import Step3DocumentChecklist from './Step3DocumentChecklist.jsx';
import Step3TimeSummary from './Step3TimeSummary.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';

export default function Step3BiddingPanel({
  pkg,
  users,
  evaluationNow,
  onInitStep3,
  onUpdateStep3,
  onAddCustomDoc,
  onUpdateDocConfig,
  onUploadDocFile,
  onRemoveDocFile,
  onReviewDoc,
  onUnlockDoc,
  onFinalizeStep3
}) {
  const { isLeader } = useAuth();
  const step3 = pkg.step3;
  const isInitialized = Boolean(step3?.biddingStartAt && step3?.submissionDeadline);
  const nowIso = evaluationNow || new Date().toISOString();

  const defaultUser = users.find((u) => u.active !== false);
  const [configForm, setConfigForm] = useState({
    assigneeId: step3.assigneeId || defaultUser?.id || '',
    biddingStartAtLocal: toDatetimeLocalVn(step3.biddingStartAt || '2026-12-15T08:00:00+07:00'),
    biddingDurationDays: step3.biddingDurationDays || 12,
    submissionDeadlineLocal: toDatetimeLocalVn(step3.submissionDeadline || ''),
    resultNote: step3.resultNote || ''
  });

  useEffect(() => {
    setConfigForm({
      assigneeId: step3.assigneeId || defaultUser?.id || '',
      biddingStartAtLocal: toDatetimeLocalVn(step3.biddingStartAt || '2026-12-15T08:00:00+07:00'),
      biddingDurationDays: step3.biddingDurationDays || 12,
      submissionDeadlineLocal: toDatetimeLocalVn(step3.submissionDeadline || ''),
      resultNote: step3.resultNote || ''
    });
  }, [pkg.id, step3.assigneeId, step3.biddingStartAt, step3.biddingDurationDays, step3.submissionDeadline, step3.resultNote, users.length]);

  const evaluation = useMemo(() => evaluateStep3Bidding(step3, nowIso), [step3, nowIso]);
  const slaMeta = SLA_RATING_LABELS[evaluation.slaRating] || SLA_RATING_LABELS.CHUA_HOAN_THANH;
  const projectedMeta = SLA_RATING_LABELS[evaluation.projectedRating] || SLA_RATING_LABELS.CHUA_HOAN_THANH;

  const handleSaveConfig = (e) => {
    e.preventDefault();
    const payload = {
      assigneeId: configForm.assigneeId,
      biddingStartAt: fromDatetimeLocalVn(configForm.biddingStartAtLocal),
      biddingDurationDays: Number(configForm.biddingDurationDays)
    };
    if (configForm.submissionDeadlineLocal) {
      payload.submissionDeadline = fromDatetimeLocalVn(configForm.submissionDeadlineLocal);
    }
    if (!isInitialized) {
      onInitStep3(payload);
    } else {
      onUpdateStep3(payload);
    }
  };

  const bannerStyles = {
    good: 'bg-emerald-50 border-emerald-200 text-emerald-900',
    encourage: 'bg-blue-50 border-blue-200 text-blue-900',
    warning_48h: 'bg-amber-50 border-amber-300 text-amber-900',
    warning_24h: 'bg-orange-50 border-orange-300 text-orange-900',
    critical_5h: 'bg-rose-50 border-rose-300 text-rose-900',
    overdue: 'bg-rose-100 border-rose-400 text-rose-950',
    info: 'bg-slate-50 border-slate-200 text-slate-800',
    none: 'bg-slate-50 border-slate-200 text-slate-700'
  };

  return (
    <div className="space-y-5">
      {/* Banner SLA & Khuyến khích / Cảnh báo */}
      <div className={`rounded-xl border p-4 space-y-3 ${bannerStyles[evaluation.alertLevel] || bannerStyles.info}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {evaluation.alertLevel === 'good' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : evaluation.alertLevel === 'critical_5h' || evaluation.alertLevel === 'overdue' ? (
              <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            )}
            <div>
              <div className="text-sm font-bold">{evaluation.encouragementMessage}</div>
              {isInitialized && (
                <div className="text-xs opacity-90 mt-0.5 flex flex-wrap gap-3">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    Hạn nộp thầu: <strong>{formatVnDateTime(step3.submissionDeadline)}</strong>
                  </span>
                  <span>
                    Còn tới hạn: <strong>{formatDurationDaysHours(evaluation.remainingHoursToDeadline)}</strong>
                  </span>
                  <span>
                    Quỹ tới mốc sớm 2 ngày (T-48h):{' '}
                    <strong>
                      {evaluation.remainingHoursToTwoDayBuffer >= 0
                        ? `còn ${formatDurationDaysHours(evaluation.remainingHoursToTwoDayBuffer)}`
                        : `đã qua ${formatDurationDaysHours(evaluation.remainingHoursToTwoDayBuffer)}`}
                    </strong>
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col items-end gap-1 text-xs">
            <span className={`px-2.5 py-1 rounded-full border font-semibold ${slaMeta.badgeClass}`}>
              Xếp loại SLA: {slaMeta.label}
            </span>
            {!evaluation.allRequiredUploaded && isInitialized && (
              <span className="text-[11px] opacity-80">
                Dự kiến nếu nộp ngay: <strong>{projectedMeta.label}</strong>
              </span>
            )}
          </div>
        </div>

        {evaluation.alerts.length > 0 && (
          <div className="space-y-1 pt-2 border-t border-black/10 text-xs">
            {evaluation.alerts.map((alert, idx) => (
              <div key={`${alert.code}-${idx}`} className="flex items-start gap-1.5">
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white/70 border border-black/10 font-semibold">
                  {alert.code}
                </span>
                <span>{alert.message}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Form cấu hình khung thời gian Bước 3 (đã bỏ trường Phòng ban) */}
      <form onSubmit={handleSaveConfig} className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold uppercase tracking-wide text-slate-800">
            Thông tin chung &amp; Khung thời gian Đấu thầu (Bước 3)
          </h4>
          {evaluation.isUrgentBid && (
            <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-semibold">
              Gói thầu gấp (≤ 2 ngày)
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Người đấu thầu *</label>
            <select
              value={configForm.assigneeId}
              onChange={(e) => setConfigForm({ ...configForm, assigneeId: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 bg-white"
            >
              {users.filter((u) => u.active !== false).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Bắt đầu chuẩn bị *</label>
            <input
              type="datetime-local"
              required
              value={configForm.biddingStartAtLocal}
              onChange={(e) => setConfigForm({ ...configForm, biddingStartAtLocal: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Số ngày CĐT cho *</label>
            <input
              type="number"
              min="1"
              required
              value={configForm.biddingDurationDays}
              onChange={(e) => setConfigForm({ ...configForm, biddingDurationDays: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Giờ đóng thầu (tùy chỉnh)</label>
            <input
              type="datetime-local"
              value={configForm.submissionDeadlineLocal}
              onChange={(e) => setConfigForm({ ...configForm, submissionDeadlineLocal: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
            />
          </div>
        </div>

        {isLeader && (
          <div className="flex justify-end">
            <button
              type="submit"
              className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold cursor-pointer"
            >
              {isInitialized ? 'Cập nhật khung thời gian Bước 3' : 'Khởi tạo Checklist 6 hồ sơ Bước 3'}
            </button>
          </div>
        )}
      </form>

      {isInitialized && (
        <>
          <Step3DocumentChecklist
            step3={step3}
            docStatuses={evaluation.documentStatuses}
            users={users}
            onUpdateDocConfig={onUpdateDocConfig}
            onUploadDocFile={onUploadDocFile}
            onRemoveDocFile={onRemoveDocFile}
            onReviewDoc={onReviewDoc}
            onUnlockDoc={onUnlockDoc}
            onAddCustomDoc={onAddCustomDoc}
          />

          <Step3TimeSummary step3={step3} evaluation={evaluation} />

          {/* Gate 3 -> 4 (Leader only) */}
          {isLeader && (
            <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex-1 min-w-[240px]">
                <label className="block font-medium text-slate-700 mb-1">Kết luận / Ghi chú kết quả đấu thầu</label>
                <input
                  value={configForm.resultNote}
                  onChange={(e) => setConfigForm({ ...configForm, resultNote: e.target.value })}
                  placeholder="Ghi chú kết quả chấm thầu từ Chủ đầu tư..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-1.5"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-4 sm:pt-0">
                <button
                  type="button"
                  onClick={() => onFinalizeStep3({ result: 'duyet', resultNote: configForm.resultNote })}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Chốt Duyệt (Ký HĐ)
                </button>
                <button
                  type="button"
                  onClick={() => onFinalizeStep3({ result: 'bi_tu_choi', resultNote: configForm.resultNote })}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold cursor-pointer"
                >
                  <XCircle className="w-4 h-4" />
                  Bị từ chối
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
