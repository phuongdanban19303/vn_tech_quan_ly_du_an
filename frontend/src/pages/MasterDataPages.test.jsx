import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import App from '../App.jsx';

describe('T14: App Shell & Danh mục Nền', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem('yb04_auth_session_v1', 'user-1');
  });

  it('hiển thị Dashboard Yên Bài 04, hỗ trợ Bảng kê Hàng hóa Dự án (Import Excel không nặng kế toán), Đối tác, Nhân sự và vẫn ẩn tab Sản phẩm chung', () => {
    render(<App />);
    expect(screen.getAllByText(/Gói thầu 04 Yên Bài/i).length).toBeGreaterThan(0);

    expect(screen.queryByRole('button', { name: /Sản phẩm \/ Thiết bị/i })).not.toBeInTheDocument();

    // Mở Bảng kê Hàng hóa Dự án & kiểm tra Modal Import Excel
    fireEvent.click(screen.getAllByRole('button', { name: /Bảng kê Hàng hóa Dự án/i })[0]);
    expect(screen.getByText(/Import từ Excel \/ Dán bảng/i)).toBeInTheDocument();
    expect(screen.queryByText(/Thành tiền/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Import từ Excel \/ Dán bảng/i }));
    const textarea = screen.getByPlaceholderText(/Smart Tivi Samsung 65 inch/i);
    fireEvent.change(textarea, {
      target: {
        value: 'Tên hàng hóa\tĐVT\tSố lượng\nMáy lọc nước Kangaroo\tChiếc\t5'
      }
    });
    expect(screen.getByText(/Hợp lệ: 1 mặt hàng/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận nhập 1 mặt hàng/i }));
    expect(screen.getByText(/Máy lọc nước Kangaroo/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Nhà thầu \/ NCC \/ Thợ/i }));
    expect(screen.getByText(/Công ty TNHH Phát triển VN Tech/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Nhân sự \(Vai trò động\)/i }));
    expect(screen.getAllByText(/Ma trận vai trò động đang đảm nhiệm/i).length).toBe(6);
  });
});
