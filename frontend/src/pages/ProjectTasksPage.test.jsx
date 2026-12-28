import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../contexts/AuthContext.jsx';
import { FileViewerProvider } from '../contexts/FileViewerContext.jsx';
import { ToastProvider } from '../contexts/ToastContext.jsx';
import { ConfirmProvider } from '../contexts/ConfirmContext.jsx';
import ProjectTasksPage from './ProjectTasksPage.jsx';

const USERS = [
  { id: 'u-admin', fullName: 'Duy Phương', systemRole: 'LEADER', active: true },
  { id: 'u-staff', fullName: 'Nhân viên A', systemRole: 'STAFF', active: true }
];

const BID = {
  id: 'bid-1',
  code: 'BID-001',
  displayName: 'Gói thầu Ba Vì',
  step1: { status: 'completed', assigneeId: 'u-admin' },
  step4: { signStatus: 'cho_ky' }
};

const TASKS = [
  {
    id: 't-dt1',
    bidPackageId: 'bid-1',
    projectId: null,
    phase: 'PRE_PROJECT',
    stepCode: 'DT_B1',
    title: 'Gửi báo giá',
    status: 'pending',
    assigneeId: null
  },
  {
    id: 't-ex1',
    bidPackageId: 'bid-1',
    projectId: null,
    phase: 'EXECUTION',
    stepCode: 'B1',
    title: 'Lập đơn nhập mua',
    status: 'pending',
    assigneeId: null
  }
];

function renderWithUser(user, props = {}) {
  return render(
    <ConfirmProvider>
      <ToastProvider>
        <AuthProvider currentUser={user}>
          <FileViewerProvider onOpenFile={vi.fn()}>
            <ProjectTasksPage
              bidPackage={BID}
              executionUnlocked={false}
              tasks={TASKS}
              users={USERS}
              onUpdateTask={vi.fn()}
              onClaimTask={vi.fn()}
              onDeleteTask={vi.fn()}
              onJumpToBiddingStep={vi.fn()}
              {...props}
            />
          </FileViewerProvider>
        </AuthProvider>
      </ToastProvider>
    </ConfirmProvider>
  );
}

describe('ProjectTasksPage — Theo dõi công việc 2 Giai đoạn', () => {
  it('hiển thị tiêu đề Theo dõi công việc, trạng thái thực tế + nhân sự trong bước và bỏ các nút Thực hiện/Huỷ/Điền TT/Xong/Nhận việc', () => {
    renderWithUser(USERS[0]);

    expect(screen.getByText(/Theo dõi công việc/i)).toBeInTheDocument();
    expect(screen.getByText(/GĐ1: Đấu thầu/i)).toBeInTheDocument();
    expect(screen.getByText(/GĐ2: Triển khai/i)).toBeInTheDocument();
    expect(screen.getByText('Duy Phương')).toBeInTheDocument();
    expect(screen.getByText('Báo giá & tìm NCC')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Đi đến bước này/i }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('button', { name: /Thêm đầu việc/i })).toBeInTheDocument();

    expect(screen.queryByRole('button', { name: /^Nhận việc$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Thực hiện$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Điền TT$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Huỷ$/i })).not.toBeInTheDocument();
  });

  it('ở chế độ Hợp đồng: ẩn bước đã bỏ, hiện nút Cấu hình bước và cho phép Xóa bước', async () => {
    const onUpdateWorkflowSteps = vi.fn().mockResolvedValue(undefined);
    const contractBid = {
      ...BID,
      recordType: 'contract',
      enabledSteps: ['DT_B1', 'DT_B2', 'DT_B4', 'B1', 'B2']
    };
    renderWithUser(USERS[0], {
      bidPackage: contractBid,
      tasks: [],
      executionUnlocked: false,
      onUpdateWorkflowSteps
    });

    expect(screen.getByRole('button', { name: /Cấu hình bước/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Xóa bước DT_B3/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Xóa bước B1/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Xóa bước B2/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Xóa bước B3/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Xóa bước B1/i }));
    const confirmBtn = await screen.findByRole('button', { name: /^Xóa bước$/i });
    fireEvent.click(confirmBtn);
    await vi.waitFor(() => {
      expect(onUpdateWorkflowSteps).toHaveBeenCalledWith(['DT_B1', 'DT_B2', 'DT_B4', 'B2']);
    });
  });
});
