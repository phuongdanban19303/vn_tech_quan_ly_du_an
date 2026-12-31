import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../contexts/AuthContext.jsx';
import { FileViewerProvider } from '../contexts/FileViewerContext.jsx';
import { ConfirmProvider } from '../contexts/ConfirmContext.jsx';
import DailyTicketsPage from './DailyTicketsPage.jsx';

describe('SPEC-031 F3: DailyTicketsPage rectangular grid, instant drop & create task with empty title', () => {
  const users = [
    { id: 'u1', fullName: 'Nguyễn Văn Minh', systemRole: 'LEADER', active: true },
    { id: 'u2', fullName: 'Ngọc Điệp', systemRole: 'STAFF', active: true }
  ];

  const tickets = [
    {
      id: 'tk-1',
      code: 'TK-202612-001',
      content: 'Anh B bên đối tác Hải Sơn yêu cầu gửi hợp đồng trước 14h.',
      attachments: [
        { fileName: 'Hop_dong_anh_B.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', storageRef: '/uploads/hd.docx' }
      ],
      linkedTasks: [],
      createdBy: 'u1',
      createdByName: 'Nguyễn Văn Minh',
      createdAt: '2026-12-31T08:20:00+07:00'
    },
    {
      id: 'tk-2',
      code: 'TK-202612-002',
      content: 'Kiểm tra công nợ đợt 2 Inox Tiến Thọ.',
      attachments: [],
      linkedTasks: [
        { taskId: 'dt-1', taskTitle: 'Đối chiếu công nợ đợt 2', createdBy: 'u2', createdByName: 'Ngọc Điệp', createdAt: '2026-12-31T08:25:00+07:00' }
      ],
      createdBy: 'u1',
      createdByName: 'Nguyễn Văn Minh',
      createdAt: '2026-12-31T08:10:00+07:00'
    }
  ];

  function renderPage(extraProps = {}) {
    return render(
      <AuthProvider currentUser={users[1]} isLeader={false}>
        <FileViewerProvider>
          <ConfirmProvider>
            <DailyTicketsPage
              tickets={tickets}
              users={users}
              onCreateTicket={vi.fn().mockResolvedValue({})}
              onDeleteTicket={vi.fn().mockResolvedValue({})}
              onCreateTaskFromTicket={vi.fn().mockResolvedValue({})}
              {...extraProps}
            />
          </ConfirmProvider>
        </FileViewerProvider>
      </AuthProvider>
    );
  }

  it('renders rectangular + tile, dims converted tickets while keeping Tạo công việc button, and opens modal with empty title + ticket evidence', async () => {
    const onCreateTaskFromTicket = vi.fn().mockResolvedValue({});
    renderPage({ onCreateTaskFromTicket });

    // Big '+' tile present
    expect(screen.getByRole('button', { name: /Tạo Ticket mới/i })).toBeInTheDocument();

    // Converted ticket card has dimmed styling and displays creator name, yet still allows creating another task
    const convertedCard = screen.getByTestId('ticket-card-tk-2');
    expect(convertedCard.className).toContain('opacity-55');
    expect(screen.getByText(/Ngọc Điệp/i)).toBeInTheDocument();

    // Click "+ Tạo công việc" on first ticket
    const createTaskButtons = screen.getAllByRole('button', { name: /Tạo công việc/i });
    expect(createTaskButtons.length).toBeGreaterThanOrEqual(2);
    fireEvent.click(createTaskButtons[0]);

    // Modal opens with EMPTY title input and visible ticket evidence
    const titleInput = screen.getByLabelText(/Tên công việc/i);
    expect(titleInput.value).toBe('');
    expect(screen.getAllByText(/TK-202612-001/i).length).toBeGreaterThan(0);

    fireEvent.change(titleInput, { target: { value: 'Soạn và gửi hợp đồng cho anh B' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu công việc/i }));

    await waitFor(() => {
      expect(onCreateTaskFromTicket).toHaveBeenCalledWith(
        'tk-1',
        expect.objectContaining({
          title: 'Soạn và gửi hợp đồng cho anh B'
        })
      );
    });
  });

  it('opens quick composer modal when clicking + tile and creates a text ticket', async () => {
    const onCreateTicket = vi.fn().mockResolvedValue({});
    renderPage({ onCreateTicket });

    fireEvent.click(screen.getByRole('button', { name: /Tạo Ticket mới/i }));
    const textarea = screen.getByPlaceholderText(/Dán đoạn chat/i);
    fireEvent.change(textarea, { target: { value: 'Gửi báo giá bổ sung cho đối tác X' } });
    fireEvent.click(screen.getByRole('button', { name: /^Tạo Ticket$/i }));

    await waitFor(() => {
      expect(onCreateTicket).toHaveBeenCalledWith(
        expect.objectContaining({
          content: 'Gửi báo giá bổ sung cho đối tác X'
        })
      );
    });
  });
});
