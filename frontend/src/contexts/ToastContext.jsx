import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

const DEFAULT_DURATION_MS = 4000;
const ERROR_DURATION_MS = 5000;
const MAX_TOASTS = 5;

const TOAST_VARIANTS = {
  success: {
    title: 'Thành công',
    icon: CheckCircle2,
    containerCls: 'bg-white border-emerald-200 border-l-4 border-l-emerald-500 text-slate-800',
    iconCls: 'text-emerald-600',
    titleCls: 'text-emerald-800',
    role: 'status'
  },
  error: {
    title: 'Có lỗi xảy ra',
    icon: AlertCircle,
    containerCls: 'bg-white border-rose-200 border-l-4 border-l-rose-500 text-slate-800',
    iconCls: 'text-rose-600',
    titleCls: 'text-rose-800',
    role: 'alert'
  },
  warning: {
    title: 'Cảnh báo',
    icon: AlertTriangle,
    containerCls: 'bg-white border-amber-200 border-l-4 border-l-amber-500 text-slate-800',
    iconCls: 'text-amber-600',
    titleCls: 'text-amber-800',
    role: 'alert'
  },
  info: {
    title: 'Thông báo',
    icon: Info,
    containerCls: 'bg-white border-blue-200 border-l-4 border-l-blue-500 text-slate-800',
    iconCls: 'text-blue-600',
    titleCls: 'text-blue-800',
    role: 'status'
  }
};

const NOOP_CONTEXT = {
  showToast: () => null,
  dismissToast: () => {},
  notify: () => null,
  toast: {
    success: () => null,
    error: () => null,
    warning: () => null,
    info: () => null
  }
};

const ToastContext = createContext(NOOP_CONTEXT);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());
  const seqRef = useRef(0);

  const dismissToast = useCallback((id) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback((message, type = 'info', options = {}) => {
    const text = String(message || '').trim();
    if (!text) return null;

    const variant = Object.prototype.hasOwnProperty.call(TOAST_VARIANTS, type) ? type : 'info';
    const duration = typeof options.duration === 'number'
      ? options.duration
      : (variant === 'error' ? ERROR_DURATION_MS : DEFAULT_DURATION_MS);

    seqRef.current += 1;
    const id = `toast-${Date.now()}-${seqRef.current}`;

    setToasts((prev) => {
      const next = [...prev, { id, message: text, type: variant, title: options.title || TOAST_VARIANTS[variant].title }];
      if (next.length > MAX_TOASTS) {
        const overflow = next.slice(0, next.length - MAX_TOASTS);
        for (const old of overflow) {
          const oldTimer = timersRef.current.get(old.id);
          if (oldTimer) {
            clearTimeout(oldTimer);
            timersRef.current.delete(old.id);
          }
        }
        return next.slice(next.length - MAX_TOASTS);
      }
      return next;
    });

    if (duration > 0) {
      const timer = setTimeout(() => {
        dismissToast(id);
      }, duration);
      timersRef.current.set(id, timer);
    }

    return id;
  }, [dismissToast]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  const value = useMemo(() => ({
    showToast,
    dismissToast,
    notify: showToast,
    toast: {
      success: (msg, opts) => showToast(msg, 'success', opts),
      error: (msg, opts) => showToast(msg, 'error', opts),
      warning: (msg, opts) => showToast(msg, 'warning', opts),
      info: (msg, opts) => showToast(msg, 'info', opts)
    }
  }), [showToast, dismissToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        data-testid="toast-container"
        className="no-print fixed top-4 right-4 z-[9999] flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
      >
        {toasts.map((item) => {
          const meta = TOAST_VARIANTS[item.type] || TOAST_VARIANTS.info;
          const Icon = meta.icon;
          return (
            <div
              key={item.id}
              role={meta.role}
              className={`pointer-events-auto animate-toast-in flex items-start gap-2.5 rounded-xl border p-3 shadow-lg ${meta.containerCls}`}
            >
              <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${meta.iconCls}`} />
              <div className="min-w-0 flex-1">
                <div className={`text-xs font-bold leading-tight ${meta.titleCls}`}>
                  {item.title}
                </div>
                <div className="text-xs text-slate-700 mt-0.5 leading-snug break-words">
                  {item.message}
                </div>
              </div>
              <button
                type="button"
                aria-label="Đóng thông báo"
                onClick={() => dismissToast(item.id)}
                className="p-0.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
