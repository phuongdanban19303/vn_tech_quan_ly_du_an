import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import App from '../App.jsx';

describe('T9: FulfillmentPage — Quy trình 5 Bước Cấp hàng & Thi công', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem('yb04_auth_session_v1', 'user-1');
  });

  it('điều hướng đầy đủ 5 bước theo SPEC-013 (Bỏ Bảng kê Hàng hóa Dự án, Đơn nhập mua đa mặt hàng + 2 góc nhìn)', () => {
    render(<App />);

    // Sidebar đã gỡ Bảng kê Hàng hóa Dự án và bật Danh mục Sản phẩm (SP gốc)
    expect(screen.queryByRole('button', { name: /Đối tiền & Công nợ/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Bảng kê Hàng hóa Dự án/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Danh mục Sản phẩm/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Quy trình Cấp hàng \(5 Bước\)/i }));

    // Bước 1: Đơn nhập mua (hiển thị bảng chi tiết mặt hàng + Đơn giá/Thành tiền + 2 góc nhìn)
    expect(screen.getByText(/NM-YB04-01/i)).toBeInTheDocument();
    expect(screen.getByText(/Lô Smart TV Samsung 65 inch/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Import Excel/i })).toBeInTheDocument();
    expect(screen.getAllByText(/Tivi 65 inch/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/NM-YB04-02/i)).toBeInTheDocument();
    expect(screen.getByText(/Trễ hẹn NCC/i)).toBeInTheDocument();

    // Bấm vào file chứng từ đã tải lên -> mở FileViewerModal xem tài liệu
    fireEvent.click(screen.getByRole('button', { name: /HD-VAT-Samsung-YB04\.pdf/i }));
    expect(screen.getByText(/Phiếu thông tin Tài liệu Đính kèm/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Đóng trình xem file/i }));

    // Bước 2: Giao nhận theo Lô hàng (chia kho tạm theo 50% / 50% + xem chi tiết SP)
    fireEvent.click(screen.getByRole('button', { name: /B2\. Giao nhận/i }));
    expect(screen.getByText(/GN-YB04-01/i)).toBeInTheDocument();
    expect(screen.getByText(/Gửi kho tạm: 50%/i)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Xem chi tiết SP/i }).length).toBeGreaterThan(0);

    // Bước 3: Phân loại LĐ theo Đơn hàng (Không LĐ & Có LĐ)
    fireEvent.click(screen.getByRole('button', { name: /B3\. Phân loại LĐ/i }));
    expect(screen.getByText(/Bước 3: Danh sách sản phẩm Cần lắp đặt \/ Không cần lắp đặt theo Đơn hàng/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Lọc & Phân loại nâng cao/i }));
    expect(screen.getByText(/Đơn hàng Không lắp đặt \(Không LĐ\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Đơn hàng Có lắp đặt \(Có LĐ\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Lô Chăn màn & Thảm nỉ bán trú/i)).toBeInTheDocument();

    // Bước 4: Thi công theo Sản phẩm & Nhiều đội thợ (workTitle, NCTM, 3 trạng thái, chi phí thi công)
    fireEvent.click(screen.getByRole('button', { name: /B4\. Thi công/i }));
    fireEvent.click(screen.getByRole('button', { name: /Theo Phiếu \/ Đội thợ/i }));
    expect(screen.getByText(/TC-YB04-01/i)).toBeInTheDocument();
    expect(screen.getByText(/Lắp đặt Smart TV 65 inch tại MN Yên Bài/i)).toBeInTheDocument();
    expect(screen.getByText(/Có NCTM \(2 thợ\)/i)).toBeInTheDocument();

    // Bước 5: Bàn giao nghiệm thu (kế thừa Hợp đồng dự án & 3 trạng thái duyệt)
    fireEvent.click(screen.getByRole('button', { name: /B5\. Bàn giao Nghiệm thu/i }));
    expect(screen.getByText(/Hop-dong-04-Yen-Bai\.pdf/i)).toBeInTheDocument();
    expect(screen.getByText(/Chốt Hoàn tất Nghiệm thu/i)).toBeInTheDocument();
  });
});
