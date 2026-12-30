import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import App from '../App.jsx';

describe('T9: FulfillmentPage — Quy trình 4 Bước Cấp hàng & Thi công', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem('yb04_auth_session_v1', 'user-1');
  });

  it('điều hướng đầy đủ 4 bước (Đơn nhập mua, Giao nhận, Thi công, Bàn giao Nghiệm thu)', () => {
    render(<App />);

    // Sidebar đã gỡ Bảng kê Hàng hóa Dự án và bật Danh mục Sản phẩm (SP gốc)
    expect(screen.queryByRole('button', { name: /Đối tiền & Công nợ/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Bảng kê Hàng hóa Dự án/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Danh mục Sản phẩm/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /GĐ2: Triển khai \(4 bước\)/i }));

    // Bước 1: Đơn nhập mua (hiển thị bảng chi tiết mặt hàng + Đơn giá/Thành tiền + 2 góc nhìn)
    expect(screen.getByText(/NM-YB04-01/i)).toBeInTheDocument();
    expect(screen.getByText(/Lô Smart TV Samsung 65 inch/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Import Excel/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Mở chi tiết đơn NM-YB04-01/i }));
    fireEvent.click(screen.getAllByRole('button', { name: /Chi tiết mặt hàng trong đơn/i })[0]);
    expect(screen.getAllByText(/Tivi 65 inch/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/NM-YB04-02/i)).toBeInTheDocument();
    expect(screen.queryByText(/NCC Trễ hẹn/i)).not.toBeInTheDocument();

    // Mở dropdown Chứng từ bắt buộc của Đơn rồi bấm vào file chứng từ đã tải lên -> mở FileViewerModal xem tài liệu
    fireEvent.click(screen.getAllByRole('button', { name: /Chứng từ bắt buộc của Đơn/i })[0]);
    fireEvent.click(screen.getByRole('button', { name: /HD-VAT-Samsung-YB04\.pdf/i }));
    expect(screen.getByText(/Phiếu thông tin Tài liệu Đính kèm/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Đóng trình xem file/i }));

    // Bước 2: Giao nhận theo kiến trúc 2 tầng (mở các Thẻ Đơn cha để xem Phiếu nhận con GN-YB04-01 bên trong)
    fireEvent.click(screen.getByRole('button', { name: /B2\. Giao nhận/i }));
    for (const btn of screen.getAllByRole('button', { name: /Mở các đợt giao của đơn/i })) {
      fireEvent.click(btn);
    }
    expect(screen.getByText(/GN-YB04-01/i)).toBeInTheDocument();
    expect(screen.getByText(/Gửi kho tạm: 112\/379 SP \(30%\)/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Mở chi tiết đợt giao nhận GN-YB04-01/i }));
    expect(screen.getAllByRole('button', { name: /Xem chi tiết SP/i }).length).toBeGreaterThan(0);

    // Bước 3: Thi công theo Sản phẩm & Nhiều đội thợ (workTitle, NCTM, 3 trạng thái, chi phí thi công)
    fireEvent.click(screen.getByRole('button', { name: /B3\. Thi công/i }));
    fireEvent.click(screen.getByRole('button', { name: /Phiếu lắp đặt/i }));
    expect(screen.getByText(/TC-YB04-01/i)).toBeInTheDocument();
    expect(screen.getByText(/Lắp đặt Smart TV 65 inch tại MN Yên Bài/i)).toBeInTheDocument();
    expect(screen.getByText(/Có NCTM \(2 thợ\)/i)).toBeInTheDocument();

    // Bước 4: Bàn giao nghiệm thu (kế thừa Hợp đồng dự án & 3 trạng thái duyệt + Tổng hàng đã bàn giao & DS sản phẩm)
    fireEvent.click(screen.getByRole('button', { name: /B4\. Bàn giao Nghiệm thu/i }));
    expect(screen.getByText(/Tổng số hàng đã bàn giao/i)).toBeInTheDocument();
    expect(screen.getByText(/Danh sách Sản phẩm của Dự án/i)).toBeInTheDocument();
    expect(screen.getByText(/Hop-dong-04-Yen-Bai\.pdf/i)).toBeInTheDocument();
    expect(screen.getByText(/Chốt Hoàn tất Nghiệm thu/i)).toBeInTheDocument();
  });
});
