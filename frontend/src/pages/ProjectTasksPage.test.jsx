import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AuthProvider } from '../contexts/AuthContext.jsx';
import { FileViewerProvider } from '../contexts/FileViewerContext.jsx';
import ProjectTasksPage from './ProjectTasksPage.jsx';

const LEADER = { id: 'u1', fullName: 'Minh Leader', systemRole: 'LEADER', active: true };
const STAFF_KT = { id: 'u2', fullName: 'Hương Kế Toán', systemRole: 'STAFF', active: true };
const STAFF_KHO = { id: 'u3', fullName: 'Nam Kho Vận', systemRole: 'STAFF', active: true };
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
    expect(screen.getByTestId('task-template-modal')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận nạp \d+ đầu việc/i }));
    await waitFor(() => expect(onApplyTemplate).toHaveBeenCalledTimes(1));
    expect(onApplyTemplate.mock.calls[0][0]).toEqual(
      expect.objectContaining({
        mode: expect.any(String),
        items: expect.any(Array)
      })
    );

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

  it('SPEC-015 F3: hỗ trợ hiển thị cả GĐ1 (DT_B1..DT_B4), lọc theo giai đoạn và nhảy về Bước Đấu thầu', () => {
    const onJumpToBiddingStep = vi.fn();
    const lifecycleTasks = [
      {
        id: 't-dt1',
        bidPackageId: 'bid-1',
        projectId: 'proj-1',
        phase: 'PRE_PROJECT',
        stepCode: 'DT_B1',
        sortOrder: 1,
        title: 'Gửi báo giá Chủ đầu tư',
        description: '',
        assigneeId: null,
        status: 'pending',
        resultNote: '',
        attachments: []
      },
      ...TASKS
    ];

    render(
      wrap(
        <ProjectTasksPage
          project={PROJECT}
          tasks={lifecycleTasks}
          users={USERS}
          onCreateTask={vi.fn()}
          onApplyTemplate={vi.fn()}
          onUpdateTask={vi.fn()}
          onClaimTask={vi.fn()}
          onDeleteTask={vi.fn()}
          onJumpToBiddingStep={onJumpToBiddingStep}
          onJumpToFulfillmentStep={vi.fn()}
        />,
        LEADER
      )
    );

    expect(screen.getByText('Gửi báo giá Chủ đầu tư')).toBeInTheDocument();
    expect(screen.getByText('GĐ1 Đấu thầu')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Lọc theo giai đoạn'), {
      target: { value: 'PRE_PROJECT' }
    });
    expect(screen.getByText('Gửi báo giá Chủ đầu tư')).toBeInTheDocument();
    expect(screen.queryByText('Điều phối lịch giao nhận')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Mở Bước ĐT B1/i }));
    expect(onJumpToBiddingStep).toHaveBeenCalledWith(1);
  });

  it('SPEC-016 F4: Workspace hợp nhất lọc theo gói thầu/dự án, chọn đích khi thêm việc và chuyển hướng nguồn', async () => {
    const onCreateTask = vi.fn().mockResolvedValue({});
    const onOpenBidPackage = vi.fn();
    const onOpenProject = vi.fn();
    const bids = [{ id: 'b-st', code: 'BID-ST', displayName: 'Gói Sơn Tây', baseName: 'Gói Sơn Tây' }];
    const projects = [{ id: 'p-yb', code: 'YB04', name: 'Dự án Yên Bài 04' }];
    const unifiedTasks = [
      {
        id: 'ut-1',
        bidPackageId: 'b-st',
        projectId: null,
        phase: 'PRE_PROJECT',
        stepCode: 'DT_B1',
        sortOrder: 1,
        title: 'Lập bảng báo giá Sơn Tây',
        description: '',
        assigneeId: null,
        status: 'pending',
        resultNote: '',
        attachments: []
      },
      {
        id: 'ut-2',
        bidPackageId: null,
        projectId: 'p-yb',
        phase: 'EXECUTION',
        stepCode: 'B1',
        sortOrder: 2,
        title: 'Đặt hàng NCC Yên Bài',
        description: '',
        assigneeId: 'u2',
        status: 'in_progress',
        resultNote: '',
        attachments: []
      }
    ];

    render(
      wrap(
        <ProjectTasksPage
          projects={projects}
          bidPackages={bids}
          tasks={unifiedTasks}
          users={USERS}
          onCreateTask={onCreateTask}
          onApplyTemplate={vi.fn()}
          onUpdateTask={vi.fn()}
          onClaimTask={vi.fn()}
          onDeleteTask={vi.fn()}
          onOpenBidPackage={onOpenBidPackage}
          onOpenProject={onOpenProject}
        />,
        LEADER
      )
    );

    expect(screen.getByText(/Kế hoạch & Giao việc Toàn trình \(Đấu thầu & Triển khai\)/i)).toBeInTheDocument();
    expect(screen.getByText('Lập bảng báo giá Sơn Tây')).toBeInTheDocument();
    expect(screen.getByText('Đặt hàng NCC Yên Bài')).toBeInTheDocument();

    // Lọc theo Gói thầu b-st
    fireEvent.change(screen.getByLabelText('Lọc theo gói thầu hoặc dự án'), {
      target: { value: 'bid:b-st' }
    });
    expect(screen.getByText('Lập bảng báo giá Sơn Tây')).toBeInTheDocument();
    expect(screen.queryByText('Đặt hàng NCC Yên Bài')).not.toBeInTheDocument();

    // Mở modal thêm đầu việc và chọn gắn cho Dự án p-yb
    fireEvent.change(screen.getByLabelText('Lọc theo gói thầu hoặc dự án'), {
      target: { value: 'ALL' }
    });
    fireEvent.click(screen.getByRole('button', { name: /Thêm đầu việc/i }));
    fireEvent.change(screen.getByLabelText('Gắn vào Gói thầu hoặc Dự án'), {
      target: { value: 'proj:p-yb' }
    });
    fireEvent.change(screen.getByPlaceholderText(/Xin xác nhận lịch giao hàng/i), {
      target: { value: 'Kiểm tra nghiệm thu Yên Bài' }
    });
    fireEvent.click(screen.getByRole('button', { name: /^Lưu đầu việc$/i }));

    await waitFor(() => expect(onCreateTask).toHaveBeenCalledTimes(1));
    expect(onCreateTask.mock.calls[0][0].title).toBe('Kiểm tra nghiệm thu Yên Bài');
    expect(onCreateTask.mock.calls[0][1]).toEqual(expect.objectContaining({ key: 'proj:p-yb', projectId: 'p-yb' }));

    fireEvent.click(screen.getByRole('button', { name: /Mở Gói thầu/i }));
    expect(onOpenBidPackage).toHaveBeenCalledWith('b-st');

    fireEvent.click(screen.getByRole('button', { name: /Mở Dự án/i }));
    expect(onOpenProject).toHaveBeenCalledWith('p-yb');
  });

  it('SPEC-017: Modal Khung mẫu 2 GĐ, bấm đầu việc -> Thực hiện công việc này trỏ đúng Bước và chế độ Bảng Kanban', async () => {
    const onApplyTemplate = vi.fn().mockResolvedValue([]);
    const onJumpToBiddingStep = vi.fn();
    const onJumpToFulfillmentStep = vi.fn();
    const onUpdateTask = vi.fn().mockResolvedValue({});
    const bids = [{ id: 'b-st', code: 'BID-ST', displayName: 'Gói Sơn Tây', baseName: 'Gói Sơn Tây', linkedProjectId: 'p-st' }];
    const projects = [{ id: 'p-st', code: 'DA-ST', name: 'Dự án Sơn Tây', sourceBidPackageId: 'b-st' }];
    const tasks = [
      {
        id: 'k-1',
        bidPackageId: 'b-st',
        projectId: null,
        phase: 'PRE_PROJECT',
        stepCode: 'DT_B2',
        sortOrder: 1,
        title: 'Lập bảng dự toán chi tiết',
        description: 'Kiểm tra giá vốn',
        assigneeId: null,
        dueDate: '2020-01-01',
        status: 'pending',
        resultNote: '',
        attachments: []
      },
      {
        id: 'k-2',
        bidPackageId: 'b-st',
        projectId: 'p-st',
        phase: 'EXECUTION',
        stepCode: 'B2',
        sortOrder: 2,
        title: 'Điều phối xe giao nhận',
        description: '',
        assigneeId: 'u2',
        dueDate: '2026-12-30',
        status: 'in_progress',
        resultNote: '',
        attachments: []
      }
    ];

    render(
      wrap(
        <ProjectTasksPage
          projects={projects}
          bidPackages={bids}
          tasks={tasks}
          users={USERS}
          onCreateTask={vi.fn()}
          onApplyTemplate={onApplyTemplate}
          onUpdateTask={onUpdateTask}
          onClaimTask={vi.fn()}
          onDeleteTask={vi.fn()}
          onJumpToBiddingStep={onJumpToBiddingStep}
          onJumpToFulfillmentStep={onJumpToFulfillmentStep}
        />,
        LEADER
      )
    );

    // 1. Bấm Bổ sung từ khung mẫu khi đang ở ALL -> mở Modal hiện 13 việc mẫu & gán nhanh
    fireEvent.click(screen.getByRole('button', { name: /Bổ sung từ khung mẫu/i }));
    const modal = screen.getByTestId('task-template-modal');
    expect(modal).toBeInTheDocument();
    expect(screen.getByText('Thu thập bảng kê hàng hóa & gửi báo giá Chủ đầu tư')).toBeInTheDocument();
    expect(screen.getByText('Hoàn thiện bộ hồ sơ Bàn giao Nghiệm thu tổng')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận nạp 13 đầu việc/i }));
    await waitFor(() => expect(onApplyTemplate).toHaveBeenCalledTimes(1));
    expect(onApplyTemplate.mock.calls[0][0].items).toHaveLength(13);

    // 2. Có đủ 2 tab: "Tất cả công việc" (mặc định) và "Bảng Kanban"
    expect(screen.getByRole('tab', { name: /Tất cả công việc/i })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: /Bảng Kanban/i })).toHaveAttribute('aria-selected', 'false');

    fireEvent.click(screen.getByRole('button', { name: 'Lập bảng dự toán chi tiết' }));
    expect(screen.getByTestId('task-detail-modal')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Thực hiện công việc này \(ĐT · Bước 2\)/i }));
    expect(onJumpToBiddingStep).toHaveBeenCalledWith(2, 'b-st');

    // 3. Chuyển sang tab "Bảng Kanban" 3 cột -> hiện cảnh báo quá hạn & mở chi tiết B2 -> Bước 2 Triển khai
    fireEvent.click(screen.getByRole('tab', { name: /Bảng Kanban/i }));
    expect(screen.getByRole('tab', { name: /Bảng Kanban/i })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('task-kanban-board')).toBeInTheDocument();
    expect(screen.getByTestId('kanban-col-unclaimed')).toBeInTheDocument();
    expect(screen.queryByTestId('kanban-col-todo')).not.toBeInTheDocument();
    expect(screen.getByTestId('kanban-col-in_progress')).toBeInTheDocument();
    expect(screen.getByTestId('kanban-col-completed')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Mở Gói thầu/i })).not.toBeInTheDocument();
    expect(screen.getByText(/Quá hạn \d+ ngày/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Điều phối xe giao nhận' }));
    fireEvent.click(screen.getByRole('button', { name: /Thực hiện công việc này \(Triển khai · Bước 2\)/i }));
    expect(onJumpToFulfillmentStep).toHaveBeenCalledWith(2, 'p-st');
  });

  it('SPEC-017: giữ Modal Khung mẫu mở và hiện lỗi rõ ràng nếu Backend từ chối nạp', async () => {
    const failingApply = vi.fn().mockRejectedValue(new Error('Lỗi SQL hoặc Backend chưa khởi động lại'));

    render(
      wrap(
        <ProjectTasksPage
          projects={[{ id: 'p-1', code: 'P1', name: 'DA 1' }]}
          bidPackages={[]}
          tasks={[]}
          users={USERS}
          onCreateTask={vi.fn()}
          onApplyTemplate={failingApply}
          onUpdateTask={vi.fn()}
          onClaimTask={vi.fn()}
          onDeleteTask={vi.fn()}
        />,
        LEADER
      )
    );

    fireEvent.click(screen.getByRole('button', { name: /Nạp khung mẫu 2 Giai đoạn/i }));
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận nạp \d+ đầu việc/i }));

    await waitFor(() => expect(screen.getByText('Lỗi SQL hoặc Backend chưa khởi động lại')).toBeInTheDocument());
    expect(screen.getByTestId('task-template-modal')).toBeInTheDocument();
  });
});
