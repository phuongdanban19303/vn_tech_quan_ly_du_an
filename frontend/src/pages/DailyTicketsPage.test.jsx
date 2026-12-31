import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../contexts/AuthContext.jsx';
import { FileViewerProvider } from '../contexts/FileViewerContext.jsx';
import { ConfirmProvider } from '../contexts/ConfirmContext.jsx';
import DailyTicketsPage from './DailyTicketsPage.jsx';

describe('SPEC-031 F3: DailyTicketsPage square grid, center + watermark, drop-to-modal & edit button', () => {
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
      createdBy: 'u2',
      createdByName: 'Ngọc Điệp',
      createdAt: '2026-12-31T08:20:00+07:00'
    },
    {
      id: 'tk-2',
      code: 'TK-202612-002',
      content: 'Kiểm tra công nợ đợt 2 Inox Tiến Thọ.',
      attachments: [],
      linkedTasks: [
        { taskId: 'dt-1', taskTitle: 'Đối chiếu công nợ đợt 2', createdBy: 'u2', createdByName: 'Ngọc Điệp', createdAt: '2026-12-31T08:25:00+07:00' },
        { taskId: 'dt-2', taskTitle: 'Xuất hóa đơn VAT', createdBy: 'u1', createdByName: 'Nguyễn Văn Minh', createdAt: '2026-12-31T08:30:00+07:00' }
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
              dailyTasks={[
                {
                  id: 'dt-1',
                  title: 'Đối chiếu công nợ đợt 2',
                  description: 'Kiểm tra bảng kê đối chiếu với Inox Tiến Thọ',
                  status: 'in_progress',
                  priority: 'urgent',
                  assigneeIds: ['u2'],
                  createdDate: '2026-12-31T08:25:00+07:00',
                  dueDate: '2026-12-31T17:00:00+07:00'
                }
              ]}
              users={users}
              onCreateTicket={vi.fn().mockResolvedValue({})}
              onUpdateTicket={vi.fn().mockResolvedValue({})}
              onDeleteTicket={vi.fn().mockResolvedValue({})}
              onCreateTaskFromTicket={vi.fn().mockResolvedValue({})}
              {...extraProps}
            />
          </ConfirmProvider>
        </FileViewerProvider>
      </AuthProvider>
    );
  }

  it('renders header Tạo Ticket button, center + watermark, square ticket cards with edit pencil & empty-title task modal', async () => {
    const onCreateTaskFromTicket = vi.fn().mockResolvedValue({});
    const onUpdateTicket = vi.fn().mockResolvedValue({});
    renderPage({ onCreateTaskFromTicket, onUpdateTicket });

    // Top-right "Tạo Ticket" button, no center "+" watermark, and floating zoom controls
    expect(screen.getByRole('button', { name: /Tạo Ticket/i })).toBeInTheDocument();
    expect(screen.queryByTestId('ticket-drop-watermark')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Đặt lại mức thu phóng 100%/i })).toHaveTextContent('100%');

    // Zoom out updates percentage and Masonry columns
    fireEvent.click(screen.getByRole('button', { name: /Thu nhỏ lưới Ticket/i }));
    expect(screen.getByRole('button', { name: /Đặt lại mức thu phóng 100%/i })).toHaveTextContent('75%');
    expect(screen.getByTestId('ticket-masonry-board').className).toContain('lg:columns-5');
    fireEvent.click(screen.getByRole('button', { name: /Đặt lại mức thu phóng 100%/i }));
    expect(screen.getByTestId('ticket-masonry-board').className).toContain('lg:columns-4');

    // Converted ticket card has dimmed styling, shows "Đã tạo bởi:" + avatar + "[Name] và N người khác" + Eye icon & yellow button
    const convertedCard = screen.getByTestId('ticket-card-tk-2');
    expect(convertedCard.className).toContain('opacity-55');
    expect(screen.getByText(/Đã tạo bởi:/i)).toBeInTheDocument();
    expect(screen.getByText(/Ngọc Điệp và 1 người khác/i)).toBeInTheDocument();
    expect(screen.queryByText('Đối chiếu công nợ đợt 2')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tạo tiếp công việc/i }).className).toContain('bg-amber-400');

    // Click Eye icon to inspect FULL task details in popup
    fireEvent.click(screen.getByRole('button', { name: /Xem công việc đã tạo từ TK-202612-002/i }));
    expect(screen.getByText('Đối chiếu công nợ đợt 2')).toBeInTheDocument();
    expect(screen.getByText('Kiểm tra bảng kê đối chiếu với Inox Tiến Thọ')).toBeInTheDocument();
    expect(screen.getByText(/Khẩn cấp/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Đóng$/i }));

    // Edit pencil button on own ticket (tk-1)
    fireEvent.click(screen.getByRole('button', { name: /Chỉnh sửa Ticket TK-202612-001/i }));
    const editArea = screen.getByPlaceholderText(/Dán đoạn chat/i);
    fireEvent.change(editArea, { target: { value: 'Nội dung đã cập nhật cho anh B' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu thay đổi/i }));

    await waitFor(() => {
      expect(onUpdateTicket).toHaveBeenCalledWith(
        'tk-1',
        expect.objectContaining({
          content: 'Nội dung đã cập nhật cho anh B'
        })
      );
    });

    // Click "+ Tạo công việc" on first ticket -> modal with empty title
    const createTaskButtons = screen.getAllByRole('button', { name: /Tạo công việc/i });
    fireEvent.click(createTaskButtons[0]);

    const titleInput = screen.getByLabelText(/Tên công việc/i);
    expect(titleInput.value).toBe('');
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

  it('opens create ticket popup from header button, supports @mention autocomplete, and submits mentionedUserIds', async () => {
    const onCreateTicket = vi.fn().mockResolvedValue({});
    renderPage({ onCreateTicket });

    fireEvent.click(screen.getByRole('button', { name: /Tạo Ticket/i }));
    const textarea = screen.getByPlaceholderText(/Dán đoạn chat/i);
    fireEvent.change(textarea, { target: { value: 'Nhờ @diep', selectionStart: 9 } });

    const option = await screen.findByRole('option', { name: /Ngọc Điệp/i });
    fireEvent.mouseDown(option);
    expect(textarea.value).toBe('Nhờ @Ngọc Điệp ');

    const submitBtns = screen.getAllByRole('button', { name: /^Tạo Ticket$/i });
    fireEvent.click(submitBtns[submitBtns.length - 1]);

    await waitFor(() => {
      expect(onCreateTicket).toHaveBeenCalledWith(
        expect.objectContaining({
          content: 'Nhờ @Ngọc Điệp',
          mentionedUserIds: ['u2']
        })
      );
    });
  });
});
