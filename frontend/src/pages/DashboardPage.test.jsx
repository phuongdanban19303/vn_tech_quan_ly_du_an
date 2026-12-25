import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import App from '../App.jsx';

describe('T10: DashboardPage — Tổng quan Dự án với 4 biểu đồ tương tác + Drill-down + Phễu & Cảnh báo', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem('yb04_auth_session_v1', 'user-1');
  });

  it('hiển thị đủ 4 biểu đồ (Tròn, Cột + Click Drill-down, 2 Giai đoạn tách biệt, Chi phí ngoài), Phễu hàng hóa và Cảnh báo', () => {
    render(<App />);

    // 4 biểu đồ bắt buộc (Tổng hợp đủ cả GĐ1 Đấu thầu và GĐ2 Triển khai theo SPEC-015)
    expect(screen.getByText(/Biểu đồ 1: % Khối lượng công việc theo Nhân sự/i)).toBeInTheDocument();
    expect(screen.getByText(/Biểu đồ 2: Tiến độ hoàn thành theo Nhân sự/i)).toBeInTheDocument();
    expect(screen.getByText(/Biểu đồ 3: Tiến độ Toàn trình 2 Giai đoạn/i)).toBeInTheDocument();
    expect(screen.getByText(/Biểu đồ 4: Chi phí Ngoài Hàng hóa/i)).toBeInTheDocument();

    // Hiển thị tách biệt cả GĐ1 (Đấu thầu) & GĐ2 (Triển khai) trên Tổng quan Dự án
    expect(screen.getByText(/Giai đoạn 1: Tiền dự án & Đấu thầu/i)).toBeInTheDocument();
    expect(screen.getByText(/Giai đoạn 2: Mua hàng, Giao nhận, Thi công & Bàn giao/i)).toBeInTheDocument();

    // Phễu Lô hàng, Cảnh báo điểm nghẽn & Mặt hàng cần theo dõi tiến độ
    expect(screen.getByText(/Phễu Vòng đời Lô hàng/i)).toBeInTheDocument();
    expect(screen.getByText(/Cảnh báo Điểm nghẽn/i)).toBeInTheDocument();
    expect(screen.getByText(/Mặt hàng cần theo dõi tiến độ/i)).toBeInTheDocument();

    // Click Drill-down vào 1 nhân sự trong Biểu đồ Cột
    const personButtons = screen.getAllByRole('button', { name: /Trần Thị Hương/i });
    fireEvent.click(personButtons[personButtons.length - 1]);
    expect(screen.getByText(/Chi tiết công việc đang đảm nhiệm: Trần Thị Hương/i)).toBeInTheDocument();
  });

  it('khi chuyển sang dự án BV26, Tổng quan Dự án hiển thị đúng dữ liệu Triển khai của BV26', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Đổi nhanh dự án/i }));
    fireEvent.click(screen.getByRole('button', { name: /Dự án Thiết bị Trường học Ba Vì 2026/i }));
    fireEvent.click(screen.getByRole('button', { name: /Tổng quan Dự án/i }));

    expect(screen.getAllByText(/Dự án Thiết bị Trường học Ba Vì 2026/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/TC-BV26-01/i).length).toBeGreaterThanOrEqual(3);
  });
});
