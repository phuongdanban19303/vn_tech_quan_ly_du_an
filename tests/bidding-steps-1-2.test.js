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

const USERS = [
  { id: 'user-1', fullName: 'Nguyễn Văn Minh', department: 'Kinh doanh', active: true },
  { id: 'user-2', fullName: 'Trần Thị Hương', department: 'Dự toán', active: true }
];

function makePkg() {
  return createBidPackage(
    {
      id: 'bid-1',
      code: 'BID-202612-001',
      baseName: 'Gói thầu Phúc Lộc',
      createdAt: '2026-12-15T09:00:00+07:00',
      createdBy: 'user-1'
    },
    { users: USERS }
  );
}

test('T2: Bước 1 chặn gửi khi chưa có file, chặn chốt kết quả khi chưa gửi, và mở Bước 2 khi Thành công', () => {
  let pkg = makePkg();

  // Chưa có file báo giá -> chặn chuyển sendStatus = da_gui
  assert.throws(
    () => updateStep1Quotation(pkg, { sendStatus: 'da_gui' }, { users: USERS }),
    (err) => err.code === ERROR_CODES.MISSING_REQUIRED_FILE && err.status === 400
  );

  // Chưa gửi -> chặn chốt result = thanh_cong
  assert.throws(
    () => updateStep1Quotation(pkg, { result: 'thanh_cong' }, { users: USERS }),
    (err) => err.code === ERROR_CODES.INVALID_STATE_TRANSITION && err.status === 409
  );

  // Tải file báo giá .docx -> hợp lệ
  pkg = addStep1File(
    pkg,
    { fileName: 'Bao-gia-Phuc-Loc.docx', sizeBytes: 10240, uploadedBy: 'user-1' },
    { users: USERS }
  );
  assert.equal(pkg.step1.files.length, 1);

  // Gửi và chốt Thành công -> mở khóa Bước 2
  pkg = updateStep1Quotation(
    pkg,
    {
      assigneeId: 'user-1',
      startDate: '2026-12-15',
      dueDate: '2026-12-16',
      executedAt: '2026-12-15T15:00:00+07:00',
      sendStatus: 'da_gui',
      result: 'thanh_cong',
      resultNote: 'Chủ đầu tư đồng ý báo giá sơ bộ'
    },
    { users: USERS }
  );
  assert.equal(pkg.overallStatus, 'step2_estimating');
  assert.equal(pkg.step1.result, 'thanh_cong');
});

test('T2: Bước 1 bị từ chối chuyển overallStatus = step1_rejected và chặn vào Bước 2', () => {
  let pkg = makePkg();
  pkg = addStep1File(
    pkg,
    { fileName: 'Bao-gia.pdf', sizeBytes: 5000, uploadedBy: 'user-1' },
    { users: USERS }
  );
  pkg = updateStep1Quotation(pkg, { sendStatus: 'da_gui', result: 'bi_tu_choi' }, { users: USERS });
  assert.equal(pkg.overallStatus, 'step1_rejected');

  assert.throws(
    () => updateStep2Estimation(pkg, { assigneeId: 'user-2', status: 'in_progress' }, { users: USERS }),
    (err) => err.code === ERROR_CODES.STEP_PREREQUISITE_NOT_MET && err.status === 409
  );
});

test('T2: Bước 2 chặn hoàn tất khi thiếu file/người lập, kiểm tra estimatedAmount >= 0 và mở khóa Bước 3', () => {
  let pkg = makePkg();

  // Chưa qua Bước 1 -> chặn tải file Bước 2
  assert.throws(
    () =>
      addStep2File(
        pkg,
        { fileName: 'Du-toan.xlsx', sizeBytes: 4096, uploadedBy: 'user-2' },
        { users: USERS }
      ),
    (err) => err.code === ERROR_CODES.STEP_PREREQUISITE_NOT_MET && err.status === 409
  );

  // Hoàn tất Bước 1
  pkg = addStep1File(pkg, { fileName: 'Bao-gia.docx', sizeBytes: 1000, uploadedBy: 'user-1' }, { users: USERS });
  pkg = updateStep1Quotation(pkg, { sendStatus: 'da_gui', result: 'thanh_cong' }, { users: USERS });

  // Chặn số âm estimatedAmount và ngày sai
  assert.throws(
    () => updateStep2Estimation(pkg, { estimatedAmount: -100 }, { users: USERS }),
    (err) => err.code === ERROR_CODES.INVALID_INPUT && err.status === 400
  );
  assert.throws(
    () => updateStep2Estimation(pkg, { startDate: '2026-12-18', dueDate: '2026-12-16' }, { users: USERS }),
    (err) => err.code === ERROR_CODES.INVALID_DATE_RANGE && err.status === 400
  );

  // Chưa có file dự toán -> chặn completed
  assert.throws(
    () => updateStep2Estimation(pkg, { assigneeId: 'user-2', status: 'completed' }, { users: USERS }),
    (err) => err.code === ERROR_CODES.MISSING_REQUIRED_FILE && err.status === 400
  );

  // Tải file dự toán và hoàn tất -> mở Bước 3
  pkg = addStep2File(
    pkg,
    { fileName: 'Du-toan-Phuc-Loc.xlsx', sizeBytes: 12000, uploadedBy: 'user-2' },
    { users: USERS }
  );
  pkg = updateStep2Estimation(
    pkg,
    {
      assigneeId: 'user-2',
      startDate: '2026-12-16',
      dueDate: '2026-12-18',
      completedAt: '2026-12-17T16:00:00+07:00',
      estimatedAmount: 4500000000,
      status: 'completed'
    },
    { users: USERS }
  );

  assert.equal(pkg.step2.status, 'completed');
  assert.equal(pkg.step2.estimatedAmount, 4500000000);
  assert.equal(pkg.overallStatus, 'step3_bidding');
});
