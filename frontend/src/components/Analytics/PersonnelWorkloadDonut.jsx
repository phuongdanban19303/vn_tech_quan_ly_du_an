import React, { useState } from 'react';
import { PieChart, AlertTriangle } from 'lucide-react';

const SLICE_COLORS = [
  '#2563eb',
  '#0d9488',
  '#7c3aed',
  '#d97706',
  '#e11d48',
  '#0284c7',
  '#4f46e5',
  '#16a34a'
];

export default function PersonnelWorkloadDonut({
  workloadPie = [],
  workloadPieActive = [],
  selectedUserId = null,
  onSelectUser,
  title = 'Tỷ trọng khối lượng công việc theo Nhân sự'
}) {
  const [mode, setMode] = useState('all'); // all | active
  const slices = mode === 'active' ? workloadPieActive : workloadPie;
  const totalTasks = slices.reduce((sum, s) => sum + s.taskCount, 0);

  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  let cumulativePercent = 0;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <PieChart className="w-4 h-4 text-blue-600" />
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
        </div>
        <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-medium">
          <button
            type="button"
            onClick={() => setMode('all')}
            className={`px-2 py-1 rounded-md cursor-pointer ${
              mode === 'all' ? 'bg-white text-slate-900 shadow-sm font-semibold' : 'text-slate-600'
            }`}
          >
            Tất cả
          </button>
          <button
            type="button"
            onClick={() => setMode('active')}
            className={`px-2 py-1 rounded-md cursor-pointer ${
              mode === 'active' ? 'bg-white text-slate-900 shadow-sm font-semibold' : 'text-slate-600'
            }`}
          >
            Đang làm
          </button>
        </div>
      </div>

      {slices.length === 0 ? (
        <div className="flex-1 flex items-center justify-center py-8 text-xs text-slate-400">
          Chưa có đầu việc nào trong phạm vi lọc.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center flex-1">
          {/* SVG Donut */}
          <div className="sm:col-span-5 flex items-center justify-center">
            <div className="relative w-40 h-40">
              <svg viewBox="0 0 160 160" className="w-full h-full -rotate-90" role="img" aria-label={title}>
                <circle
                  cx="80"
                  cy="80"
                  r={radius}
                  fill="none"
                  stroke="#f1f5f9"
                  strokeWidth="22"
                />
                {slices.map((slice, idx) => {
                  const pct = totalTasks > 0 ? slice.taskCount / totalTasks : 0;
                  const dashLength = pct * circumference;
                  const dashOffset = -cumulativePercent * circumference;
                  cumulativePercent += pct;
                  const isSelected = selectedUserId === slice.userId;
                  return (
                    <circle
                      key={slice.userId}
                      cx="80"
                      cy="80"
                      r={radius}
                      fill="none"
                      stroke={SLICE_COLORS[idx % SLICE_COLORS.length]}
                      strokeWidth={isSelected ? 26 : 22}
                      strokeDasharray={`${dashLength} ${circumference}`}
                      strokeDashoffset={dashOffset}
                      className="cursor-pointer transition-all"
                      onClick={() => onSelectUser?.(slice.userId)}
                    >
                      <title>{`${slice.fullName}: ${slice.taskCount} việc (${slice.sharePercent}%)`}</title>
                    </circle>
                  );
                })}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-xl font-bold text-slate-900 tabular-nums">{totalTasks}</span>
                <span className="text-[11px] text-slate-500">đầu việc</span>
              </div>
            </div>
          </div>

          {/* Legend List */}
          <div className="sm:col-span-7 space-y-1.5">
            {slices.map((slice, idx) => {
              const color = SLICE_COLORS[idx % SLICE_COLORS.length];
              const isSelected = selectedUserId === slice.userId;
              return (
                <button
                  key={slice.userId}
                  type="button"
                  onClick={() => onSelectUser?.(slice.userId)}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left transition-colors cursor-pointer ${
                    isSelected ? 'bg-blue-50 ring-1 ring-blue-300' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                    <span className="font-medium text-slate-800 truncate">{slice.fullName}</span>
                    {slice.overloaded && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-semibold shrink-0">
                        <AlertTriangle className="w-2.5 h-2.5" />
                        Quá tải
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0 tabular-nums">
                    <span className="text-slate-500">{slice.taskCount} việc</span>
                    <span className="font-bold text-slate-900 w-11 text-right">{slice.sharePercent}%</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
