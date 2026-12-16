import { requireObject } from './errors.js';
import { MS_PER_HOUR, parseTimestampMs } from './bidding-common.js';

export const SLA_THRESHOLDS_HOURS = Object.freeze({
  TWO_DAY_BUFFER: 48,
  ONE_DAY_BUFFER: 24,
  CRITICAL_LAST_HOURS: 5,
  DOC_DUE_SOON_HOURS: 24
});

export const SLA_RATINGS = Object.freeze({
  CHUA_HOAN_THANH: 'CHUA_HOAN_THANH',
  HOAN_THANH_TOT: 'HOAN_THANH_TOT',
  HOAN_THANH: 'HOAN_THANH',
  CHUA_DAP_UNG: 'CHUA_DAP_UNG',
  YEU: 'YEU',
  QUA_HAN: 'QUA_HAN'
});

export const DOC_DEADLINE_STATUSES = Object.freeze({
  ON_TRACK: 'on_track',
  DUE_SOON: 'due_soon',
  OVERDUE_MISSING: 'overdue_missing',
  LATE_UPLOADED: 'late_uploaded'
});

export const STEP3_ALERT_CODES = Object.freeze({
  ENCOURAGE: 'ENCOURAGE',
  WARNING_48H: 'WARNING_48H',
  WARNING_24H: 'WARNING_24H',
  CRITICAL_5H: 'CRITICAL_5H',
  OVERDUE: 'OVERDUE',
  DOC_BUFFER_TOO_SHORT: 'DOC_BUFFER_TOO_SHORT',
  DOC_DUE_SOON: 'DOC_DUE_SOON',
  DOC_OVERDUE: 'DOC_OVERDUE',
  GOOD_BUFFER: 'GOOD_BUFFER'
});

/**
 * Format hours into "X ngày Y giờ" when >= 24h, or "X giờ Y phút" / "Y phút" when < 24h.
 * @param {number | null | undefined} hours
 * @returns {string}
 */
export function formatDurationDaysHours(hours) {
  if (typeof hours !== 'number' || !Number.isFinite(hours)) {
    return '—';
  }
  const absHours = Math.abs(hours);
  if (absHours === 0) {
    return '0 phút';
  }
  if (absHours >= 24) {
    let days = Math.floor(absHours / 24);
    let remHours = Math.round(absHours - days * 24);
    if (remHours >= 24) {
      days += 1;
      remHours = 0;
    }
    return remHours > 0 ? `${days} ngày ${remHours} giờ` : `${days} ngày`;
  }
  let wholeHours = Math.floor(absHours);
  let minutes = Math.round((absHours - wholeHours) * 60);
  if (minutes >= 60) {
    wholeHours += 1;
    minutes = 0;
  }
  if (wholeHours >= 24) {
    return '1 ngày';
  }
  if (wholeHours === 0) {
    return `${Math.max(1, minutes)} phút`;
  }
  return minutes > 0 ? `${wholeHours} giờ ${minutes} phút` : `${wholeHours} giờ`;
}

/**
 * Compute the timestamp when 100% of required documents first had at least one file.
 * @param {Array<Record<string, any>>} documents
 * @returns {string | null}
 */
export function computeFirstCompleteAt(documents = []) {
  if (!Array.isArray(documents)) {
    return null;
  }
  const required = documents.filter((doc) => doc && doc.isRequired !== false);
  if (required.length === 0) {
    return null;
  }
  let latestMs = -Infinity;
  let latestIso = null;
  for (const doc of required) {
    const hasFile = Array.isArray(doc.files) && doc.files.length > 0;
    if (!hasFile || !doc.firstUploadedAt) {
      return null;
    }
    const ms = Date.parse(doc.firstUploadedAt);
    if (Number.isNaN(ms)) {
      return null;
    }
    if (ms > latestMs) {
      latestMs = ms;
      latestIso = doc.firstUploadedAt;
    }
  }
  return latestIso;
}

/**
 * Classify Step 3 SLA rating using exact half-open boundaries (48h / 24h / 5h / 0h).
 * @param {string} referenceTimestamp
 * @param {string} submissionDeadline
 * @returns {string}
 */
export function classifySlaRating(referenceTimestamp, submissionDeadline) {
  const refMs = parseTimestampMs(referenceTimestamp, 'Mốc thời gian tham chiếu');
  const deadlineMs = parseTimestampMs(submissionDeadline, 'Hạn nộp thầu');
  const remainingHours = (deadlineMs - refMs) / MS_PER_HOUR;

  if (remainingHours >= SLA_THRESHOLDS_HOURS.TWO_DAY_BUFFER) {
    return SLA_RATINGS.HOAN_THANH_TOT;
  }
  if (remainingHours >= SLA_THRESHOLDS_HOURS.ONE_DAY_BUFFER) {
    return SLA_RATINGS.HOAN_THANH;
  }
  if (remainingHours > SLA_THRESHOLDS_HOURS.CRITICAL_LAST_HOURS) {
    return SLA_RATINGS.CHUA_DAP_UNG;
  }
  if (remainingHours >= 0) {
    return SLA_RATINGS.YEU;
  }
  return SLA_RATINGS.QUA_HAN;
}

/**
 * Evaluate internal deadline status of a single Step 3 document item.
 * @param {Record<string, any>} doc
 * @param {string} now
 * @returns {{ docId: string, docType: string, name: string, hasFile: boolean, targetDueAt: string | null, remainingHoursToDocDue: number | null, docDeadlineStatus: string, lateHours: number }}
 */
export function evaluateDocumentDeadline(doc, now = new Date().toISOString()) {
  const item = requireObject(doc, 'hồ sơ đấu thầu');
  const nowMs = parseTimestampMs(now, 'Thời điểm đánh giá');
  const hasFile = Array.isArray(item.files) && item.files.length > 0 && Boolean(item.firstUploadedAt);

  if (!item.targetDueAt) {
    return {
      docId: item.id || '',
      docType: item.docType || '',
      name: item.name || '',
      hasFile,
      targetDueAt: null,
      remainingHoursToDocDue: null,
      docDeadlineStatus: DOC_DEADLINE_STATUSES.ON_TRACK,
      lateHours: 0
    };
  }

  const targetMs = parseTimestampMs(item.targetDueAt, 'Hạn nội bộ hồ sơ');
  const remainingHoursToDocDue = Number(((targetMs - nowMs) / MS_PER_HOUR).toFixed(2));

  if (hasFile) {
    const firstMs = parseTimestampMs(item.firstUploadedAt, 'Thời điểm nộp lần đầu');
    if (firstMs <= targetMs) {
      return {
        docId: item.id || '',
        docType: item.docType || '',
        name: item.name || '',
        hasFile: true,
        targetDueAt: item.targetDueAt,
        remainingHoursToDocDue,
        docDeadlineStatus: DOC_DEADLINE_STATUSES.ON_TRACK,
        lateHours: 0
      };
    }
    const lateHours = Number(((firstMs - targetMs) / MS_PER_HOUR).toFixed(2));
    return {
      docId: item.id || '',
      docType: item.docType || '',
      name: item.name || '',
      hasFile: true,
      targetDueAt: item.targetDueAt,
      remainingHoursToDocDue,
      docDeadlineStatus: DOC_DEADLINE_STATUSES.LATE_UPLOADED,
      lateHours
    };
  }

  if (nowMs > targetMs) {
    const lateHours = Number(((nowMs - targetMs) / MS_PER_HOUR).toFixed(2));
    return {
      docId: item.id || '',
      docType: item.docType || '',
      name: item.name || '',
      hasFile: false,
      targetDueAt: item.targetDueAt,
      remainingHoursToDocDue,
      docDeadlineStatus: DOC_DEADLINE_STATUSES.OVERDUE_MISSING,
      lateHours
    };
  }

  const status = remainingHoursToDocDue <= SLA_THRESHOLDS_HOURS.DOC_DUE_SOON_HOURS
    ? DOC_DEADLINE_STATUSES.DUE_SOON
    : DOC_DEADLINE_STATUSES.ON_TRACK;

  return {
    docId: item.id || '',
    docType: item.docType || '',
    name: item.name || '',
    hasFile: false,
    targetDueAt: item.targetDueAt,
    remainingHoursToDocDue,
    docDeadlineStatus: status,
    lateHours: 0
  };
}

function evaluateTimeTierAlert({ allRequiredUploaded, missingDocNames, remainingHours, remainingToBuffer, slaRating }) {
  if (allRequiredUploaded) {
    if (slaRating === SLA_RATINGS.HOAN_THANH_TOT) {
      return {
        alertLevel: 'good',
        encouragementMessage: 'Đã nộp đủ 100% hồ sơ bắt buộc trước 2 ngày (Hoàn thành tốt). Hãy dùng 2 ngày đệm để kiểm tra chéo và sửa sai sót trước khi nộp thầu.',
        tierAlert: {
          code: STEP3_ALERT_CODES.GOOD_BUFFER,
          severity: 'success',
          message: 'Đạt chuẩn Hoàn thành tốt (đủ hồ sơ trước mốc 2 ngày).'
        }
      };
    }
    return {
      alertLevel: slaRating === SLA_RATINGS.QUA_HAN ? 'critical' : 'info',
      encouragementMessage: 'Đã đủ 100% hồ sơ bắt buộc. Khẩn trương rà soát kỹ trước khi nộp thầu chính thức.',
      tierAlert: null
    };
  }

  const missingLabel = missingDocNames.join(', ');
  if (remainingHours >= SLA_THRESHOLDS_HOURS.TWO_DAY_BUFFER) {
    const bufferStr = formatDurationDaysHours(remainingToBuffer);
    return {
      alertLevel: 'encourage',
      encouragementMessage: `Khuyến khích hoàn tất và tải đủ ${missingDocNames.length} hồ sơ còn thiếu trước mốc 2 ngày (còn ${bufferStr} tới mốc T-48h) để có đủ 2 ngày kiểm tra và sửa sai sót.`,
      tierAlert: {
        code: STEP3_ALERT_CODES.ENCOURAGE,
        severity: 'info',
        message: `Còn thiếu ${missingDocNames.length} hồ sơ (${missingLabel}). Khuyến khích nộp đủ trước 2 ngày để giữ quỹ kiểm tra & sửa lỗi.`
      }
    };
  }

  if (remainingHours >= SLA_THRESHOLDS_HOURS.ONE_DAY_BUFFER) {
    return {
      alertLevel: 'warning_48h',
      encouragementMessage: 'Đã qua mốc khuyến khích trước 2 ngày — quỹ kiểm tra & sửa sai sót không còn đủ 2 ngày.',
      tierAlert: {
        code: STEP3_ALERT_CODES.WARNING_48H,
        severity: 'warning',
        message: `Đã quá mốc khuyến khích trước 2 ngày! Còn thiếu: ${missingLabel}.`
      }
    };
  }

  if (remainingHours > SLA_THRESHOLDS_HOURS.CRITICAL_LAST_HOURS) {
    return {
      alertLevel: 'warning_24h',
      encouragementMessage: 'Cảnh báo ngày cuối (< 24h) — rủi ro cao thiếu thời gian kiểm tra sai sót.',
      tierAlert: {
        code: STEP3_ALERT_CODES.WARNING_24H,
        severity: 'warning',
        message: `CẢNH BÁO NGÀY CUỐI (< 24h): Vẫn thiếu ${missingLabel}. Nếu nộp lúc này sẽ bị xếp loại "Chưa đáp ứng được".`
      }
    };
  }

  if (remainingHours >= 0) {
    return {
      alertLevel: 'critical_5h',
      encouragementMessage: 'Tối khẩn: còn dưới 5 giờ trước khi kết thúc nộp thầu!',
      tierAlert: {
        code: STEP3_ALERT_CODES.CRITICAL_5H,
        severity: 'critical',
        message: `KHẨN CẤP (≤ 5 GIỜ CUỐI): Thiếu ${missingLabel}. Nguy cơ xếp loại "Yếu" hoặc trễ hạn nộp thầu!`
      }
    };
  }

  return {
    alertLevel: 'overdue',
    encouragementMessage: 'Đã quá hạn nộp thầu theo quy định của Chủ đầu tư.',
    tierAlert: {
      code: STEP3_ALERT_CODES.OVERDUE,
      severity: 'critical',
      message: `ĐÃ QUÁ HẠN NỘP THẦU! Vẫn còn thiếu: ${missingLabel}.`
    }
  };
}

/**
 * Evaluate Step 3 SLA rating, internal document deadlines, and multi-tier alerts at `now`.
 * @param {Record<string, any>} step3
 * @param {string} now
 * @returns {Record<string, any>}
 */
export function evaluateStep3Bidding(step3, now = new Date().toISOString()) {
  const current = requireObject(step3, 'Bước 3 đấu thầu');
  const docs = Array.isArray(current.requiredDocuments) ? current.requiredDocuments : [];
  const documentStatuses = docs.map((doc) => evaluateDocumentDeadline(doc, now));

  const requiredDocs = docs.filter((doc) => doc && doc.isRequired !== false);
  const missingDocs = requiredDocs.filter((doc) => !Array.isArray(doc.files) || doc.files.length === 0);
  const missingDocTypes = missingDocs.map((doc) => doc.docType);
  const missingDocNames = missingDocs.map((doc) => doc.name);
  const allRequiredUploaded = requiredDocs.length > 0 && missingDocs.length === 0;
  const biddingDurationDays = typeof current.biddingDurationDays === 'number' ? current.biddingDurationDays : null;
  const isUrgentBid = biddingDurationDays !== null && biddingDurationDays <= 2;

  if (!current.submissionDeadline) {
    return {
      allRequiredUploaded,
      missingDocTypes,
      isUrgentBid,
      biddingDurationDays,
      remainingHoursToDeadline: null,
      remainingHoursToTwoDayBuffer: null,
      slaRating: SLA_RATINGS.CHUA_HOAN_THANH,
      projectedRating: SLA_RATINGS.CHUA_HOAN_THANH,
      alertLevel: 'none',
      documentStatuses,
      alerts: [],
      encouragementMessage: 'Chưa thiết lập khung thời gian đấu thầu cho Bước 3.'
    };
  }

  const nowMs = parseTimestampMs(now, 'Thời điểm đánh giá');
  const deadlineMs = parseTimestampMs(current.submissionDeadline, 'Hạn nộp thầu');
  const remainingHoursToDeadline = Number(((deadlineMs - nowMs) / MS_PER_HOUR).toFixed(2));
  const remainingHoursToTwoDayBuffer = Number((remainingHoursToDeadline - SLA_THRESHOLDS_HOURS.TWO_DAY_BUFFER).toFixed(2));

  const firstCompleteAt = current.firstCompleteAt || computeFirstCompleteAt(docs);
  const slaRating = allRequiredUploaded && firstCompleteAt
    ? classifySlaRating(firstCompleteAt, current.submissionDeadline)
    : SLA_RATINGS.CHUA_HOAN_THANH;
  const projectedRating = allRequiredUploaded
    ? slaRating
    : classifySlaRating(now, current.submissionDeadline);

  const { alertLevel, encouragementMessage, tierAlert } = evaluateTimeTierAlert({
    allRequiredUploaded,
    missingDocNames,
    remainingHours: remainingHoursToDeadline,
    remainingToBuffer: remainingHoursToTwoDayBuffer,
    slaRating
  });

  const alerts = [];
  if (tierAlert) {
    alerts.push(tierAlert);
  }

  const twoDayBufferMs = deadlineMs - SLA_THRESHOLDS_HOURS.TWO_DAY_BUFFER * MS_PER_HOUR;
  for (let i = 0; i < docs.length; i += 1) {
    const doc = docs[i];
    const statusInfo = documentStatuses[i];
    if (doc.targetDueAt && Date.parse(doc.targetDueAt) > twoDayBufferMs) {
      alerts.push({
        code: STEP3_ALERT_CODES.DOC_BUFFER_TOO_SHORT,
        severity: 'warning',
        docType: doc.docType,
        message: `Hạn nội bộ của "${doc.name}" nằm trong 2 ngày cuối, không bảo đảm đủ 2 ngày kiểm tra & sửa lỗi.`
      });
    }
    if (statusInfo.docDeadlineStatus === DOC_DEADLINE_STATUSES.OVERDUE_MISSING) {
      alerts.push({
        code: STEP3_ALERT_CODES.DOC_OVERDUE,
        severity: 'critical',
        docType: doc.docType,
        message: `Hồ sơ "${doc.name}" đã trễ hạn nội bộ ${formatDurationDaysHours(statusInfo.lateHours)} mà chưa tải file.`
      });
    } else if (statusInfo.docDeadlineStatus === DOC_DEADLINE_STATUSES.DUE_SOON) {
      alerts.push({
        code: STEP3_ALERT_CODES.DOC_DUE_SOON,
        severity: 'warning',
        docType: doc.docType,
        message: `Hồ sơ "${doc.name}" sắp tới hạn nội bộ (còn ${formatDurationDaysHours(statusInfo.remainingHoursToDocDue)}).`
      });
    }
  }

  return {
    allRequiredUploaded,
    missingDocTypes,
    isUrgentBid,
    biddingDurationDays,
    remainingHoursToDeadline,
    remainingHoursToTwoDayBuffer,
    slaRating,
    projectedRating,
    alertLevel,
    documentStatuses,
    alerts,
    encouragementMessage
  };
}
