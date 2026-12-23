export const DEFAULT_MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024;
export const DEFAULT_UPLOAD_CONCURRENCY = 3;

export const FORBIDDEN_UPLOAD_EXTENSIONS = Object.freeze([
  '.exe', '.bat', '.cmd', '.sh', '.ps1', '.msi', '.js', '.vbs', '.scr', '.com'
]);

const JUNK_FILE_NAMES = new Set([
  '.ds_store',
  'thumbs.db',
  'desktop.ini',
  'icon\r'
]);

function extractExtension(fileName) {
  const safeName = String(fileName || '').trim();
  const dotIdx = safeName.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === safeName.length - 1) {
    return '';
  }
  return safeName.slice(dotIdx).toLowerCase();
}

export function sanitizeRelativePath(rawPath) {
  if (typeof rawPath !== 'string') return '';
  const normalized = rawPath.replace(/\\/g, '/').trim();
  if (!normalized) return '';
  const parts = normalized
    .split('/')
    .map((seg) => seg.trim())
    .filter((seg) => seg.length > 0 && seg !== '.' && seg !== '..');
  return parts.join('/');
}

export function getFolderPath(relativePath) {
  const safe = sanitizeRelativePath(relativePath);
  const slashIdx = safe.lastIndexOf('/');
  if (slashIdx <= 0) return '';
  return safe.slice(0, slashIdx);
}

export function isJunkFile(fileName) {
  if (typeof fileName !== 'string') return true;
  const trimmed = fileName.trim();
  if (!trimmed) return true;
  const lower = trimmed.toLowerCase();
  if (JUNK_FILE_NAMES.has(lower)) return true;
  if (trimmed.startsWith('~$')) return true;
  return false;
}

export function formatFileSize(bytes) {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value <= 0) return '0 B';
  if (value < 1024) return `${Math.round(value)} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(2)} MB`;
}

function normalizeAcceptList(accept) {
  if (!accept) return [];
  if (Array.isArray(accept)) {
    return accept
      .map((ext) => String(ext || '').trim().toLowerCase())
      .filter(Boolean)
      .map((ext) => (ext.startsWith('.') ? ext : `.${ext}`));
  }
  return String(accept)
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .filter((part) => part.startsWith('.'));
}

function makeDuplicateKey(fileName, sizeBytes, relativePath) {
  const safeRel = sanitizeRelativePath(relativePath).toLowerCase();
  const baseName = String(fileName || '').trim().toLowerCase();
  const safeSize = Number.isFinite(Number(sizeBytes)) ? Number(sizeBytes) : -1;
  return `${safeRel || baseName}::${safeSize}`;
}

export function prepareUploadEntries(fileItems, options = {}) {
  const {
    acceptedExtensions = [],
    maxFileSizeBytes = DEFAULT_MAX_FILE_SIZE_BYTES,
    existingFiles = []
  } = options || {};

  if (!Array.isArray(fileItems) || fileItems.length === 0) {
    return {
      valid: [],
      duplicates: [],
      rejected: [],
      ignoredJunkCount: 0,
      totalValidBytes: 0
    };
  }

  const acceptList = normalizeAcceptList(acceptedExtensions);
  const seenKeys = new Set();
  for (const existing of Array.isArray(existingFiles) ? existingFiles : []) {
    if (!existing) continue;
    seenKeys.add(makeDuplicateKey(existing.fileName || existing.name, existing.sizeBytes, existing.relativePath));
  }

  const valid = [];
  const duplicates = [];
  const rejected = [];
  let ignoredJunkCount = 0;
  let totalValidBytes = 0;

  fileItems.forEach((rawItem, idx) => {
    const file = rawItem instanceof File ? rawItem : rawItem?.file;
    if (!file || typeof file.name !== 'string') return;

    const fileName = file.name.trim();
    if (isJunkFile(fileName)) {
      ignoredJunkCount += 1;
      return;
    }

    const rawRel = rawItem?.relativePath || file.webkitRelativePath || '';
    const relativePath = sanitizeRelativePath(rawRel) || fileName;
    const folderPath = getFolderPath(relativePath);
    const sizeBytes = Number.isFinite(Number(file.size)) ? Number(file.size) : 0;
    const ext = extractExtension(fileName);
    const id = `uq-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`;

    if (!ext || FORBIDDEN_UPLOAD_EXTENSIONS.includes(ext)) {
      rejected.push({
        fileName,
        relativePath,
        sizeBytes,
        reasonCode: 'INVALID_FILE_TYPE',
        reason: `Định dạng "${ext || 'không xác định'}" không được phép tải lên.`
      });
      return;
    }

    if (acceptList.length > 0 && !acceptList.includes(ext)) {
      rejected.push({
        fileName,
        relativePath,
        sizeBytes,
        reasonCode: 'INVALID_FILE_TYPE',
        reason: `Chỉ chấp nhận định dạng: ${acceptList.join(', ')}.`
      });
      return;
    }

    if (sizeBytes > maxFileSizeBytes) {
      rejected.push({
        fileName,
        relativePath,
        sizeBytes,
        reasonCode: 'FILE_TOO_LARGE',
        reason: `Vượt quá giới hạn ${Math.round(maxFileSizeBytes / (1024 * 1024))} MB.`
      });
      return;
    }

    const dupKey = makeDuplicateKey(fileName, sizeBytes, relativePath);
    if (seenKeys.has(dupKey)) {
      duplicates.push({
        id,
        file,
        fileName,
        relativePath,
        folderPath,
        sizeBytes,
        ext,
        reason: 'Trùng tên & dung lượng với file đã có hoặc trong cùng đợt chọn.'
      });
      return;
    }

    seenKeys.add(dupKey);
    totalValidBytes += sizeBytes;
    valid.push({
      id,
      file,
      fileName,
      relativePath,
      folderPath,
      sizeBytes,
      ext
    });
  });

  return { valid, duplicates, rejected, ignoredJunkCount, totalValidBytes };
}

export function groupFilesByFolder(items) {
  if (!Array.isArray(items) || items.length === 0) return [];
  const map = new Map();

  for (const item of items) {
    if (!item) continue;
    const rel = sanitizeRelativePath(item.relativePath || '');
    const folderPath = item.folderPath !== undefined ? sanitizeRelativePath(item.folderPath) : getFolderPath(rel);
    if (!map.has(folderPath)) {
      map.set(folderPath, []);
    }
    map.get(folderPath).push(item);
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => {
      if (a === '' && b !== '') return -1;
      if (a !== '' && b === '') return 1;
      return a.localeCompare(b, 'vi');
    })
    .map(([folderPath, groupItems]) => ({
      folderPath,
      folderLabel: folderPath || 'Tệp lẻ (thư mục gốc)',
      items: groupItems
    }));
}

function readFileFromEntry(entry, prefix) {
  return new Promise((resolve) => {
    entry.file(
      (file) => {
        const rel = prefix ? `${prefix}/${file.name}` : file.name;
        resolve([{ file, relativePath: sanitizeRelativePath(rel) }]);
      },
      () => resolve([])
    );
  });
}

function readAllDirectoryEntries(reader) {
  return new Promise((resolve) => {
    const collected = [];
    const readNext = () => {
      reader.readEntries(
        (batch) => {
          if (!batch || batch.length === 0) {
            resolve(collected);
            return;
          }
          collected.push(...batch);
          readNext();
        },
        () => resolve(collected)
      );
    };
    readNext();
  });
}

async function traverseEntry(entry, prefix = '') {
  if (!entry) return [];
  if (entry.isFile) {
    return readFileFromEntry(entry, prefix);
  }
  if (entry.isDirectory) {
    const nextPrefix = prefix ? `${prefix}/${entry.name}` : entry.name;
    const entries = await readAllDirectoryEntries(entry.createReader());
    const nested = [];
    for (const child of entries) {
      const childFiles = await traverseEntry(child, nextPrefix);
      nested.push(...childFiles);
    }
    return nested;
  }
  return [];
}

export async function readDroppedEntries(dataTransfer) {
  if (!dataTransfer) return [];
  const items = Array.from(dataTransfer.items || []);
  const hasWebkitEntry = items.some((it) => typeof it.webkitGetAsEntry === 'function');

  if (hasWebkitEntry) {
    const out = [];
    for (const item of items) {
      if (item.kind !== 'file') continue;
      const entry = item.webkitGetAsEntry();
      if (entry) {
        const collected = await traverseEntry(entry, '');
        out.push(...collected);
      } else {
        const fallbackFile = item.getAsFile?.();
        if (fallbackFile) {
          out.push({ file: fallbackFile, relativePath: sanitizeRelativePath(fallbackFile.webkitRelativePath || fallbackFile.name) });
        }
      }
    }
    return out;
  }

  return Array.from(dataTransfer.files || []).map((file) => ({
    file,
    relativePath: sanitizeRelativePath(file.webkitRelativePath || file.name)
  }));
}

export async function uploadBatchWithConcurrency(entries, uploaderFn, options = {}) {
  const {
    concurrency = DEFAULT_UPLOAD_CONCURRENCY,
    signal = null,
    onProgress = null
  } = options || {};

  const safeEntries = Array.isArray(entries) ? entries : [];
  const total = safeEntries.length;
  const maxWorkers = Math.max(1, Math.min(10, Math.floor(Number(concurrency) || DEFAULT_UPLOAD_CONCURRENCY)));

  if (total === 0) {
    return { succeeded: [], failed: [], cancelled: false };
  }
  if (signal?.aborted) {
    return { succeeded: [], failed: [], cancelled: true };
  }

  const succeeded = [];
  const failed = [];
  let cursor = 0;
  let completed = 0;
  let cancelled = false;

  const emitProgress = (entryId, status, errorMessage = '') => {
    if (typeof onProgress === 'function') {
      onProgress({ entryId, status, errorMessage, completed, total });
    }
  };

  async function worker() {
    while (cursor < total) {
      if (signal?.aborted) {
        cancelled = true;
        return;
      }
      const entry = safeEntries[cursor];
      cursor += 1;
      emitProgress(entry.id, 'uploading');
      try {
        const payload = await uploaderFn(entry, signal);
        succeeded.push({ entryId: entry.id, payload });
        completed += 1;
        emitProgress(entry.id, 'success');
      } catch (err) {
        const message = err?.message || 'Tải file thất bại.';
        failed.push({ entryId: entry.id, errorMessage: message });
        completed += 1;
        emitProgress(entry.id, 'error', message);
      }
    }
  }

  const workerCount = Math.min(maxWorkers, total);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return { succeeded, failed, cancelled: cancelled || Boolean(signal?.aborted) };
}
