export function formatVnd(amount) {
  const num = Number(amount || 0);
  return `${num.toLocaleString('vi-VN')} đ`;
}

export function formatShortVnd(amount) {
  const num = Number(amount || 0);
  if (num >= 1_000_000_000) {
    return `${(num / 1_000_000_000).toFixed(2)} tỷ`;
  }
  if (num >= 1_000_000) {
    return `${Math.round(num / 1_000_000)} tr`;
  }
  return formatVnd(num);
}

export const STEP_STATUS_LABELS = {
  not_started: { label: 'Chưa bắt đầu', badgeClass: 'bg-slate-100 text-slate-700 border-slate-200' },
  in_progress: { label: 'Đang thực hiện', badgeClass: 'bg-blue-50 text-blue-700 border-blue-200' },
  waiting_review: { label: 'Chờ duyệt / Đối chiếu', badgeClass: 'bg-amber-50 text-amber-700 border-amber-200' },
  completed: { label: 'Hoàn thành', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  blocked: { label: 'Đang vướng / Tạm dừng', badgeClass: 'bg-rose-50 text-rose-700 border-rose-200' }
};

export const PAYMENT_STATUS_LABELS = {
  unpaid: { label: 'Chưa đối tiền', badgeClass: 'bg-slate-100 text-slate-700 border-slate-200' },
  verifying: { label: 'Đang đối chiếu', badgeClass: 'bg-amber-50 text-amber-700 border-amber-200' },
  partial: { label: 'Chi một phần', badgeClass: 'bg-blue-50 text-blue-700 border-blue-200' },
  paid: { label: 'Đã tất toán', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
};

export const ROLE_BADGE_CLASSES = {
  LEADER: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  KE_TOAN: 'bg-amber-50 text-amber-700 border-amber-200',
  KIEM_KE: 'bg-cyan-50 text-cyan-700 border-cyan-200',
  TRIEN_KHAI: 'bg-blue-50 text-blue-700 border-blue-200',
  VAN_HANH: 'bg-violet-50 text-violet-700 border-violet-200',
  GIAM_SAT: 'bg-emerald-50 text-emerald-700 border-emerald-200'
};

export const LOCATION_LEVEL_LABELS = {
  AREA: 'Khu vực / Xã',
  SCHOOL: 'Trường / Chủ đầu tư',
  BRANCH: 'Phân hiệu',
  FACILITY: 'Cơ sở / Điểm',
  ROOM: 'Phòng chức năng'
};
