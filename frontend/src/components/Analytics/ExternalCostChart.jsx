import React from 'react';
import { Wallet, AlertTriangle } from 'lucide-react';
import { formatShortVnd, formatVnd } from '../../utils/formatters.js';

const COST_GROUPS = [
  { key: 'shippingTotal', label: 'Vận chuyển (B2)', color: 'bg-blue-600', dot: '#2563eb' },
  { key: 'deliveryExtraTotal', label: 'Phát sinh giao nhận (B2)', color: 'bg-amber-500', dot: '#f59e0b' },
  { key: 'constructionLaborTotal', label: 'Thi công / Thuê thợ (B4)', color: 'bg-indigo-600', dot: '#4f46e5' },
  { key: 'constructionAllowanceTotal', label: 'Phụ cấp & phát sinh TC (B4)', color: 'bg-rose-500', dot: '#f43f5e' }
];

export default function ExternalCostChart({
  externalCosts,
  showByProject = false,
  title = 'Phân tích Chi phí Ngoài Hàng hóa (Vận chuyển · Phát sinh · Thi công · Phụ cấp)'
}) {
  if (!externalCosts) return null;
  const grandTotal = externalCosts.grandTotal || 0;
  const maxProjectCost = Math.max(...(externalCosts.byProject || []).map((p) => p.grandTotal || 0), 1);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Wallet className="w-4 h-4 text-rose-600" />
            <h3 className="text-sm font-bold text-slate-900">{title}</h3>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Chiếm <strong className={externalCosts.isOverBudget ? 'text-rose-700' : 'text-slate-900'}>{externalCosts.costRatioPercent}%</strong> giá trị hợp đồng ({formatShortVnd(externalCosts.projectValueTotal)})
            {externalCosts.budgetAmount > 0 && (
              <span> • Định mức dự trù: <strong>{formatVnd(externalCosts.budgetAmount)}</strong></span>
            )}
          </p>
        </div>

        <div className="text-right">
          <div className="text-lg font-bold text-slate-900 tabular-nums">{formatVnd(grandTotal)}</div>
          {externalCosts.isOverBudget ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-semibold">
              <AlertTriangle className="w-3 h-3" />
              Vượt định mức chi phí ngoài!
            </span>
          ) : (
            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
              Trong ngưỡng kiểm soát
            </span>
          )}
        </div>
      </div>

      {/* Stacked 4-Category Bar */}
      <div className="space-y-2">
        <div className="w-full h-5 rounded-full bg-slate-100 overflow-hidden flex">
          {grandTotal > 0 ? (
            COST_GROUPS.map((g) => {
              const val = externalCosts[g.key] || 0;
              const pct = (val / grandTotal) * 100;
              if (pct <= 0) return null;
              return (
                <div
                  key={g.key}
                  className={`${g.color} h-full transition-all`}
                  style={{ width: `${pct}%` }}
                  title={`${g.label}: ${formatVnd(val)} (${pct.toFixed(1)}%)`}
                />
              );
            })
          ) : (
            <div className="w-full h-full bg-slate-200" />
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          {COST_GROUPS.map((g) => {
            const val = externalCosts[g.key] || 0;
            const share = grandTotal > 0 ? Math.round((val / grandTotal) * 100) : 0;
            return (
              <div key={g.key} className="rounded-lg border border-slate-200 bg-slate-50/50 p-2.5">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: g.dot }} />
                  <span className="truncate">{g.label}</span>
                </div>
                <div className="text-sm font-bold text-slate-900 mt-1 tabular-nums">{formatVnd(val)}</div>
                <div className="text-[11px] text-slate-500 tabular-nums">{share}% tổng CP ngoài</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Portfolio mode: Compare External Cost by Project */}
      {showByProject && (externalCosts.byProject || []).length > 0 && (
        <div className="border-t border-slate-100 pt-3 space-y-2">
          <div className="text-xs font-bold text-slate-800">So sánh Chi phí Ngoài theo từng Dự án (Cao → Thấp)</div>
          <div className="space-y-2">
            {externalCosts.byProject.map((proj) => {
              const widthPct = Math.round((proj.grandTotal / maxProjectCost) * 100);
              return (
                <div key={proj.projectId} className="space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800 truncate">{proj.projectName}</span>
                    <span className="tabular-nums text-slate-700 shrink-0">
                      <strong>{formatVnd(proj.grandTotal)}</strong>{' '}
                      <span className={proj.isOverBudget ? 'text-rose-700 font-semibold' : 'text-slate-500'}>
                        ({proj.costRatioPercent}% HĐ)
                      </span>
                    </span>
                  </div>
                  <div className="w-full h-3 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full flex" style={{ width: `${widthPct}%` }}>
                      {proj.grandTotal > 0 &&
                        COST_GROUPS.map((g) => {
                          const part = ((proj[g.key] || 0) / proj.grandTotal) * 100;
                          if (part <= 0) return null;
                          return <div key={g.key} className={`${g.color} h-full`} style={{ width: `${part}%` }} />;
                        })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Top Extra Cost Items */}
      {(externalCosts.topExtraItems || []).length > 0 && (
        <div className="border-t border-slate-100 pt-3 space-y-2">
          <div className="text-xs font-bold text-slate-800">Top khoản phát sinh &amp; phụ cấp lớn nhất</div>
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-1.5 px-2.5 font-semibold">Khoản phát sinh / Phụ cấp</th>
                  {showByProject && <th className="py-1.5 px-2.5 font-semibold">Dự án</th>}
                  <th className="py-1.5 px-2.5 font-semibold">Phát sinh tại</th>
                  <th className="py-1.5 px-2.5 font-semibold text-right">Số tiền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {externalCosts.topExtraItems.slice(0, 6).map((item, idx) => (
                  <tr key={item.id || idx} className="hover:bg-slate-50">
                    <td className="py-1.5 px-2.5 font-medium text-slate-900">
                      <div>{item.name}</div>
                      {item.note && <div className="text-[11px] text-slate-500">{item.note}</div>}
                    </td>
                    {showByProject && <td className="py-1.5 px-2.5 text-slate-600">{item.projectName}</td>}
                    <td className="py-1.5 px-2.5 text-slate-600">{item.stepLabel}</td>
                    <td className="py-1.5 px-2.5 text-right font-bold text-rose-700 tabular-nums">
                      {formatVnd(item.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
