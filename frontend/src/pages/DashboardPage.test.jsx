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

    // 4 biểu đồ bắt buộc (chỉ lấy dữ liệu Triển khai, không trộn Đấu thầu)
    expect(screen.getByText(/Biểu đồ 1: % Khối lượng công việc theo Nhân sự/i)).toBeInTheDocument();
    expect(screen.getByText(/Biểu đồ 2: Tiến độ hoàn thành theo Nhân sự/i)).toBeInTheDocument();
    expect(screen.getByText(/Biểu đồ 3: Tiến độ Triển khai theo từng bước/i)).toBeInTheDocument();
    expect(screen.getByText(/Biểu đồ 4: Chi phí Ngoài Hàng hóa/i)).toBeInTheDocument();

    // Không hiển thị khung Tiền dự án & Đấu thầu trên Tổng quan Dự án
    expect(screen.queryByText(/Giai đoạn 1: Tiền dự án & Đấu thầu/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Tiến độ Thực hiện Triển khai Dự án/i)).toBeInTheDocument();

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
    const projectSelect = screen.getByLabelText(/Chọn dự án/i);
    fireEvent.change(projectSelect, { target: { value: 'proj-bv26' } });

    expect(screen.getAllByText(/Dự án Thiết bị Trường học Ba Vì 2026/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/TC-BV26-01/i).length).toBeGreaterThanOrEqual(3);
  });
});
