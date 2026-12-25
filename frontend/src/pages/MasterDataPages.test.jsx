import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import App from '../App.jsx';

describe('T14: App Shell & Danh mục Nền', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem('yb04_auth_session_v1', 'user-1');
  });

  it('hiển thị Dashboard Yên Bài 04, bỏ tab Bảng kê Hàng hóa Dự án và bật Danh mục Sản phẩm (SP gốc), Đối tác, Nhân sự', () => {
    render(<App />);
    expect(screen.getAllByText(/Gói thầu 04 Yên Bài/i).length).toBeGreaterThan(0);

    // Đã bỏ hẳn tab Bảng kê Hàng hóa Dự án theo SPEC-013
    expect(screen.queryByRole('button', { name: /Bảng kê Hàng hóa Dự án/i })).not.toBeInTheDocument();

    // Mở Danh mục Sản phẩm (SP gốc) & kiểm tra nút Import Excel + danh sách sản phẩm
    fireEvent.click(screen.getByRole('button', { name: /Danh mục Sản phẩm/i }));
    expect(screen.getByText(/Danh mục Sản phẩm theo Dự án/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Import Excel \(Danh mục SP\)/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Nhà thầu \/ NCC \/ Thợ/i }));
    expect(screen.getByText(/Công ty TNHH Phát triển VN Tech/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Nhân sự & Phân quyền/i }));
    expect(screen.getAllByText(/Đầu việc đang đảm nhiệm/i).length).toBe(6);
  });
});
