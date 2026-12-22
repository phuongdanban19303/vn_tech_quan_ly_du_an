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

    fireEvent.change(screen.getByLabelText(/Email hoặc Tên đăng nhập/i), {
      target: { value: 'minh.nv@vntech.vn' }
    });
    fireEvent.change(screen.getByLabelText(/^Mật khẩu$/i), {
      target: { value: '123456' }
    });
    fireEvent.click(screen.getByRole('button', { name: /^Đăng nhập$/i }));

    expect(screen.getAllByText(/Báo cáo tổng Các dự án/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Nhân sự & Phân quyền/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Khôi phục mẫu YB04/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Đăng xuất/i })).toBeInTheDocument();

    // SPEC-016: Chỉ có 1 mục Kế hoạch & Giao việc duy nhất ở Sidebar trên (không nhân đôi ở nhóm Triển khai)
    expect(screen.getAllByRole('button', { name: /Kế hoạch & Giao việc/i })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /Bảng việc chung/i })).not.toBeInTheDocument();

    // SPEC-018: Có nhóm Công việc Hàng ngày với 3 menu Sidebar
    expect(screen.getByRole('button', { name: /Giao và nhận việc hàng ngày/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Việc hàng ngày của tôi/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tổng quan công việc hàng ngày/i })).toBeInTheDocument();
  });

  it('Nhân viên chỉ thấy dự án được phân, ẩn menu quản trị và chỉ thao tác trên task của mình', () => {
    render(<App />);

    // Đăng nhập nhanh với tài khoản Nhân viên Trần Thị Hương (user-2)
    fireEvent.click(screen.getByRole('button', { name: /Trần Thị Hương/i }));

    // Ẩn các mục chỉ dành cho Leader
    expect(screen.queryByText(/Báo cáo tổng Các dự án/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Nhân sự & Phân quyền/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Khôi phục mẫu YB04/i })).not.toBeInTheDocument();

    // SPEC-016: Nhân viên cũng thấy đúng 1 nút Kế hoạch & Giao việc ở nhóm Toàn Công ty & mở được màn hợp nhất
    const taskNavButtons = screen.getAllByRole('button', { name: /Kế hoạch & Giao việc/i });
    expect(taskNavButtons).toHaveLength(1);
    fireEvent.click(taskNavButtons[0]);
    expect(screen.getAllByText(/Kế hoạch & Giao việc Toàn trình/i).length).toBeGreaterThanOrEqual(1);

    // Chỉ thấy dự án được phân công (Yên Bài 04) qua nút mở Modal chọn dự án
    const projectButton = screen.getByRole('button', { name: /Chọn dự án/i });
    expect(projectButton).toBeInTheDocument();
    expect(projectButton).toHaveTextContent(/YB04/i);

    // Chuyển sang Quy trình Cấp hàng (5 Bước)
    fireEvent.click(screen.getByRole('button', { name: /Quy trình Cấp hàng \(5 Bước\)/i }));
    // Nhân viên không thấy nút Tạo đơn nhập mua
    expect(screen.queryByRole('button', { name: /Tạo đơn nhập mua/i })).not.toBeInTheDocument();
    // Có phân biệt việc của mình vs chỉ xem
    expect(screen.getAllByText(/Việc của bạn|Chỉ xem/i).length).toBeGreaterThan(0);

    // Đăng xuất quay lại màn hình Đăng nhập
    fireEvent.click(screen.getByRole('button', { name: /Đăng xuất/i }));
    expect(screen.getByText(/Đăng nhập hệ thống/i)).toBeInTheDocument();
  });
});
