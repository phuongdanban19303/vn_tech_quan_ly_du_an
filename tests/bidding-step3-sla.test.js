import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SLA_RATINGS,
  STEP3_ALERT_CODES,
  classifySlaRating,
  computeFirstCompleteAt,
  evaluateDocumentDeadline,
  evaluateStep3Bidding,
  formatDurationDaysHours
} from '../src/domain/bidding-step3-sla.js';
import { createBidPackage } from '../src/domain/bidding-packages.js';
import {
  addStep1File,
  addStep2File,
  updateStep1Quotation,
  updateStep2Estimation
} from '../src/domain/bidding-steps-1-2.js';
import {
  initializeStep3Bidding,
  updateBidDocumentConfig,
  uploadBidDocumentFile
} from '../src/domain/bidding-step3-docs.js';

const USERS = [
  { id: 'user-1', fullName: 'Nguyễn Văn Minh', active: true }
];

function makeStep3Pkg(biddingStartAt = '2026-12-10T08:00:00+07:00', biddingDurationDays = 10, submissionDeadline = '2026-12-20T17:00:00+07:00') {
  let pkg = createBidPackage(
    {
      id: 'bid-sla',
      code: 'BID-SLA-01',
      baseName: 'Gói SLA',
      createdAt: '2026-12-01T08:00:00+07:00',
      createdBy: 'user-1'
    },
    { users: USERS }
  );
  pkg = addStep1File(pkg, { fileName: 'bg.docx', sizeBytes: 1000, uploadedBy: 'user-1' }, { users: USERS });
  pkg = updateStep1Quotation(pkg, { sendStatus: 'da_gui', result: 'thanh_cong' }, { users: USERS });
  pkg = addStep2File(pkg, { fileName: 'dt.xlsx', sizeBytes: 1000, uploadedBy: 'user-1' }, { users: USERS });
  pkg = updateStep2Estimation(pkg, { assigneeId: 'user-1', status: 'completed' }, { users: USERS });
  pkg = initializeStep3Bidding(
    pkg,
    { assigneeId: 'user-1', biddingStartAt, biddingDurationDays, submissionDeadline },
    { users: USERS }
  );
  return pkg;
}

test('T4: formatDurationDaysHours quy đổi giờ >= 24 sang "X ngày Y giờ" và < 24 sang giờ/phút', () => {
  assert.equal(formatDurationDaysHours(124), '5 ngày 4 giờ');
  assert.equal(formatDurationDaysHours(104.79), '4 ngày 9 giờ');
  assert.equal(formatDurationDaysHours(24), '1 ngày');
  assert.equal(formatDurationDaysHours(8.79), '8 giờ 47 phút');
  assert.equal(formatDurationDaysHours(0.5), '30 phút');
  assert.equal(formatDurationDaysHours(0), '0 phút');
});

test('T4: classifySlaRating phân định chính xác mọi giá trị biên 48h / 24h / 5h / 0h', () => {
  const deadline = '2026-12-20T17:00:00+07:00';
  assert.equal(classifySlaRating('2026-12-17T17:00:00+07:00', deadline), SLA_RATINGS.HOAN_THANH_TOT);
  assert.equal(classifySlaRating('2026-12-18T17:00:00+07:00', deadline), SLA_RATINGS.HOAN_THANH_TOT);
  assert.equal(classifySlaRating('2026-12-18T17:01:00+07:00', deadline), SLA_RATINGS.HOAN_THANH);
  assert.equal(classifySlaRating('2026-12-19T17:00:00+07:00', deadline), SLA_RATINGS.HOAN_THANH);
  assert.equal(classifySlaRating('2026-12-19T17:01:00+07:00', deadline), SLA_RATINGS.CHUA_DAP_UNG);
  assert.equal(classifySlaRating('2026-12-20T11:59:00+07:00', deadline), SLA_RATINGS.CHUA_DAP_UNG);
  assert.equal(classifySlaRating('2026-12-20T12:00:00+07:00', deadline), SLA_RATINGS.YEU);
  assert.equal(classifySlaRating('2026-12-20T17:00:00+07:00', deadline), SLA_RATINGS.YEU);
  assert.equal(classifySlaRating('2026-12-20T17:00:01+07:00', deadline), SLA_RATINGS.QUA_HAN);
});

test('T4: evaluateDocumentDeadline kiểm soát đúng hạn nội bộ của từng bộ hồ sơ', () => {
  const baseDoc = {
    id: 'd1',
    docType: 'PHAP_LY',
    targetDueAt: '2026-12-18T17:00:00+07:00',
    status: 'missing',
    firstUploadedAt: null,
    files: []
  };

  const onTrack = evaluateDocumentDeadline(baseDoc, '2026-12-16T10:00:00+07:00');
  assert.equal(onTrack.docDeadlineStatus, 'on_track');

  const dueSoon = evaluateDocumentDeadline(baseDoc, '2026-12-18T05:00:00+07:00');
  assert.equal(dueSoon.docDeadlineStatus, 'due_soon');

  const overdueMissing = evaluateDocumentDeadline(baseDoc, '2026-12-18T18:00:00+07:00');
  assert.equal(overdueMissing.docDeadlineStatus, 'overdue_missing');
  assert.equal(overdueMissing.lateHours, 1);

  const lateUploaded = evaluateDocumentDeadline(
    {
      ...baseDoc,
      status: 'uploaded',
      firstUploadedAt: '2026-12-18T20:00:00+07:00',
      files: [{ id: 'f1' }]
    },
    '2026-12-19T00:00:00+07:00'
  );
  assert.equal(lateUploaded.docDeadlineStatus, 'late_uploaded');
  assert.equal(lateUploaded.lateHours, 3);
});

test('T4: evaluateStep3Bidding phát đủ các tầng cảnh báo, hiển thị dạng ngày/giờ và không còn MISSING_DAILY_LOG', () => {
  let pkg = makeStep3Pkg('2026-12-10T08:00:00+07:00', 10, '2026-12-20T17:00:00+07:00');

  pkg = updateBidDocumentConfig(
    pkg,
    pkg.step3.requiredDocuments[0].id,
    { targetDueAt: '2026-12-19T12:00:00+07:00' },
    { users: USERS }
  );

  // Còn 96h tới hạn -> còn 48h (2 ngày) tới mốc T-48h
  const evalEncourage = evaluateStep3Bidding(pkg.step3, '2026-12-16T17:00:00+07:00');
  assert.equal(evalEncourage.slaRating, SLA_RATINGS.CHUA_HOAN_THANH);
  assert.equal(evalEncourage.biddingDurationDays, 10);
  assert.ok(evalEncourage.alerts.some((a) => a.code === STEP3_ALERT_CODES.ENCOURAGE));
  assert.ok(evalEncourage.alerts.some((a) => a.code === STEP3_ALERT_CODES.DOC_BUFFER_TOO_SHORT));
  assert.equal(evalEncourage.alerts.some((a) => a.code === 'MISSING_DAILY_LOG'), false);
  assert.ok(evalEncourage.encouragementMessage.includes('2 ngày'));

  const eval48h = evaluateStep3Bidding(pkg.step3, '2026-12-19T01:00:00+07:00');
  assert.ok(eval48h.alerts.some((a) => a.code === STEP3_ALERT_CODES.WARNING_48H));
  assert.ok(eval48h.alerts.some((a) => a.code === STEP3_ALERT_CODES.DOC_OVERDUE));
  assert.ok(eval48h.alerts.some((a) => a.code === STEP3_ALERT_CODES.DOC_DUE_SOON));

  const eval24h = evaluateStep3Bidding(pkg.step3, '2026-12-20T05:00:00+07:00');
  assert.ok(eval24h.alerts.some((a) => a.code === STEP3_ALERT_CODES.WARNING_24H));

  const eval5h = evaluateStep3Bidding(pkg.step3, '2026-12-20T14:00:00+07:00');
  assert.ok(eval5h.alerts.some((a) => a.code === STEP3_ALERT_CODES.CRITICAL_5H));

  const evalOverdue = evaluateStep3Bidding(pkg.step3, '2026-12-20T18:00:00+07:00');
  assert.ok(evalOverdue.alerts.some((a) => a.code === STEP3_ALERT_CODES.OVERDUE));
});

test('T4: Nộp đủ 6/6 trước 48h giữ nguyên HOAN_THANH_TOT và GOOD_BUFFER ngay cả khi sửa file v2 sát giờ đóng thầu', () => {
  let pkg = makeStep3Pkg('2026-12-10T08:00:00+07:00', 10, '2026-12-20T17:00:00+07:00');
  for (const doc of pkg.step3.requiredDocuments) {
    pkg = uploadBidDocumentFile(
      pkg,
      doc.id,
      { fileName: `${doc.docType}-v1.pdf`, sizeBytes: 1000, uploadedBy: 'user-1' },
      { users: USERS, now: '2026-12-18T10:00:00+07:00' }
    );
  }
  pkg = uploadBidDocumentFile(
    pkg,
    pkg.step3.requiredDocuments[0].id,
    { fileName: 'PHAP_LY-v2.pdf', sizeBytes: 1500, uploadedBy: 'user-1' },
    { users: USERS, now: '2026-12-20T15:00:00+07:00' }
  );

  assert.equal(computeFirstCompleteAt(pkg.step3.requiredDocuments), '2026-12-18T10:00:00+07:00');
  const evaluation = evaluateStep3Bidding(pkg.step3, '2026-12-20T15:30:00+07:00');
  assert.equal(evaluation.allRequiredUploaded, true);
  assert.equal(evaluation.slaRating, SLA_RATINGS.HOAN_THANH_TOT);
  assert.ok(evaluation.alerts.some((a) => a.code === STEP3_ALERT_CODES.GOOD_BUFFER));
});
