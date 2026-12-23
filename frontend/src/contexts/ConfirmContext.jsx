import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';

const ConfirmContext = createContext(null);

const DEFAULT_OPTIONS = {
  title: 'Xác nhận xóa',
  message: 'Bạn có chắc chắn muốn xóa mục này? Thao tác này không thể hoàn tác.',
  confirmLabel: 'Xác nhận xóa',
  cancelLabel: 'Hủy'
};

export function ConfirmProvider({ children }) {
  const [state, setState] = useState(null);

  const closeWith = useCallback((result) => {
    setState((current) => {
      if (current?.resolve) {
        current.resolve(result);
      }
      return null;
    });
  }, []);

  const confirm = useCallback((options = {}) => {
    const normalized = typeof options === 'string'
      ? { ...DEFAULT_OPTIONS, message: options }
      : { ...DEFAULT_OPTIONS, ...options };
    return new Promise((resolve) => {
      setState({ ...normalized, resolve });
    });
  }, []);

  useEffect(() => {
    if (!state) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        closeWith(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [state, closeWith]);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {state && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          onClick={() => closeWith(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-modal-title"
        >
          <div
            className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-4 h-4" />
                </span>
                <div className="space-y-1">
                  <h3 id="confirm-modal-title" className="text-sm font-bold text-slate-900">
                    {state.title}
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {state.message}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => closeWith(false)}
                aria-label="Đóng hộp xác nhận"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => closeWith(false)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                {state.cancelLabel}
              </button>
              <button
                type="button"
                onClick={() => closeWith(true)}
                className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-sm cursor-pointer"
              >
                {state.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  );
}

/**
 * Returns an async confirm function returning Promise<boolean>.
 * Falls back to resolving true only when a component is mounted standalone in isolation.
 */
export function useConfirm() {
  const ctx = useContext(ConfirmContext);
  if (typeof ctx === 'function') {
    return ctx;
  }
  return async () => true;
}
