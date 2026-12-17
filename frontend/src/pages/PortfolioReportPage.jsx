import React, { useEffect, useState } from 'react';
import { Filter, Building2, RefreshCw } from 'lucide-react';
import PersonnelWorkloadDonut from '../components/Analytics/PersonnelWorkloadDonut.jsx';
import PersonnelProgressBarWithDrilldown from '../components/Analytics/PersonnelProgressBarWithDrilldown.jsx';
import TwoPhaseProgressChart from '../components/Analytics/TwoPhaseProgressChart.jsx';
import ExternalCostChart from '../components/Analytics/ExternalCostChart.jsx';
import GoodsFunnelAndRisks from '../components/Analytics/GoodsFunnelAndRisks.jsx';
import ProjectHealthMatrix from '../components/Analytics/ProjectHealthMatrix.jsx';

export default function PortfolioReportPage({
  getPortfolioReport,
  onOpenProject
}) {
  const [period, setPeriod] = useState('all');
  const [status, setStatus] = useState('all');
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [report, setReport] = useState(() => {
    const initial = getPortfolioReport({ period: 'all', status: 'all', now: '2026-12-16T10:00:00+07:00' });
    return initial && typeof initial.then === 'function' ? null : initial;
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const res = getPortfolioReport({ period, status, now: '2026-12-16T10:00:00+07:00' });
    if (res && typeof res.then === 'function') {
      setLoading(true);
      setError('');
      res
        .then((data) => {
          if (active) {
            setReport(data);
            setLoading(false);
          }
        })
        .catch((err) => {
          if (active) {
            setError(err?.message || 'Không thể tải báo cáo tổng từ máy chủ.');
            setLoading(false);
          }
        });
    } else {
      setReport(res);
      setLoading(false);
    }
    return () => {
      active = false;
    };
  }, [getPortfolioReport, period, status]);

  if (!report) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2">
        {error ? (
          <div className="text-xs font-medium text-rose-700">{error}</div>
        ) : (
          <div className="inline-flex items-center gap-2 text-xs text-slate-600">
            <RefreshCw className="w-4 h-4 animate-spin text-blue-600" />
            Đang tải Báo cáo tổng Các dự án từ PostgreSQL...
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Executive Header & Global Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">
              Báo cáo tổng Các dự án (Toàn Công ty)
            </h2>
            {loading && <RefreshCw className="w-3.5 h-3.5 animate-spin text-blue-500" />}
          </div>
          <p className="text-xs text-slate-500">
            Theo dõi đồng thời toàn bộ danh mục gói thầu Tiền dự án và tất cả dự án đang triển khai, năng suất nhân sự đa dự án và chi phí ngoài hàng hóa.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 text-slate-500 font-medium">
            <Filter className="w-3.5 h-3.5" /> Bộ lọc:
          </span>
          <select
            aria-label="Lọc theo kỳ báo cáo"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800"
          >
            <option value="all">Tất cả thời gian</option>
            <option value="month">Tháng này</option>
            <option value="quarter">Quý này</option>
            <option value="year">Năm nay</option>
          </select>

          <select
            aria-label="Lọc theo trạng thái dự án"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800"
          >
            <option value="all">Tất cả trạng thái dự án</option>
            <option value="active">Đang triển khai</option>
            <option value="completed">Đã hoàn thành</option>
          </select>
        </div>
      </div>

      {/* End-to-End Business Funnel & Project Health Matrix */}
      <ProjectHealthMatrix
        businessFunnel={report.businessFunnel}
        projectHealthMatrix={report.projectHealthMatrix}
        onOpenProject={onOpenProject}
      />

      {/* Chart 1 & Chart 2: Company-wide Personnel Workload & Drill-down Across Projects */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-5">
          <PersonnelWorkloadDonut
            workloadPie={report.workloadPie}
            workloadPieActive={report.workloadPieActive}
            selectedUserId={selectedUserId}
            onSelectUser={setSelectedUserId}
            title="Biểu đồ 1: % Khối lượng công việc Nhân sự (Toàn Công ty)"
          />
        </div>
        <div className="xl:col-span-7">
          <PersonnelProgressBarWithDrilldown
            personnelProgress={report.personnelProgress}
            selectedUserId={selectedUserId}
            onSelectUser={setSelectedUserId}
            showProjectColumn
            title="Biểu đồ 2: Tiến độ theo Nhân sự Toàn Công ty (Bấm xem đầu việc mọi dự án)"
          />
        </div>
      </div>

      {/* Chart 3: Strictly Separated Two-Phase Progress across Company */}
      <TwoPhaseProgressChart
        twoPhaseProgress={report.twoPhaseProgress}
        title="Biểu đồ 3: Tiến độ Toàn Công ty"
      />

      {/* Chart 4: External Cost Analytics Comparing Projects */}
      <ExternalCostChart
        externalCosts={report.externalCosts}
        showByProject
        title="Biểu đồ 4: Chi phí Ngoài Hàng hóa Toàn Công ty & So sánh giữa các Dự án"
      />

      {/* Company-wide Goods Funnel & All Active Risk Alerts */}
      <GoodsFunnelAndRisks
        goodsFunnel={report.goodsFunnel}
        riskAlerts={report.riskAlerts}
      />
    </div>
  );
}
