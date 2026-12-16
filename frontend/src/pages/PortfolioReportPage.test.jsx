import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import App from '../App.jsx';

describe('T10: PortfolioReportPage — Báo cáo Tổng quan Tất cả Dự án (Toàn Công ty)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem('yb04_auth_session_v1', 'user-1');
  });

  it('hiển thị Phễu Chuyển đổi (Win Rate %), Bảng Sức khỏe Dự án, 4 biểu đồ Toàn công ty, Click Drill-down đa dự án và bấm mở dự án', () => {
    render(<App />);

    fireEvent.click(screen.getAllByRole('button', { name: /Báo cáo tổng Các dự án/i })[0]);

    expect(screen.getAllByText(/Báo cáo tổng Các dự án \(Toàn Công ty\)/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/Tỷ lệ thắng thầu \(Win Rate\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Tổng quan Tiến độ/i)).toBeInTheDocument();
    expect(screen.getByText(/Biểu đồ 4: Chi phí Ngoài Hàng hóa Toàn Công ty/i)).toBeInTheDocument();
    expect(screen.getByText(/So sánh Chi phí Ngoài theo từng Dự án/i)).toBeInTheDocument();

    // Click Drill-down nhân sự trên Báo cáo Toàn công ty -> xổ ngay bên dưới tên nhân sự đó
    const personButtons = screen.getAllByRole('button', { name: /Phạm Quốc Tuấn/i });
    const barButton = personButtons[personButtons.length - 1];
    fireEvent.click(barButton);
    const drilldownHeading = screen.getByText(/Chi tiết công việc đang đảm nhiệm: Phạm Quốc Tuấn/i);
    expect(barButton.parentElement.contains(drilldownHeading)).toBe(true);
    expect(screen.getByText(/Dự án \/ Gói thầu/i)).toBeInTheDocument();

    // Bấm vào dòng dự án BV26 trong Bảng Sức khỏe -> chuyển thẳng vào Dashboard của BV26
    fireEvent.click(screen.getByText('BV26'));
    expect(screen.getAllByText(/Dự án Thiết bị Trường học Ba Vì 2026/i).length).toBeGreaterThanOrEqual(1);
  });
});
