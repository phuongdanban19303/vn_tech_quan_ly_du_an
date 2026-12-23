import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { AuthProvider } from '../contexts/AuthContext.jsx';
import MyDailyTasksPage from './MyDailyTasksPage.jsx';

const STAFF = { id: 'u2', fullName: 'Hương NV', systemRole: 'STAFF', active: true };

const TASKS = [
  {
    id: 'm1',
    title: 'Việc của Hương tháng 12',
    assigneeId: 'u2',
    priority: 'urgent',
    status: 'in_progress',
    createdDate: '2026-12-20',
    dueDate: '2026-12-21'
  },
  {
    id: 'm2',
    title: 'Việc của người khác',
    assigneeId: 'u3',
    priority: 'medium',
    status: 'in_progress',
    createdDate: '2026-12-20',
    dueDate: '2026-12-21'
  }
];

describe('SPEC-018 F3: MyDailyTasksPage — Việc hàng ngày của tôi (Danh sách & Lịch)', () => {
  it('chỉ hiển thị việc của tôi, hỗ trợ tab Danh sách và tab Lịch tháng T2-CN', () => {
    const onUpdateTask = vi.fn().mockResolvedValue({});
    render(
      <AuthProvider currentUser={STAFF}>
        <MyDailyTasksPage tasks={TASKS} onUpdateTask={onUpdateTask} initialDateIso="2026-12-20" />
      </AuthProvider>
    );

    expect(screen.getByText('Việc của Hương tháng 12')).toBeInTheDocument();
    expect(screen.queryByText('Việc của người khác')).not.toBeInTheDocument();

    // Chuyển sang tab Bảng công việc (Kanban)
    fireEvent.click(screen.getByRole('tab', { name: /Bảng công việc/i }));
    expect(screen.getByTestId('daily-kanban-col-in_progress')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Việc của Hương tháng 12' })).toBeInTheDocument();

    // Chuyển sang tab Lịch
    fireEvent.click(screen.getByRole('tab', { name: /Lịch/i }));
    expect(screen.getByTestId('my-daily-calendar')).toBeInTheDocument();
    expect(screen.getByText('Tháng 12 2026')).toBeInTheDocument();
    expect(screen.getByText('T2')).toBeInTheDocument();
    expect(screen.getByText('CN')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Việc của Hương tháng 12' })).toBeInTheDocument();
  });
});
