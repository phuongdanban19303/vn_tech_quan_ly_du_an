import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PAYMENT_STATUSES,
  normalizePaymentInfo,
  assignStepDetails,
  assignTaskDetails,
  summarizeProjectPayments
} from '../src/domain/step-assignments-payment.js';
import { ERROR_CODES } from '../src/domain/errors.js';

const CONTEXT = {
  users: [
    { id: 'u-1', fullName: 'Nguyễn Văn A', active: true },
    { id: 'u-2', fullName: 'Trần Thị B', active: true },
    { id: 'u-off', fullName: 'Đã nghỉ', active: false }
  ],
  partners: [
    { id: 'sup-1', code: 'BS', name: 'Bảo Sơn', type: 'SUPPLIER', active: true },
    { id: 'con-1', code: 'VNT', name: 'VN Tech', type: 'CONTRACTOR', active: true },
    { id: 'ins-1', code: 'THO1', name: 'Đội lắp đặt 01', type: 'INSTALLER', active: true }
  ],
  locations: [
    { id: 'loc-1', projectId: 'p-1', name: 'Điểm A', active: true }
  ]
};

test('T6: normalizePaymentInfo chuẩn hóa trạng thái đối tiền và chặn số âm', () => {
  assert.throws(
    () => normalizePaymentInfo({ plannedAmount: 1000, paidAmount: -1 }, CONTEXT.users),
    (err) => err.code === ERROR_CODES.INVALID_INPUT
  );

  const unpaid = normalizePaymentInfo({ plannedAmount: 1000000, paidAmount: 0 }, CONTEXT.users);
  assert.equal(unpaid.status, PAYMENT_STATUSES.UNPAID);

  const partial = normalizePaymentInfo(
    { plannedAmount: 1000000, paidAmount: 400000, accountingUserId: 'u-2', contactNote: 'CK đợt 1' },
    CONTEXT.users
  );
  assert.equal(partial.status, PAYMENT_STATUSES.PARTIAL);

  const paid = normalizePaymentInfo({ plannedAmount: 1000000, paidAmount: 1000000 }, CONTEXT.users);
  assert.equal(paid.status, PAYMENT_STATUSES.PAID);

  const verifying = normalizePaymentInfo(
    { plannedAmount: 1000000, paidAmount: 1000000, status: PAYMENT_STATUSES.VERIFYING },
    CONTEXT.users
  );
  assert.equal(verifying.status, PAYMENT_STATUSES.VERIFYING);
});

test('T6: Gán bước/công việc chỉ cho chọn đối tác từ danh mục, đúng loại và tổng hợp đối tiền', () => {
  const step = {
    id: 's-1',
    projectId: 'p-1',
    name: 'Đặt hàng Bảo Sơn',
    status: 'in_progress',
    progressPercent: 30,
    tasks: [
      { id: 't-1', stepId: 's-1', name: 'Chốt màu bàn ghế', status: 'in_progress', progressPercent: 50 }
    ]
  };

  // Sai loại đối tác: gán SUPPLIER vào installerId
  assert.throws(
    () => assignStepDetails(step, { installerId: 'sup-1' }, CONTEXT),
    (err) => err.code === ERROR_CODES.PARTNER_TYPE_MISMATCH
  );

  // Sai khoảng ngày
  assert.throws(
    () => assignStepDetails(step, { startDate: '2026-12-20', dueDate: '2026-12-10' }, CONTEXT),
    (err) => err.code === ERROR_CODES.INVALID_DATE_RANGE
  );

  const updatedStep = assignStepDetails(
    step,
    {
      assigneeId: 'u-1',
      roleCode: 'KE_TOAN',
      managerId: 'u-2',
      howToDo: 'Kiểm tra bảng kê màu trước khi tạm ứng',
      supplierId: 'sup-1',
      contractorId: 'con-1',
      locationNodeId: 'loc-1',
      startDate: '2026-12-10',
      dueDate: '2026-12-20',
      payment: { plannedAmount: 50000000, paidAmount: 20000000, accountingUserId: 'u-2' }
    },
    CONTEXT
  );
  assert.equal(updatedStep.roleCode, 'KE_TOAN');
  assert.equal(updatedStep.payment.status, PAYMENT_STATUSES.PARTIAL);

  const updatedTask = assignTaskDetails(
    updatedStep.tasks[0],
    {
      assigneeId: 'u-2',
      roleCode: 'TRIEN_KHAI',
      installerId: 'ins-1',
      progressPercent: 80,
      payment: { plannedAmount: 5000000, paidAmount: 5000000 }
    },
    { ...CONTEXT, projectId: 'p-1' }
  );
  assert.equal(updatedTask.installerId, 'ins-1');
  assert.equal(updatedTask.payment.status, PAYMENT_STATUSES.PAID);

  const summary = summarizeProjectPayments([updatedStep]);
  assert.equal(summary.totalPlanned, 50000000);
  assert.equal(summary.totalPaid, 20000000);
  assert.equal(summary.remaining, 30000000);
});
