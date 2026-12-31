import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import TicketsPage from './TicketsPage';
import type { AppUser } from '../contexts/AuthContext';
import type { DailyTaskItem } from '../utils/taskHelpers';
import type { DailyTicketItem } from '../utils/ticketHelpers';

const USERS: Array<AppUser & { active?: boolean }> = [
  { id: 'u1', fullName: 'Nguyễn Duy Phương', systemRole: 'LEADER', active: true },
  { id: 'u2', fullName: 'Trần Thu Vân', systemRole: 'STAFF', active: true },
  { id: 'u3', fullName: 'Lê Minh Tâm', systemRole: 'STAFF', active: true }
];

const TICKETS: DailyTicketItem[] = [
  {
    id: 'tk-1',
    code: 'TK-202612-001',
    content: 'Gửi hợp đồng cho đối tác ngay nhé',
    createdBy: 'u1',
    createdByName: 'Nguyễn Duy Phương',
    createdAt: '2026-12-31T02:00:00Z',
    attachments: []
  },
  {
    id: 'tk-2',
    code: 'TK-202612-002',
    content: 'Kiểm tra báo giá mới',
    createdBy: 'u2',
    createdByName: 'Trần Thu Vân',
    createdAt: '2026-12-31T03:00:00Z',
    convertedTaskId: 'dt-1',
    convertedBy: 'u1',
    convertedByName: 'Nguyễn Duy Phương',
    attachments: []
  }
];

const TASKS: DailyTaskItem[] = [
  {
    id: 'dt-1',
    title: 'Soạn báo giá gửi khách',
    status: 'in_progress',
    createdBy: 'u1',
    sourceTicketId: 'tk-2'
  },
  {
    id: 'dt-2',
    title: 'Rà soát đơn giá thiết bị',
    status: 'backlog',
    createdBy: 'u3',
    sourceTicketId: 'tk-2'
  }
];

describe('Mobile TicketsPage — Tạo & quản lý Ticket trên điện thoại', () => {
  it('hiển thị danh sách Ticket, lọc trạng thái, tổng hợp người tạo việc và phân quyền sửa/xóa', () => {
    render(
      <TicketsPage
        user={USERS[1]} // STAFF (u2)
        users={USERS}
        tickets={TICKETS}
        tasks={TASKS}
        onCreateTicket={vi.fn()}
        onUpdateTicket={vi.fn()}
        onDeleteTicket={vi.fn()}
        onCreateTaskFromTicket={vi.fn()}
      />
    );

    expect(screen.getByText('TK-202612-001')).toBeInTheDocument();
    expect(screen.getByText('TK-202612-002')).toBeInTheDocument();

    // Staff u2 không thấy nút xóa trên ticket của u1, nhưng thấy trên ticket của chính mình (u2)
    expect(screen.queryByRole('button', { name: 'Xóa TK-202612-001' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Xóa TK-202612-002' })).toBeInTheDocument();

    // Ticket đã tạo 2 việc bởi u1 và u3 -> hiển thị "và 1 người khác" + nút "Tạo tiếp công việc"
    expect(screen.getByText(/Nguyễn Duy Phương và 1 người khác/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tạo tiếp công việc/i })).toBeInTheDocument();

    // Lọc "Chưa tạo việc (1)"
    fireEvent.click(screen.getByRole('button', { name: /Chưa tạo việc \(1\)/i }));
    expect(screen.getByText('TK-202612-001')).toBeInTheDocument();
    expect(screen.queryByText('TK-202612-002')).not.toBeInTheDocument();
  });

  it('mở Bottom Sheet từ FAB +, hỗ trợ gõ @mention và gọi onCreateTicket với mentionedUserIds', async () => {
    const onCreateTicket = vi.fn().mockResolvedValue(undefined);
    render(
      <TicketsPage
        user={USERS[0]}
        users={USERS}
        tickets={[]}
        tasks={[]}
        onCreateTicket={onCreateTicket}
        onUpdateTicket={vi.fn()}
        onDeleteTicket={vi.fn()}
        onCreateTaskFromTicket={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Tạo Ticket mới' }));
    const textarea = screen.getByPlaceholderText(/Dán đoạn chat Zalo/i);
    fireEvent.change(textarea, { target: { value: 'Nhờ @Vân', selectionStart: 8 } });

    const mentionBtn = await screen.findByRole('button', { name: /Trần Thu Vân/i });
    fireEvent.click(mentionBtn);

    expect((textarea as HTMLTextAreaElement).value).toContain('@Trần Thu Vân');

    fireEvent.click(screen.getByRole('button', { name: /^Tạo Ticket$/i }));
    await waitFor(() => {
      expect(onCreateTicket).toHaveBeenCalledWith(
        expect.objectContaining({
          mentionedUserIds: ['u2']
        })
      );
    });
  });
});
