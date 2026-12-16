import test from 'node:test';
import assert from 'node:assert/strict';
import { ERROR_CODES } from '../src/domain/errors.js';
import { createBidPackage } from '../src/domain/bidding-packages.js';
import {
  addStep1File,
  addStep2File,
  updateStep1Quotation,
  updateStep2Estimation
} from '../src/domain/bidding-steps-1-2.js';
import {
  addCustomBidDocument,
  finalizeStep3Result,
  initializeStep3Bidding,
  removeBidDocumentFile,
  requestUnlockBidDocument,
  reviewBidDocument,
  unlockApprovedBidDocument,
  updateBidDocumentConfig,
  updateStep3Config,
  uploadBidDocumentFile
} from '../src/domain/bidding-step3-docs.js';

const USERS = [
  { id: 'user-1', fullName: 'Nguyễn Văn Minh', active: true },
  { id: 'user-2', fullName: 'Trần Thị Hương', active: true },
  { id: 'user-4', fullName: 'Phạm Quốc Tuấn', active: true }
];

function makeStep3ReadyPkg() {
  let pkg = createBidPackage(
    {
      id: 'bid-1',
      code: 'BID-202612-001',
      baseName: 'Gói thầu Phúc Lộc',
      createdAt: '2026-12-01T08:00:00+07:00',
      createdBy: 'user-1'
    },
    { users: USERS }
  );
  pkg = addStep1File(pkg, { fileName: 'Bao-gia.docx', sizeBytes: 1000, uploadedBy: 'user-1' }, { users: USERS });
  pkg = updateStep1Quotation(pkg, { sendStatus: 'da_gui', result: 'thanh_cong' }, { users: USERS });
  pkg = addStep2File(pkg, { fileName: 'Du-toan.xlsx', sizeBytes: 2000, uploadedBy: 'user-2' }, { users: USERS });
  pkg = updateStep2Estimation(pkg, { assigneeId: 'user-2', status: 'completed' }, { users: USERS });
  return pkg;
}

test('T3: Chặn khởi tạo Bước 3 nếu Bước 2 chưa completed', () => {
  const pkg = createBidPackage(
    {
      id: 'bid-raw',
      code: 'BID-RAW',
      baseName: 'Gói thô',
      createdAt: '2026-12-01T08:00:00+07:00',
      createdBy: 'user-1'
    },
    { users: USERS }
  );

  assert.throws(
    () =>
      initializeStep3Bidding(
        pkg,
        {
          assigneeId: 'user-1',
          biddingStartAt: '2026-12-10T08:00:00+07:00',
          biddingDurationDays: 12
        },
        { users: USERS }
      ),
    (err) => err.code === ERROR_CODES.STEP_PREREQUISITE_NOT_MET && err.status === 409
  );
});

test('T3: initializeStep3Bidding khởi tạo đủ 6 bộ hồ sơ bắt buộc (có File phân bổ chi phí), không cần phòng ban và gợi ý targetDueAt < submissionDeadline', () => {
  const pkg = makeStep3ReadyPkg();
  const initialized = initializeStep3Bidding(
    pkg,
    {
      assigneeId: 'user-1',
      biddingStartAt: '2026-12-10T08:00:00+07:00',
      biddingDurationDays: 12
    },
    { users: USERS }
  );

  assert.equal(initialized.step3.submissionDeadline, '2026-12-22T17:00:00+07:00');
  assert.equal(initialized.step3.requiredDocuments.length, 6);
  assert.ok(initialized.step3.requiredDocuments.some((d) => d.docType === 'PHAN_BO_CHI_PHI' && d.name === 'File phân bổ chi phí'));
  assert.equal(initialized.step3.stepStatus, 'in_progress');
  assert.equal(initialized.step3.department, undefined);

  const deadlineMs = Date.parse(initialized.step3.submissionDeadline);
  for (const doc of initialized.step3.requiredDocuments) {
    assert.equal(doc.isRequired, true);
    assert.ok(Date.parse(doc.targetDueAt) < deadlineMs);
    assert.ok(Date.parse(doc.targetDueAt) <= deadlineMs - 48 * 3_600_000);
  }

  // Gói gấp 1 ngày -> targetDueAt vẫn ngắn hơn submissionDeadline (50% thời lượng)
  const urgent = initializeStep3Bidding(
    pkg,
    {
      assigneeId: 'user-1',
      biddingStartAt: '2026-12-10T08:00:00+07:00',
      biddingDurationDays: 1,
      submissionDeadline: '2026-12-11T17:00:00+07:00'
    },
    { users: USERS }
  );
  const startMs = Date.parse('2026-12-10T08:00:00+07:00');
  const urgentEndMs = Date.parse('2026-12-11T17:00:00+07:00');
  for (const doc of urgent.step3.requiredDocuments) {
    const docDueMs = Date.parse(doc.targetDueAt);
    assert.ok(docDueMs > startMs && docDueMs < urgentEndMs);
  }
});

test('T3: Siết chặt ràng buộc targetDueAt < submissionDeadline và chặn rút ngắn deadline làm vỡ hạn hồ sơ', () => {
  let pkg = initializeStep3Bidding(
    makeStep3ReadyPkg(),
    {
      assigneeId: 'user-1',
      biddingStartAt: '2026-12-10T08:00:00+07:00',
      biddingDurationDays: 10,
      submissionDeadline: '2026-12-20T17:00:00+07:00'
    },
    { users: USERS }
  );

  const docId = pkg.step3.requiredDocuments[0].id;

  assert.throws(
    () => updateBidDocumentConfig(pkg, docId, { targetDueAt: '2026-12-20T17:00:00+07:00' }, { users: USERS }),
    (err) => err.code === ERROR_CODES.INVALID_DOC_DEADLINE && err.status === 400
  );

  assert.throws(
    () => updateBidDocumentConfig(pkg, docId, { targetDurationDays: 10 }, { users: USERS }),
    (err) => err.code === ERROR_CODES.INVALID_DOC_DEADLINE && err.status === 400
  );

  pkg = updateBidDocumentConfig(pkg, docId, { ownerId: 'user-2', targetDurationDays: 8 }, { users: USERS });
  assert.equal(pkg.step3.requiredDocuments[0].targetDurationDays, 8);
  assert.equal(pkg.step3.requiredDocuments[0].ownerId, 'user-2');
  assert.ok(Date.parse(pkg.step3.requiredDocuments[0].targetDueAt) < Date.parse(pkg.step3.submissionDeadline));

  assert.throws(
    () => updateStep3Config(pkg, { submissionDeadline: '2026-12-17T17:00:00+07:00' }, { users: USERS }),
    (err) => err.code === ERROR_CODES.INVALID_DOC_DEADLINE && err.status === 400
  );
});

test('T3: Khóa hồ sơ sau khi Đã duyệt (409 DOCUMENT_LOCKED_APPROVED) và chỉ cho sửa sau khi Báo Leader mở khóa -> Leader mở khóa', () => {
  let pkg = initializeStep3Bidding(
    makeStep3ReadyPkg(),
    {
      assigneeId: 'user-1',
      biddingStartAt: '2026-12-10T08:00:00+07:00',
      biddingDurationDays: 12,
      submissionDeadline: '2026-12-22T17:00:00+07:00'
    },
    { users: USERS }
  );

  const doc1 = pkg.step3.requiredDocuments[0];
  pkg = uploadBidDocumentFile(
    pkg,
    doc1.id,
    { fileName: 'PHAP_LY-v1.pdf', sizeBytes: 1000, uploadedBy: 'user-1' },
    { users: USERS, now: '2026-12-15T10:00:00+07:00' }
  );
  pkg = reviewBidDocument(pkg, doc1.id, { status: 'approved', reviewNote: 'Đạt chuẩn' });

  // Đã duyệt -> chặn sửa người phụ trách, hạn, tải bản sửa, xóa file, đổi trạng thái
  assert.throws(
    () => updateBidDocumentConfig(pkg, doc1.id, { ownerId: 'user-2' }, { users: USERS }),
    (err) => err.code === ERROR_CODES.DOCUMENT_LOCKED_APPROVED && err.status === 409
  );
  assert.throws(
    () =>
      uploadBidDocumentFile(
        pkg,
        doc1.id,
        { fileName: 'PHAP_LY-v2.pdf', sizeBytes: 1200, uploadedBy: 'user-1' },
        { users: USERS }
      ),
    (err) => err.code === ERROR_CODES.DOCUMENT_LOCKED_APPROVED && err.status === 409
  );
  assert.throws(
    () => removeBidDocumentFile(pkg, doc1.id, pkg.step3.requiredDocuments[0].files[0].id),
    (err) => err.code === ERROR_CODES.DOCUMENT_LOCKED_APPROVED && err.status === 409
  );

  // Gửi yêu cầu báo Leader mở khóa -> Leader mở khóa -> tải bản sửa v2 thành công
  pkg = requestUnlockBidDocument(
    pkg,
    doc1.id,
    { requestedBy: 'user-4', reason: 'Bổ sung bản scan công chứng mới nhất' },
    { users: USERS, now: '2026-12-16T09:00:00+07:00' }
  );
  assert.equal(pkg.step3.requiredDocuments[0].unlockRequest.status, 'pending');

  pkg = unlockApprovedBidDocument(
    pkg,
    doc1.id,
    { leaderId: 'user-1', reason: 'Đồng ý mở để cập nhật công chứng' },
    { users: USERS, now: '2026-12-16T09:30:00+07:00' }
  );
  assert.equal(pkg.step3.requiredDocuments[0].status, 'revision_needed');
  assert.equal(pkg.step3.requiredDocuments[0].unlockRequest, null);
  assert.equal(pkg.step3.requiredDocuments[0].unlockedHistory.length, 1);

  pkg = uploadBidDocumentFile(
    pkg,
    doc1.id,
    { fileName: 'PHAP_LY-v2.pdf', sizeBytes: 1200, uploadedBy: 'user-4' },
    { users: USERS, now: '2026-12-16T10:00:00+07:00' }
  );
  assert.equal(pkg.step3.requiredDocuments[0].files.length, 2);
  assert.equal(pkg.step3.requiredDocuments[0].firstUploadedAt, '2026-12-15T10:00:00+07:00');
});

test('T3: Đủ 6/6 hồ sơ chuyển reviewing, xóa trắng reset lại và Gate 3->4 chặn khi thiếu hồ sơ', () => {
  let pkg = initializeStep3Bidding(
    makeStep3ReadyPkg(),
    {
      assigneeId: 'user-1',
      biddingStartAt: '2026-12-10T08:00:00+07:00',
      biddingDurationDays: 12,
      submissionDeadline: '2026-12-22T17:00:00+07:00'
    },
    { users: USERS }
  );

  // Tải 5/6 hồ sơ
  for (let i = 0; i < 5; i += 1) {
    const doc = pkg.step3.requiredDocuments[i];
    pkg = uploadBidDocumentFile(
      pkg,
      doc.id,
      { fileName: `${doc.docType}-v1.pdf`, sizeBytes: 1000, uploadedBy: 'user-1' },
      { users: USERS, now: '2026-12-19T10:00:00+07:00' }
    );
  }

  assert.throws(
    () => finalizeStep3Result(pkg, { result: 'duyet' }),
    (err) => err.code === ERROR_CODES.INCOMPLETE_REQUIRED_DOCUMENTS && err.status === 409
  );

  const doc6 = pkg.step3.requiredDocuments[5];
  pkg = uploadBidDocumentFile(
    pkg,
    doc6.id,
    { fileName: `${doc6.docType}-v1.pdf`, sizeBytes: 1000, uploadedBy: 'user-4' },
    { users: USERS, now: '2026-12-19T14:00:00+07:00' }
  );
  assert.equal(pkg.step3.stepStatus, 'reviewing');
  assert.equal(pkg.step3.slaRating, 'HOAN_THANH_TOT');

  pkg = addCustomBidDocument(
    pkg,
    { name: 'Chứng nhận đại lý ủy quyền', isRequired: false, targetDueAt: '2026-12-20T15:00:00+07:00' },
    { users: USERS }
  );
  assert.equal(pkg.step3.requiredDocuments.length, 7);

  // Xóa trắng file của doc6 -> reset firstUploadedAt & firstCompleteAt
  for (const file of [...pkg.step3.requiredDocuments[5].files]) {
    pkg = removeBidDocumentFile(pkg, doc6.id, file.id);
  }
  assert.equal(pkg.step3.requiredDocuments[5].status, 'missing');
  assert.equal(pkg.step3.firstCompleteAt, null);
  assert.equal(pkg.step3.stepStatus, 'in_progress');

  // Tải lại để duyệt -> mở Bước 4
  pkg = uploadBidDocumentFile(
    pkg,
    doc6.id,
    { fileName: `${doc6.docType}-v2.pdf`, sizeBytes: 1200, uploadedBy: 'user-4' },
    { users: USERS, now: '2026-12-20T10:00:00+07:00' }
  );
  pkg = finalizeStep3Result(pkg, { result: 'duyet', resultNote: 'Trúng thầu' });
  assert.equal(pkg.overallStatus, 'step4_contracting');
});
