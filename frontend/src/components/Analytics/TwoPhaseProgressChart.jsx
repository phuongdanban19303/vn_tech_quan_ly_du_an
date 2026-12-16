import React from 'react';
import { Layers } from 'lucide-react';

function PhaseBarGroup({ title, subtitle, phaseData, emptyMessage, accentClass }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/40 p-3.5 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="text-xs font-bold text-slate-900">{title}</div>
          <div className="text-[11px] text-slate-500">{subtitle}</div>
        </div>
        <div className="text-right">
          <div className={`text-base font-bold tabular-nums ${accentClass}`}>
            {phaseData.completionPercent}%
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums">
            Xong: <strong className="text-emerald-700">{phaseData.completed}</strong> · Chưa xong:{' '}
            <strong className="text-amber-700">{phaseData.pending}</strong>
          </div>
        </div>
      </div>

      {emptyMessage ? (
        <div className="rounded-lg bg-white border border-dashed border-slate-300 p-4 text-xs text-slate-500 text-center">
          {emptyMessage}
        </div>
      ) : (
        <div className="space-y-2">
          {(phaseData.byStep || []).map((step) => {
            const total = step.completed + step.pending;
            const donePct = total > 0 ? Math.round((step.completed / total) * 100) : 0;
            return (
              <div key={step.stepCode} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700">{step.label}</span>
                  <span className="tabular-nums text-[11px] text-slate-600">
                    <strong className="text-emerald-700">{step.completed} xong</strong> / {step.pending} chưa xong ({donePct}%)
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-amber-100 overflow-hidden flex">
                  {total > 0 ? (
                    <>
                      <div
                        className="h-full bg-emerald-500 transition-all"
                        style={{ width: `${donePct}%` }}
                        title={`Hoàn thành: ${step.completed}`}
                      />
                      <div
                        className="h-full bg-amber-300 transition-all"
                        style={{ width: `${100 - donePct}%` }}
                        title={`Chưa hoàn thành: ${step.pending}`}
                      />
                    </>
                  ) : (
                    <div className="h-full w-full bg-slate-200" />
                  )}
                </div>
              </div>
            );
          })}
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
          <PhaseBarGroup
            title="Giai đoạn 1: Tiền dự án & Đấu thầu"
            subtitle="Báo giá · Dự toán · Đấu thầu · Ký hợp đồng"
            phaseData={preProject}
            accentClass="text-indigo-700"
            emptyMessage={
              !preProject.hasLinkedBid
                ? 'Dự án tạo trực tiếp (chưa liên kết gói thầu Tiền dự án).'
                : null
            }
          />
        )}

        <PhaseBarGroup
          title={executionOnly ? 'Tiến độ Thực hiện Triển khai Dự án' : 'Giai đoạn 2: Mua hàng, Giao nhận, Thi công & Bàn giao'}
          subtitle="Nhập mua · Giao nhận · Phân loại lắp đặt · Thi công · Nghiệm thu"
          phaseData={execution}
          accentClass="text-blue-700"
          emptyMessage={
            execution.total === 0 ? 'Chưa phát sinh lô nhập mua / giao nhận / thi công ở bước triển khai.' : null
          }
        />
      </div>
    </div>
  );
}
