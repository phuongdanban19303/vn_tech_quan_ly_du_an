import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { evaluateStep3Bidding } from '../../domain/bidding-step3-sla.js';
import {
  formatDurationDaysHours,
  fromDatetimeLocalVn,
  toDatetimeLocalVn
} from '../../utils/biddingFormatters.js';
import { endOfDayDatetimeLocalVn, nowDatetimeLocalVn } from '../../utils/dateTimeDefaults.js';
import Step3DocumentChecklist from './Step3DocumentChecklist.jsx';
import Step3TimeSummary from './Step3TimeSummary.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import DateTimeInput from '../Common/DateTimeInput.jsx';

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
    biddingStartAtLocal: toDatetimeLocalVn(step3.biddingStartAt) || nowDatetimeLocalVn(),
    submissionDeadlineLocal: toDatetimeLocalVn(step3.submissionDeadline) || endOfDayDatetimeLocalVn(),
    resultNote: step3.resultNote || ''
  });

  useEffect(() => {
    setConfigForm({
      assigneeId: step3.assigneeId || defaultUser?.id || '',
      biddingStartAtLocal: toDatetimeLocalVn(step3.biddingStartAt) || nowDatetimeLocalVn(),
      submissionDeadlineLocal: toDatetimeLocalVn(step3.submissionDeadline) || nowDatetimeLocalVn(),
      resultNote: step3.resultNote || ''
    });
  }, [pkg.id, step3.assigneeId, step3.biddingStartAt, step3.submissionDeadline, step3.resultNote, users.length]);

  const evaluation = useMemo(() => evaluateStep3Bidding(step3, nowIso), [step3, nowIso]);

  const handleSaveConfig = (e) => {
    e.preventDefault();
    const payload = {
      assigneeId: configForm.assigneeId,
      biddingStartAt: fromDatetimeLocalVn(configForm.biddingStartAtLocal),
      submissionDeadline: fromDatetimeLocalVn(configForm.submissionDeadlineLocal)
    };
    if (!isInitialized) {
      onInitStep3(payload);
    } else {
      onUpdateStep3(payload);
    }
  };

  return (
    <div className="space-y-5">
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

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Người đấu thầu <span className="text-rose-500">*</span></label>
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
            <label className="block font-medium text-slate-700 mb-1">Ngày &amp; giờ bắt đầu dự thầu <span className="text-rose-500">*</span></label>
            <DateTimeInput
              required
              ariaLabel="Ngày bắt đầu dự thầu"
              value={configForm.biddingStartAtLocal}
              onChange={(val) => setConfigForm({ ...configForm, biddingStartAtLocal: val })}
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Ngày &amp; giờ kết thúc dự thầu <span className="text-rose-500">*</span></label>
            <DateTimeInput
              required
              ariaLabel="Ngày kết thúc dự thầu"
              defaultTime="endOfDay"
              value={configForm.submissionDeadlineLocal}
              onChange={(val) => setConfigForm({ ...configForm, submissionDeadlineLocal: val })}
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
