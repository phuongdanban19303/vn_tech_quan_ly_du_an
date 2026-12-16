import test from 'node:test';
import assert from 'node:assert/strict';
import { ERROR_CODES } from '../src/domain/errors.js';
import {
  ACCEPTANCE_APPROVAL_STATUSES,
  completeAcceptanceDossier,
  initializeAcceptanceDossier,
  updateAcceptanceDocumentStatus,
  uploadAcceptanceFile
} from '../src/domain/fulfillment-acceptance.js';

const USERS = [
  { id: 'user-1', fullName: 'Nguyễn Văn Minh', active: true },
  { id: 'user-2', fullName: 'Trần Thị Hương', active: true }
];

test('T5: Bước 5 BGNThu kế thừa Hợp đồng từ SPEC-002, kiểm soát 3 trạng thái duyệt và chặn đóng khi Bước 4 chưa xong', () => {
  const sourceBid = {
    id: 'bid-st',
    step4: {
      files: [{ id: 'f-hd', fileName: 'Hop-dong-da-ky.pdf', extension: '.pdf', sizeBytes: 1000, version: 1, uploadedAt: '2026-11-28T10:00:00+07:00', uploadedBy: 'user-1' }]
    }
  };

  let dossier = initializeAcceptanceDossier(
    {
      projectId: 'proj-1',
      assigneeId: 'user-2',
      assigneeRole: 'KE_TOAN',
      stakeholderNotes: 'Đại diện Chủ đầu tư & Hiệu trưởng 4 trường'
    },
    { users: USERS, sourceBidPackage: sourceBid }
  );

  assert.equal(dossier.assigneeId, 'user-2');
  assert.equal(dossier.documents.length, 3);
  const contractDoc = dossier.documents.find((d) => d.docType === 'HOP_DONG');
  assert.equal(contractDoc.files.length, 1);
  assert.equal(contractDoc.approvalStatus, ACCEPTANCE_APPROVAL_STATUSES.CHUA_DUOC_DUYET);

  // Chặn đánh dấu Đã duyệt khi chưa có file
  const bbDoc = dossier.documents.find((d) => d.docType === 'BIEN_BAN_BAN_GIAO');
  assert.throws(
    () => updateAcceptanceDocumentStatus(dossier, bbDoc.id, { approvalStatus: 'da_duoc_duyet', reviewerId: 'user-1' }, { users: USERS }),
    (err) => err.code === ERROR_CODES.MISSING_REQUIRED_FILE && err.status === 400
  );

  // Tải file và duyệt đủ 3 bộ hồ sơ bắt buộc
  for (const doc of dossier.documents) {
    if (doc.files.length === 0) {
      dossier = uploadAcceptanceFile(
        dossier,
        doc.id,
        { fileName: `${doc.docType}.pdf`, sizeBytes: 2048, uploadedBy: 'user-2' },
        { users: USERS }
      );
    }
    dossier = updateAcceptanceDocumentStatus(
      dossier,
      doc.id,
      { approvalStatus: 'da_duoc_duyet', reviewerId: 'user-1' },
      { users: USERS }
    );
  }

  // Còn phiếu Bước 4 chưa xong -> chặn đóng nghiệm thu (409 CONSTRUCTION_NOT_COMPLETED)
  assert.throws(
    () =>
      completeAcceptanceDossier(dossier, {
        allocations: [{ id: 'al-tv', requiresInstallation: true, fulfillmentStatus: 'waiting_installation' }],
        constructions: [{ id: 'c1', constructionStatus: 'dang_nhan_lam' }]
      }),
    (err) => err.code === ERROR_CODES.CONSTRUCTION_NOT_COMPLETED && err.status === 409
  );

  // Khi mọi hạng mục Có LĐ đã xong & mọi hồ sơ đã duyệt -> đóng thành công
  const completed = completeAcceptanceDossier(dossier, {
    allocations: [{ id: 'al-tv', requiresInstallation: true, fulfillmentStatus: 'completed' }],
    constructions: [{ id: 'c1', constructionStatus: 'da_xong', handoverConfirmed: true }]
  });
  assert.equal(completed.acceptanceStatus, 'completed');
});

test('SPEC-005 F5: Cổng đóng Bước 5 BGNThu kiểm tra theo Lô hàng (chặn Lô Có LĐ chưa thi công / Lô Không LĐ chưa giao)', () => {
  let dossier = initializeAcceptanceDossier(
    { projectId: 'proj-1', assigneeId: 'user-2', assigneeRole: 'KE_TOAN' },
    { users: USERS }
  );
  for (const doc of dossier.documents) {
    dossier = uploadAcceptanceFile(dossier, doc.id, { fileName: `${doc.docType}.pdf`, sizeBytes: 1000, uploadedBy: 'user-2' }, { users: USERS });
    dossier = updateAcceptanceDocumentStatus(dossier, doc.id, { approvalStatus: 'da_duoc_duyet', reviewerId: 'user-1' }, { users: USERS });
  }

  const procurements = [
    { id: 'p-cm', projectId: 'proj-1', code: 'NM-CM', batchName: 'Lô Chăn màn', requiresInstallation: false, status: 'received' },
    { id: 'p-tv', projectId: 'proj-1', code: 'NM-TV', batchName: 'Lô TV', requiresInstallation: true, status: 'received' }
  ];

  // Lô Không LĐ chưa giao (chưa delivered) -> chặn 409 STEP_PREREQUISITE_NOT_MET
  assert.throws(
    () => completeAcceptanceDossier(dossier, { procurements, deliveries: [], constructions: [] }),
    (err) => (err.code === ERROR_CODES.CONSTRUCTION_NOT_COMPLETED || err.code === ERROR_CODES.STEP_PREREQUISITE_NOT_MET) && err.status === 409
  );

  const deliveries = [
    { id: 'd-cm', projectId: 'proj-1', code: 'GN-CM', procurementBatchId: 'p-cm', batchName: 'Lô Chăn màn', requiresInstallation: false, status: 'delivered' },
    { id: 'd-tv', projectId: 'proj-1', code: 'GN-TV', procurementBatchId: 'p-tv', batchName: 'Lô TV', requiresInstallation: true, status: 'delivered' }
  ];

  // Lô Có LĐ đã giao nhưng chưa có phiếu Bước 4 -> chặn 409 CONSTRUCTION_NOT_COMPLETED
  assert.throws(
    () => completeAcceptanceDossier(dossier, { procurements, deliveries, constructions: [] }),
    (err) => err.code === ERROR_CODES.CONSTRUCTION_NOT_COMPLETED && err.status === 409
  );

  // Khi Lô Có LĐ đã có phiếu thi công da_xong + handoverConfirmed -> đóng thành công
  const completed = completeAcceptanceDossier(dossier, {
    procurements,
    deliveries,
    constructions: [{ id: 'c-tv', deliveryBatchId: 'd-tv', procurementBatchId: 'p-tv', constructionStatus: 'da_xong', handoverConfirmed: true }]
  });
  assert.equal(completed.acceptanceStatus, 'completed');
});
