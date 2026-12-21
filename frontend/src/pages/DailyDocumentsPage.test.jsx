import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { AuthProvider } from '../contexts/AuthContext.jsx';
import { FileViewerProvider } from '../contexts/FileViewerContext.jsx';
import DailyDocumentsPage from './DailyDocumentsPage.jsx';

const LEADER = { id: 'u1', fullName: 'Minh Leader', systemRole: 'LEADER', active: true };
const TASKS = [
  {
    id: 'dt-1',
    title: 'Kiểm tra báo giá nhà cung cấp A',
    assigneeId: 'u1',
    status: 'in_progress',
    createdDate: '2026-12-21',
    dueDate: '2026-12-22',
    attachments: [
      { id: 'att-1', fileName: 'bao_gia_ncc_a.pdf', uploadedAt: '2026-12-21T09:00:00+07:00' }
    ]
  }
];

describe('DailyDocumentsPage — Quản lý tài liệu hàng ngày', () => {
  it('hiển thị danh sách file từ công việc hàng ngày, xem file và đi đến việc', () => {
    const onOpenFile = vi.fn();
    const onOpenDailyTasks = vi.fn();

    render(
      <AuthProvider currentUser={LEADER}>
        <FileViewerProvider onOpenFile={onOpenFile}>
          <DailyDocumentsPage
            tasks={TASKS}
            users={[LEADER]}
            onOpenDailyTasks={onOpenDailyTasks}
          />
        </FileViewerProvider>
      </AuthProvider>
    );

    expect(screen.getByText('bao_gia_ncc_a.pdf')).toBeInTheDocument();
    expect(screen.getByText('Kiểm tra báo giá nhà cung cấp A')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Xem file/i }));
    expect(onOpenFile).toHaveBeenCalledWith(expect.objectContaining({ fileName: 'bao_gia_ncc_a.pdf' }));

    fireEvent.click(screen.getByRole('button', { name: /Đi đến việc/i }));
    expect(onOpenDailyTasks).toHaveBeenCalledWith(expect.objectContaining({ id: 'dt-1' }));
  });
});
