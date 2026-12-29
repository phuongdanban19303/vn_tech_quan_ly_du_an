import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import DailyTasksPage from './DailyTasksPage';

describe('SPEC-028 F5: DailyTasksPage (Đầy đủ tính năng Mobile)', () => {
  const users = [
    { id: 'u-1', fullName: 'Duy Phương', active: true },
    { id: 'u-2', fullName: 'Minh Tâm', active: true }
  ];

  it('hiển thị bộ lọc, thẻ giấy tờ nhận lại và cho phép bấm Nhận việc', () => {
    const onClaimTask = vi.fn().mockResolvedValue(undefined);
    render(
      <DailyTasksPage
        user={{ id: 'u-1', fullName: 'Duy Phương', systemRole: 'LEADER' }}
        users={users}
        tasks={[
          {
            id: 'dt-open',
            title: 'Giao mẫu hợp đồng',
            status: 'backlog',
            priority: 'urgent',
            dueDate: '2026-12-28T17:00:00+07:00',
            handoverDocs: [{ id: 'h1', name: 'Hợp đồng gốc', status: 'chua_nhan' }]
          },
          {
            id: 'dt-mine',
            title: 'Kiểm tra kho',
            status: 'in_progress',
            priority: 'medium',
            assigneeIds: ['u-1']
          }
        ]}
        onClaimTask={onClaimTask}
        onCreateTask={vi.fn()}
        onUpdateTask={vi.fn()}
        onDeleteTask={vi.fn()}
      />
    );

    expect(screen.getByText('Giao mẫu hợp đồng')).toBeInTheDocument();
    expect(screen.getByText(/Hợp đồng gốc/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Việc của tôi \(1\)/i }));
    expect(screen.queryByText('Giao mẫu hợp đồng')).not.toBeInTheDocument();
    expect(screen.getByText('Kiểm tra kho')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Chờ nhận \(1\)/i }));
    fireEvent.click(screen.getByRole('button', { name: /Nhận việc/i }));
    expect(onClaimTask).toHaveBeenCalledWith('dt-open');
  });

  it('tạo việc mới đầy đủ (nhiều người, giấy tờ nhận lại, nút Đã nhận chỉ 1 lần, Lưu và nhân bản)', async () => {
    const onCreateTask = vi.fn().mockResolvedValue({ id: 'dt-new' });
    render(
      <DailyTasksPage
        user={{ id: 'u-1', fullName: 'Duy Phương', systemRole: 'LEADER' }}
        users={users}
        tasks={[]}
        onClaimTask={vi.fn()}
        onCreateTask={onCreateTask}
        onUpdateTask={vi.fn()}
        onDeleteTask={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Thêm việc/i }));
    fireEvent.change(screen.getByPlaceholderText(/Nhập tên đầu việc/i), {
      target: { value: 'Thu hồ sơ NCC' }
    });
    fireEvent.change(screen.getByLabelText(/Mô tả \/ Yêu cầu/i), {
      target: { value: 'Kiểm tra đủ dấu đỏ' }
    });

    // Chọn 2 người thực hiện
    fireEvent.change(screen.getByLabelText(/Thêm người thực hiện/i), {
      target: { value: 'u-1' }
    });
    fireEvent.change(screen.getByLabelText(/Thêm người thực hiện/i), {
      target: { value: 'u-2' }
    });

    // Bấm Đã nhận bản cứng trên tệp đính kèm chỉ bấm được 1 lần
    const hardCopyBtn = screen.getByRole('button', { name: /^Đã nhận$/i });
    fireEvent.click(hardCopyBtn);
    expect(hardCopyBtn).toBeDisabled();

    // Thêm giấy tờ nhận lại
    fireEvent.click(screen.getByRole('button', { name: /\+ Thêm giấy tờ/i }));
    fireEvent.change(screen.getByPlaceholderText(/Tên giấy tờ/i), {
      target: { value: 'Biên bản ký nhận' }
    });

    fireEvent.click(screen.getByRole('button', { name: /Lưu việc và nhân bản/i }));

    await waitFor(() => {
      expect(onCreateTask).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Thu hồ sơ NCC',
          description: 'Kiểm tra đủ dấu đỏ',
          assigneeIds: ['u-1', 'u-2'],
          handoverDocs: [
            expect.objectContaining({ name: 'Biên bản ký nhận', status: 'chua_nhan' })
          ]
        })
      );
    });
    // Modal vẫn mở sau khi nhân bản
    expect(screen.getByText(/Đã lưu và nhân bản/i)).toBeInTheDocument();
  });
});
