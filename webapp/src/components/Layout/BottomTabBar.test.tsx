import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import BottomTabBar from './BottomTabBar';

describe('SPEC-028 F3/F4: BottomTabBar (Daily Task App)', () => {
  it('hiển thị đủ 5 tab quản lý công việc hàng ngày gồm Ticket và không có tab Triển khai dự án', () => {
    const onChange = vi.fn();
    render(<BottomTabBar activeTab="home" onChange={onChange} unreadCount={3} pendingTicketCount={2} />);

    expect(screen.getByRole('button', { name: /Tổng quan/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ticket/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Việc của tôi/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Giao việc/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Thêm/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Triển khai/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Ticket/i }));
    expect(onChange).toHaveBeenCalledWith('tickets');
  });
});
