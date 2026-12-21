export const DOC_UPLOAD_STATUSES = Object.freeze({
  UPLOADED: 'uploaded',
  PENDING: 'pending'
});

export const DOC_DEADLINE_STATUSES = Object.freeze({
  ON_TRACK: 'on_track',
  OVERDUE: 'overdue',
  ON_TIME: 'on_time',
  LATE: 'late',
  NO_DEADLINE: 'no_deadline'
});

export const PROJECT_DOC_TYPE_LABELS = Object.freeze({
  BAO_GIA: 'Báo giá',
  DU_TOAN: 'Dự toán',
  HO_SO_THAU: 'Hồ sơ dự thầu',
  HOP_DONG: 'Hợp đồng & Bàn giao',
  HD_VAO: 'Hóa đơn đầu vào',
  CO: 'Chứng nhận xuất xứ (CO)',
  CQ: 'Chứng nhận chất lượng (CQ)',
  CO_CQ: 'Chứng nhận CO-CQ',
  GTCNXX: 'Giấy chứng nhận xuất xưởng',
  BAO_HANH: 'Phiếu bảo hành',
  BIEN_BAN_BAN_GIAO: 'Biên bản bàn giao',
  BIEN_BAN_NGHIEM_THU: 'Biên bản nghiệm thu',
  KHAC: 'Tài liệu khác'
});

export function getLocalTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function diffDaysIso(laterIso, earlierIso) {
  const a = new Date(`${laterIso}T00:00:00`);
  const b = new Date(`${earlierIso}T00:00:00`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 0;
  return Math.max(0, Math.round((a.getTime() - b.getTime()) / (1000 * 60 * 60 * 24)));
}

/**
 * Evaluate upload & deadline status of a project document.
 * @param {Record<string, any> | null | undefined} doc
 * @param {string} todayIso
 * @returns {{ uploadStatus: string, deadlineStatus: string, overdueDays: number }}
 */
export function evaluateDocumentStatus(doc, todayIso = getLocalTodayIso()) {
  if (!doc || typeof doc !== 'object') {
    return {
      uploadStatus: DOC_UPLOAD_STATUSES.PENDING,
      deadlineStatus: DOC_DEADLINE_STATUSES.NO_DEADLINE,
      overdueDays: 0
    };
  }

  const hasFile = Boolean(doc.file && (doc.file.fileName || doc.file.url || doc.file.fileId));
  const uploadStatus = hasFile ? DOC_UPLOAD_STATUSES.UPLOADED : DOC_UPLOAD_STATUSES.PENDING;
  const dueIso = doc.dueDate ? String(doc.dueDate).slice(0, 10) : '';
  const hasDue = /^\d{4}-\d{2}-\d{2}$/.test(dueIso);

  if (!hasDue) {
    return {
      uploadStatus,
      deadlineStatus: hasFile ? DOC_DEADLINE_STATUSES.ON_TIME : DOC_DEADLINE_STATUSES.NO_DEADLINE,
      overdueDays: 0
    };
  }

  if (hasFile) {
    const uploadedIso = doc.uploadedAt ? String(doc.uploadedAt).slice(0, 10) : todayIso;
    const compareIso = /^\d{4}-\d{2}-\d{2}$/.test(uploadedIso) ? uploadedIso : todayIso;
    if (compareIso > dueIso) {
      return {
        uploadStatus,
        deadlineStatus: DOC_DEADLINE_STATUSES.LATE,
        overdueDays: diffDaysIso(compareIso, dueIso)
      };
    }
    return {
      uploadStatus,
      deadlineStatus: DOC_DEADLINE_STATUSES.ON_TIME,
      overdueDays: 0
    };
  }

  if (todayIso > dueIso) {
    return {
      uploadStatus,
      deadlineStatus: DOC_DEADLINE_STATUSES.OVERDUE,
      overdueDays: diffDaysIso(todayIso, dueIso)
    };
  }

  return {
    uploadStatus,
    deadlineStatus: DOC_DEADLINE_STATUSES.ON_TRACK,
    overdueDays: 0
  };
}

/**
 * Summarize document counts for the overview report.
 * @param {Array<Record<string, any>>} docs
 * @param {string} todayIso
 */
export function summarizeProjectDocuments(docs = [], todayIso = getLocalTodayIso()) {
  const list = Array.isArray(docs) ? docs : [];
  let uploadedCount = 0;
  let pendingCount = 0;
  let overduePendingCount = 0;
  let completedOnTimeCount = 0;
  let completedLateCount = 0;

  for (const doc of list) {
    if (!doc) continue;
    const ev = evaluateDocumentStatus(doc, todayIso);
    if (ev.uploadStatus === DOC_UPLOAD_STATUSES.UPLOADED) {
      uploadedCount += 1;
      if (ev.deadlineStatus === DOC_DEADLINE_STATUSES.LATE) {
        completedLateCount += 1;
      } else {
        completedOnTimeCount += 1;
      }
    } else {
      pendingCount += 1;
      if (ev.deadlineStatus === DOC_DEADLINE_STATUSES.OVERDUE) {
        overduePendingCount += 1;
      }
    }
  }

  return {
    total: uploadedCount + pendingCount,
    uploadedCount,
    pendingCount,
    overduePendingCount,
    completedOnTimeCount,
    completedLateCount
  };
}
