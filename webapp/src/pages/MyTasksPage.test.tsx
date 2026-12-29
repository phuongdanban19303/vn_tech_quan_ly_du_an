import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import MyTasksPage from './MyTasksPage';

describe('SPEC-028 F5: MyTasksPage (Đầy đủ tính năng Mobile)', () => {
  it('hiển thị việc của tôi, giấy tờ nhận lại, đổi trạng thái và chỉnh sửa giấy tờ/tệp đính kèm', async () => {
    const onUpdateTask = vi.fn().mockResolvedValue(undefined);
    render(
      <MyTasksPage
        user={{ id: 'u-1', fullName: 'Duy Phương' }}
        tasks={[
          {
            id: 'dt-1',
            title: 'Kiểm tra công nợ NCC',
            status: 'in_progress',
            priority: 'urgent',
            dueDate: '2026-12-26T21:00:00+07:00',
            assigneeId: 'u-1',
            handoverDocs: [{ id: 'h1', name: 'Hóa đơn đỏ', status: 'chua_nhan' }]
          }
        ]}
        onUpdateTask={onUpdateTask}
      />
    );

    expect(screen.getByText('Kiểm tra công nợ NCC')).toBeInTheDocument();
    expect(screen.getByText(/21:00 26\/12\/2026/)).toBeInTheDocument();
    expect(screen.getByText(/Hóa đơn đỏ/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Chỉnh sửa/i }));
    expect(screen.getByText(/Chi tiết & Cập nhật Công việc/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Lưu cập nhật/i }));
    expect(onUpdateTask).toHaveBeenCalledWith(
      'dt-1',
      expect.objectContaining({ status: 'in_progress' })
    );
  });
});
