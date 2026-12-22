import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  DEFAULT_PAGE_SIZE_OPTIONS,
  buildPageNumbers
} from '../../utils/pagination.js';

export default function PaginationBar({
  currentPage = 1,
  totalPages = 1,
  totalItems = 0,
  pageSize = 10,
  startItem = 0,
  endItem = 0,
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  itemLabel = 'mục',
  onPageChange,
  onPageSizeChange,
  className = ''
}) {
  if (!totalItems || totalItems <= 0) {
    return null;
  }

  const pages = buildPageNumbers(currentPage, totalPages);
  const canPrev = currentPage > 1;
  const canNext = currentPage < totalPages;

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-white border border-slate-200 rounded-xl text-xs text-slate-600 ${className}`}
    >
      <div className="flex flex-wrap items-center gap-3">
        <span>
          Hiển thị{' '}
          <strong className="font-semibold text-slate-900 tabular-nums">
            {startItem}–{endItem}
          </strong>{' '}
          / <strong className="font-semibold text-slate-900 tabular-nums">{totalItems}</strong> {itemLabel}
        </span>

        {typeof onPageSizeChange === 'function' && (
          <label className="inline-flex items-center gap-1.5 text-slate-500">
            <span>Số dòng mỗi trang:</span>
            <select
              aria-label="Số dòng mỗi trang"
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/30 cursor-pointer"
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {totalPages > 1 && (
        <nav aria-label="Phân trang" className="inline-flex items-center gap-1">
          <button
            type="button"
            disabled={!canPrev}
            onClick={() => onPageChange?.(currentPage - 1)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-medium hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Trước
          </button>

          {pages.map((entry, idx) =>
            entry === '…' ? (
              <span key={`ellipsis-${idx}`} className="px-2 py-1 text-slate-400 select-none">
                …
              </span>
            ) : (
              <button
                key={entry}
                type="button"
                aria-current={entry === currentPage ? 'page' : undefined}
                onClick={() => onPageChange?.(entry)}
                className={`min-w-[32px] h-8 px-2 rounded-lg text-xs font-semibold tabular-nums transition cursor-pointer ${
                  entry === currentPage
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {entry}
              </button>
            )
          )}

          <button
            type="button"
            disabled={!canNext}
            onClick={() => onPageChange?.(currentPage + 1)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-medium hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            Sau
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </nav>
      )}
    </div>
  );
}
