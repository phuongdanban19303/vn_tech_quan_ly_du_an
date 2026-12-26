import React, { useEffect, useState } from 'react';
import { Clock, X } from 'lucide-react';
import {
  END_OF_DAY_HM,
  currentTimeHmVn,
  nowDatetimeLocalVn,
  toDatetimeLocalVnWithDefault
} from '../../utils/dateTimeDefaults.js';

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

function parseManualTime(rawText, fallbackHm) {
  const cleaned = String(rawText || '').trim();
  if (!cleaned) return fallbackHm;

  const colonMatch = cleaned.match(/^(\d{1,2})\s*:\s*(\d{1,2})$/);
  if (colonMatch) {
    const h = Math.min(23, Math.max(0, Number(colonMatch[1])));
    const m = Math.min(59, Math.max(0, Number(colonMatch[2])));
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  const digits = cleaned.replace(/\D/g, '');
  if (digits.length === 4) {
    const h = Math.min(23, Math.max(0, Number(digits.slice(0, 2))));
    const m = Math.min(59, Math.max(0, Number(digits.slice(2, 4))));
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  if (digits.length === 3) {
    const h = Math.min(23, Math.max(0, Number(digits.slice(0, 1))));
    const m = Math.min(59, Math.max(0, Number(digits.slice(1, 3))));
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  if (digits.length === 1 || digits.length === 2) {
    const h = Math.min(23, Math.max(0, Number(digits)));
    return `${String(h).padStart(2, '0')}:00`;
  }
  return fallbackHm;
}

/**
 * Date + direct manual 24h HH:mm input outputting `YYYY-MM-DDTHH:mm`.
 * - `defaultTime="now"`: defaults to current Vietnam time (HH:mm).
 * - `defaultTime="endOfDay"`: defaults to 23:59 (end of day).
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
  const fallbackHm = defaultTime === 'endOfDay' ? END_OF_DAY_HM : currentTimeHmVn();
  const { datePart, hourPart, minutePart } = splitDatetimeLocal(value);
  const resolvedHm = (hourPart && minutePart) ? `${hourPart}:${minutePart}` : fallbackHm;
  const [timeDraft, setTimeDraft] = useState(resolvedHm);

  useEffect(() => {
    setTimeDraft(resolvedHm);
  }, [resolvedHm]);

  const handleDateChange = (e) => {
    const nextDate = e.target.value;
    if (!nextDate) {
      onChange?.('');
      return;
    }
    const timePart = (hourPart && minutePart) ? `${hourPart}:${minutePart}` : fallbackHm;
    onChange?.(`${nextDate}T${timePart}`);
  };

  const commitTime = (nextHm) => {
    const normalizedHm = parseManualTime(nextHm, fallbackHm);
    setTimeDraft(normalizedHm);
    const baseDate = datePart || nowDatetimeLocalVn().slice(0, 10);
    onChange?.(`${baseDate}T${normalizedHm}`);
  };

  const handleTimeInputChange = (e) => {
    const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
    if (digits.length === 0) {
      setTimeDraft('');
      return;
    }
    if (digits.length <= 2) {
      setTimeDraft(digits);
      return;
    }
    const formatted = `${digits.slice(0, 2)}:${digits.slice(2)}`;
    if (digits.length === 4) {
      const h = Math.min(23, Math.max(0, Number(digits.slice(0, 2))));
      const m = Math.min(59, Math.max(0, Number(digits.slice(2, 4))));
      const clamped = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
      setTimeDraft(clamped);
      const baseDate = datePart || nowDatetimeLocalVn().slice(0, 10);
      onChange?.(`${baseDate}T${clamped}`);
      return;
    }
    setTimeDraft(formatted);
  };

  return (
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
        {!compact && <Clock className="w-3 h-3 text-slate-400 shrink-0" />}
        <input
          type="text"
          inputMode="numeric"
          maxLength={5}
          placeholder="HH:mm"
          disabled={disabled}
          aria-label={ariaLabel ? `${ariaLabel} - Giờ` : 'Giờ'}
          title="Nhập giờ theo định dạng 24h (VD: 09:30 hoặc 1630)"
          value={timeDraft}
          onFocus={(e) => e.target.select()}
          onChange={handleTimeInputChange}
          onBlur={() => commitTime(timeDraft)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitTime(timeDraft);
            }
          }}
          className="w-12 rounded bg-slate-50 focus:bg-white border border-transparent focus:border-blue-400 px-1 py-0.5 text-center font-mono text-xs font-semibold text-slate-800 focus:outline-none disabled:cursor-not-allowed"
        />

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
  );
}
