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
  finalizeStep3Result,
  initializeStep3Bidding,
  uploadBidDocumentFile
} from '../src/domain/bidding-step3-docs.js';
import {
  addStep4ContractFile,
  convertBidPackageToProject,
  updateStep4Contract
} from '../src/domain/bidding-step4-contract.js';

const USERS = [
  { id: 'user-1', fullName: 'Nguyễn Văn Minh', department: 'Ban Giám đốc', active: true }
];

function makeStep4ReadyPkg() {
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
  pkg = addStep1File(pkg, { fileName: 'bg.docx', sizeBytes: 1000, uploadedBy: 'user-1' }, { users: USERS });
  pkg = updateStep1Quotation(pkg, { sendStatus: 'da_gui', result: 'thanh_cong' }, { users: USERS });
  pkg = addStep2File(pkg, { fileName: 'dt.xlsx', sizeBytes: 1000, uploadedBy: 'user-1' }, { users: USERS });
  pkg = updateStep2Estimation(pkg, { assigneeId: 'user-1', estimatedAmount: 5000000000, status: 'completed' }, { users: USERS });
  pkg = initializeStep3Bidding(
    pkg,
    { assigneeId: 'user-1', biddingStartAt: '2026-12-05T08:00:00+07:00', biddingDurationDays: 10 },
    { users: USERS }
  );
  for (const doc of pkg.step3.requiredDocuments) {
    pkg = uploadBidDocumentFile(
      pkg,
      doc.id,
      { fileName: `${doc.docType}.pdf`, sizeBytes: 1000, uploadedBy: 'user-1' },
      { users: USERS, now: '2026-12-12T10:00:00+07:00' }
    );
  }
  return finalizeStep3Result(pkg, { result: 'duyet' });
}

test('T5: Chặn thao tác Bước 4 nếu Bước 3 chưa Duyệt', () => {
  const pkg = createBidPackage(
    { id: 'bid-0', code: 'BID-0', baseName: 'Gói 0', createdAt: '2026-12-01T08:00:00+07:00', createdBy: 'user-1' },
    { users: USERS }
  );
  assert.throws(
    () => updateStep4Contract(pkg, { signerId: 'user-1', signStatus: 'cho_ky' }, { users: USERS }),
    (err) => err.code === ERROR_CODES.STEP_PREREQUISITE_NOT_MET && err.status === 409
  );
});

test('T5: Bước 4 chặn chuyển Đã ký khi thiếu người ký, ngày ký hoặc file hợp đồng và chuyển đổi sang Project SPEC-001', () => {
  let pkg = makeStep4ReadyPkg();

  // Thiếu file -> chặn da_ky
  assert.throws(
    () =>
      updateStep4Contract(
        pkg,
        { signerId: 'user-1', signedAt: '2026-12-20T10:00:00+07:00', signStatus: 'da_ky' },
        { users: USERS }
      ),
    (err) => err.code === ERROR_CODES.MISSING_REQUIRED_FILE && err.status === 400
  );

  pkg = addStep4ContractFile(
    pkg,
    { fileName: 'Hop-dong-Phuc-Loc.pdf', sizeBytes: 4096, uploadedBy: 'user-1' },
    { users: USERS }
  );

  // Thiếu signedAt khi chọn da_ky -> 400 INVALID_INPUT
  assert.throws(
    () => updateStep4Contract(pkg, { signerId: 'user-1', signStatus: 'da_ky' }, { users: USERS }),
    (err) => err.code === ERROR_CODES.INVALID_INPUT && err.status === 400
  );

  // Chưa da_ky -> chặn convertToProject
  assert.throws(
    () => convertBidPackageToProject(pkg, { users: USERS, existingProjects: [] }),
    (err) => err.code === ERROR_CODES.INVALID_STATE_TRANSITION && err.status === 409
  );

  pkg = updateStep4Contract(
    pkg,
    {
      signerId: 'user-1',
      counterpartyName: 'Ban QLDA Huyện Phúc Lộc',
      signedAt: '2026-12-20T10:00:00+07:00',
      contractValue: 4950000000,
      signStatus: 'da_ky'
    },
    { users: USERS }
  );
  assert.equal(pkg.overallStatus, 'won_contract_signed');

  const { bidPackage: linkedPkg, project } = convertBidPackageToProject(pkg, {
    users: USERS,
    existingProjects: []
  });
  assert.equal(project.code, 'BID-202612-001');
  assert.equal(project.name, 'Gói thầu Phúc Lộc – 12/2026');
  assert.equal(project.totalBudget, 4950000000);
  assert.equal(linkedPkg.linkedProjectId, project.id);

  // Chặn chuyển đổi lần 2
  assert.throws(
    () => convertBidPackageToProject(linkedPkg, { users: USERS, existingProjects: [project] }),
    (err) => err.code === ERROR_CODES.ALREADY_CONVERTED_TO_PROJECT && err.status === 409
  );
});
