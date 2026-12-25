import React, { useEffect, useRef, useState } from 'react';
import { Clock, X } from 'lucide-react';
import {
  END_OF_DAY_HM,
  currentTimeHmVn,
  nowDatetimeLocalVn,
  toDatetimeLocalVnWithDefault
} from '../../utils/dateTimeDefaults.js';

const HOURS = Array.from({ length: 24 }, (_, idx) => String(idx).padStart(2, '0'));
const MINUTES = Array.from({ length: 60 }, (_, idx) => String(idx).padStart(2, '0'));
const ITEM_HEIGHT = 32;

function splitDatetimeLocal(value) {
  const normalized = toDatetimeLocalVnWithDefault(value, false);
  if (!normalized || normalized.length < 16) {
    return { datePart: '', hourPart: '', minutePart: '' };
  }
  return {
    datePart: normalized.slice(0, 10),
    hourPart: normalized.slice(11, 13),
    minutePart: normalized.slice(14, 16)
  };
}

function WheelColumn({ items, selectedValue, onSelect, label }) {
  const listRef = useRef(null);
  const timerRef = useRef(null);
  const ignoreScrollRef = useRef(false);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const idx = Math.max(0, items.indexOf(selectedValue));
    ignoreScrollRef.current = true;
    el.scrollTop = idx * ITEM_HEIGHT;
    const t = setTimeout(() => {
      ignoreScrollRef.current = false;
    }, 60);
    return () => clearTimeout(t);
  }, [selectedValue, items]);

  const handleScroll = () => {
    if (ignoreScrollRef.current) return;
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      const el = listRef.current;
      if (!el) return;
      const idx = Math.min(items.length - 1, Math.max(0, Math.round(el.scrollTop / ITEM_HEIGHT)));
      const nextVal = items[idx];
      if (nextVal && nextVal !== selectedValue) {
        onSelect(nextVal);
      }
    }, 70);
  };

  const handleItemClick = (val, idx) => {
    const el = listRef.current;
    if (el) {
      if (typeof el.scrollTo === 'function') {
        el.scrollTo({ top: idx * ITEM_HEIGHT, behavior: 'smooth' });
      } else {
        el.scrollTop = idx * ITEM_HEIGHT;
      }
    }
    onSelect(val);
  };

  return (
    <div className="flex flex-col items-center">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
        {label}
      </div>
      <div className="relative h-40 w-14 overflow-hidden">
        <div className="pointer-events-none absolute inset-x-0 top-16 h-8 rounded-lg bg-white/15 border border-white/20" />
        <div
          ref={listRef}
          onScroll={handleScroll}
          role="listbox"
          aria-label={label}
          className="h-full overflow-y-auto snap-y snap-mandatory py-16 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {items.map((item, idx) => {
            const active = item === selectedValue;
            return (
              <button
                key={item}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => handleItemClick(item, idx)}
                className={`w-full h-8 snap-center flex items-center justify-center font-mono text-sm transition-colors cursor-pointer ${
                  active ? 'text-white font-bold text-base' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {item}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/**
 * Date + iPhone-style 24h Wheel Time Picker outputting `YYYY-MM-DDTHH:mm`.
 * - `defaultTime="now"`: displays and defaults to current Vietnam time (HH:mm).
 * - `defaultTime="endOfDay"`: displays and defaults to 23:59 (end of day).
 */
export default function DateTimeInput({
  value = '',
  onChange,
  defaultTime = 'now',
  disabled = false,
  required = false,
  compact = false,
  ariaLabel = '',
  className = ''
}) {
  const [wheelOpen, setWheelOpen] = useState(false);
  const wrapperRef = useRef(null);

  const fallbackHm = defaultTime === 'endOfDay' ? END_OF_DAY_HM : currentTimeHmVn();
  const { datePart, hourPart, minutePart } = splitDatetimeLocal(value);
  const displayHour = hourPart || fallbackHm.slice(0, 2);
  const displayMinute = minutePart || fallbackHm.slice(3, 5);

  useEffect(() => {
    if (!wheelOpen) return undefined;
    const handleOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setWheelOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setWheelOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [wheelOpen]);

  const handleDateChange = (e) => {
    const nextDate = e.target.value;
    if (!nextDate) {
      onChange?.('');
      return;
    }
    const timePart = (hourPart && minutePart) ? `${hourPart}:${minutePart}` : fallbackHm;
    onChange?.(`${nextDate}T${timePart}`);
  };

  const commitTime = (nextHour, nextMinute) => {
    const baseDate = datePart || nowDatetimeLocalVn().slice(0, 10);
    onChange?.(`${baseDate}T${nextHour}:${nextMinute}`);
  };

  return (
    <div ref={wrapperRef} className="relative">
      <div
        className={`inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white ${
          disabled ? 'bg-slate-100 text-slate-500 cursor-not-allowed' : ''
        } ${compact ? 'px-1.5 py-1 text-xs' : 'w-full justify-between px-2.5 py-1.5 text-xs'} ${className}`}
      >
        <input
          type="date"
          required={required}
          disabled={disabled}
          aria-label={ariaLabel || undefined}
          value={datePart}
          onChange={handleDateChange}
          className="bg-transparent text-slate-900 focus:outline-none min-w-0 flex-1 cursor-pointer disabled:cursor-not-allowed"
        />

        <div className="flex items-center gap-1 shrink-0 pl-1.5 border-l border-slate-200">
          <button
            type="button"
            disabled={disabled}
            onClick={() => setWheelOpen((prev) => !prev)}
            aria-label={ariaLabel ? `${ariaLabel} - Chọn giờ` : 'Chọn giờ'}
            title="Chọn giờ (vuốt / cuộn)"
            className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-xs transition cursor-pointer disabled:cursor-not-allowed ${
              wheelOpen
                ? 'bg-blue-600 text-white'
                : datePart
                  ? 'bg-slate-100 hover:bg-blue-50 text-slate-800 font-semibold'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-500'
            }`}
          >
            {!compact && <Clock className="w-3 h-3 shrink-0" />}
            <span>{displayHour}:{displayMinute}</span>
          </button>

          {!required && !disabled && datePart && (
            <button
              type="button"
              onClick={() => onChange?.('')}
              title="Xóa ngày giờ"
              aria-label={ariaLabel ? `Xóa ${ariaLabel}` : 'Xóa ngày giờ'}
              className="p-0.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {wheelOpen && !disabled && (
        <div
          role="dialog"
          aria-label={ariaLabel ? `Bảng chọn giờ ${ariaLabel}` : 'Bảng chọn giờ'}
          className="absolute right-0 mt-1.5 z-50 w-48 rounded-2xl bg-slate-900 text-white shadow-2xl border border-slate-700 p-3 space-y-2.5"
        >
          <div className="flex items-center justify-center gap-2">
            <WheelColumn
              label="Giờ"
              items={HOURS}
              selectedValue={displayHour}
              onSelect={(h) => commitTime(h, displayMinute)}
            />
            <span className="text-lg font-bold text-slate-400 pt-4">:</span>
            <WheelColumn
              label="Phút"
              items={MINUTES}
              selectedValue={displayMinute}
              onSelect={(m) => commitTime(displayHour, m)}
            />
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-[11px]">
            <button
              type="button"
              onClick={() => {
                const [h, m] = fallbackHm.split(':');
                commitTime(h, m);
              }}
              className="px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
            >
              {defaultTime === 'endOfDay' ? 'Cuối ngày (23:59)' : 'Hiện tại'}
            </button>
            <button
              type="button"
              onClick={() => setWheelOpen(false)}
              className="px-2.5 py-1 rounded-md bg-blue-600 hover:bg-blue-500 text-white font-semibold cursor-pointer"
            >
              Xong
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
