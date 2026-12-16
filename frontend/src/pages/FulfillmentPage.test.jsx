import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import App from '../App.jsx';

describe('T9: FulfillmentPage — Quy trình 5 Bước Cấp hàng & Thi công', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem('yb04_auth_session_v1', 'user-1');
  });

  it('điều hướng đầy đủ 5 bước theo Lô hàng (Bỏ chọn sản phẩm lẻ & Gỡ 2 mục thừa khỏi Sidebar)', () => {
    render(<App />);

    // Sidebar đã gỡ các mục thừa cũ và vẫn bỏ tab Sản phẩm/Thiết bị, mở đúng 1 tab Bảng kê Hàng hóa Dự án
    expect(screen.queryByRole('button', { name: /Đối tiền & Công nợ/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Quy trình & Công việc/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Sản phẩm \/ Thiết bị/i })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Bảng kê Hàng hóa Dự án/i }).length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole('button', { name: /Quy trình Cấp hàng \(5 Bước\)/i }));

    // Bước 1: Nhập mua theo Lô hàng + nút mở xem SP trong lô theo ngữ cảnh + nút Import Excel
    expect(screen.getByText(/NM-YB04-01/i)).toBeInTheDocument();
    expect(screen.getByText(/Lô Smart TV Samsung 65 inch/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Import Excel/i })).toBeInTheDocument();
    const expandButtons = screen.getAllByRole('button', { name: /Xem SP trong lô/i });
    expect(expandButtons.length).toBeGreaterThan(0);
    fireEvent.click(expandButtons[0]);
    expect(screen.getByText(/Tivi 65 inch/i)).toBeInTheDocument();
    expect(screen.getByText(/NM-YB04-02/i)).toBeInTheDocument();
    expect(screen.getByText(/Trễ hạn NCC hứa giao/i)).toBeInTheDocument();

    // Bấm vào file chứng từ đã tải lên -> mở FileViewerModal xem tài liệu
    fireEvent.click(screen.getByRole('button', { name: /HD-VAT-Samsung-YB04\.pdf/i }));
    expect(screen.getByText(/Phiếu thông tin Tài liệu Đính kèm/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Đóng trình xem file/i }));

    // Bước 2: Giao nhận theo Lô hàng (chia kho tạm theo 50% / 50% + xem chi tiết SP)
    fireEvent.click(screen.getByRole('button', { name: /B2\. Giao nhận/i }));
    expect(screen.getByText(/GN-YB04-01/i)).toBeInTheDocument();
    expect(screen.getByText(/Gửi kho tạm: 50%/i)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Xem chi tiết SP/i }).length).toBeGreaterThan(0);

    // Bước 3: Phân loại LĐ theo Lô hàng (Nhánh Không LĐ & Có LĐ)
    fireEvent.click(screen.getByRole('button', { name: /B3\. Phân loại LĐ/i }));
    expect(screen.getByText(/Nhánh 1: Không lắp đặt/i)).toBeInTheDocument();
    expect(screen.getByText(/Nhánh 2: Có lắp đặt/i)).toBeInTheDocument();
    expect(screen.getByText(/Lô Chăn màn & Thảm nỉ bán trú/i)).toBeInTheDocument();

    // Bước 4: Thi công theo Lô Có LĐ (workTitle, NCTM, 3 trạng thái, chi phí thi công)
    fireEvent.click(screen.getByRole('button', { name: /B4\. Thi công/i }));
    expect(screen.getByText(/TC-YB04-01/i)).toBeInTheDocument();
    expect(screen.getByText(/Lắp đặt Smart TV 65 inch tại MN Yên Bài/i)).toBeInTheDocument();
    expect(screen.getByText(/Có NCTM \(2 thợ\)/i)).toBeInTheDocument();

    // Bước 5: Bàn giao nghiệm thu (kế thừa Hợp đồng dự án & 3 trạng thái duyệt)
    fireEvent.click(screen.getByRole('button', { name: /B5\. Bàn giao Nghiệm thu/i }));
    expect(screen.getByText(/Hop-dong-04-Yen-Bai\.pdf/i)).toBeInTheDocument();
    expect(screen.getByText(/Chốt Hoàn tất Nghiệm thu/i)).toBeInTheDocument();
  });
});
