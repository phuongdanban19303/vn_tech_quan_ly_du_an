import React from 'react';
import { Layers } from 'lucide-react';

function PhaseDonut({ percent, accentStroke }) {
  const size = 60;
  const strokeWidth = 6;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, Number(percent || 0)));
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#e2e8f0" strokeWidth={strokeWidth} />
        {clamped > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={accentStroke}
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
          />
        )}
      </svg>
      <span className="absolute text-xs font-bold text-slate-900 tabular-nums">{clamped}%</span>
    </div>
  );
}

function PhaseColumnGroup({ title, subtitle, phaseData, emptyMessage, accentClass, accentStroke }) {
  const steps = phaseData.byStep || [];
  const maxTotal = Math.max(1, ...steps.map((s) => s.completed + s.pending));

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/40 p-4 flex flex-col justify-between gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <PhaseDonut percent={phaseData.completionPercent} accentStroke={accentStroke} />
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-900">{title}</div>
            <div className="text-[11px] text-slate-500 truncate">{subtitle}</div>
            <div className="text-[11px] text-slate-600 tabular-nums mt-1">
              Xong: <strong className="text-emerald-700">{phaseData.completed}</strong> · Chưa xong:{' '}
              <strong className="text-amber-700">{phaseData.pending}</strong>
            </div>
          </div>
        </div>
        <span className={`text-sm font-bold tabular-nums px-2 py-0.5 rounded-md bg-white border border-slate-200 shrink-0 ${accentClass}`}>
          {phaseData.completionPercent}%
        </span>
      </div>

      {emptyMessage ? (
        <div className="rounded-lg bg-white border border-dashed border-slate-300 p-6 text-xs text-slate-500 text-center">
          {emptyMessage}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg px-3 pt-4 pb-3">
          <div
            className="grid gap-2 items-end"
            style={{ gridTemplateColumns: `repeat(${Math.max(steps.length, 1)}, minmax(0, 1fr))` }}
          >
            {steps.map((step) => {
              const total = step.completed + step.pending;
              const donePct = total > 0 ? Math.round((step.completed / total) * 100) : 0;
              const barHeightPx = total > 0 ? Math.max(24, Math.round((total / maxTotal) * 120)) : 12;
              const completedPx = total > 0 ? Math.round((step.completed / total) * barHeightPx) : 0;
              const pendingPx = Math.max(0, barHeightPx - completedPx);
              const shortLabel = step.label || step.stepCode;

              return (
                <div
                  key={step.stepCode}
                  title={`${step.label}: ${step.completed} xong / ${step.pending} chưa xong (${donePct}%)`}
                  className="flex flex-col items-center gap-1.5 min-w-0"
                >
                  <span className="text-[10px] font-bold text-slate-700 tabular-nums">
                    {total > 0 ? `${step.completed}/${total}` : '0'}
                  </span>
                  <div className="w-full flex items-end justify-center h-[124px]">
                    <div
                      className="w-8 sm:w-10 rounded-t-md overflow-hidden border border-slate-200/80 flex flex-col justify-end bg-slate-100"
                      style={{ height: `${barHeightPx}px` }}
                    >
                      {total > 0 ? (
                        <>
                          {pendingPx > 0 && (
                            <div
                              className="w-full bg-amber-300/85 transition-all"
                              style={{ height: `${pendingPx}px` }}
                            />
                          )}
                          {completedPx > 0 && (
                            <div
                              className="w-full bg-emerald-500 transition-all"
                              style={{ height: `${completedPx}px` }}
                            />
                          )}
                        </>
                      ) : (
                        <div className="w-full h-full bg-slate-200" />
                      )}
                    </div>
                  </div>
                  <div className="text-[11px] font-semibold text-slate-700 text-center leading-tight line-clamp-2 min-h-[28px]">
                    {shortLabel}
                  </div>
                  <span className="text-[10px] text-slate-500 tabular-nums">{donePct}%</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default function TwoPhaseProgressChart({
  twoPhaseProgress,
  executionOnly = false,
  title = 'Tiến độ Hoàn thành / Chưa hoàn thành — Tách biệt 2 Giai đoạn'
}) {
  if (!twoPhaseProgress) return null;
  const { preProject, execution } = twoPhaseProgress;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-indigo-600" />
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> Đã hoàn thành
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-amber-300" /> Chưa hoàn thành
          </span>
        </div>
      </div>

      <div className={executionOnly ? 'grid grid-cols-1 gap-4' : 'grid grid-cols-1 lg:grid-cols-2 gap-4'}>
        {!executionOnly && (
          <PhaseColumnGroup
            title="Giai đoạn 1: Tiền dự án & Đấu thầu"
            subtitle="Báo giá · Dự toán · Đấu thầu · Ký hợp đồng"
            phaseData={preProject}
            accentClass="text-indigo-700"
            accentStroke="#4f46e5"
            emptyMessage={
              !preProject.hasLinkedBid
                ? 'Dự án tạo trực tiếp (chưa liên kết gói thầu Tiền dự án).'
                : null
            }
          />
        )}

        <PhaseColumnGroup
          title={executionOnly ? 'Tiến độ Thực hiện Triển khai Dự án' : 'Giai đoạn 2: Mua hàng, Giao nhận, Thi công & Bàn giao'}
          subtitle="Nhập mua · Giao nhận · Phân loại lắp đặt · Thi công · Nghiệm thu"
          phaseData={execution}
          accentClass="text-blue-700"
          accentStroke="#2563eb"
          emptyMessage={
            execution.total === 0 ? 'Chưa phát sinh đơn nhập mua / giao nhận / thi công ở bước triển khai.' : null
          }
        />
      </div>
    </div>
  );
}
