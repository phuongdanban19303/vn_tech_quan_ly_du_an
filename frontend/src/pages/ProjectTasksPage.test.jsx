import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../contexts/AuthContext.jsx';
import { FileViewerProvider } from '../contexts/FileViewerContext.jsx';
import { ToastProvider } from '../contexts/ToastContext.jsx';
import ProjectTasksPage from './ProjectTasksPage.jsx';

const USERS = [
  { id: 'u-admin', fullName: 'Admin', systemRole: 'LEADER', active: true },
  { id: 'u-staff', fullName: 'Nhân viên A', systemRole: 'STAFF', active: true }
];

const BID = {
  id: 'bid-1',
  code: 'BID-001',
  displayName: 'Gói thầu Ba Vì',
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
            {...props}
          />
        </FileViewerProvider>
      </AuthProvider>
    </ToastProvider>
  );
}

describe('SPEC-026 F4: ProjectTasksPage 2 columns & soft lock GĐ2', () => {
  it('hiển thị 2 cột song song (GĐ1 Đấu thầu | GĐ2 Triển khai) và Admin vẫn gán người chuẩn bị trước ở GĐ2', () => {
    renderWithUser(USERS[0]);

    expect(screen.getByText(/GĐ1: Đấu thầu/i)).toBeInTheDocument();
    expect(screen.getByText(/GĐ2: Triển khai/i)).toBeInTheDocument();
    expect(screen.getByText(/khóa mềm/i)).toBeInTheDocument();
    expect(screen.getByText('Gửi báo giá')).toBeInTheDocument();
    expect(screen.getByText('Lập đơn nhập mua')).toBeInTheDocument();

    // Admin still gets enabled assignee select in GĐ2!
    const selects = screen.getAllByRole('combobox');
    expect(selects.length).toBeGreaterThanOrEqual(2);
    expect(selects[1]).not.toBeDisabled();
  });

  it('với Nhân viên khi GĐ2 khóa mềm: khóa nút Nhận việc ở GĐ2 nhưng vẫn cho nhận ở GĐ1', () => {
    renderWithUser(USERS[1]);

    const claimButtons = screen.getAllByRole('button', { name: /^Nhận việc$/i });
    expect(claimButtons).toHaveLength(2);
    expect(claimButtons[0]).not.toBeDisabled();
    expect(claimButtons[1]).toBeDisabled();
  });
});
