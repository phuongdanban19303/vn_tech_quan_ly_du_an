import React from 'react';
import { TrendingUp, ArrowRight, AlertTriangle } from 'lucide-react';
import { formatShortVnd, formatVnd } from '../../utils/formatters.js';

export default function ProjectHealthMatrix({
  businessFunnel,
  projectHealthMatrix = [],
  onOpenProject
}) {
  return (
    <div className="space-y-4">
      {/* End-to-End Business Funnel */}
      {businessFunnel && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-600" />
              <h3 className="text-sm font-bold text-slate-900">Phễu Chuyển đổi Toàn Công ty (Đấu thầu → Triển khai → Nghiệm thu)</h3>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold tabular-nums">
              Tỷ lệ thắng thầu (Win Rate): {businessFunnel.winRatePercent}%
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
              <div className="text-slate-500">Tổng gói thầu</div>
              <div className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">{businessFunnel.totalBids}</div>
            </div>
            <div className="rounded-lg bg-indigo-50/70 border border-indigo-200 p-3">
              <div className="text-indigo-700">Đang đấu thầu</div>
              <div className="text-xl font-bold text-indigo-900 tabular-nums mt-0.5">
                {businessFunnel.quotingCount + businessFunnel.estimatingCount + businessFunnel.biddingCount}
              </div>
            </div>
            <div className="rounded-lg bg-emerald-50/70 border border-emerald-200 p-3">
              <div className="text-emerald-700">Đã trúng &amp; Ký HĐ</div>
              <div className="text-xl font-bold text-emerald-900 tabular-nums mt-0.5">{businessFunnel.wonBids}</div>
            </div>
            <div className="rounded-lg bg-blue-50/70 border border-blue-200 p-3">
              <div className="text-blue-700">Dự án đang chạy</div>
              <div className="text-xl font-bold text-blue-900 tabular-nums mt-0.5">{businessFunnel.activeProjects}</div>
            </div>
            <div className="rounded-lg bg-teal-50/70 border border-teal-200 p-3">
              <div className="text-teal-700">Đã nghiệm thu</div>
              <div className="text-xl font-bold text-teal-900 tabular-nums mt-0.5">{businessFunnel.completedProjects}</div>
            </div>
            <div className="rounded-lg bg-slate-900 text-white p-3">
              <div className="text-slate-300">Tổng giá trị HĐ</div>
              <div className="text-lg font-bold tabular-nums mt-0.5">{formatShortVnd(businessFunnel.totalContractValue)}</div>
            </div>
          </div>
        </div>
      )}

      {/* Project Health Matrix Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">
            Tổng quan Tiến độ ({projectHealthMatrix.length} dự án)
          </h3>
          <span className="text-xs text-slate-500">Bấm vào dòng bất kỳ để mở Không gian Dự án</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-3 font-semibold">Dự án</th>
                <th className="py-2.5 px-3 font-semibold">Leader</th>
                <th className="py-2.5 px-3 font-semibold text-right">Giá trị HĐ</th>
                <th className="py-2.5 px-3 font-semibold">Tiến độ Triển khai</th>
                <th className="py-2.5 px-3 font-semibold text-center">Cảnh báo</th>
                <th className="py-2.5 px-3 font-semibold text-right">Chi phí Ngoài (% HĐ)</th>
                <th className="py-2.5 px-3 font-semibold text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {projectHealthMatrix.map((row) => (
                <tr
                  key={row.projectId}
                  onClick={() => onOpenProject?.(row.projectId)}
                  className="hover:bg-blue-50/50 cursor-pointer"
                >
                  <td className="py-2.5 px-3">
                    <div className="font-bold text-slate-900">{row.name}</div>
                    <div className="text-[11px] font-mono text-slate-500">{row.code}</div>
                  </td>
                  <td className="py-2.5 px-3 text-slate-700">{row.leaderName}</td>
                  <td className="py-2.5 px-3 text-right font-semibold tabular-nums">{formatShortVnd(row.totalBudget)}</td>
                  <td className="py-2.5 px-3 min-w-[140px]">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-2 rounded-full bg-slate-200 overflow-hidden">
                        <div className="h-full bg-blue-600 rounded-full" style={{ width: `${row.executionPercent}%` }} />
                      </div>
                      <span className="font-bold text-slate-800 tabular-nums w-9 text-right">{row.executionPercent}%</span>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    {row.riskCount > 0 ? (
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${row.highRiskCount > 0 ? 'bg-rose-50 text-rose-700 border border-rose-200' : 'bg-amber-50 text-amber-800 border border-amber-200'}`}>
                        <AlertTriangle className="w-3 h-3" />
                        {row.riskCount} rủi ro
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold">Ổn định</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums">
                    <div className="font-bold text-slate-900">{formatVnd(row.externalCostTotal)}</div>
                    <div className={`text-[11px] ${row.isOverBudget ? 'text-rose-700 font-bold' : 'text-slate-500'}`}>
                      {row.costRatioPercent}% HĐ {row.isOverBudget && '• Vượt mức'}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <span className="inline-flex items-center gap-1 text-blue-600 font-semibold">
                      Mở <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </td>
                </tr>
              ))}
              {projectHealthMatrix.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-400">
                    Không có dự án nào khớp bộ lọc hiện tại.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
