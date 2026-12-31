import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import Sidebar from './Sidebar.jsx';

describe('SPEC-026 F2: 2-tier Sidebar (Company vs Project context)', () => {
  const sampleEntityOpen = {
    key: 'bid:b1',
    code: 'BID-001',
    name: 'Gói thầu Ba Vì',
    projectId: null,
    bidPackageId: 'b1',
    stage: 'bidding',
    isExecutionUnlocked: false
  };

  it('ngoài cùng (chưa mở dự án): ẩn ô chọn dự án và bỏ mục Tài liệu toàn công ty', () => {
    render(
      <Sidebar
        projects={[]}
        unifiedEntities={[sampleEntityOpen]}
        activeEntity={null}
        activeTab="projects_hub"
        onSelectTab={vi.fn()}
        onSelectEntity={vi.fn()}
        onExitEntity={vi.fn()}
        onOpenNewProject={vi.fn()}
        mobileOpen={false}
        onCloseMobile={vi.fn()}
        isLeader={true}
      />
    );

    expect(screen.getByRole('button', { name: /Báo cáo tổng quan Các dự án/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Dự án & Hợp đồng/i })).toBeInTheDocument();
    expect(screen.queryByText(/Quản lý Tài liệu Dự án/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Chọn dự án/i)).not.toBeInTheDocument();
  });

  it('khi mở 1 dự án: sổ menu con đúng dự án đó, có nút quay lại & icon khóa mềm GĐ2 khi chưa ký HĐ', () => {
    const onExitEntity = vi.fn();
    render(
      <Sidebar
        projects={[]}
        unifiedEntities={[sampleEntityOpen]}
        activeEntity={sampleEntityOpen}
        activeTab="bidding"
        onSelectTab={vi.fn()}
        onSelectEntity={vi.fn()}
        onExitEntity={onExitEntity}
        onOpenNewProject={vi.fn()}
        mobileOpen={false}
        onCloseMobile={vi.fn()}
        isLeader={true}
      />
    );

    expect(screen.getByText('BID-001')).toBeInTheDocument();
    expect(screen.getByText('Gói thầu Ba Vì')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tổng quan công việc hàng ngày/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tổng hợp Ticket/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tổng quan Dự án/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Theo dõi công việc/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /GĐ1: Đấu thầu/i })).toBeInTheDocument();
    const g2Btn = screen.getByRole('button', { name: /GĐ2: Triển khai/i });
    const trackingBtn = screen.getByRole('button', { name: /Theo dõi đơn hàng/i });
    expect(g2Btn).toBeInTheDocument();
    expect(trackingBtn).toBeInTheDocument();
    expect(Boolean(g2Btn.compareDocumentPosition(trackingBtn) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
    expect(screen.getByRole('button', { name: /Cây Địa điểm Triển khai/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tài liệu Dự án/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Tất cả dự án/i }));
    expect(onExitEntity).toHaveBeenCalledTimes(1);
  });

  it('modal chọn dự án hiển thị nút sửa (bút) và xóa (thùng rác) cho dự án thực của Leader', () => {
    const projectEntity = {
      key: 'proj:p1',
      code: 'DA-001',
      name: 'Dự án Sơn Tây',
      projectId: 'p1',
      linkedProject: { id: 'p1', code: 'DA-001', name: 'Dự án Sơn Tây' },
      bidPackageId: null,
      stage: 'execution',
      isExecutionUnlocked: true
    };
    const onEditProject = vi.fn();
    const onDeleteProject = vi.fn();

    render(
      <Sidebar
        projects={[]}
        unifiedEntities={[projectEntity, sampleEntityOpen]}
        activeEntity={projectEntity}
        activeTab="fulfillment"
        onSelectTab={vi.fn()}
        onSelectEntity={vi.fn()}
        onExitEntity={vi.fn()}
        onOpenNewProject={vi.fn()}
        onEditProject={onEditProject}
        onDeleteProject={onDeleteProject}
        mobileOpen={false}
        onCloseMobile={vi.fn()}
        isLeader={true}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Đổi nhanh dự án/i }));

    // Real project has edit/delete buttons; unlinked bid has delete button (no project edit)
    const editBtn = screen.getByRole('button', { name: /Chỉnh sửa dự án DA-001/i });
    expect(editBtn).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Xóa dự án DA-001/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Chỉnh sửa dự án BID-001/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Xóa dự án BID-001/i })).toBeInTheDocument();

    fireEvent.click(editBtn);
    expect(onEditProject).toHaveBeenCalledWith({ id: 'p1', code: 'DA-001', name: 'Dự án Sơn Tây' });
  });
});
