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

  it('tính và hiển thị đủ tất cả nhân sự cho công việc giao nhiều người (tiến độ, biểu đồ tròn, danh sách trạng thái)', () => {
    const multiTasks = [
      {
        id: 'm1',
        title: 'Họp đồng bộ liên phòng ban',
        assigneeId: 'u1',
        secondaryAssigneeId: 'u2',
        assigneeIds: ['u1', 'u2'],
        priority: 'urgent',
        status: 'in_progress',
        createdDate: '2026-12-20',
        dueDate: '2026-12-25',
        createdAt: '2026-12-20T08:00:00+07:00',
        assigneeName: 'Minh Leader'
      }
    ];

    render(<DailyOverviewPage tasks={multiTasks} users={USERS} />);

    // 1. Tiến độ theo Nhân sự: cả u1 và u2 đều có 0/1 xong và xổ ra thấy đúng đầu việc
    expect(screen.getAllByText('0/1 xong')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: /Hương NV/i }));
    expect(screen.getByTestId('personnel-tasks-u2')).toHaveTextContent('Họp đồng bộ liên phòng ban');

    // 2. Drilldown trạng thái: hiển thị đủ cả 2 tên người thực hiện
    fireEvent.click(screen.getAllByRole('button', { name: /Đang làm/i })[0]);
    const drilldown = screen.getByTestId('daily-status-drilldown');
    expect(drilldown).toHaveTextContent('Minh Leader, Hương NV');

    // 3. Biểu đồ khối lượng tròn (chọn Tất cả ở bộ lọc kỳ): mỗi người 50%, tổng vẫn là 1 đầu việc
    const allButtons = screen.getAllByRole('button', { name: /^Tất cả$/i });
    fireEvent.click(allButtons[allButtons.length - 1]);
    expect(screen.getAllByText('50%')).toHaveLength(2);
  });
});
