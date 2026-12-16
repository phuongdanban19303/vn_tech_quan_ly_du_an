export { formatDurationDaysHours } from '../domain/bidding-step3-sla.js';

export const OVERALL_BID_STATUS_LABELS = {
  step1_quoting: { label: 'Bước 1: Báo giá', badgeClass: 'bg-blue-50 text-blue-700 border-blue-200' },
  step1_rejected: { label: 'B1: Bị từ chối', badgeClass: 'bg-rose-50 text-rose-700 border-rose-200' },
  step2_estimating: { label: 'Bước 2: Lập dự toán', badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  step3_bidding: { label: 'Bước 3: Đấu thầu', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  step3_rejected: { label: 'B3: Bị từ chối', badgeClass: 'bg-rose-50 text-rose-700 border-rose-200' },
  step4_contracting: { label: 'Bước 4: Chờ ký HĐ', badgeClass: 'bg-violet-50 text-violet-700 border-violet-200' },
  won_contract_signed: { label: 'Đã ký Hợp đồng', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
};

export const SLA_RATING_LABELS = {
  CHUA_HOAN_THANH: { label: 'Chưa đủ hồ sơ', badgeClass: 'bg-slate-100 text-slate-700 border-slate-200' },
  HOAN_THANH_TOT: { label: 'Hoàn thành tốt (≥ 2 ngày)', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  HOAN_THANH: { label: 'Hoàn thành (≥ 1 ngày)', badgeClass: 'bg-blue-50 text-blue-700 border-blue-200' },
  CHUA_DAP_UNG: { label: 'Chưa đáp ứng được (Ngày cuối)', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  YEU: { label: 'Yếu (≤ 5h cuối)', badgeClass: 'bg-rose-50 text-rose-700 border-rose-200' },
  QUA_HAN: { label: 'Quá hạn nộp thầu', badgeClass: 'bg-rose-100 text-rose-900 border-rose-300' }
};

export const DOC_DEADLINE_STATUS_LABELS = {
  on_track: { label: 'Đúng hạn', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  due_soon: { label: 'Sắp tới hạn', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  overdue_missing: { label: 'Trễ hạn nội bộ', badgeClass: 'bg-rose-50 text-rose-700 border-rose-200' },
  late_uploaded: { label: 'Nộp trễ nội bộ', badgeClass: 'bg-orange-50 text-orange-800 border-orange-200' }
};

export const DOC_REVIEW_STATUS_LABELS = {
  missing: { label: 'Chưa có file', badgeClass: 'bg-slate-100 text-slate-600 border-slate-200' },
  uploaded: { label: 'Đã tải lên (Chờ rà soát)', badgeClass: 'bg-blue-50 text-blue-700 border-blue-200' },
  revision_needed: { label: 'Cần chỉnh sửa', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  approved: { label: 'Đã duyệt', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
};

export function formatVnDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function toDatetimeLocalVn(iso) {
  if (!iso) return '';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '';
  const vn = new Date(ms + 7 * 3_600_000);
  return vn.toISOString().slice(0, 16);
}

export function fromDatetimeLocalVn(localStr) {
  if (!localStr) return '';
  return `${localStr}:00+07:00`;
}

export function buildFilePayloadFromInput(file, uploadedBy, note = '') {
  return {
    fileName: file.name,
    mimeType: file.type || 'application/octet-stream',
    sizeBytes: Math.max(1, file.size || 1024),
    uploadedBy,
    note,
    storageRef: `local://uploads/${file.name}`
  };
}
