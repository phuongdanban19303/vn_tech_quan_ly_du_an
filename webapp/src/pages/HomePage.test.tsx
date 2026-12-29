import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import HomePage from './HomePage';

describe('SPEC-028 F4: HomePage — Tổng quan Công việc Hàng ngày', () => {
  it('hiển thị thống kê 4 trạng thái, bấm vào trạng thái để xem chi tiết danh sách và tiến độ nhân sự', () => {
    render(
      <HomePage
        user={{ id: 'u-1', fullName: 'Duy Phương' }}
        users={[
          { id: 'u-1', fullName: 'Duy Phương', active: true },
          { id: 'u-2', fullName: 'Minh Tâm', active: true }
        ]}
        tasks={[
          { id: 't-1', title: 'Kiểm tra HĐ', status: 'in_progress', priority: 'urgent', assigneeId: 'u-1' },
          { id: 't-2', title: 'Nộp biên bản', status: 'completed', priority: 'medium', assigneeId: 'u-2' },
          { id: 't-3', title: 'Việc tồn đọng', status: 'backlog', priority: 'medium' }
        ]}
        unreadCount={2}
        onNavigate={vi.fn()}
      />
    );

    expect(screen.getByText(/Tổng quan trạng thái/i)).toBeInTheDocument();
    expect(screen.getByText(/Tiến độ theo nhân sự/i)).toBeInTheDocument();
    expect(screen.getByText('Minh Tâm')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Đang làm/i }));
    expect(screen.getByText('Kiểm tra HĐ')).toBeInTheDocument();
  });
});
