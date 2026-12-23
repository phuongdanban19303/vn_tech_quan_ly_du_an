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

    expect(screen.getAllByText(/Báo cáo tổng quan Các dự án/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Danh sách Dự án & Gói thầu/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Nhân sự & Phân quyền/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Khôi phục mẫu YB04/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Đăng xuất/i })).toBeInTheDocument();

    // SPEC-026: Bấm vào 1 dự án mới sổ Sidebar con (có Kế hoạch & Giao việc)
    fireEvent.click(screen.getByRole('button', { name: /YB04/i }));
    expect(screen.getAllByRole('button', { name: /Kế hoạch & Giao việc/i })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /Bảng việc chung/i })).not.toBeInTheDocument();

    // Quay lại chế độ ngoài cùng để kiểm tra nhóm Công việc Hàng ngày
    fireEvent.click(screen.getByRole('button', { name: /Tất cả dự án/i }));
    expect(screen.getByRole('button', { name: /Giao và nhận việc hàng ngày/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Việc hàng ngày của tôi/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tổng quan công việc hàng ngày/i })).toBeInTheDocument();
  });

  it('Nhân viên chỉ thấy dự án được phân, ẩn menu quản trị và chỉ thao tác trên task của mình', () => {
    render(<App />);

    // Đăng nhập nhanh với tài khoản Nhân viên Trần Thị Hương (user-2)
    fireEvent.click(screen.getByRole('button', { name: /Trần Thị Hương/i }));

    // Ẩn các mục chỉ dành cho Admin
    expect(screen.queryByText(/Báo cáo tổng quan Các dự án/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Nhân sự & Phân quyền/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Khôi phục mẫu YB04/i })).not.toBeInTheDocument();

    // Nhân viên được mở xem & tạo mới Danh mục Sản phẩm & Nhà thầu / NCC / Thợ (chỉ ẩn nút Sửa)
    const productsNav = screen.getByRole('button', { name: /Danh mục Sản phẩm/i });
    const partnersNav = screen.getByRole('button', { name: /Nhà thầu \/ NCC \/ Thợ/i });
    expect(productsNav).toBeInTheDocument();
    expect(partnersNav).toBeInTheDocument();
    fireEvent.click(productsNav);
    expect(screen.getByRole('button', { name: /Thêm sản phẩm/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Sửa$/i })).not.toBeInTheDocument();
    fireEvent.click(partnersNav);
    expect(screen.getByRole('button', { name: /Thêm đối tác mới/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Sửa$/i })).not.toBeInTheDocument();

    // Quay về Danh sách Dự án: Nhân viên thấy nút Tạo Gói thầu mới & Tạo mới Dự án
    fireEvent.click(screen.getByRole('button', { name: /Danh sách Dự án & Gói thầu/i }));
    expect(screen.getByRole('button', { name: /Tạo Gói thầu mới/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tạo mới Dự án/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /YB04/i }));

    // SPEC-026: Trong ngữ cảnh dự án có đúng 1 nút Kế hoạch & Giao việc và nút Đổi nhanh dự án
    const taskNavButtons = screen.getAllByRole('button', { name: /Kế hoạch & Giao việc/i });
    expect(taskNavButtons).toHaveLength(1);
    fireEvent.click(taskNavButtons[0]);
    expect(screen.getByText(/GĐ1: Đấu thầu/i)).toBeInTheDocument();
    expect(screen.getByText(/GĐ2: Triển khai/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Thêm đầu việc/i })).toBeInTheDocument();

    const projectButton = screen.getByRole('button', { name: /Đổi nhanh dự án/i });
    expect(projectButton).toBeInTheDocument();
    expect(projectButton).toHaveTextContent(/YB04/i);

    // Chuyển sang GĐ2: Triển khai (5 bước)
    fireEvent.click(screen.getByRole('button', { name: /GĐ2: Triển khai \(5 bước\)/i }));
    // Nhân viên được thấy nút Tạo đơn nhập mua
    expect(screen.getByRole('button', { name: /Tạo đơn nhập mua/i })).toBeInTheDocument();
    // Vẫn có phân biệt việc của mình vs chỉ xem khi chỉnh sửa
    expect(screen.getAllByText(/Việc của bạn|Chỉ xem/i).length).toBeGreaterThan(0);

    // Đăng xuất quay lại màn hình Đăng nhập
    fireEvent.click(screen.getByRole('button', { name: /Đăng xuất/i }));
    expect(screen.getByText(/Đăng nhập hệ thống/i)).toBeInTheDocument();
  });
});
