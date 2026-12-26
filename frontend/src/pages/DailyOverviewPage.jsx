import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Calendar,
  ChevronDown,
  ChevronRight,
  PieChart
} from 'lucide-react';
import {
  DAILY_TASK_PRIORITY_LABELS,
  DAILY_TASK_STATUSES,
  DAILY_TASK_STATUS_LABELS,
  buildDailyTasksOverview,
  collectDailyTaskAssignees,
  getTodayIsoVn
} from '../domain/daily-tasks.js';
import { formatVnDateTime } from '../utils/biddingFormatters.js';

const STATUS_CARDS = [
  { id: DAILY_TASK_STATUSES.BACKLOG, label: 'Tồn đọng', dotCls: 'bg-slate-400', barCls: 'bg-slate-400', ringCls: 'border-slate-400 bg-slate-50/70' },
  { id: DAILY_TASK_STATUSES.IN_PROGRESS, label: 'Đang làm', dotCls: 'bg-amber-400', barCls: 'bg-amber-400', ringCls: 'border-amber-400 bg-amber-50/60' },
  { id: DAILY_TASK_STATUSES.COMPLETED, label: 'Hoàn thành', dotCls: 'bg-emerald-500', barCls: 'bg-emerald-500', ringCls: 'border-emerald-500 bg-emerald-50/60' },
  { id: DAILY_TASK_STATUSES.CANCELLED, label: 'Hủy', dotCls: 'bg-rose-500', barCls: 'bg-rose-500', ringCls: 'border-rose-500 bg-rose-50/60' }
];

const PIE_COLORS = ['#2563eb', '#10b981', '#8b5cf6', '#f59e0b', '#ec4899', '#06b6d4'];

export default function DailyOverviewPage({
  tasks = [],
  users = [],
  onOpenDailyTasks
}) {
  const [selectedStatus, setSelectedStatus] = useState(null);
  const [expandedUserId, setExpandedUserId] = useState(null);
  const [period, setPeriod] = useState('day'); // day | week | month | all
  const [anchorDate, setAnchorDate] = useState(() => getTodayIsoVn());
  const [workloadScope, setWorkloadScope] = useState('all'); // all | in_progress

  const overview = useMemo(
    () => buildDailyTasksOverview(tasks, users, { period, date: anchorDate, workloadScope }),
    [tasks, users, period, anchorDate, workloadScope]
  );

  const { statusSummary, personnelProgress, workloadPie } = overview;
  const totalTasks = statusSummary.total || 0;
  const activeStatusTasks = selectedStatus ? (statusSummary.tasksByStatus[selectedStatus] || []) : [];

  const userMap = useMemo(
    () => new Map((Array.isArray(users) ? users : []).filter(Boolean).map((u) => [u.id, u])),
    [users]
  );

  const formatTaskAssignees = (task) => {
    const ids = collectDailyTaskAssignees(task);
    if (ids.length === 0) return task?.assigneeName || '';
    return ids
      .map((id) => userMap.get(id)?.fullName || (id === task?.assigneeId ? task?.assigneeName : '') || id)
      .filter(Boolean)
      .join(', ');
  };

  const pieGradient = useMemo(() => {
    const totalShares = workloadPie.totalShares
      || workloadPie.items.reduce((sum, item) => sum + item.taskCount, 0);
    if (!workloadPie.items.length || totalShares === 0) {
      return 'conic-gradient(#e2e8f0 0deg 360deg)';
    }
    let acc = 0;
    const stops = workloadPie.items.map((item, idx) => {
      const start = acc;
      const deg = (item.taskCount / totalShares) * 360;
      acc += deg;
      const color = PIE_COLORS[idx % PIE_COLORS.length];
      return `${color} ${start.toFixed(1)}deg ${acc.toFixed(1)}deg`;
    });
    return `conic-gradient(${stops.join(', ')})`;
  }, [workloadPie]);

  return (
    <div className="space-y-5">
      {/* Phần 1: Tổng quan trạng thái */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Tổng quan trạng thái</h2>
            <p className="text-xs text-slate-500">
              Phân bổ trạng thái công việc hàng ngày (bấm vào từng trạng thái để xem danh sách sắp xếp theo ngày tạo).{' '}
              {onOpenDailyTasks && (
                <button
                  type="button"
                  onClick={onOpenDailyTasks}
                  className="text-blue-600 hover:underline font-semibold cursor-pointer"
                >
                  Xem tất cả công việc
                </button>
              )}
            </p>
          </div>
          <span className="text-sm font-bold text-slate-900 tabular-nums">{totalTasks} việc</span>
        </div>

        {/* Stacked Progress Bar */}
        <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden flex">
          {totalTasks > 0 && STATUS_CARDS.map((card) => {
            const count = statusSummary.counts[card.id] || 0;
            if (count === 0) return null;
            const widthPct = (count / totalTasks) * 100;
            return (
              <div
                key={card.id}
                style={{ width: `${widthPct}%` }}
                className={`${card.barCls} h-full transition-all`}
                title={`${card.label}: ${count} việc`}
              />
            );
          })}
        </div>

        {/* 4 Status Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {STATUS_CARDS.map((card) => {
            const count = statusSummary.counts[card.id] || 0;
            const isSelected = selectedStatus === card.id;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => setSelectedStatus(isSelected ? null : card.id)}
                className={`text-left rounded-xl border p-3.5 transition cursor-pointer ${
                  isSelected ? card.ringCls : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                  <span className={`w-2.5 h-2.5 rounded-full ${card.dotCls}`} />
                  {card.label}
                </div>
                <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{count}</div>
              </button>
            );
          })}
        </div>

        {/* Drilldown list by status sorted by createdAt */}
        {selectedStatus && (
          <div data-testid="daily-status-drilldown" className="border border-slate-200 rounded-xl bg-slate-50/70 p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-slate-800">
              <span>
                Danh sách việc trạng thái &ldquo;{DAILY_TASK_STATUS_LABELS[selectedStatus]}&rdquo; ({activeStatusTasks.length} việc · sắp xếp theo thời gian tạo)
              </span>
              <button
                type="button"
                onClick={() => setSelectedStatus(null)}
                className="text-slate-500 hover:text-slate-800 font-medium cursor-pointer"
              >
                Thu gọn
              </button>
            </div>
            {activeStatusTasks.length === 0 ? (
              <div className="text-xs text-slate-500 py-2">Không có công việc nào ở trạng thái này.</div>
            ) : (
              <div className="divide-y divide-slate-200/80 bg-white rounded-lg border border-slate-200">
                {activeStatusTasks.map((t) => (
                  <div key={t.id} className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-semibold text-slate-900">{t.title}</span>
                      <span className="ml-2 text-[11px] text-slate-500">
                        ({DAILY_TASK_PRIORITY_LABELS[t.priority] || 'Trung bình'})
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-slate-500">
                      <span>Tạo: {formatVnDateTime(t.createdDate || t.createdAt)}</span>
                      {formatTaskAssignees(t) && (
                        <span className="font-medium text-slate-700">{formatTaskAssignees(t)}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Phần 2 & 3: Tiến độ Nhân sự + Biểu đồ Khối lượng (lọc Ngày / Tuần / Tháng) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        {/* Phần 2: Tiến độ công việc theo Nhân sự */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-blue-600" />
              Tiến độ công việc hàng ngày theo Nhân sự
            </h3>
            <span className="text-[11px] text-blue-600 font-medium">Bấm vào nhân sự để xem việc</span>
          </div>

          {personnelProgress.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500">Chưa có công việc nào được giao cho nhân sự.</div>
          ) : (
            <div className="space-y-2.5">
              {personnelProgress.map((p) => {
                const isExpanded = expandedUserId === p.userId;
                return (
                  <div key={p.userId} className="rounded-xl border border-slate-200 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setExpandedUserId(isExpanded ? null : p.userId)}
                      className="w-full p-3 text-left hover:bg-slate-50/70 transition cursor-pointer space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {isExpanded ? <ChevronDown className="w-4 h-4 text-slate-500" /> : <ChevronRight className="w-4 h-4 text-slate-500" />}
                          <span className="text-xs font-bold text-slate-900 truncate">{p.fullName}</span>
                          {p.overdueCount > 0 && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-semibold">
                              <AlertTriangle className="w-3 h-3" /> {p.overdueCount} quá hạn
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-xs shrink-0 tabular-nums">
                          <span className="text-slate-600 font-medium">{p.completedTasks}/{p.totalTasks} xong</span>
                          <span className="font-bold text-blue-700">{p.completionRate}%</span>
                        </div>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          style={{ width: `${p.completionRate}%` }}
                          className={`h-full rounded-full transition-all ${
                            p.completionRate === 100 ? 'bg-emerald-500' : 'bg-blue-600'
                          }`}
                        />
                      </div>
                    </button>

                    {isExpanded && (
                      <div data-testid={`personnel-tasks-${p.userId}`} className="border-t border-slate-200 bg-slate-50/70 p-2.5 space-y-1.5">
                        {p.tasks.map((t) => (
                          <div key={t.id} className="bg-white rounded-lg border border-slate-200 px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs">
                            <span className="font-medium text-slate-800 truncate">{t.title}</span>
                            <span className="text-[11px] font-semibold text-slate-600 shrink-0">
                              {DAILY_TASK_STATUS_LABELS[t.status] || t.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Phần 3: % Khối lượng công việc (Lọc Ngày / Tuần / Tháng) */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <PieChart className="w-4 h-4 text-blue-600" />
              % Khối lượng công việc hàng ngày
            </h3>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setWorkloadScope('all')}
                className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                  workloadScope === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Tất cả
              </button>
              <button
                type="button"
                onClick={() => setWorkloadScope('in_progress')}
                className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                  workloadScope === 'in_progress' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Đang làm
              </button>
            </div>
          </div>

          {/* Period Filter: Ngày | Tuần | Tháng | Tất cả */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 text-xs">
            <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-0.5">
              {[
                { id: 'day', label: 'Ngày' },
                { id: 'week', label: 'Tuần' },
                { id: 'month', label: 'Tháng' },
                { id: 'all', label: 'Tất cả' }
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPeriod(opt.id)}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                    period === opt.id ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {period !== 'all' && (
              <div className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <input
                  type="date"
                  aria-label="Chọn mốc ngày lọc khối lượng"
                  value={anchorDate}
                  onChange={(e) => setAnchorDate(e.target.value)}
                  className="rounded-lg border border-slate-200 px-2 py-1 text-xs"
                />
              </div>
            )}
          </div>

          {workloadPie.rangeStart && (
            <div className="text-[11px] text-slate-500">
              Kỳ thống kê: <strong>{workloadPie.rangeStart}</strong> → <strong>{workloadPie.rangeEnd}</strong>
            </div>
          )}

          {/* Donut + Legend */}
          <div className="flex flex-col sm:flex-row items-center gap-6 pt-1">
            <div
              className="w-36 h-36 rounded-full relative flex items-center justify-center shrink-0"
              style={{ background: pieGradient }}
            >
              <div className="w-22 h-22 rounded-full bg-white flex flex-col items-center justify-center shadow-inner">
                <span className="text-xl font-bold text-slate-900 tabular-nums">{workloadPie.totalTasks}</span>
                <span className="text-[10px] text-slate-500 font-medium">đầu việc</span>
              </div>
            </div>

            <div className="flex-1 w-full space-y-2 text-xs">
              {workloadPie.items.length === 0 ? (
                <div className="text-slate-500">Không có công việc trong kỳ đã chọn.</div>
              ) : (
                workloadPie.items.map((item, idx) => (
                  <div key={item.userId} className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                      />
                      <span className="font-medium text-slate-800 truncate">{item.fullName}</span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 tabular-nums">
                      <span className="text-slate-500">{item.taskCount} việc</span>
                      <span className="font-bold text-slate-900 w-12 text-right">{item.percentage}%</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
