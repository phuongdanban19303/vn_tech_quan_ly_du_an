import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AuthProvider } from '../contexts/AuthContext.jsx';
import GlobalTasksPage from './GlobalTasksPage.jsx';

const STAFF = { id: 'u-staff', fullName: 'Hương Kế Toán', systemRole: 'STAFF', active: true };
const PROJECTS = [{ id: 'p1', code: 'DA01', name: 'Dự án Yên Bài' }];
const BIDS = [{ id: 'b1', code: 'DT01', displayName: 'Gói thầu Sơn Tây – 12/2026' }];
const USERS = [STAFF];

const TASKS = [
  {
    id: 'gt-1',
    bidPackageId: 'b1',
    projectId: null,
    phase: 'PRE_PROJECT',
    stepCode: 'DT_B1',
    sortOrder: 1,
    title: 'Lập bảng báo giá Sơn Tây',
    description: '',
    assigneeId: null,
    status: 'pending',
    resultNote: ''
  },
  {
    id: 'gt-2',
    bidPackageId: null,
    projectId: 'p1',
    phase: 'EXECUTION',
    stepCode: 'B1',
    sortOrder: 2,
    title: 'Nhập mua Tivi 65 inch',
    description: '',
    assigneeId: 'u-staff',
    status: 'in_progress',
    resultNote: ''
  }
];

describe('SPEC-015 F3: GlobalTasksPage — Bảng việc chung 2 giai đoạn', () => {
  it('hiển thị việc Đấu thầu & Triển khai, cho nhận việc, lọc giai đoạn và mở gói thầu / dự án', async () => {
    const onClaimTask = vi.fn().mockResolvedValue({});
    const onOpenBidPackage = vi.fn();
    const onOpenProject = vi.fn();

    render(
      <AuthProvider currentUser={STAFF}>
        <GlobalTasksPage
          projects={PROJECTS}
          bidPackages={BIDS}
          projectTasks={TASKS}
          users={USERS}
          onClaimTask={onClaimTask}
          onUpdateTask={vi.fn()}
          onOpenBidPackage={onOpenBidPackage}
          onOpenProject={onOpenProject}
        />
      </AuthProvider>
    );

    expect(screen.getByText('Lập bảng báo giá Sơn Tây')).toBeInTheDocument();
    expect(screen.getByText('Nhập mua Tivi 65 inch')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Nhận việc$/ }));
    await waitFor(() => expect(onClaimTask).toHaveBeenCalledWith(expect.objectContaining({ id: 'gt-1' })));

    fireEvent.click(screen.getByRole('button', { name: /Mở Gói thầu/i }));
    expect(onOpenBidPackage).toHaveBeenCalledWith('b1');

    fireEvent.click(screen.getByRole('button', { name: /Mở Dự án/i }));
    expect(onOpenProject).toHaveBeenCalledWith('p1');

    fireEvent.change(screen.getByLabelText('Lọc theo giai đoạn'), {
      target: { value: 'PRE_PROJECT' }
    });
    expect(screen.getByText('Lập bảng báo giá Sơn Tây')).toBeInTheDocument();
    expect(screen.queryByText('Nhập mua Tivi 65 inch')).not.toBeInTheDocument();
  });
});
