export const DEFAULT_PAGE_SIZE = 10;
export const DEFAULT_PAGE_SIZE_OPTIONS = [10, 20, 50];
const MAX_VISIBLE_PAGES_WITHOUT_ELLIPSIS = 5;

function normalizePositiveInt(value, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return fallback;
  return Math.floor(num);
}

/**
 * Slices an array for client-side pagination with strict input validation.
 */
export function paginateItems(items, page = 1, pageSize = DEFAULT_PAGE_SIZE) {
  const safePageSize = normalizePositiveInt(pageSize, DEFAULT_PAGE_SIZE);
  const safeItems = Array.isArray(items) ? items : [];
  const totalItems = safeItems.length;

  if (totalItems === 0) {
    return {
      pageItems: [],
      currentPage: 1,
      pageSize: safePageSize,
      totalItems: 0,
      totalPages: 1,
      startItem: 0,
      endItem: 0
    };
  }

  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
  const rawPage = normalizePositiveInt(page, 1);
  const currentPage = Math.min(rawPage, totalPages);
  const startIdx = (currentPage - 1) * safePageSize;
  const endIdx = Math.min(totalItems, startIdx + safePageSize);

  return {
    pageItems: safeItems.slice(startIdx, endIdx),
    currentPage,
    pageSize: safePageSize,
    totalItems,
    totalPages,
    startItem: startIdx + 1,
    endItem: endIdx
  };
}

/**
 * Builds a compact list of page numbers with ellipsis markers ('…').
 */
export function buildPageNumbers(currentPage, totalPages) {
  const safeTotal = normalizePositiveInt(totalPages, 1);
  const safeCurrent = Math.min(normalizePositiveInt(currentPage, 1), safeTotal);

  if (safeTotal <= MAX_VISIBLE_PAGES_WITHOUT_ELLIPSIS) {
    return Array.from({ length: safeTotal }, (_, i) => i + 1);
  }

  if (safeCurrent <= 3) {
    return [1, 2, 3, '…', safeTotal];
  }

  if (safeCurrent >= safeTotal - 2) {
    return [1, '…', safeTotal - 2, safeTotal - 1, safeTotal];
  }

  return [1, '…', safeCurrent - 1, safeCurrent, safeCurrent + 1, '…', safeTotal];
}
