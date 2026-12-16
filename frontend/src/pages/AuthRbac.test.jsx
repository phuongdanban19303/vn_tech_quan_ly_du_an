import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import App from '../App.jsx';

describe('SPEC-008: Đăng nhập & Phân quyền 2 Vai trò (Leader & Nhân viên)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('hiển thị màn hình Đăng nhập khi chưa có phiên và cho phép Leader đăng nhập toàn quyền', () => {
    render(<App />);
    expect(screen.getByText(/Đăng nhập hệ thống/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Đăng nhập$/i }));

    expect(screen.getAllByText(/Báo cáo tổng Các dự án/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Nhân sự \(Vai trò động\)/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Khôi phục mẫu YB04/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Đăng xuất/i })).toBeInTheDocument();
  });

  it('Nhân viên chỉ thấy dự án được phân, ẩn menu quản trị và chỉ thao tác trên task của mình', () => {
    render(<App />);

    // Đăng nhập nhanh với tài khoản Nhân viên Trần Thị Hương (user-2)
    fireEvent.click(screen.getByRole('button', { name: /Trần Thị Hương/i }));

    // Ẩn các mục chỉ dành cho Leader
    expect(screen.queryByText(/Báo cáo tổng Các dự án/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Nhân sự \(Vai trò động\)/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Khôi phục mẫu YB04/i })).not.toBeInTheDocument();

    // Chỉ thấy dự án được phân công (Yên Bài 04)
    const projectSelect = screen.getByLabelText(/Chọn dự án/i);
    expect(projectSelect.options.length).toBeGreaterThanOrEqual(1);

    // Chuyển sang Quy trình Cấp hàng (5 Bước)
    fireEvent.click(screen.getByRole('button', { name: /Quy trình Cấp hàng \(5 Bước\)/i }));
    // Nhân viên không thấy nút Tạo lô nhập mua
    expect(screen.queryByRole('button', { name: /Tạo lô nhập mua/i })).not.toBeInTheDocument();
    // Có phân biệt việc của mình vs chỉ xem
    expect(screen.getAllByText(/Việc của bạn|Chỉ xem/i).length).toBeGreaterThan(0);

    // Đăng xuất quay lại màn hình Đăng nhập
    fireEvent.click(screen.getByRole('button', { name: /Đăng xuất/i }));
    expect(screen.getByText(/Đăng nhập hệ thống/i)).toBeInTheDocument();
  });
});
