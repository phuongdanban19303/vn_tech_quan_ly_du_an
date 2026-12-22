import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AuthProvider } from '../contexts/AuthContext.jsx';
import { FileViewerProvider } from '../contexts/FileViewerContext.jsx';
import DailyTasksPage from './DailyTasksPage.jsx';

const LEADER = { id: 'u1', fullName: 'Minh Leader', systemRole: 'LEADER', active: true };
const STAFF = { id: 'u2', fullName: 'Hương NV', systemRole: 'STAFF', active: true };
const USERS = [LEADER, STAFF];

const TASKS = [
  {
    id: 'dt-1',
    title: 'Kiểm tra công nợ NCC',
    description: 'Gọi xác nhận trước 17h',
    assigneeId: null,
    priority: 'urgent',
    status: 'backlog',
    createdDate: '2026-12-20',
    dueDate: '2026-12-22',
    resultNote: '',
    attachments: []
  },
  {
    id: 'dt-2',
    title: 'Tổng hợp báo cáo tuần',
    description: '',
    assigneeId: 'u2',
    priority: 'medium',
    status: 'completed',
    createdDate: '2026-12-19',
    dueDate: '2026-12-20',
    resultNote: 'Đã gửi xong',
    attachments: []
  }
];

function wrap(ui, actor = LEADER) {
  return (
    <AuthProvider currentUser={actor}>
      <FileViewerProvider onOpenFile={() => {}}>
        {ui}
      </FileViewerProvider>
    </AuthProvider>
  );
}

describe('SPEC-018 F2: DailyTasksPage — Giao & Nhận việc Hàng ngày (4 tab & Kanban kéo thả)', () => {
  it('hiển thị đủ 4 tab (Tất cả, Kanban, Tồn đọng, Hoàn thành), tạo việc với 2 mức độ và kéo thả/chuyển cột Kanban', async () => {
    const onCreateTask = vi.fn().mockResolvedValue({});
    const onUpdateTask = vi.fn().mockResolvedValue({});
    const onClaimTask = vi.fn().mockResolvedValue({});

    render(
      wrap(
        <DailyTasksPage
          tasks={TASKS}
          users={USERS}
          onCreateTask={onCreateTask}
          onUpdateTask={onUpdateTask}
          onClaimTask={onClaimTask}
          onDeleteTask={vi.fn()}
        />,
        LEADER
      )
    );

    // Đủ 4 tab chính
    expect(screen.getByRole('tab', { name: /Tất cả công việc/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Bảng công việc/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Tồn đọng/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Hoàn thành/i })).toBeInTheDocument();

    // Tạo việc mới mức độ Khẩn cấp
    fireEvent.click(screen.getByRole('button', { name: /Thêm việc hàng ngày/i }));
    fireEvent.change(screen.getByPlaceholderText(/Kiểm tra công nợ nhà cung cấp/i), {
      target: { value: 'Lập phiếu chi văn phòng phẩm' }
    });
    fireEvent.change(screen.getByLabelText('Mức độ công việc'), { target: { value: 'urgent' } });
    fireEvent.click(screen.getByRole('button', { name: /^Lưu việc$/i }));
    await waitFor(() => expect(onCreateTask).toHaveBeenCalledTimes(1));
    expect(onCreateTask.mock.calls[0][0].priority).toBe('urgent');

    // Tab Tồn đọng chỉ hiện dt-1
    fireEvent.click(screen.getByRole('tab', { name: /Tồn đọng/i }));
    expect(screen.getByText('Kiểm tra công nợ NCC')).toBeInTheDocument();
    expect(screen.queryByText('Tổng hợp báo cáo tuần')).not.toBeInTheDocument();

    // Tab Hoàn thành chỉ hiện dt-2
    fireEvent.click(screen.getByRole('tab', { name: /Hoàn thành/i }));
    expect(screen.getByText('Tổng hợp báo cáo tuần')).toBeInTheDocument();
    expect(screen.queryByText('Kiểm tra công nợ NCC')).not.toBeInTheDocument();

    // Tab Bảng công việc 4 cột + kéo thả dt-1 sang cột Đang làm
    fireEvent.click(screen.getByRole('tab', { name: /Tất cả công việc/i }));
    fireEvent.click(screen.getByRole('tab', { name: /Bảng công việc/i }));
    expect(screen.getByTestId('daily-kanban-col-backlog')).toBeInTheDocument();
    expect(screen.getByTestId('daily-kanban-col-in_progress')).toBeInTheDocument();
    expect(screen.getByTestId('daily-kanban-col-completed')).toBeInTheDocument();
    expect(screen.getByTestId('daily-kanban-col-cancelled')).toBeInTheDocument();

    const cardBtn = screen.getByRole('button', { name: 'Kiểm tra công nợ NCC' });
    const card = cardBtn.closest('article');
    fireEvent.dragStart(card);
    fireEvent.drop(screen.getByTestId('daily-kanban-col-in_progress'));
    await waitFor(() => expect(onUpdateTask).toHaveBeenCalledWith('dt-1', { status: 'in_progress' }));
  });
});
