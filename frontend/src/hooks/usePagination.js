import { useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_PAGE_SIZE, paginateItems } from '../utils/pagination.js';

/**
 * Client-side pagination state hook.
 * Automatically resets to page 1 whenever resetKey changes (search/filter/project).
 */
export function usePagination(items, options = {}) {
  const { defaultPageSize = DEFAULT_PAGE_SIZE, resetKey = '' } = options;
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);
  const prevResetKeyRef = useRef(resetKey);

  useEffect(() => {
    if (prevResetKeyRef.current !== resetKey) {
      prevResetKeyRef.current = resetKey;
      setPage(1);
    }
  }, [resetKey]);

  const pagination = useMemo(
    () => paginateItems(items, page, pageSize),
    [items, page, pageSize]
  );

  useEffect(() => {
    if (page !== pagination.currentPage) {
      setPage(pagination.currentPage);
    }
  }, [page, pagination.currentPage]);

  const handlePageSizeChange = (nextSize) => {
    setPageSize(nextSize);
    setPage(1);
  };

  return {
    ...pagination,
    setPage,
    setPageSize: handlePageSizeChange
  };
}
