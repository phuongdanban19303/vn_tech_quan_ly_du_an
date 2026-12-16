import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import App from '../App.jsx';

describe('T10: DashboardPage — Tổng quan Dự án với 4 biểu đồ tương tác + Drill-down + Phễu & Cảnh báo', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('hiển thị đủ 4 biểu đồ (Tròn, Cột + Click Drill-down, 2 Giai đoạn tách biệt, Chi phí ngoài), Phễu hàng hóa và Cảnh báo', () => {
    render(<App />);

    // 4 biểu đồ bắt buộc
    expect(screen.getByText(/Biểu đồ 1: % Khối lượng công việc theo Nhân sự/i)).toBeInTheDocument();
    expect(screen.getByText(/Biểu đồ 2: Tiến độ hoàn thành theo Nhân sự/i)).toBeInTheDocument();
    expect(screen.getByText(/Biểu đồ 3: Tiến độ Hoàn thành \/ Chưa hoàn thành — Tách biệt 2 Giai đoạn/i)).toBeInTheDocument();
    expect(screen.getByText(/Biểu đồ 4: Chi phí Ngoài Hàng hóa/i)).toBeInTheDocument();

    // Tách biệt 2 giai đoạn
    expect(screen.getByText(/Giai đoạn 1: Tiền dự án & Đấu thầu/i)).toBeInTheDocument();
    expect(screen.getByText(/Giai đoạn 2: Mua hàng, Giao nhận, Thi công & Bàn giao/i)).toBeInTheDocument();

    // Phễu Lô hàng, Cảnh báo điểm nghẽn & Mặt hàng cần theo dõi tiến độ
    expect(screen.getByText(/Phễu Vòng đời Lô hàng/i)).toBeInTheDocument();
    expect(screen.getByText(/Cảnh báo Điểm nghẽn/i)).toBeInTheDocument();
    expect(screen.getByText(/Mặt hàng cần theo dõi tiến độ/i)).toBeInTheDocument();

    // Click Drill-down vào 1 nhân sự trong Biểu đồ Cột
    const personButtons = screen.getAllByRole('button', { name: /Nguyễn Văn Minh/i });
    fireEvent.click(personButtons[personButtons.length - 1]);
    expect(screen.getByText(/Chi tiết công việc đang đảm nhiệm: Nguyễn Văn Minh/i)).toBeInTheDocument();
  });

  it('khi chuyển sang dự án không gắn gói thầu (BV26), Giai đoạn 1 hiển thị tách riêng không trộn sang Giai đoạn 2', () => {
    render(<App />);
    const projectSelect = screen.getByLabelText(/Chọn dự án/i);
    fireEvent.change(projectSelect, { target: { value: 'proj-bv26' } });

    expect(screen.getByText(/chưa liên kết gói thầu Tiền dự án/i)).toBeInTheDocument();
    expect(screen.getAllByText(/TC-BV26-01/i).length).toBeGreaterThanOrEqual(3);
  });
});
