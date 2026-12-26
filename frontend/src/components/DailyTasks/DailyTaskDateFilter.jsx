import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { shiftIsoDateVn } from '../../domain/daily-tasks.js';

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function formatShortVn(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

function getMonthBounds(anchorIso) {
  const [y, m] = String(anchorIso).slice(0, 7).split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const mm = String(m).padStart(2, '0');
  return {
    start: `${y}-${mm}-01`,
    end: `${y}-${mm}-${String(lastDay).padStart(2, '0')}`
  };
}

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

function formatTriggerLabel({ mode, from, to }) {
  if (mode === 'today') return 'Hôm nay';
  if (mode === 'yesterday') return 'Hôm qua';
  if (mode === 'last7') return '7 ngày qua';
  if (mode === 'thisMonth') return 'Tháng này';
  if (!from && !to) return 'Tất cả ngày';
  if (from && (!to || from === to)) return formatShortVn(from);
  if (from && to) {
    const sameYear = from.slice(0, 4) === to.slice(0, 4);
    const left = sameYear ? `${from.slice(8, 10)}/${from.slice(5, 7)}` : formatShortVn(from);
    return `${left} – ${formatShortVn(to)}`;
  }
  return formatShortVn(to);
}

/**
 * Compact single-button Date Range Picker Popover for DailyTasksPage and MyDailyTasksPage.
 * Left column: quick presets + date field selector (Theo hạn / Theo ngày tạo).
 * Right column: single month calendar (click twice on same day for 1 day, or start -> hover -> end for range).
 */
export default function DailyTaskDateFilter({
  mode = 'all',
  dateField = 'dueDate',
  dateFrom = '',
  dateTo = '',
  todayIso,
  onChange,
  onDateFieldChange
}) {
  const containerRef = useRef(null);
  const [open, setOpen] = useState(false);

  const [initY, initM] = String(dateFrom || todayIso).slice(0, 7).split('-').map(Number);
  const [viewYear, setViewYear] = useState(initY || 2026);
  const [viewMonth, setViewMonth] = useState(initM || 12);

  const [draftFrom, setDraftFrom] = useState(dateFrom);
  const [draftTo, setDraftTo] = useState(dateTo);
  const [pickingEnd, setPickingEnd] = useState(false);
  const [hoverIso, setHoverIso] = useState('');

  const hasFilter = mode !== 'all' || Boolean(dateFrom) || Boolean(dateTo);
  const triggerLabel = formatTriggerLabel({ mode, from: dateFrom, to: dateTo });

  const openPopover = () => {
    const [y, m] = String(dateFrom || todayIso).slice(0, 7).split('-').map(Number);
    if (y && m) {
      setViewYear(y);
      setViewMonth(m);
    }
    setDraftFrom(dateFrom);
    setDraftTo(dateTo);
    setPickingEnd(false);
    setHoverIso('');
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return undefined;
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const monthCells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);

  const shiftMonth = (delta) => {
    const d = new Date(Date.UTC(viewYear, viewMonth - 1 + delta, 1));
    setViewYear(d.getUTCFullYear());
    setViewMonth(d.getUTCMonth() + 1);
  };

  const applyPreset = (nextMode, nextFrom, nextTo) => {
    onChange({ mode: nextMode, from: nextFrom, to: nextTo });
    setDraftFrom(nextFrom);
    setDraftTo(nextTo);
    setPickingEnd(false);
    setHoverIso('');
    setOpen(false);
  };

  const presets = [
    { id: 'all', label: 'Tất cả ngày', from: '', to: '' },
    { id: 'today', label: 'Hôm nay', from: todayIso, to: todayIso },
    {
      id: 'yesterday',
      label: 'Hôm qua',
      from: shiftIsoDateVn(todayIso, -1),
      to: shiftIsoDateVn(todayIso, -1)
    },
    {
      id: 'last7',
      label: '7 ngày qua',
      from: shiftIsoDateVn(todayIso, -6),
      to: todayIso
    },
    {
      id: 'thisMonth',
      label: 'Tháng này',
      from: getMonthBounds(todayIso).start,
      to: getMonthBounds(todayIso).end
    }
  ];

  const handleDayClick = (iso) => {
    if (!pickingEnd) {
      setDraftFrom(iso);
      setDraftTo('');
      setPickingEnd(true);
      setHoverIso(iso);
      return;
    }
    if (iso === draftFrom) {
      setDraftFrom(iso);
      setDraftTo(iso);
    } else if (iso < draftFrom) {
      setDraftTo(draftFrom);
      setDraftFrom(iso);
    } else {
      setDraftTo(iso);
    }
    setPickingEnd(false);
    setHoverIso('');
  };

  const handleApply = () => {
    if (!draftFrom && !draftTo) {
      applyPreset('all', '', '');
      return;
    }
    const finalFrom = draftFrom || draftTo;
    const finalTo = draftTo || draftFrom;
    onChange({
      mode: 'custom',
      from: finalFrom <= finalTo ? finalFrom : finalTo,
      to: finalFrom <= finalTo ? finalTo : finalFrom
    });
    setPickingEnd(false);
    setHoverIso('');
    setOpen(false);
  };

  // Determine visual highlight bounds (supports live hover preview when picking end date)
  const previewA = draftFrom;
  const previewB = pickingEnd ? (hoverIso || draftFrom) : (draftTo || draftFrom);
  const rangeStart = previewA && previewB ? (previewA <= previewB ? previewA : previewB) : '';
  const rangeEnd = previewA && previewB ? (previewA <= previewB ? previewB : previewA) : '';

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      <button
        type="button"
        aria-label="Lọc theo ngày"
        aria-expanded={open}
        onClick={() => (open ? setOpen(false) : openPopover())}
        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
          hasFilter
            ? 'border-blue-300 bg-blue-50 text-blue-700 hover:bg-blue-100'
            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
        }`}
      >
        <Calendar className="w-3.5 h-3.5 shrink-0" />
        <span>{triggerLabel}</span>
        {hasFilter && (
          <span
            role="button"
            tabIndex={0}
            aria-label="Xóa lọc ngày"
            onClick={(e) => {
              e.stopPropagation();
              applyPreset('all', '', '');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                e.stopPropagation();
                applyPreset('all', '', '');
              }
            }}
            className="ml-0.5 rounded-full p-0.5 hover:bg-blue-200/70 text-blue-600"
          >
            <X className="w-3 h-3" />
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Chọn khoảng ngày lọc"
          className="absolute right-0 top-full mt-1.5 z-40 rounded-xl border border-slate-200 bg-white shadow-xl flex flex-col sm:flex-row overflow-hidden w-[calc(100vw-2rem)] sm:w-auto max-w-[440px]"
        >
          {/* Left sidebar: quick presets + date field */}
          <div className="sm:w-36 border-b sm:border-b-0 sm:border-r border-slate-100 bg-slate-50/70 p-2 flex flex-col justify-between gap-2">
            <div className="flex sm:flex-col flex-wrap gap-1">
              {presets.map((p) => {
                const isActive = mode === p.id && !pickingEnd;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p.id, p.from, p.to)}
                    className={`text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      isActive
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-700 hover:bg-white hover:shadow-xs'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            <div className="pt-2 border-t border-slate-200/70">
              <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                Lọc theo
              </label>
              <select
                aria-label="Tiêu chí lọc ngày"
                value={dateField}
                onChange={(e) => onDateFieldChange(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700"
              >
                <option value="dueDate">Theo hạn</option>
                <option value="createdDate">Theo ngày tạo</option>
              </select>
            </div>
          </div>

          {/* Right side: single month range calendar */}
          <div className="p-3 w-full sm:w-[272px] space-y-2.5">
            <div className="flex items-center justify-between">
              <button
                type="button"
                aria-label="Tháng trước"
                onClick={() => shiftMonth(-1)}
                className="p-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-bold text-slate-900">
                Tháng {viewMonth} / {viewYear}
              </span>
              <button
                type="button"
                aria-label="Tháng sau"
                onClick={() => shiftMonth(1)}
                className="p-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-y-0.5 text-center">
              {WEEKDAYS.map((wd) => (
                <div key={wd} className="text-[10px] font-semibold text-slate-400 py-1">
                  {wd}
                </div>
              ))}
              {monthCells.map((cell, idx) => {
                if (!cell) return <div key={`b-${idx}`} className="h-8" />;
                const isStart = Boolean(rangeStart && cell.iso === rangeStart);
                const isEnd = Boolean(rangeEnd && cell.iso === rangeEnd);
                const isInRange = Boolean(rangeStart && rangeEnd && cell.iso > rangeStart && cell.iso < rangeEnd);
                const isToday = cell.iso === todayIso;

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    data-date={cell.iso}
                    aria-label={formatShortVn(cell.iso)}
                    onMouseEnter={() => {
                      if (pickingEnd) setHoverIso(cell.iso);
                    }}
                    onClick={() => handleDayClick(cell.iso)}
                    className={`h-8 text-xs font-medium transition cursor-pointer relative ${
                      isStart || isEnd
                        ? 'bg-blue-600 text-white font-bold rounded-lg z-10'
                        : isInRange
                          ? 'bg-blue-100 text-blue-800 rounded-none'
                          : isToday
                            ? 'border border-blue-400 text-blue-700 font-semibold rounded-lg hover:bg-blue-50'
                            : 'text-slate-700 hover:bg-slate-100 rounded-lg'
                    }`}
                  >
                    {cell.day}
                  </button>
                );
              })}
            </div>

            <div className="text-[11px] text-slate-500 min-h-[16px]">
              {pickingEnd && draftFrom
                ? `Bắt đầu: ${formatShortVn(draftFrom)} — bấm lại để xem 1 ngày hoặc chọn ngày kết thúc`
                : draftFrom && draftTo
                  ? (draftFrom === draftTo
                      ? `Đã chọn: ${formatShortVn(draftFrom)}`
                      : `Từ ${formatShortVn(draftFrom)} đến ${formatShortVn(draftTo)}`)
                  : 'Chọn ngày bắt đầu hoặc bấm preset bên trái'}
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => applyPreset('all', '', '')}
                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-600 cursor-pointer"
              >
                Xóa lọc
              </button>
              <button
                type="button"
                onClick={handleApply}
                className="px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
              >
                Áp dụng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
