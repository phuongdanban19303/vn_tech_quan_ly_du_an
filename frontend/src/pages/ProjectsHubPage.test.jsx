import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ProjectsHubPage from './ProjectsHubPage.jsx';
import { ConfirmProvider } from '../contexts/ConfirmContext.jsx';

describe('SPEC-026 F3: ProjectsHubPage unified list', () => {
  const entities = [
    {
      key: 'bid:b1',
      code: 'BID-001',
      name: 'Gói thầu Ba Vì',
      projectId: null,
      bidPackageId: 'b1',
      stage: 'bidding',
      isExecutionUnlocked: false,
      linkedBid: { id: 'b1', period: '12/2026' }
    },
    {
      key: 'proj:p2',
      code: 'PRJ-002',
      name: 'Dự án Sơn Tây',
      projectId: 'p2',
      bidPackageId: 'b2',
      stage: 'execution',
      isExecutionUnlocked: true,
      linkedProject: { id: 'p2', totalBudget: 1500000000 }
    }
  ];

  it('lọc theo giai đoạn và mở đúng ngữ cảnh khi bấm vào dự án', () => {
    const onOpenEntity = vi.fn();
    const onEditProject = vi.fn();
    render(
      <ConfirmProvider>
        <ProjectsHubPage
          entities={entities}
          isLeader={true}
          onOpenEntity={onOpenEntity}
          onCreateNew={vi.fn()}
          onEditProject={onEditProject}
          onDeleteProject={vi.fn()}
        />
      </ConfirmProvider>
    );

    expect(screen.getByText('Gói thầu Ba Vì')).toBeInTheDocument();
    expect(screen.getByText('Dự án Sơn Tây')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Chỉnh sửa dự án Dự án Sơn Tây/i }));
    expect(onEditProject).toHaveBeenCalledTimes(1);
    expect(onOpenEntity).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /^Đang đấu thầu$/i }));
    expect(screen.getByText('Gói thầu Ba Vì')).toBeInTheDocument();
    expect(screen.queryByText('Dự án Sơn Tây')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('Gói thầu Ba Vì'));
    expect(onOpenEntity).toHaveBeenCalledWith(entities[0]);
  });
});
