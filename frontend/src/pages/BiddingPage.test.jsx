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
      bidTasks={state.projectTasks || []}
      onCreateBidTask={(bidId, input) => {
        const res = store.addBidTask(bidId, input);
        setTick((t) => t + 1);
        return res;
      }}
      onApplyBidTaskTemplate={(bidId, mode) => {
        const res = store.applyBidTaskTemplate(bidId, mode);
        setTick((t) => t + 1);
        return res;
      }}
      onUpdateBidTask={(bidId, taskId, patch) => {
        const res = store.editBidTask(bidId, taskId, patch);
        setTick((t) => t + 1);
        return res;
      }}
      onClaimBidTask={(bidId, taskId) => {
        const res = store.claimBidTask(bidId, taskId);
        setTick((t) => t + 1);
        return res;
      }}
      onDeleteBidTask={(bidId, taskId) => {
        const res = store.removeBidTask(bidId, taskId);
        setTick((t) => t + 1);
        return res;
      }}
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
    expect(screen.queryByRole('button', { name: /Chuyển sang Dự án triển khai/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Mở Dự án triển khai/i })).not.toBeInTheDocument();
  });

  it('Bước 1 Báo giá chỉ hiện nút "Đã gửi báo giá" trước, sau khi nhấn mới hiện "Chốt Thành công" & "Bị từ chối"', () => {
    render(<BiddingHarness />);

    // Mở gói thầu Ba Vì (đang ở Bước 1, sendStatus = chua_gui)
    fireEvent.click(screen.getByText('Gói thầu Thiết bị Giáo dục Ba Vì – 12/2026'));

    // Chưa gửi báo giá -> chỉ hiện nút Đã gửi báo giá, ẩn 2 nút chốt
    expect(screen.getByRole('button', { name: /^Đã gửi báo giá$/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Chốt Thành công/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Bị từ chối/i })).not.toBeInTheDocument();

    // Tải file báo giá lên trước rồi bấm "Đã gửi báo giá"
    const fileInput = document.querySelector('input[type="file"]');
    fireEvent.change(fileInput, { target: { files: [new File(['bao gia'], 'baogia-bavi.pdf', { type: 'application/pdf' })] } });
    return new Promise((resolve) => setTimeout(resolve, 30)).then(() => {
      fireEvent.click(screen.getByRole('button', { name: /^Đã gửi báo giá$/i }));
      expect(screen.getByRole('button', { name: /Chốt Thành công/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Bị từ chối/i })).toBeInTheDocument();

      // Khi nhấn Chốt Thành công -> tự chuyển sang Bước 2; bấm lại Bước 1 thấy Đã chốt Thành công & ẩn nút còn lại
      fireEvent.click(screen.getByRole('button', { name: /Chốt Thành công/i }));
      fireEvent.click(screen.getByRole('button', { name: /Bước 1: Báo giá/i }));
      expect(screen.getByText(/Đã chốt Thành công/i)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Bị từ chối/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Chốt Thành công/i })).not.toBeInTheDocument();
    });
  });

  it('SPEC-015 F3: tạo gói thầu tự sinh 8 đầu việc 2 giai đoạn trong tab Kế hoạch & Giao việc và điều hướng về Bước 1 ĐT', () => {
    render(<BiddingHarness />);

    fireEvent.click(screen.getByRole('button', { name: /Tạo thư mục Gói thầu mới/i }));
    fireEvent.change(screen.getByPlaceholderText(/VD: BID-202612-004/i), {
      target: { value: 'BID-PLAN-15' }
    });
    fireEvent.change(screen.getByPlaceholderText(/VD: Gói thầu Phúc Lộc/i), {
      target: { value: 'Gói thầu Toàn trình' }
    });
    fireEvent.click(screen.getByRole('button', { name: /^Tạo gói thầu$/i }));

    fireEvent.click(screen.getByRole('button', { name: /Kế hoạch & Giao việc \(Toàn trình\)/i }));
    expect(screen.getByText(/Thu thập bảng kê hàng hóa & gửi báo giá Chủ đầu tư/i)).toBeInTheDocument();
    expect(screen.getByText(/Hoàn thiện bộ hồ sơ Bàn giao Nghiệm thu tổng/i)).toBeInTheDocument();
    expect(screen.getByText(/8 đầu việc|Tất cả \(8\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Mở ĐT B1/i }));
    expect(screen.getByRole('button', { name: /^Đã gửi báo giá$/i })).toBeInTheDocument();
  });

  it('SPEC-016 F4: tạo gói thầu cho phép bỏ chọn/thêm việc ngay và bấm Tạo & Mở giao việc', () => {
    render(<BiddingHarness />);

    fireEvent.click(screen.getByRole('button', { name: /Tạo thư mục Gói thầu mới/i }));
    fireEvent.change(screen.getByPlaceholderText(/VD: BID-202612-004/i), {
      target: { value: 'BID-CUSTOM-16' }
    });
    fireEvent.change(screen.getByPlaceholderText(/VD: Gói thầu Phúc Lộc/i), {
      target: { value: 'Gói thầu Khởi tạo việc' }
    });

    // Mặc định có 8 việc -> bấm Bỏ chọn về 0 việc, sau đó bấm "+ Thêm việc ngay"
    expect(screen.getByText(/Kế hoạch Đầu việc khởi tạo ngay \(8 việc\)/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Bỏ chọn$/i }));
    expect(screen.getByText(/Kế hoạch Đầu việc khởi tạo ngay \(0 việc\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /\+ Thêm việc ngay/i }));
    fireEvent.change(screen.getByPlaceholderText(/Nhập tên công việc cần giao/i), {
      target: { value: 'Khảo sát nhu cầu thiết bị ngay' }
    });
    fireEvent.change(screen.getByLabelText(/Giao phụ trách Khảo sát nhu cầu thiết bị ngay/i), {
      target: { value: 'user-2' }
    });

    fireEvent.click(screen.getByRole('button', { name: /Tạo & Mở giao việc/i }));

    // Tự mở ngay tab Kế hoạch & Giao việc của gói thầu mới với đúng 1 công việc vừa tạo
    expect(screen.getByText('Khảo sát nhu cầu thiết bị ngay')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Tất cả \(1\)$/i })).toBeInTheDocument();
    expect(screen.getAllByText(/\(1\)/i).length).toBeGreaterThanOrEqual(1);
  });

  it('SPEC-017 F3: hỗ trợ initialStep & jumpStamp để mở thẳng đúng Bước Đấu thầu khi trỏ từ công việc', () => {
    const store = createDataStore();
    const state = store.getState();
    const pkg = state.bidPackages[0];

    const { rerender } = render(
      <BiddingPage
        bidPackages={state.bidPackages}
        users={state.users}
        initialSelectedBidId={pkg.id}
        initialStep={2}
        jumpStamp={1}
        onCreatePackage={vi.fn()}
        onUpdateStep1={vi.fn()}
        onAddStep1File={vi.fn()}
        onUpdateStep2={vi.fn()}
        onAddStep2File={vi.fn()}
        onInitStep3={vi.fn()}
        onUpdateStep3={vi.fn()}
        onAddStep3Doc={vi.fn()}
        onUpdateStep3Doc={vi.fn()}
        onUploadStep3DocFile={vi.fn()}
        onRemoveStep3DocFile={vi.fn()}
        onReviewStep3Doc={vi.fn()}
        onUnlockStep3Doc={vi.fn()}
        onFinalizeStep3={vi.fn()}
        onUpdateStep4={vi.fn()}
        onAddStep4File={vi.fn()}
        onConvertToProject={vi.fn()}
        onOpenLinkedProject={vi.fn()}
      />
    );

    expect(screen.getByRole('heading', { name: /Bước 2: Lập dự toán/i })).toBeInTheDocument();

    rerender(
      <BiddingPage
        bidPackages={state.bidPackages}
        users={state.users}
        initialSelectedBidId={pkg.id}
        initialStep={4}
        jumpStamp={2}
        onCreatePackage={vi.fn()}
        onUpdateStep1={vi.fn()}
        onAddStep1File={vi.fn()}
        onUpdateStep2={vi.fn()}
        onAddStep2File={vi.fn()}
        onInitStep3={vi.fn()}
        onUpdateStep3={vi.fn()}
        onAddStep3Doc={vi.fn()}
        onUpdateStep3Doc={vi.fn()}
        onUploadStep3DocFile={vi.fn()}
        onRemoveStep3DocFile={vi.fn()}
        onReviewStep3Doc={vi.fn()}
        onUnlockStep3Doc={vi.fn()}
        onFinalizeStep3={vi.fn()}
        onUpdateStep4={vi.fn()}
        onAddStep4File={vi.fn()}
        onConvertToProject={vi.fn()}
        onOpenLinkedProject={vi.fn()}
      />
    );

    expect(screen.getByRole('heading', { name: /Bước 4: Ký hợp đồng/i })).toBeInTheDocument();
  });
});
