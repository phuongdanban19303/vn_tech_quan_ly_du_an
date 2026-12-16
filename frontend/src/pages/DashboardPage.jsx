import React, { useState } from 'react';
import {
  Wallet,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  TrendingUp
} from 'lucide-react';
import { formatShortVnd, formatVnd } from '../utils/formatters.js';
import PersonnelWorkloadDonut from '../components/Analytics/PersonnelWorkloadDonut.jsx';
import PersonnelProgressBarWithDrilldown from '../components/Analytics/PersonnelProgressBarWithDrilldown.jsx';
import TwoPhaseProgressChart from '../components/Analytics/TwoPhaseProgressChart.jsx';
import ExternalCostChart from '../components/Analytics/ExternalCostChart.jsx';
import GoodsFunnelAndRisks from '../components/Analytics/GoodsFunnelAndRisks.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';

export default function DashboardPage({
  project,
  overviewReport,
  users = [],
  setupStats = null,
  onNavigateTab
}) {
  const { isLeader } = useAuth();
  const [selectedUserId, setSelectedUserId] = useState(null);

  if (!project || !overviewReport) return null;

  const leader = users.find((u) => u.id === project.leaderId);
  const {
    workloadPie,
    workloadPieActive,
    personnelProgress,
    twoPhaseProgress,
    externalCosts,
    goodsFunnel,
    riskAlerts,
    exceptionItems = []
  } = overviewReport;

  const highRiskCount = riskAlerts.filter((r) => r.severity === 'high').length;

  return (
    <div className="space-y-5">
      {/* Project Header Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
              {project.code}
            </span>
            <span className="text-xs text-slate-500">
              Leader điều phối: <strong className="text-slate-800">{leader?.fullName || 'Chưa gán'}</strong>
            </span>
            <span className="text-xs text-slate-500">
              • Hạn dự án: <strong className="text-slate-800">{project.dueDate || 'Chưa chốt'}</strong>
            </span>
          </div>
          <h2 className="text-lg font-bold text-slate-900">{project.name}</h2>
          {project.description && <p className="text-xs text-slate-600">{project.description}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isLeader && (
            <button
              type="button"
              onClick={() => onNavigateTab('portfolio')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              <BarChart3 className="w-3.5 h-3.5 text-indigo-600" />
              Báo cáo tổng Các dự án
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigateTab('fulfillment')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
          >
            Mở Quy trình 5 Bước
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Onboarding Setup Checklist for New/Incomplete Projects (Leader only) */}
      {isLeader && setupStats && (setupStats.locationCount === 0 || setupStats.allocationCount === 0 || setupStats.procurementCount === 0) && (
        <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-blue-900">
                Thiết lập Dự án mới (3 bước theo trình tự)
              </h3>
              <p className="text-xs text-blue-800/80">
                Cấu hình địa điểm và import Bảng kê 1 lần — Bước 1 &amp; Bước 2 sẽ tự động kế thừa mà không cần gõ lại sản phẩm.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
            {[
              {
                step: '1. Cây Địa điểm Triển khai',
                done: setupStats.locationCount > 0,
                desc: setupStats.locationCount > 0 ? `Đã có ${setupStats.locationCount} địa điểm` : 'Chưa có điểm nhận hàng',
                tab: 'locations',
                cta: 'Thiết lập Địa điểm'
              },
              {
                step: '2. Bảng kê Hàng hóa Dự án',
                done: setupStats.allocationCount > 0,
                desc: setupStats.allocationCount > 0 ? `Đã nhập ${setupStats.allocationCount} mặt hàng` : 'Import Excel 1 lần duy nhất',
                tab: 'allocations',
                cta: 'Nhập Bảng kê'
              },
              {
                step: '3. Tạo Lô Nhập mua (B1)',
                done: setupStats.procurementCount > 0,
                desc: setupStats.procurementCount > 0 ? `Đã có ${setupStats.procurementCount} lô nhập mua` : 'Tích chọn từ Bảng kê về tập kết',
                tab: 'fulfillment',
                cta: 'Mở Quy trình 5 Bước'
              }
            ].map((item) => (
              <div
                key={item.tab}
                className={`rounded-lg border p-3 flex items-center justify-between gap-2 ${
                  item.done ? 'bg-emerald-50/80 border-emerald-200' : 'bg-white border-blue-100'
                }`}
              >
                <div className="min-w-0">
                  <div className={`font-bold ${item.done ? 'text-emerald-800' : 'text-slate-900'}`}>
                    {item.done ? '✓ ' : ''}{item.step}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">{item.desc}</div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab(item.tab)}
                  className="shrink-0 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold cursor-pointer"
                >
                  {item.cta}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4 Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Giá trị hợp đồng dự án</span>
            <Wallet className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 tabular-nums">{formatShortVnd(project.totalBudget)}</div>
          <div className="text-xs text-slate-500 tabular-nums">{formatVnd(project.totalBudget)}</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Tiến độ Triển khai Dự án</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-bold text-blue-700 tabular-nums">
            {twoPhaseProgress.execution.completionPercent}%
          </div>
          <div className="text-xs text-slate-500 tabular-nums">
            Hoàn thành: <strong>{twoPhaseProgress.execution.completed}/{twoPhaseProgress.execution.total}</strong> hạng mục triển khai
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Tổng Chi phí Ngoài Hàng hóa</span>
            <TrendingUp className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 tabular-nums">
            {formatShortVnd(externalCosts.grandTotal)}
          </div>
          <div className={`text-xs tabular-nums ${externalCosts.isOverBudget ? 'text-rose-700 font-semibold' : 'text-slate-500'}`}>
            Chiếm <strong>{externalCosts.costRatioPercent}%</strong> HĐ {externalCosts.isOverBudget ? '• Vượt định mức!' : '• Trong ngưỡng'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Điểm nghẽn cần xử lý ngay</span>
            <AlertTriangle className={`w-4 h-4 ${riskAlerts.length > 0 ? 'text-rose-600' : 'text-emerald-600'}`} />
          </div>
          <div className={`text-xl font-bold tabular-nums ${highRiskCount > 0 ? 'text-rose-700' : 'text-slate-900'}`}>
            {riskAlerts.length} cảnh báo
          </div>
          <div className="text-xs text-slate-500">
            Mức độ cao: <strong className={highRiskCount > 0 ? 'text-rose-700' : 'text-slate-700'}>{highRiskCount}</strong> • Gửi kho tạm: <strong>{goodsFunnel.offsiteStoredQty} SP</strong>
          </div>
        </div>
      </div>

      {/* Chart 1 & Chart 2: Personnel Workload Donut + Interactive Progress Bar with Drill-down */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-5">
          <PersonnelWorkloadDonut
            workloadPie={workloadPie}
            workloadPieActive={workloadPieActive}
            selectedUserId={selectedUserId}
            onSelectUser={setSelectedUserId}
            title="Biểu đồ 1: % Khối lượng công việc theo Nhân sự"
          />
        </div>
        <div className="xl:col-span-7">
          <PersonnelProgressBarWithDrilldown
            personnelProgress={personnelProgress}
            selectedUserId={selectedUserId}
            onSelectUser={setSelectedUserId}
            showProjectColumn={false}
            title="Biểu đồ 2: Tiến độ hoàn thành theo Nhân sự (Bấm xem chi tiết)"
          />
        </div>
      </div>

      {/* Chart 3: Execution Progress Only */}
      <TwoPhaseProgressChart
        twoPhaseProgress={twoPhaseProgress}
        executionOnly
        title="Biểu đồ 3: Tiến độ Triển khai theo từng bước"
      />

      {/* Chart 4: Smart External Cost Analytics */}
      <ExternalCostChart
        externalCosts={externalCosts}
        showByProject={false}
        title="Biểu đồ 4: Chi phí Ngoài Hàng hóa (Vận chuyển · Phát sinh · Thi công · Phụ cấp)"
      />

      {/* Proposed Executive Additions: Goods Fulfillment Funnel + Actionable Risk Alerts */}
      <GoodsFunnelAndRisks
        goodsFunnel={goodsFunnel}
        riskAlerts={riskAlerts}
        onOpenFulfillment={() => onNavigateTab('fulfillment')}
      />

      {/* Contextual Exception Items (Only Offsite / Short Delivery / Install Failed) */}
      {exceptionItems.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Mặt hàng cần theo dõi tiến độ ({exceptionItems.length})
              </h3>
              <p className="text-xs text-slate-500">
                Chỉ lọc các mặt hàng đang gửi kho tạm, chưa giao đủ số lượng hoặc gặp vướng mắc lắp đặt.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('allocations')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
            >
              Xem Bảng kê Hàng hóa Dự án <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2 px-3 font-semibold">Mặt hàng</th>
                  <th className="py-2 px-3 font-semibold text-right">Đã giao / Tổng SL</th>
                  <th className="py-2 px-3 font-semibold">Tình trạng cần xử lý</th>
                  <th className="py-2 px-3 font-semibold">Ghi chú kho tạm</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {exceptionItems.slice(0, 6).map((item) => (
                  <tr key={item.allocationId} className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-semibold text-slate-900">{item.productName}</td>
                    <td className="py-2 px-3 text-right tabular-nums">
                      <strong>{item.receivedQty}</strong> / {item.totalQty} {item.unit}
                    </td>
                    <td className="py-2 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${
                          item.issueType === 'INSTALL_FAILED'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : item.issueType === 'OFFSITE_WAREHOUSE'
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {item.issueLabel}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-slate-600">{item.offsiteWarehouseNote || '—'}</td>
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
