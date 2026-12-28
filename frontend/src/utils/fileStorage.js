/**
 * Browser file preview & download storage helper.
 * Keeps in-memory BlobURLs for every uploaded file (up to 25MB) and persists DataURLs
 * for smaller files (<= 1.5MB) so real uploaded files remain viewable across reloads.
 */

import {
  buildAuthenticatedFileUrl,
  isBackendLiveMode,
  uploadFileToServer
} from '../services/apiClient.js';

const MAX_PERSISTED_DATA_URL_BYTES = 1.5 * 1024 * 1024;
const blobRegistry = new Map();

function readFileAsDataUrl(file) {
  return new Promise((resolve) => {
    if (typeof FileReader === 'undefined') {
      resolve('');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
}

function guessMimeType(fileName, explicitMime = '') {
  if (explicitMime && explicitMime !== 'application/octet-stream') {
    return explicitMime;
  }
  const lower = String(fileName || '').toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.csv')) return 'text/csv';
  if (lower.endsWith('.txt')) return 'text/plain';
  if (lower.endsWith('.json')) return 'application/json';
  if (lower.endsWith('.xlsx')) return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if (lower.endsWith('.docx')) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  return 'application/octet-stream';
}

/**
 * Prepare metadata + viewable payload (blobKey + optional dataUrl) from a browser File object.
 * @param {File} file
 * @param {Record<string, any>} extra
 * @returns {Promise<Record<string, any>>}
 */
export async function prepareUploadedFilePayload(file, extra = {}) {
  if (file?.__isHardCopy || extra?.isHardCopy || extra?.fileType === 'HARD_COPY') {
    const hardCopyId = `hardcopy-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    return {
      ...extra,
      id: hardCopyId,
      fileId: hardCopyId,
      fileType: 'HARD_COPY',
      fileName: extra.hardCopyLabel || 'Đã nhận (Bản cứng)',
      relativePath: '',
      sizeBytes: 0,
      mimeType: 'application/x-hard-copy',
      storageRef: 'hardcopy://physical',
      uploadedAt: new Date().toISOString()
    };
  }

  const mimeType = guessMimeType(file.name, file.type);
  const blobKey = `blob-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    try {
      blobRegistry.set(blobKey, URL.createObjectURL(file));
    } catch {
      // Ignore in test environments without full Blob URL support
    }
  }

  if (isBackendLiveMode()) {
    const uploaded = await uploadFileToServer(file, extra.relativePath || '');
    return {
      ...extra,
      fileId: uploaded.fileId || uploaded.id,
      fileUrl: uploaded.fileUrl,
      fileName: uploaded.fileName || file.name,
      relativePath: uploaded.relativePath || extra.relativePath || '',
      sizeBytes: Math.max(uploaded.sizeBytes || file.size || 1024, 1),
      mimeType: uploaded.mimeType || mimeType,
      uploadedBy: uploaded.uploadedBy || extra.uploadedBy,
      uploadedAt: uploaded.uploadedAt,
      blobKey
    };
  }

  let dataUrl = '';
  if (file.size <= MAX_PERSISTED_DATA_URL_BYTES) {
    dataUrl = await readFileAsDataUrl(file);
  }

  return {
    ...extra,
    fileName: file.name,
    sizeBytes: Math.max(file.size || 1024, 1),
    mimeType,
    blobKey,
    dataUrl
  };
}

/**
 * Resolve a previewable URL (BlobURL or DataURL) for an attachment record.
 * @param {Record<string, any> | null} fileMeta
 * @returns {string | null}
 */
export function resolveFilePreviewUrl(fileMeta) {
  if (!fileMeta) return null;
  if (fileMeta.blobKey && blobRegistry.has(fileMeta.blobKey)) {
    return blobRegistry.get(fileMeta.blobKey);
  }
  if (typeof fileMeta.fileUrl === 'string' && fileMeta.fileUrl.trim()) {
    return buildAuthenticatedFileUrl(fileMeta.fileUrl.trim());
  }
  if (typeof fileMeta.dataUrl === 'string' && fileMeta.dataUrl.startsWith('data:')) {
    return fileMeta.dataUrl;
  }
  return null;
}

/**
 * Determine preview category for FileViewerModal.
 * @param {Record<string, any> | null} fileMeta
 * @returns {'image' | 'pdf' | 'text' | 'download_only' | 'sample_info'}
 */
export function detectPreviewKind(fileMeta) {
  if (!fileMeta) return 'sample_info';
  const url = resolveFilePreviewUrl(fileMeta);
  if (!url) return 'sample_info';

  const lowerName = String(fileMeta.fileName || '').toLowerCase();
  const mime = guessMimeType(fileMeta.fileName, fileMeta.mimeType);
  if (mime.startsWith('image/')) return 'image';
  if (mime === 'application/pdf') return 'pdf';
  if (lowerName.endsWith('.docx') || mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    return 'docx';
  }
  if (lowerName.endsWith('.xlsx') || mime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') {
    return 'xlsx';
  }
  if (mime.startsWith('text/') || mime === 'application/json') return 'text';
  return 'download_only';
}

/**
 * Format file size in human-readable KB / MB.
 * @param {number} bytes
 * @returns {string}
 */
export function formatFileSize(bytes) {
  const num = Number(bytes) || 0;
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Download either the real uploaded file or a formatted summary receipt for seeded sample files.
 * @param {Record<string, any>} fileMeta
 */
export function downloadFileOrSummary(fileMeta) {
  if (!fileMeta) return;
  const previewUrl = resolveFilePreviewUrl(fileMeta);
  const link = document.createElement('a');

  if (previewUrl) {
    link.href = previewUrl;
    link.download = fileMeta.fileName || 'tai-lieu';
    link.click();
    return;
  }

  const lines = [
    'THÔNG TIN HỒ SƠ / TÀI LIỆU ĐÍNH KÈM (DỮ LIỆU MẪU)',
    '================================================',
    `Tên file: ${fileMeta.fileName || '—'}`,
    `Phiên bản: v${fileMeta.version || 1}`,
    `Dung lượng: ${formatFileSize(fileMeta.sizeBytes)}`,
    `Thời điểm tải lên: ${fileMeta.uploadedAt || '—'}`,
    `Người tải lên: ${fileMeta.uploadedByName || fileMeta.uploadedBy || '—'}`,
    `Ghi chú: ${fileMeta.note || 'Không có'}`
  ];
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}\r\n`], { type: 'text/plain;charset=utf-8' });
  const tempUrl = URL.createObjectURL(blob);
  link.href = tempUrl;
  link.download = `${(fileMeta.fileName || 'ho-so').replace(/\.[^.]+$/, '')}-thong-tin.txt`;
  link.click();
  URL.revokeObjectURL(tempUrl);
}
