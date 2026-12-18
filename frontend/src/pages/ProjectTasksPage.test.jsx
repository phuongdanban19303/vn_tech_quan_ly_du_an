import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AuthProvider } from '../contexts/AuthContext.jsx';
import { FileViewerProvider } from '../contexts/FileViewerContext.jsx';
import ProjectTasksPage from './ProjectTasksPage.jsx';

const LEADER = { id: 'u1', fullName: 'Minh Leader', systemRole: 'LEADER', department: 'Quản lý dự án', active: true };
const STAFF_KT = { id: 'u2', fullName: 'Hương Kế Toán', systemRole: 'STAFF', department: 'Kế toán', active: true };
const STAFF_KHO = { id: 'u3', fullName: 'Nam Kho Vận', systemRole: 'STAFF', department: 'Kho vận & Giao nhận', active: true };
const USERS = [LEADER, STAFF_KT, STAFF_KHO];
const PROJECT = { id: 'proj-1', code: 'DA01', name: 'Dự án Trường học' };

const TASKS = [
  {
    id: 't1',
    projectId: 'proj-1',
    stepCode: 'B1',
    sortOrder: 1,
    title: 'Lập Đơn nhập mua & đặt hàng NCC',
    description: 'Chọn từ 159 SP',
    assigneeId: null,
    status: 'pending',
    resultNote: '',
    attachments: []
  },
  {
    id: 't2',
    projectId: 'proj-1',
    stepCode: 'B2',
    sortOrder: 2,
    title: 'Điều phối lịch giao nhận',
    description: 'Chốt đầu mối trường',
    assigneeId: 'u2',
    status: 'in_progress',
    resultNote: 'Đang liên hệ cô Nhàn',
    attachments: []
  },
  {
    id: 't3',
    projectId: 'proj-1',
    stepCode: 'B4',
    sortOrder: 3,
    title: 'Lắp đặt Tivi 65 inch',
    description: '',
    assigneeId: 'u3',
    status: 'in_progress',
    resultNote: '',
    attachments: []
  }
];

function wrap(ui, actor) {
  return (
    <AuthProvider currentUser={actor}>
      <FileViewerProvider onOpenFile={() => {}}>
        {ui}
      </FileViewerProvider>
    </AuthProvider>
  );
}

describe('SPEC-014 F4: ProjectTasksPage — Khung mẫu 5 Bước, Giao/Xóa/Sửa & Tự Nhận việc', () => {
  it('cho phép Leader nạp khung mẫu, thêm đầu việc mới và xóa đầu việc', async () => {
    const onCreateTask = vi.fn().mockResolvedValue({});
    const onApplyTemplate = vi.fn().mockResolvedValue([]);
    const onDeleteTask = vi.fn().mockResolvedValue({});

    render(
      wrap(
        <ProjectTasksPage
          project={PROJECT}
          tasks={TASKS}
          users={USERS}
          onCreateTask={onCreateTask}
          onApplyTemplate={onApplyTemplate}
          onUpdateTask={vi.fn()}
          onClaimTask={vi.fn()}
          onDeleteTask={onDeleteTask}
          onJumpToFulfillmentStep={vi.fn()}
        />,
        LEADER
      )
    );

    expect(screen.getByText(/Lập Đơn nhập mua & đặt hàng NCC/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Chờ nhận việc/i).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /Bổ sung từ khung mẫu/i }));
    await waitFor(() => expect(onApplyTemplate).toHaveBeenCalledWith('append'));

    fireEvent.click(screen.getByRole('button', { name: /Thêm đầu việc/i }));
    fireEvent.change(screen.getByPlaceholderText(/Xin xác nhận lịch giao hàng/i), {
      target: { value: 'Kiểm tra nguồn điện phòng học' }
    });
    fireEvent.click(screen.getByRole('button', { name: /^Lưu đầu việc$/i }));
    await waitFor(() => expect(onCreateTask).toHaveBeenCalledTimes(1));
    expect(onCreateTask.mock.calls[0][0].title).toBe('Kiểm tra nguồn điện phòng học');

    fireEvent.click(screen.getByLabelText('Xóa đầu việc Lập Đơn nhập mua & đặt hàng NCC'));
    await waitFor(() => expect(onDeleteTask).toHaveBeenCalledWith('t1'));
  });

  it('cho phép Nhân viên tự bấm Nhận việc, điền thông tin việc mình & nhảy sang Bước 1–5', async () => {
    const onClaimTask = vi.fn().mockResolvedValue({});
    const onUpdateTask = vi.fn().mockResolvedValue({});
    const onJumpToFulfillmentStep = vi.fn();

    render(
      wrap(
        <ProjectTasksPage
          project={PROJECT}
          tasks={TASKS}
          users={USERS}
          onCreateTask={vi.fn()}
          onApplyTemplate={vi.fn()}
          onUpdateTask={onUpdateTask}
          onClaimTask={onClaimTask}
          onDeleteTask={vi.fn()}
          onJumpToFulfillmentStep={onJumpToFulfillmentStep}
        />,
        STAFF_KT
      )
    );

    // Không hiện nút Thêm đầu việc hay Xóa của Leader
    expect(screen.queryByRole('button', { name: /Thêm đầu việc/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Xóa đầu việc/i)).not.toBeInTheDocument();

    // Bấm Nhận việc trên t1 (đang trống)
    fireEvent.click(screen.getByRole('button', { name: /^Nhận việc$/ }));
    await waitFor(() => expect(onClaimTask).toHaveBeenCalledWith('t1'));

    // Chỉ việc của mình (t2) có nút "Điền thông tin"; việc của u3 (t3) là "Chỉ xem"
    expect(screen.getByText(/Chỉ xem/i)).toBeInTheDocument();
    expect(screen.getByText(/Việc của bạn/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Điền thông tin/i }));
    fireEvent.change(screen.getByPlaceholderText(/Điền số liệu/i), {
      target: { value: 'Đã chốt giao ngày 22/12' }
    });
    fireEvent.click(screen.getByRole('button', { name: /Lưu cập nhật/i }));
    await waitFor(() => expect(onUpdateTask).toHaveBeenCalledWith('t2', expect.objectContaining({
      resultNote: 'Đã chốt giao ngày 22/12'
    })));

    // Nhảy sang Bước B1
    fireEvent.click(screen.getByRole('button', { name: /Mở Bước B1/i }));
    expect(onJumpToFulfillmentStep).toHaveBeenCalledWith(1);
  });
});
