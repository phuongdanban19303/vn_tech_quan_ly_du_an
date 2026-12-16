import React from 'react';
import { BarChart3, ChevronDown, ChevronRight, AlertTriangle, X } from 'lucide-react';

export default function PersonnelProgressBarWithDrilldown({
  personnelProgress = [],
  selectedUserId = null,
  onSelectUser,
  showProjectColumn = false,
  title = 'Tiến độ hoàn thành công việc theo Nhân sự'
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-blue-600" />
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
        </div>
        <span className="text-[11px] text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full font-medium">
          Bấm vào nhân sự để xem chi tiết công việc
        </span>
      </div>

      {personnelProgress.length === 0 ? (
        <div className="py-8 text-center text-xs text-slate-400">Chưa có dữ liệu tiến độ nhân sự.</div>
      ) : (
        <div className="space-y-2">
          {personnelProgress.map((person) => {
            const isSelected = selectedUserId === person.userId;
            return (
              <div
                key={person.userId}
                className={`rounded-lg border transition-colors overflow-hidden ${
                  isSelected
                    ? 'border-blue-400 bg-blue-50/40 shadow-xs'
                    : 'border-slate-200 bg-slate-50/50 hover:border-blue-300 hover:bg-slate-50'
                }`}
              >
                <button
                  type="button"
                  aria-expanded={isSelected}
                  onClick={() => onSelectUser?.(isSelected ? null : person.userId)}
                  className={`w-full text-left p-2.5 cursor-pointer transition-colors ${
                    isSelected ? 'bg-blue-50/80' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {isSelected ? (
                        <ChevronDown className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      )}
                      <span className="font-semibold text-slate-900 truncate">{person.fullName}</span>
                      {person.overdueCount > 0 && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-semibold shrink-0">
                          <AlertTriangle className="w-2.5 h-2.5" />
                          {person.overdueCount} quá hạn
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0 tabular-nums">
                      <span className="text-slate-500">
                        {person.completedTasks}/{person.totalTasks} xong
                      </span>
                      <span className="font-bold text-blue-700 w-10 text-right">
                        {person.completionPercent}%
                      </span>
                    </div>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        person.completionPercent >= 80
                          ? 'bg-emerald-500'
                          : person.completionPercent >= 40
                            ? 'bg-blue-600'
                            : 'bg-amber-500'
                      }`}
                      style={{ width: `${person.completionPercent}%` }}
                    />
                  </div>
                </button>

                {/* Inline Accordion Drill-down directly under this person */}
                {isSelected && (
                  <div className="border-t border-blue-200 bg-blue-50/40 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-slate-900">
                          Chi tiết công việc đang đảm nhiệm: {person.fullName} ({person.tasks.length} đầu việc)
                        </div>
                        <div className="text-[11px] text-slate-600">
                          Hoàn thành {person.completedTasks}/{person.totalTasks} ({person.completionPercent}%) • Quá hạn: {person.overdueCount}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectUser?.(null)}
                        className="p-1 rounded-lg hover:bg-blue-100 text-slate-500 cursor-pointer"
                        aria-label="Đóng chi tiết nhân sự"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="overflow-x-auto bg-white rounded-lg border border-blue-100 max-h-64 overflow-y-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600">
                          <tr>
                            {showProjectColumn && <th className="py-1.5 px-2.5 font-semibold">Dự án / Gói thầu</th>}
                            <th className="py-1.5 px-2.5 font-semibold">Giai đoạn &amp; Bước</th>
                            <th className="py-1.5 px-2.5 font-semibold">Đầu việc</th>
                            <th className="py-1.5 px-2.5 font-semibold text-right">% Tiến độ</th>
                            <th className="py-1.5 px-2.5 font-semibold">Hạn</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {person.tasks.map((task) => (
                            <tr key={task.id} className="hover:bg-slate-50">
                              {showProjectColumn && (
                                <td className="py-1.5 px-2.5 font-medium text-slate-700">{task.projectName}</td>
                              )}
                              <td className="py-1.5 px-2.5">
                                <span
                                  className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                    task.phase === 'PRE_PROJECT'
                                      ? 'bg-indigo-50 text-indigo-700'
                                      : 'bg-sky-50 text-sky-700'
                                  }`}
                                >
                                  {task.stepLabel}
                                </span>
                              </td>
                              <td className="py-1.5 px-2.5 font-medium text-slate-900">{task.title}</td>
                              <td className="py-1.5 px-2.5 text-right tabular-nums">
                                <span className={`font-bold ${task.progressPercent === 100 ? 'text-emerald-700' : 'text-slate-700'}`}>
                                  {task.progressPercent}%
                                </span>
                              </td>
                              <td className="py-1.5 px-2.5 whitespace-nowrap">
                                {task.dueDate ? (
                                  <span className={task.isOverdue ? 'text-rose-700 font-semibold' : 'text-slate-600'}>
                                    {String(task.dueDate).slice(0, 10)}
                                    {task.isOverdue && ' (Quá hạn)'}
                                  </span>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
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
          })}
        </div>
      )}
    </div>
  );
}
