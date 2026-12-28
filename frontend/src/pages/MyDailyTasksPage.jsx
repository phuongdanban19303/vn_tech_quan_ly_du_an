import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Kanban,
  List,
  Pencil,
  UserCheck,
  X
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useFileViewer } from '../contexts/FileViewerContext.jsx';
import {
  DAILY_TASK_PRIORITIES,
  DAILY_TASK_PRIORITY_LABELS,
  DAILY_TASK_STATUSES,
  DAILY_TASK_STATUS_LABELS,
  getDailyTaskDeadlineBadge,
  getTodayIsoVn,
  matchesDailyTaskDateRange,
  toVnDateKey
} from '../domain/daily-tasks.js';
import PaginationBar from '../components/Common/PaginationBar.jsx';
import { usePagination } from '../hooks/usePagination.js';
import DailyTaskKanbanBoard from '../components/DailyTasks/DailyTaskKanbanBoard.jsx';
import DailyTaskDateFilter from '../components/DailyTasks/DailyTaskDateFilter.jsx';
import DailyHandoverDocsSection, { DailyHandoverDocsBadges } from '../components/DailyTasks/DailyHandoverDocsSection.jsx';
import { formatVnDateTime } from '../utils/biddingFormatters.js';

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

const STATUS_BADGE = {
  backlog: 'bg-slate-100 text-slate-700 border-slate-200',
  in_progress: 'bg-amber-50 text-amber-800 border-amber-200',
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  cancelled: 'bg-rose-50 text-rose-700 border-rose-200'
};

function buildMonthGrid(year, month1Based) {
  const firstDay = new Date(Date.UTC(year, month1Based - 1, 1));
  const daysInMonth = new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
  const jsDay = firstDay.getUTCDay(); // 0=Sun..6=Sat
  const leadingBlanks = jsDay === 0 ? 6 : jsDay - 1; // Monday=0

  const cells = [];
  for (let i = 0; i < leadingBlanks; i += 1) cells.push(null);
  const mm = String(month1Based).padStart(2, '0');
  for (let d = 1; d <= daysInMonth; d += 1) {
    cells.push({
      day: d,
      iso: `${year}-${mm}-${String(d).padStart(2, '0')}`
    });
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export default function MyDailyTasksPage({
  tasks = [],
  onUpdateTask,
  initialDateIso = ''
}) {
  const { currentUser } = useAuth();
  const { openFile } = useFileViewer();
  const todayIso = initialDateIso || getTodayIsoVn();
  const [initYear, initMonth] = todayIso.split('-').map(Number);

  const [activeTab, setActiveTab] = useState('list'); // list | calendar
  const [dateFilter, setDateFilter] = useState({ mode: 'all', field: 'dueDate', from: '', to: '' });
  const [calYear, setCalYear] = useState(initYear || 2026);
  const [calMonth, setCalMonth] = useState(initMonth || 12);
  const [editingTask, setEditingTask] = useState(null);
  const [editStatus, setEditStatus] = useState(DAILY_TASK_STATUSES.IN_PROGRESS);
  const [editNote, setEditNote] = useState('');
  const [editHandoverDocs, setEditHandoverDocs] = useState([]);

  const myTasks = useMemo(() => {
    if (!currentUser) return [];
    return tasks.filter(
      (t) =>
        t &&
        (t.assigneeId === currentUser.id ||
          t.secondaryAssigneeId === currentUser.id ||
          (Array.isArray(t.assigneeIds) && t.assigneeIds.includes(currentUser.id)))
    );
  }, [tasks, currentUser]);

  const userMap = useMemo(() => {
    const map = new Map();
    if (currentUser?.id) map.set(currentUser.id, currentUser);
    return map;
  }, [currentUser]);

  const filteredMyTasks = useMemo(
    () => myTasks.filter((t) => matchesDailyTaskDateRange(t, dateFilter)),
    [myTasks, dateFilter]
  );

  const pagination = usePagination(filteredMyTasks, {
    defaultPageSize: 10,
    resetKey: `${currentUser?.id || ''}|${dateFilter.mode}|${dateFilter.field}|${dateFilter.from}|${dateFilter.to}`
  });

  const stats = useMemo(() => {
    let inProgress = 0;
    let overdue = 0;
    let completed = 0;
    for (const t of myTasks) {
      if (t.status === DAILY_TASK_STATUSES.IN_PROGRESS) inProgress += 1;
      if (t.status === DAILY_TASK_STATUSES.COMPLETED) completed += 1;
      const dueKey = toVnDateKey(t.dueDate);
      if (
        dueKey &&
        dueKey < todayIso &&
        t.status !== DAILY_TASK_STATUSES.COMPLETED &&
        t.status !== DAILY_TASK_STATUSES.CANCELLED
      ) {
        overdue += 1;
      }
    }
    return { inProgress, overdue, completed };
  }, [myTasks, todayIso]);

  const monthCells = useMemo(() => buildMonthGrid(calYear, calMonth), [calYear, calMonth]);

  const tasksByDate = useMemo(() => {
    const map = new Map();
    for (const t of filteredMyTasks) {
      const key = toVnDateKey(t.dueDate) || toVnDateKey(t.createdDate || t.createdAt);
      if (!key) continue;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(t);
    }
    return map;
  }, [filteredMyTasks]);

  const shiftMonth = (delta) => {
    const d = new Date(Date.UTC(calYear, calMonth - 1 + delta, 1));
    setCalYear(d.getUTCFullYear());
    setCalMonth(d.getUTCMonth() + 1);
  };

  const jumpToday = () => {
    const [y, m] = todayIso.split('-').map(Number);
    setCalYear(y);
    setCalMonth(m);
  };

  const openTaskModal = (task) => {
    setEditingTask(task);
    setEditStatus(task.status || DAILY_TASK_STATUSES.IN_PROGRESS);
    setEditNote(task.resultNote || '');
    setEditHandoverDocs(
      Array.isArray(task.handoverDocs)
        ? task.handoverDocs.map((d, idx) => ({
            id: d.id || `hdoc-${idx}`,
            name: d.name || '',
            status: d.status || 'chua_nhan',
            receivedAt: d.receivedAt || '',
            note: d.note || '',
            files: Array.isArray(d.files) ? d.files : []
          }))
        : []
    );
  };

  const handleSaveModal = async (e) => {
    e.preventDefault();
    if (!editingTask || !onUpdateTask) return;
    await onUpdateTask(editingTask.id, {
      status: editStatus,
      resultNote: editNote,
      handoverDocs: editHandoverDocs.map((d) => ({
        id: d.id,
        name: (d.name || '').trim(),
        status: d.status || 'chua_nhan',
        receivedAt: d.receivedAt || '',
        note: d.note || '',
        files: Array.isArray(d.files) ? d.files : []
      }))
    });
    setEditingTask(null);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">Việc hàng ngày của tôi</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {stats.inProgress} việc đang làm · {stats.overdue} trễ hạn · {stats.completed} đã xong
          </p>
        </div>

        {/* 3 Tabs: Danh sách | Bảng công việc | Lịch + Compact Date Range Picker */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div role="tablist" aria-label="Chế độ xem việc của tôi" className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'list'}
              onClick={() => setActiveTab('list')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                activeTab === 'list'
                  ? 'bg-white border-slate-300 text-slate-900 shadow-xs'
                  : 'bg-slate-50 border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              Danh sách
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'kanban'}
              onClick={() => setActiveTab('kanban')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                activeTab === 'kanban'
                  ? 'bg-slate-900 border-slate-900 text-white shadow-xs'
                  : 'bg-slate-50 border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Kanban className="w-3.5 h-3.5" />
              Bảng công việc
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'calendar'}
              onClick={() => setActiveTab('calendar')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                activeTab === 'calendar'
                  ? 'bg-white border-slate-300 text-slate-900 shadow-xs'
                  : 'bg-slate-50 border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <CalendarIcon className="w-3.5 h-3.5" />
              Lịch
            </button>
          </div>

          <DailyTaskDateFilter
            mode={dateFilter.mode}
            dateField={dateFilter.field}
            dateFrom={dateFilter.from}
            dateTo={dateFilter.to}
            todayIso={todayIso}
            onChange={({ mode, from, to }) => setDateFilter((prev) => ({ ...prev, mode, from, to }))}
            onDateFieldChange={(field) => setDateFilter((prev) => ({ ...prev, field }))}
          />
        </div>
      </div>

      {/* Body */}
      {activeTab === 'kanban' ? (
        <DailyTaskKanbanBoard
          tasks={filteredMyTasks}
          userMap={userMap}
          currentUser={currentUser}
          onInspectOrEdit={openTaskModal}
          onClaimTask={null}
          onMoveStatus={(task, nextStatus) => onUpdateTask?.(task.id, { status: nextStatus })}
          onQuickAdd={null}
        />
      ) : activeTab === 'list' ? (
        filteredMyTasks.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-2">
            <div className="w-10 h-10 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center mx-auto text-slate-500">
              <UserCheck className="w-5 h-5" />
            </div>
            <p className="text-xs font-medium text-slate-600">
              {myTasks.length === 0
                ? 'Bạn không có việc hàng ngày nào đang được giao.'
                : 'Không có công việc phù hợp với bộ lọc ngày đã chọn.'}
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {pagination.pageItems.map((task) => {
              const isUrgent = task.priority === DAILY_TASK_PRIORITIES.URGENT;
              const stCls = STATUS_BADGE[task.status] || STATUS_BADGE.backlog;
              const deadlineBadge = getDailyTaskDeadlineBadge(task.dueDate, task.status, todayIso);
              const leftBorderCls = task.status === DAILY_TASK_STATUSES.COMPLETED
                ? 'border-l-emerald-500'
                : (task.status === DAILY_TASK_STATUSES.CANCELLED
                  ? 'border-l-slate-300'
                  : (isUrgent
                    ? 'border-l-rose-500'
                    : (task.status === DAILY_TASK_STATUSES.IN_PROGRESS ? 'border-l-amber-500' : 'border-l-slate-300')));

              return (
                <div
                  key={task.id}
                  className={`bg-white border border-slate-200 border-l-4 ${leftBorderCls} rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3 hover:shadow-sm transition`}
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openTaskModal(task)}
                        className="text-sm font-bold text-slate-900 hover:text-blue-700 text-left cursor-pointer hover:underline"
                      >
                        {task.title}
                      </button>
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${stCls}`}>
                        <span aria-hidden="true" className="text-[9px]">●</span>
                        {DAILY_TASK_STATUS_LABELS[task.status] || task.status}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] ${
                          isUrgent ? 'font-bold text-rose-600' : 'font-medium text-slate-500'
                        }`}
                      >
                        {isUrgent && <AlertCircle className="w-3 h-3" />}
                        {isUrgent ? 'Khẩn cấp' : `Mức độ: ${DAILY_TASK_PRIORITY_LABELS[task.priority] || 'Trung bình'}`}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2.5 pt-0.5">
                      <span>Ngày tạo: {formatVnDateTime(task.createdDate)}</span>
                      {task.dueDate && (
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-800 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md">
                          Hạn kết thúc: {formatVnDateTime(task.dueDate)}
                        </span>
                      )}
                      {deadlineBadge && (
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] ${deadlineBadge.cls}`}>
                          {deadlineBadge.label}
                        </span>
                      )}
                    </div>
                    <DailyHandoverDocsBadges docs={task.handoverDocs} onClick={() => openTaskModal(task)} />
                  </div>

                  {onUpdateTask && (
                    <div className="flex items-center gap-2">
                      <select
                        aria-label={`Trạng thái ${task.title}`}
                        value={task.status}
                        onChange={(e) => onUpdateTask(task.id, { status: e.target.value })}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
                      >
                        <option value={DAILY_TASK_STATUSES.BACKLOG}>Tồn đọng</option>
                        <option value={DAILY_TASK_STATUSES.IN_PROGRESS}>Đang làm</option>
                        <option value={DAILY_TASK_STATUSES.COMPLETED}>Hoàn thành</option>
                        <option value={DAILY_TASK_STATUSES.CANCELLED}>Hủy</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => openTaskModal(task)}
                        title="Chỉnh sửa"
                        aria-label={`Chỉnh sửa việc ${task.title}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Chỉnh sửa
                      </button>
                      {task.status !== DAILY_TASK_STATUSES.COMPLETED && (
                        <button
                          type="button"
                          onClick={() => onUpdateTask(task.id, { status: DAILY_TASK_STATUSES.COMPLETED })}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Xong
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            <PaginationBar
              {...pagination}
              itemLabel="công việc"
              onPageChange={pagination.setPage}
              onPageSizeChange={pagination.setPageSize}
            />
          </div>
        )
      ) : (
        /* Calendar View (T2 -> CN) */
        <div data-testid="my-daily-calendar" className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Tháng trước"
              onClick={() => shiftMonth(-1)}
              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-sm font-bold text-slate-900 min-w-[115px] text-center">
              Tháng {calMonth} {calYear}
            </span>
            <button
              type="button"
              aria-label="Tháng sau"
              onClick={() => shiftMonth(1)}
              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={jumpToday}
              className="px-3 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer ml-1"
            >
              Hôm nay
            </button>
          </div>

          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="grid grid-cols-7 bg-slate-50 border-b border-slate-200">
              {WEEKDAYS.map((wd) => (
                <div key={wd} className="py-2 text-center text-[11px] font-bold text-slate-600 border-r last:border-r-0 border-slate-200">
                  {wd}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {monthCells.map((cell, idx) => {
                if (!cell) {
                  return <div key={`blank-${idx}`} className="min-h-[92px] bg-slate-50/40 border-r border-b border-slate-200 last:border-r-0" />;
                }
                const dayTasks = tasksByDate.get(cell.iso) || [];
                const isToday = cell.iso === todayIso;
                return (
                  <div
                    key={cell.iso}
                    className="min-h-[92px] p-1.5 border-r border-b border-slate-200 bg-white flex flex-col gap-1"
                  >
                    <div className="flex justify-end">
                      <span
                        className={`w-6 h-6 rounded-full text-[11px] font-semibold flex items-center justify-center ${
                          isToday ? 'bg-blue-600 text-white font-bold' : 'text-slate-500'
                        }`}
                      >
                        {cell.day}
                      </span>
                    </div>
                    <div className="space-y-1 overflow-y-auto max-h-[65px]">
                      {dayTasks.map((t) => {
                        const isUrgent = t.priority === DAILY_TASK_PRIORITIES.URGENT;
                        const isDone = t.status === DAILY_TASK_STATUSES.COMPLETED;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => openTaskModal(t)}
                            className={`w-full text-left px-1.5 py-0.5 rounded text-[10px] font-semibold truncate cursor-pointer border ${
                              isDone
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 line-through'
                                : isUrgent
                                  ? 'bg-rose-50 text-rose-800 border-rose-200'
                                  : 'bg-blue-50 text-blue-800 border-blue-200'
                            }`}
                            title={t.title}
                          >
                            {t.title}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Update Task from My List / Calendar */}
      {editingTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 overflow-y-auto">
          <form onSubmit={handleSaveModal} className="w-full max-w-5xl bg-white rounded-xl p-5 space-y-4 shadow-xl border border-slate-200 my-6 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="text-base font-bold text-slate-900">{editingTask.title}</h3>
              <button type="button" onClick={() => setEditingTask(null)} className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-5 space-y-3">
                <div className="text-xs">
                  <label className="block font-semibold text-slate-700 mb-1">Trạng thái</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 bg-white"
                  >
                    <option value={DAILY_TASK_STATUSES.BACKLOG}>Tồn đọng</option>
                    <option value={DAILY_TASK_STATUSES.IN_PROGRESS}>Đang làm</option>
                    <option value={DAILY_TASK_STATUSES.COMPLETED}>Hoàn thành</option>
                    <option value={DAILY_TASK_STATUSES.CANCELLED}>Hủy</option>
                  </select>
                </div>
                <div className="text-xs">
                  <label className="block font-semibold text-slate-700 mb-1">Kết quả / Ghi chú</label>
                  <textarea
                    rows={4}
                    value={editNote}
                    onChange={(e) => setEditNote(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
                  />
                </div>
              </div>
              <div className="lg:col-span-7">
                <DailyHandoverDocsSection
                  docs={editHandoverDocs}
                  currentUser={currentUser}
                  onChangeDocs={setEditHandoverDocs}
                  onOpenFile={openFile}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button type="button" onClick={() => setEditingTask(null)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs cursor-pointer">Đóng</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer">Lưu cập nhật</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
