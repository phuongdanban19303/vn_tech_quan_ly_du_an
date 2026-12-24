import { describe, expect, it } from 'vitest';
import { createBidPackage } from './bidding-packages.js';
import { updateStep1Quotation, updateStep2Estimation } from './bidding-steps-1-2.js';
import { reviewBidDocument, finalizeStep3Result } from './bidding-step3-docs.js';
import { updateStep4Contract } from './bidding-step4-contract.js';

const NOW = '2026-12-23T08:00:00+07:00';
const USERS = [{ id: 'u1', fullName: 'Nguyễn Văn A', active: true }];

describe('SPEC-025 F1: Bidding Steps 1-4 allow advancing without required files', () => {
  it('cho phép chuyển B1 (da_gui) -> B2 (completed) -> B3 (approved & duyet) -> B4 (da_ky) không cần file', () => {
    const created = createBidPackage(
      {
        code: 'BID-NOFILE-01',
        baseName: 'Gói thầu không chặn file',
        period: '12/2026',
        createdBy: 'u1',
        step1AssigneeId: 'u1'
      },
      { users: USERS, now: NOW }
    );

    // B1: da_gui khi chưa có file
    const afterB1Sent = updateStep1Quotation(
      created,
      { sendStatus: 'da_gui' },
      { users: USERS, now: NOW }
    );
    expect(afterB1Sent.step1.sendStatus).toBe('da_gui');

    const afterB1Win = updateStep1Quotation(
      afterB1Sent,
      { result: 'thanh_cong' },
      { users: USERS, now: NOW }
    );
    expect(afterB1Win.overallStatus).toBe('step2_estimating');

    // B2: completed khi chưa có file
    const afterB2 = updateStep2Estimation(
      afterB1Win,
      { assigneeId: 'u1', status: 'completed', estimatedAmount: 500000000 },
      { users: USERS, now: NOW }
    );
    expect(afterB2.step2.status).toBe('completed');
    expect(afterB2.overallStatus).toBe('step3_bidding');

    // B3: duyệt từng hồ sơ & duyệt tổng sang B4 khi chưa có file
    const firstDocId = afterB2.step3.requiredDocuments[0].id;
    const afterDocApproved = reviewBidDocument(
      afterB2,
      firstDocId,
      { status: 'approved', reviewNote: 'Duyệt trước, bổ sung file sau' }
    );
    expect(afterDocApproved.step3.requiredDocuments[0].status).toBe('approved');

    const afterB3 = finalizeStep3Result(
      afterDocApproved,
      { result: 'duyet', resultNote: 'Chuyển B4 bổ sung hồ sơ sau' },
      { now: NOW }
    );
    expect(afterB3.overallStatus).toBe('step4_contracting');

    // B4: da_ky khi chưa có file & không bắt buộc signedAt (chỉ kiểm tra signerId)
    expect(() =>
      updateStep4Contract(
        afterB3,
        { signStatus: 'da_ky', signerId: '', signedAt: null },
        { users: USERS, now: NOW }
      )
    ).toThrow();

    const afterB4 = updateStep4Contract(
      afterB3,
      { signStatus: 'da_ky', signerId: 'u1', signedAt: null },
      { users: USERS, now: NOW }
    );
    expect(afterB4.step4.signStatus).toBe('da_ky');
    expect(afterB4.overallStatus).toBe('won_contract_signed');
  });
});
