import React, { useState } from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import BiddingPage from './BiddingPage.jsx';
import { createDataStore } from '../services/dataStore.js';

function BiddingHarness() {
  const [store] = useState(() => createDataStore());
  const [, setTick] = useState(0);
  const state = store.getState();

  return (
    <BiddingPage
      bidPackages={state.bidPackages}
      users={state.users}
      onCreatePackage={(input) => {
        const res = store.addBidPackage(input);
        setTick((t) => t + 1);
        return res;
      }}
      onUpdateStep1={(id, patch) => {
        const res = store.updateBidStep1(id, patch);
        setTick((t) => t + 1);
        return res;
      }}
      onAddStep1File={(id, fileInput) => {
        const res = store.addBidStep1File(id, fileInput);
        setTick((t) => t + 1);
        return res;
      }}
      onUpdateStep2={(id, patch) => {
        const res = store.updateBidStep2(id, patch);
        setTick((t) => t + 1);
        return res;
      }}
      onAddStep2File={(id, fileInput) => {
        const res = store.addBidStep2File(id, fileInput);
        setTick((t) => t + 1);
        return res;
      }}
      onInitStep3={(id, input) => {
        const res = store.initBidStep3(id, input);
        setTick((t) => t + 1);
        return res;
      }}
      onUpdateStep3={(id, patch) => {
        const res = store.updateBidStep3(id, patch);
        setTick((t) => t + 1);
        return res;
      }}
      onAddStep3Doc={(id, input) => {
        const res = store.addBidStep3Doc(id, input);
        setTick((t) => t + 1);
        return res;
      }}
      onUpdateStep3Doc={(id, docId, patch) => {
        const res = store.updateBidStep3Doc(id, docId, patch);
        setTick((t) => t + 1);
        return res;
      }}
      onUploadStep3DocFile={(id, docId, fileInput) => {
        const res = store.uploadBidStep3DocFile(id, docId, fileInput);
        setTick((t) => t + 1);
        return res;
      }}
      onRemoveStep3DocFile={(id, docId, fileId) => {
        const res = store.removeBidStep3DocFile(id, docId, fileId);
        setTick((t) => t + 1);
        return res;
      }}
      onReviewStep3Doc={(id, docId, input) => {
        const res = store.reviewBidStep3Doc(id, docId, input);
        setTick((t) => t + 1);
        return res;
      }}
      onUnlockStep3Doc={(id, docId, input) => {
        const res = store.unlockBidStep3Doc(id, docId, input);
        setTick((t) => t + 1);
        return res;
      }}
      onFinalizeStep3={(id, input) => {
        const res = store.finalizeStep3(id, input);
        setTick((t) => t + 1);
        return res;
      }}
      onUpdateStep4={(id, patch) => {
        const res = store.updateBidStep4(id, patch);
        setTick((t) => t + 1);
        return res;
      }}
      onAddStep4File={(id, fileInput) => {
        const res = store.addBidStep4File(id, fileInput);
        setTick((t) => t + 1);
        return res;
      }}
      onConvertToProject={(id) => {
        const res = store.convertBidToProject(id);
        setTick((t) => t + 1);
        return res;
      }}
      onOpenLinkedProject={() => {}}
    />
  );
}

describe('T8: BiddingPage Danh sách gói thầu, cột Trạng thái bấm xem chi tiết bước & Stepper 4 bước', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('hiển thị cột Trạng thái theo bước hiện tại và bấm vào để xem chi tiết thông tin bước đó', () => {
    render(<BiddingHarness />);

    expect(screen.getByText('Trạng thái')).toBeInTheDocument();
    expect(screen.queryByText('Bước 3 (Hồ sơ & SLA)')).not.toBeInTheDocument();

    // Bấm vào ô Trạng thái của gói Phúc Lộc (đang ở Bước 3 -> 4/6 hồ sơ)
    fireEvent.click(screen.getByText('Hồ sơ: 4/6'));
    expect(screen.getByText(/Chi tiết Bước 3 — Gói thầu Phúc Lộc – 12\/2026/i)).toBeInTheDocument();
    expect(screen.getByText(/File phân bổ chi phí/i)).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: /Đóng/i })[0]);

    // Bấm vào ô Trạng thái của gói Ba Vì (đang ở Bước 1)
    fireEvent.click(screen.getByText('Báo giá: Chưa gửi'));
    expect(screen.getByText(/Chi tiết Bước 1 — Gói thầu Thiết bị Giáo dục Ba Vì/i)).toBeInTheDocument();
  });

  it('tạo mới gói thầu tự ghép MM/YYYY và chuyển giao gói Sơn Tây sang Dự án SPEC-001', () => {
    render(<BiddingHarness />);

    fireEvent.click(screen.getByRole('button', { name: /Tạo thư mục Gói thầu mới/i }));
    fireEvent.change(screen.getByPlaceholderText(/VD: BID-202612-004/i), {
      target: { value: 'BID-NEW-99' }
    });
    fireEvent.change(screen.getByPlaceholderText(/VD: Gói thầu Phúc Lộc/i), {
      target: { value: 'Gói thầu Trung Hòa' }
    });
    fireEvent.click(screen.getByRole('button', { name: /^Tạo gói thầu$/i }));

    expect(screen.getByText(/Gói thầu Trung Hòa –/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Danh sách gói thầu/i }));
    fireEvent.click(screen.getByText('Gói thầu Nội thất Trường học Sơn Tây – 11/2026'));

    fireEvent.click(screen.getByRole('button', { name: /Chuyển sang Dự án triển khai/i }));
    expect(screen.getByRole('button', { name: /Mở Dự án triển khai/i })).toBeInTheDocument();
  });
});
