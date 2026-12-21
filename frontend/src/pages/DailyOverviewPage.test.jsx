import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import DailyOverviewPage from './DailyOverviewPage.jsx';

const USERS = [
  { id: 'u1', fullName: 'Minh Leader', systemRole: 'LEADER', active: true },
  { id: 'u2', fullName: 'Hương NV', systemRole: 'STAFF', active: true }
];

const TASKS = [
  {
    id: 'o1',
    title: 'Việc hoàn thành sớm',
    assigneeId: 'u2',
    priority: 'medium',
    status: 'completed',
    createdDate: '2026-12-20',
    dueDate: '2026-12-20',
    createdAt: '2026-12-20T08:00:00+07:00'
  },
  {
    id: 'o2',
    title: 'Việc hoàn thành muộn hơn',
    assigneeId: 'u2',
    priority: 'urgent',
    status: 'completed',
    createdDate: '2026-12-05',
    dueDate: '2026-12-06',
    createdAt: '2026-12-20T11:00:00+07:00'
  },
  {
    id: 'o3',
    title: 'Việc đang làm của Minh',
    assigneeId: 'u1',
    priority: 'medium',
    status: 'in_progress',
    createdDate: '2026-12-20',
    dueDate: '2026-12-25',
    createdAt: '2026-12-20T09:00:00+07:00'
  }
];

describe('SPEC-018 F4: DailyOverviewPage — Tổng quan Công việc Hàng ngày', () => {
  it('nhấn vào thẻ trạng thái xổ danh sách theo ngày tạo, nhấn nhân sự xổ việc, và lọc khối lượng ngày/tuần/tháng', () => {
    render(<DailyOverviewPage tasks={TASKS} users={USERS} />);

    // 1. Nhấn vào thẻ trạng thái "Hoàn thành" -> hiện drilldown sorted createdAt
    fireEvent.click(screen.getByRole('button', { name: /Hoàn thành/i }));
    const drilldown = screen.getByTestId('daily-status-drilldown');
    expect(drilldown).toBeInTheDocument();
    expect(screen.getByText('Việc hoàn thành muộn hơn')).toBeInTheDocument();
    expect(screen.getByText('Việc hoàn thành sớm')).toBeInTheDocument();

    // 2. Nhấn vào nhân sự Hương NV -> xổ danh sách việc của Hương
    fireEvent.click(screen.getByRole('button', { name: /Hương NV/i }));
    expect(screen.getByTestId('personnel-tasks-u2')).toBeInTheDocument();
    expect(screen.getByText('2/2 xong')).toBeInTheDocument();

    // 3. Lọc biểu đồ khối lượng theo Ngày / Tuần / Tháng
    fireEvent.click(screen.getByRole('button', { name: /^Ngày$/i }));
    fireEvent.change(screen.getByLabelText('Chọn mốc ngày lọc khối lượng'), { target: { value: '2026-12-20' } });
    expect(screen.getByText(/Kỳ thống kê:/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Tháng$/i }));
    expect(screen.getByText('2026-12-01')).toBeInTheDocument();
  });
});
