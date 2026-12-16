import React from 'react';
import { PackageCheck, AlertTriangle, ArrowRight, Warehouse } from 'lucide-react';

export default function GoodsFunnelAndRisks({
  goodsFunnel,
  riskAlerts = [],
  onOpenFulfillment
}) {
  if (!goodsFunnel) return null;

  const totalBatches = goodsFunnel.totalBatches || 0;
  const denom = Math.max(totalBatches, 1);

  const funnelRows = [
    { label: 'Tổng số Lô hàng triển khai', value: totalBatches, color: 'bg-slate-700' },
    { label: 'Đã nhập kho đủ chứng từ (B1)', value: goodsFunnel.purchasedBatches || 0, color: 'bg-sky-600' },
    { label: 'Đã giao nhận hoàn tất (B2)', value: goodsFunnel.deliveredBatches || 0, color: 'bg-blue-600' },
    { label: 'Số lô có phát sinh gửi kho tạm (B2)', value: goodsFunnel.offsiteStoredBatches || 0, color: 'bg-amber-500' }
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Batch Fulfillment Funnel */}
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <PackageCheck className="w-4 h-4 text-blue-600" />
            <h3 className="text-sm font-bold text-slate-900">Phễu Vòng đời Lô hàng (B1 → B5)</h3>
          </div>
          {(goodsFunnel.offsiteStoredBatches || 0) > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-semibold">
              <Warehouse className="w-3 h-3" />
              {goodsFunnel.offsiteStoredBatches} lô có gửi kho tạm
            </span>
          )}
        </div>

        <div className="space-y-2.5">
          {funnelRows.map((row) => {
            const pct = totalBatches > 0 ? Math.min(100, Math.round((row.value / denom) * 100)) : 0;
            return (
              <div key={row.label} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-700 font-medium">{row.label}</span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {row.value} lô ({pct}%)
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                  <div className={`${row.color} h-full rounded-full`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>

        {/* Branch Split */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 text-xs">
          <div className="rounded-lg bg-emerald-50/70 border border-emerald-200 p-2.5">
            <div className="font-bold text-emerald-800">Nhánh Không LĐ (Bỏ qua B4)</div>
            <div className="mt-1 text-slate-700 tabular-nums">
              Hoàn thành ngay: <strong className="text-emerald-700">{goodsFunnel.nonInstallDoneBatches || 0}</strong> / {goodsFunnel.nonInstallTotalBatches || 0} lô
            </div>
          </div>
          <div className="rounded-lg bg-blue-50/70 border border-blue-200 p-2.5">
            <div className="font-bold text-blue-800">Nhánh Có LĐ (Bắt buộc B4)</div>
            <div className="mt-1 text-slate-700 tabular-nums">
              Xong: <strong className="text-emerald-700">{goodsFunnel.installDoneBatches || 0}</strong> • Đang lắp: <strong>{goodsFunnel.installInProgressBatches || 0}</strong> • Chờ: <strong>{goodsFunnel.installWaitingBatches || 0}</strong>
              {(goodsFunnel.installFailedBatches || 0) > 0 && (
                <span className="text-rose-700 font-bold"> • Lỗi: {goodsFunnel.installFailedBatches}</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Actionable Risk Alerts */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 space-y-3 flex flex-col">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600" />
            <h3 className="text-sm font-bold text-slate-900">
              Cảnh báo Điểm nghẽn ({riskAlerts.length})
            </h3>
          </div>
          {onOpenFulfillment && (
            <button
              type="button"
              onClick={onOpenFulfillment}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
            >
              Mở 5 Bước <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {riskAlerts.length === 0 ? (
          <div className="flex-1 flex items-center justify-center py-6 text-xs text-emerald-700 bg-emerald-50/50 rounded-lg border border-emerald-200">
            Không có điểm nghẽn khẩn cấp nào!
          </div>
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {riskAlerts.map((alert) => (
              <div
                key={alert.id}
                className={`rounded-lg border p-2.5 text-xs ${
                  alert.severity === 'high'
                    ? 'bg-rose-50 border-rose-200 text-rose-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                <div className="flex items-center gap-1.5 font-bold">
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      alert.severity === 'high' ? 'bg-rose-600 text-white' : 'bg-amber-500 text-white'
                    }`}
                  >
                    {alert.stepCode}
                  </span>
                  <span className="truncate">{alert.title}</span>
                </div>
                <div className="text-[11px] opacity-90 mt-0.5">{alert.detail}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
