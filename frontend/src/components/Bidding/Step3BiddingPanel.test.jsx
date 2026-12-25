import React, { useState } from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import Step3BiddingPanel from './Step3BiddingPanel.jsx';
import { createDataStore } from '../../services/dataStore.js';

function Step3Harness({ evaluationNow = '2026-12-16T09:00:00+07:00' }) {
  const [store] = useState(() => createDataStore());
  const [, setTick] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const state = store.getState();
  const pkg = state.bidPackages.find((b) => b.id === 'bid-phuc-loc');

  const wrap = (fn) => {
    try {
      setErrorMsg('');
      fn();
      setTick((t) => t + 1);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  return (
    <div>
      {errorMsg && <div role="alert">{errorMsg}</div>}
      <Step3BiddingPanel
        pkg={pkg}
        users={state.users}
        evaluationNow={evaluationNow}
        onInitStep3={(input) => wrap(() => store.initBidStep3(pkg.id, input))}
        onUpdateStep3={(patch) => wrap(() => store.updateBidStep3(pkg.id, patch))}
        onAddCustomDoc={(input) => wrap(() => store.addBidStep3Doc(pkg.id, input))}
        onUpdateDocConfig={(docId, patch) => wrap(() => store.updateBidStep3Doc(pkg.id, docId, patch))}
        onUploadDocFile={(docId, fileInput) => wrap(() => store.uploadBidStep3DocFile(pkg.id, docId, fileInput, evaluationNow))}
        onRemoveDocFile={(docId, fileId) => wrap(() => store.removeBidStep3DocFile(pkg.id, docId, fileId))}
        onReviewDoc={(docId, input) => wrap(() => store.reviewBidStep3Doc(pkg.id, docId, input))}
        onUnlockDoc={(docId, input) => wrap(() => store.unlockBidStep3Doc(pkg.id, docId, input))}
        onFinalizeStep3={(input) => wrap(() => store.finalizeStep3(pkg.id, input))}
      />
    </div>
  );
}

describe('T9: Step3BiddingPanel 6 hồ sơ, Khóa sau duyệt + Báo Leader mở khóa, Tóm tắt thời gian ngày/giờ', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('hiển thị đủ 6 bộ hồ sơ (có File phân bổ chi phí), không còn Phòng ban hay Nhật ký ngày, và quy đổi >= 24h sang ngày/giờ', () => {
    render(<Step3Harness evaluationNow="2026-12-16T09:00:00+07:00" />);

    expect(screen.getAllByText('Hồ sơ pháp lý').length).toBeGreaterThan(0);
    expect(screen.getAllByText('File phân bổ chi phí').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Bảo lãnh ngân hàng').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Hồ sơ năng lực').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Hồ sơ kỹ thuật').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Hồ sơ cam kết').length).toBeGreaterThan(0);

    expect(screen.queryByText(/Phòng ban/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Nhật ký Tiến độ/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Trục Theo Dõi Tiến Độ Từng Ngày/i)).not.toBeInTheDocument();

    // Tóm tắt thời gian CĐT cho phép & quy đổi ngày/giờ (6 ngày 8 giờ, 4 ngày 8 giờ...)
    expect(screen.getByText('12 ngày')).toBeInTheDocument();
    expect(screen.getAllByText(/ngày .* giờ/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Đã nộp đúng hạn nội bộ').length).toBeGreaterThan(0);
  });

  it('khóa chỉnh sửa Hồ sơ pháp lý (đã duyệt), không hiển thị nút Báo Leader mở khóa và cho phép Leader mở khóa', () => {
    render(<Step3Harness evaluationNow="2026-12-16T09:00:00+07:00" />);

    const ownerSelect = screen.getByLabelText('Người phụ trách Hồ sơ pháp lý');
    const dueInput = screen.getByLabelText('Hạn nội bộ Hồ sơ pháp lý');
    expect(ownerSelect).toBeDisabled();
    expect(dueInput).toBeDisabled();
    expect(screen.queryByRole('button', { name: /Báo Leader mở khóa/i })).not.toBeInTheDocument();

    // Leader bấm mở khóa -> mở khóa chỉnh sửa lại được
    fireEvent.click(screen.getByRole('button', { name: /^Leader mở khóa$/i }));
    expect(screen.getByLabelText('Người phụ trách Hồ sơ pháp lý')).not.toBeDisabled();
  });

  it('chặn đặt hạn nội bộ của hồ sơ bằng hoặc muộn hơn hạn nộp thầu', () => {
    render(<Step3Harness evaluationNow="2026-12-16T09:00:00+07:00" />);

    const docDueInput = screen.getByLabelText('Hạn nội bộ Bảo lãnh ngân hàng');
    fireEvent.change(docDueInput, { target: { value: '2026-12-22' } });

    expect(screen.getByRole('alert')).toHaveTextContent(/ngắn hơn hẳn hạn nộp thầu/i);
  });

  it('ẩn banner cảnh báo SLA rườm rà ở Bước 3 nhưng vẫn giữ form và checklist 6 hồ sơ', () => {
    render(<Step3Harness evaluationNow="2026-12-22T14:00:00+07:00" />);
    expect(screen.queryByText('CRITICAL_5H')).not.toBeInTheDocument();
    expect(screen.queryByText(/WARNING_24H/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Thông tin chung & Khung thời gian Đấu thầu/i)).toBeInTheDocument();
  });
});
