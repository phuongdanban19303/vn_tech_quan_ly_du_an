import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { AuthProvider } from '../contexts/AuthContext.jsx';
import { FileViewerProvider } from '../contexts/FileViewerContext.jsx';
import ProjectDocumentsPage from './ProjectDocumentsPage.jsx';

const LEADER = { id: 'u1', fullName: 'Minh Leader', systemRole: 'LEADER', active: true };
const PROJECTS = [{ id: 'p1', code: 'DA01', name: 'Dự án VN Tech' }];
const BIDS = [{ id: 'b1', code: 'DT01', displayName: 'Gói thầu 01' }];
const DOCS = [
  {
    id: 'doc-1',
    projectId: 'p1',
    phase: 'EXECUTION',
    stepCode: 'B1',
    docType: 'CO',
    title: 'Chứng nhận xuất xứ (CO) — Lô Tivi',
    assigneeId: 'u1',
    dueDate: '2026-12-10',
    file: null,
    uploadedAt: null,
    lateReason: ''
  },
  {
    id: 'doc-2',
    projectId: 'p1',
    phase: 'EXECUTION',
    stepCode: 'B5',
    docType: 'BIEN_BAN_NGHIEM_THU',
    title: 'Biên bản nghiệm thu',
    assigneeId: 'u1',
    dueDate: '2026-12-15',
    file: { fileName: 'bbnt.pdf', url: '/api/files/bbnt.pdf' },
    uploadedAt: '2026-12-18T10:00:00+07:00',
    lateReason: 'Chờ ký đóng dấu'
  }
];

describe('SPEC-019 F4: ProjectDocumentsPage', () => {
  it('hiển thị báo cáo tổng quan tài liệu, trạng thái quá hạn, lý do trễ và nút Đi đến vị trí', () => {
    const onJumpToLocation = vi.fn();
    render(
      <AuthProvider currentUser={LEADER}>
        <FileViewerProvider>
          <ProjectDocumentsPage
            documents={DOCS}
            projects={PROJECTS}
            bidPackages={BIDS}
            users={[LEADER]}
            todayIso="2026-12-21"
            onCreateDocument={vi.fn()}
            onUpdateDocument={vi.fn()}
            onDeleteDocument={vi.fn()}
            onJumpToLocation={onJumpToLocation}
          />
        </FileViewerProvider>
      </AuthProvider>
    );

    expect(screen.getByText('1 / 2')).toBeInTheDocument();
    expect(screen.getByText(/Quá hạn 11 ngày/i)).toBeInTheDocument();
    expect(screen.getByText(/Chờ ký đóng dấu/i)).toBeInTheDocument();

    const jumpButtons = screen.getAllByRole('button', { name: /Đi đến vị trí/i });
    fireEvent.click(jumpButtons[0]);
    expect(onJumpToLocation).toHaveBeenCalledWith(expect.objectContaining({ id: 'doc-1', stepCode: 'B1' }));
  });
});
