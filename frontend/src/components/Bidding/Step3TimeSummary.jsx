import React from 'react';
import { CalendarClock, Clock, CheckCircle2, FileWarning } from 'lucide-react';
import { formatDurationDaysHours, formatVnDateTime } from '../../utils/biddingFormatters.js';

export default function Step3TimeSummary({ step3, evaluation }) {
  if (!step3?.biddingStartAt || !step3?.submissionDeadline) {
    return null;
  }

  const remainingToDeadline = evaluation.remainingHoursToDeadline;
  const remainingToBuffer = evaluation.remainingHoursToTwoDayBuffer;
  const statusMap = new Map((evaluation.documentStatuses || []).map((s) => [s.docId, s]));

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
      <div className="flex items-center gap-2">
        <CalendarClock className="w-4 h-4 text-blue-600" />
        <h4 className="text-xs font-bold uppercase tracking-wide text-slate-800">
          Tóm tắt Thời gian Đấu thầu & Thời hạn Các File Cần Nộp
        </h4>
      </div>

      {/* 3 Thẻ tóm tắt ngắn gọn thay cho việc vẽ lưới 30 ngày */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
          <div className="text-slate-500">Thời gian Chủ đầu tư cho phép nộp</div>
          <div className="mt-1 text-lg font-bold text-slate-900">
            {step3.biddingDurationDays} ngày
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {formatVnDateTime(step3.biddingStartAt)} → {formatVnDateTime(step3.submissionDeadline)}
          </div>
        </div>

        <div
          className={`rounded-lg border p-3 ${
            remainingToDeadline < 0
              ? 'border-rose-300 bg-rose-50'
              : remainingToDeadline <= 24
                ? 'border-amber-300 bg-amber-50'
                : 'border-blue-200 bg-blue-50/60'
          }`}
        >
          <div className="text-slate-600 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            <span>Thời gian còn lại để nộp thầu</span>
          </div>
          <div className="mt-1 text-lg font-bold text-slate-900">
            {remainingToDeadline >= 0
              ? `Còn ${formatDurationDaysHours(remainingToDeadline)}`
              : `Quá hạn ${formatDurationDaysHours(remainingToDeadline)}`}
          </div>
          <div className="text-[11px] text-slate-600 mt-0.5">
            Hạn đóng thầu: {formatVnDateTime(step3.submissionDeadline)}
          </div>
        </div>

        <div
          className={`rounded-lg border p-3 ${
            evaluation.allRequiredUploaded && evaluation.slaRating === 'HOAN_THANH_TOT'
              ? 'border-emerald-300 bg-emerald-50'
              : remainingToBuffer >= 0
                ? 'border-emerald-200 bg-emerald-50/50'
                : 'border-amber-300 bg-amber-50'
          }`}
        >
          <div className="text-slate-600">Mốc khuyến khích nộp sớm (trước 2 ngày)</div>
          <div className="mt-1 text-lg font-bold text-slate-900">
            {evaluation.allRequiredUploaded
              ? 'Đã đủ hồ sơ'
              : remainingToBuffer >= 0
                ? `Còn ${formatDurationDaysHours(remainingToBuffer)}`
                : `Đã qua ${formatDurationDaysHours(remainingToBuffer)}`}
          </div>
          <div className="text-[11px] text-slate-600 mt-0.5">
            Cần xong trước 2 ngày để kiểm tra &amp; sửa sai sót
          </div>
        </div>
      </div>

      {/* Bảng gọn số ngày còn lại của từng file cần nộp */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
        {step3.requiredDocuments.map((doc) => {
          const info = statusMap.get(doc.id);
          const hasFile = Array.isArray(doc.files) && doc.files.length > 0;
          const remHours = info?.remainingHoursToDocDue;

          return (
            <div
              key={doc.id}
              className={`rounded-lg border px-3 py-2 flex items-center justify-between gap-2 ${
                hasFile ? 'border-emerald-200 bg-emerald-50/40' : 'border-slate-200 bg-white'
              }`}
            >
              <div className="min-w-0">
                <div className="font-semibold text-slate-900 truncate">{doc.name}</div>
                <div className="text-[11px] text-slate-500">
                  Hạn nội bộ: {formatVnDateTime(doc.targetDueAt)}
                </div>
              </div>
              <div className="text-right shrink-0">
                {hasFile ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {info?.docDeadlineStatus === 'late_uploaded'
                      ? `Nộp trễ ${formatDurationDaysHours(info.lateHours)}`
                      : 'Đã nộp'}
                  </span>
                ) : (
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                      remHours !== null && remHours < 0
                        ? 'text-rose-700'
                        : remHours !== null && remHours <= 24
                          ? 'text-amber-700'
                          : 'text-blue-700'
                    }`}
                  >
                    <FileWarning className="w-3.5 h-3.5" />
                    {remHours === null
                      ? '—'
                      : remHours >= 0
                        ? `Còn ${formatDurationDaysHours(remHours)}`
                        : `Quá hạn ${formatDurationDaysHours(remHours)}`}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
