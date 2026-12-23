import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_MAX_FILE_SIZE_BYTES,
  groupFilesByFolder,
  isJunkFile,
  prepareUploadEntries,
  sanitizeRelativePath,
  uploadBatchWithConcurrency
} from './fileUploadQueue.js';

function makeFile(name, size = 100, type = 'application/pdf', webkitRelativePath = '') {
  const content = new Uint8Array(Math.min(size, 64));
  const f = new File([content], name, { type });
  Object.defineProperty(f, 'size', { value: size });
  if (webkitRelativePath) {
    Object.defineProperty(f, 'webkitRelativePath', { value: webkitRelativePath });
  }
  return f;
}

describe('fileUploadQueue (SPEC-025 F2 & F3)', () => {
  it('sanitizes relativePath and blocks path traversal', () => {
    expect(sanitizeRelativePath('HoSoPhapLy\\2026\\GPKD.pdf')).toBe('HoSoPhapLy/2026/GPKD.pdf');
    expect(sanitizeRelativePath('../../etc/passwd')).toBe('etc/passwd');
    expect(sanitizeRelativePath('/leading//slashes/doc.pdf')).toBe('leading/slashes/doc.pdf');
    expect(sanitizeRelativePath('')).toBe('');
    expect(sanitizeRelativePath(null)).toBe('');
  });

  it('detects OS junk and Office temp files', () => {
    expect(isJunkFile('.DS_Store')).toBe(true);
    expect(isJunkFile('Thumbs.db')).toBe(true);
    expect(isJunkFile('desktop.ini')).toBe(true);
    expect(isJunkFile('~$BaoGia.xlsx')).toBe(true);
    expect(isJunkFile('BaoGia.pdf')).toBe(false);
    expect(isJunkFile('')).toBe(true);
  });

  it('filters junk, rejects forbidden/oversized/wrong-ext files, and detects duplicates', () => {
    const existingFiles = [{ fileName: 'dup.pdf', sizeBytes: 500, relativePath: 'HoSo/dup.pdf' }];
    const items = [
      { file: makeFile('.DS_Store', 12), relativePath: 'HoSo/.DS_Store' },
      { file: makeFile('virus.exe', 100), relativePath: 'HoSo/virus.exe' },
      { file: makeFile('big.pdf', DEFAULT_MAX_FILE_SIZE_BYTES + 1), relativePath: 'HoSo/big.pdf' },
      { file: makeFile('note.txt', 100, 'text/plain'), relativePath: 'HoSo/note.txt' },
      { file: makeFile('dup.pdf', 500), relativePath: 'HoSo/dup.pdf' },
      { file: makeFile('ok1.pdf', 200), relativePath: 'HoSo/ok1.pdf' },
      { file: makeFile('ok1.pdf', 200), relativePath: 'HoSo/ok1.pdf' },
      { file: makeFile('ok2.xlsx', 300, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'), relativePath: 'HoSo/Sub/ok2.xlsx' }
    ];

    const res = prepareUploadEntries(items, {
      acceptedExtensions: ['.pdf', '.xlsx'],
      existingFiles
    });

    expect(res.ignoredJunkCount).toBe(1);
    expect(res.valid.map((x) => x.fileName)).toEqual(['ok1.pdf', 'ok2.xlsx']);
    expect(res.valid[1].folderPath).toBe('HoSo/Sub');
    expect(res.duplicates.map((x) => x.fileName)).toEqual(['dup.pdf', 'ok1.pdf']);
    expect(res.rejected.map((x) => x.reasonCode)).toEqual([
      'INVALID_FILE_TYPE',
      'FILE_TOO_LARGE',
      'INVALID_FILE_TYPE'
    ]);
    expect(res.totalValidBytes).toBe(500);
  });

  it('handles null/invalid inputs safely in prepareUploadEntries and groupFilesByFolder', () => {
    expect(prepareUploadEntries(null)).toEqual({
      valid: [],
      duplicates: [],
      rejected: [],
      ignoredJunkCount: 0,
      totalValidBytes: 0
    });
    expect(groupFilesByFolder(null)).toEqual([]);

    const groups = groupFilesByFolder([
      { fileName: 'root.pdf', relativePath: '' },
      { fileName: 'a.pdf', relativePath: 'PhapLy/a.pdf' },
      { fileName: 'b.pdf', relativePath: 'PhapLy/b.pdf' },
      { fileName: 'c.pdf', relativePath: 'KyThuat/Catalog/c.pdf' }
    ]);
    expect(groups.map((g) => ({ folder: g.folderPath, count: g.items.length }))).toEqual([
      { folder: '', count: 1 },
      { folder: 'KyThuat/Catalog', count: 1 },
      { folder: 'PhapLy', count: 2 }
    ]);
  });

  it('uploads batch with max concurrency=3, isolates failures, and supports abort', async () => {
    let active = 0;
    let maxActive = 0;
    const progressCalls = [];

    const entries = Array.from({ length: 6 }, (_, i) => ({
      id: `e-${i + 1}`,
      fileName: `f${i + 1}.pdf`
    }));

    const uploaderFn = vi.fn(async (entry) => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      await new Promise((r) => setTimeout(r, 15));
      active -= 1;
      if (entry.id === 'e-3') {
        throw new Error('Network error');
      }
      return { id: entry.id, fileName: entry.fileName };
    });

    const result = await uploadBatchWithConcurrency(entries, uploaderFn, {
      concurrency: 3,
      onProgress: (snap) => progressCalls.push(snap)
    });

    expect(maxActive).toBeLessThanOrEqual(3);
    expect(result.cancelled).toBe(false);
    expect(result.succeeded).toHaveLength(5);
    expect(result.failed).toHaveLength(1);
    expect(result.failed[0]).toMatchObject({ entryId: 'e-3', errorMessage: 'Network error' });
    expect(progressCalls.length).toBeGreaterThan(0);

    // Abort support
    const controller = new AbortController();
    controller.abort();
    const aborted = await uploadBatchWithConcurrency(entries, uploaderFn, {
      concurrency: 2,
      signal: controller.signal
    });
    expect(aborted.cancelled).toBe(true);
    expect(aborted.succeeded).toHaveLength(0);
  });
});
