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

  it('hỗ trợ bộ lọc Hôm qua / Hôm nay / khoảng ngày và hiển thị việc ISO trên tab Lịch', () => {
    const isoTasks = [
      {
        id: 'iso-yday',
        title: 'Việc ISO hôm qua',
        assigneeId: 'u2',
        priority: 'medium',
        status: 'backlog',
        createdDate: '2026-12-19T08:00:00+07:00',
        dueDate: '2026-12-19T18:00:00+07:00'
      },
      {
        id: 'iso-today',
        title: 'Việc ISO hôm nay',
        assigneeId: 'u2',
        priority: 'urgent',
        status: 'in_progress',
        createdDate: '2026-12-20T09:00:00+07:00',
        dueDate: '2026-12-20T21:00:00+07:00'
      },
      {
        id: 'iso-later',
        title: 'Việc ISO ngày 25',
        assigneeId: 'u2',
        priority: 'medium',
        status: 'backlog',
        createdDate: '2026-12-20T10:00:00+07:00',
        dueDate: '2026-12-25T17:00:00+07:00'
      }
    ];

    render(
      <AuthProvider currentUser={STAFF}>
        <MyDailyTasksPage tasks={isoTasks} onUpdateTask={vi.fn()} initialDateIso="2026-12-20" />
      </AuthProvider>
    );

    // Đếm đúng 1 việc trễ hạn (iso-yday)
    expect(screen.getByText(/1 trễ hạn/i)).toBeInTheDocument();

    // Lọc Hôm qua qua popover
    fireEvent.click(screen.getByRole('button', { name: 'Lọc theo ngày' }));
    fireEvent.click(screen.getByRole('button', { name: /^Hôm qua$/i }));
    expect(screen.getByText('Việc ISO hôm qua')).toBeInTheDocument();
    expect(screen.queryByText('Việc ISO hôm nay')).not.toBeInTheDocument();

    // Lọc Hôm nay qua popover
    fireEvent.click(screen.getByRole('button', { name: 'Lọc theo ngày' }));
    fireEvent.click(screen.getByRole('button', { name: /^Hôm nay$/i }));
    expect(screen.getByText('Việc ISO hôm nay')).toBeInTheDocument();
    expect(screen.queryByText('Việc ISO hôm qua')).not.toBeInTheDocument();

    // Tab Lịch vẫn hiện việc ISO hôm nay
    fireEvent.click(screen.getByRole('tab', { name: /Lịch/i }));
    expect(screen.getByRole('button', { name: 'Việc ISO hôm nay' })).toBeInTheDocument();

    // Lọc khoảng ngày 24 -> 26 trên 1 lịch popover
    fireEvent.click(screen.getByRole('tab', { name: /Danh sách/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Lọc theo ngày' }));
    fireEvent.click(screen.getByRole('button', { name: '24/12/2026' }));
    fireEvent.click(screen.getByRole('button', { name: '26/12/2026' }));
    fireEvent.click(screen.getByRole('button', { name: /^Áp dụng$/i }));
    expect(screen.getByText('Việc ISO ngày 25')).toBeInTheDocument();
    expect(screen.queryByText('Việc ISO hôm nay')).not.toBeInTheDocument();
  });
});
