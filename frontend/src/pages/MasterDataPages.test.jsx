import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import App from '../App.jsx';

describe('T14: App Shell & Danh mục Nền', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('hiển thị Dashboard Yên Bài 04 và điều hướng sang Sản phẩm, Đối tác, Nhân sự vai trò động', () => {
    render(<App />);
    expect(screen.getAllByText(/Gói thầu 04 Yên Bài/i).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /Sản phẩm \/ Thiết bị/i }));
    expect(screen.getByText(/Hiển thị 86 mặt hàng/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Nhà thầu \/ NCC \/ Thợ/i }));
    expect(screen.getByText(/Công ty TNHH Phát triển VN Tech/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Nhân sự \(Vai trò động\)/i }));
    expect(screen.getAllByText(/Ma trận vai trò động đang đảm nhiệm/i).length).toBe(6);
  });
});
