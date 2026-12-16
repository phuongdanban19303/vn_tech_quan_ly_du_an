import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import App from '../App.jsx';

describe('T9: FulfillmentPage — Quy trình 5 Bước Cấp hàng & Thi công', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('điều hướng đầy đủ 5 bước (Nhập mua -> Giao nhận -> Phân loại LĐ -> Thi công -> BGNThu) và không còn tab Đối tiền / Quy trình 10 bước cũ', () => {
    render(<App />);

    // Sidebar đã gỡ 2 mục thừa cũ và có mục mới Quy trình Cấp hàng (5 Bước)
    expect(screen.queryByRole('button', { name: /Đối tiền & Công nợ/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Quy trình & Công việc/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Quy trình Cấp hàng \(5 Bước\)/i }));

    // Bước 1: Nhập mua (hiển thị các lô mẫu Yên Bài 04 & chứng từ CO-CQ / GTCNXX)
    expect(screen.getByText(/NM-YB04-01/i)).toBeInTheDocument();
    expect(screen.getByText(/NM-YB04-02/i)).toBeInTheDocument();
    expect(screen.getByText(/Trễ hạn NCC hứa giao/i)).toBeInTheDocument();

    // Bước 2: Giao nhận (hiển thị phát sinh gửi kho tạm 50% & tổng chi phí giao nhận)
    fireEvent.click(screen.getByRole('button', { name: /B2\. Giao nhận/i }));
    expect(screen.getByText(/GN-YB04-01/i)).toBeInTheDocument();
    expect(screen.getByText(/Gửi kho tạm: 112 SP/i)).toBeInTheDocument();

    // Bước 3: Phân loại LĐ (Nhánh Không LĐ & Có LĐ)
    fireEvent.click(screen.getByRole('button', { name: /B3\. Phân loại LĐ/i }));
    expect(screen.getByText(/Nhánh 1: Không lắp đặt/i)).toBeInTheDocument();
    expect(screen.getByText(/Nhánh 2: Có lắp đặt/i)).toBeInTheDocument();

    // Bước 4: Thi công (NCTM, 3 trạng thái, chi phí thi công)
    fireEvent.click(screen.getByRole('button', { name: /B4\. Thi công/i }));
    expect(screen.getByText(/TC-YB04-01/i)).toBeInTheDocument();
    expect(screen.getByText(/Có NCTM \(2 thợ\)/i)).toBeInTheDocument();

    // Bước 5: Bàn giao nghiệm thu (kế thừa Hợp đồng dự án & 3 trạng thái duyệt)
    fireEvent.click(screen.getByRole('button', { name: /B5\. Bàn giao Nghiệm thu/i }));
    expect(screen.getByText(/Hop-dong-04-Yen-Bai\.pdf/i)).toBeInTheDocument();
    expect(screen.getByText(/Chốt Hoàn tất Nghiệm thu/i)).toBeInTheDocument();
  });
});
