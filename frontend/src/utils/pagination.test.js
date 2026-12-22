import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PAGE_SIZE,
  buildPageNumbers,
  paginateItems
} from './pagination.js';

describe('pagination utils (SPEC-024 F1)', () => {
  it('handles null, undefined, non-array, and empty arrays safely', () => {
    for (const input of [null, undefined, 'abc', 123, {}]) {
      expect(paginateItems(input, 1, 10)).toEqual({
        pageItems: [],
        currentPage: 1,
        pageSize: DEFAULT_PAGE_SIZE,
        totalItems: 0,
        totalPages: 1,
        startItem: 0,
        endItem: 0
      });
    }
    expect(paginateItems([], 2, 20)).toEqual({
      pageItems: [],
      currentPage: 1,
      pageSize: 20,
      totalItems: 0,
      totalPages: 1,
      startItem: 0,
      endItem: 0
    });
  });

  it('slices items accurately and clamps invalid page/pageSize values', () => {
    const items = Array.from({ length: 25 }, (_, i) => i + 1);

    const p1 = paginateItems(items, 1, 10);
    expect(p1.pageItems).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(p1.totalPages).toBe(3);
    expect(p1.startItem).toBe(1);
    expect(p1.endItem).toBe(10);

    const p3 = paginateItems(items, 3, 10);
    expect(p3.pageItems).toEqual([21, 22, 23, 24, 25]);
    expect(p3.startItem).toBe(21);
    expect(p3.endItem).toBe(25);

    // Out-of-bounds page & invalid pageSize
    expect(paginateItems(items, 99, 10).currentPage).toBe(3);
    expect(paginateItems(items, -2, 10).currentPage).toBe(1);
    expect(paginateItems(items, NaN, -5)).toMatchObject({
      currentPage: 1,
      pageSize: DEFAULT_PAGE_SIZE,
      totalPages: 3
    });
  });

  it('builds compact page numbers with ellipsis for large page counts', () => {
    expect(buildPageNumbers(1, 1)).toEqual([1]);
    expect(buildPageNumbers(2, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(buildPageNumbers(1, 10)).toEqual([1, 2, 3, '…', 10]);
    expect(buildPageNumbers(5, 10)).toEqual([1, '…', 4, 5, 6, '…', 10]);
    expect(buildPageNumbers(10, 10)).toEqual([1, '…', 8, 9, 10]);
  });
});
