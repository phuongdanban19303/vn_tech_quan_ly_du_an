import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { FileViewerProvider } from '../../contexts/FileViewerContext.jsx';
import { AuthProvider } from '../../contexts/AuthContext.jsx';
import Step4ConstructionPanel from './Step4ConstructionPanel.jsx';

describe('Step4ConstructionPanel (SPEC-023)', () => {
  const project = { id: 'proj-1', code: 'DA01', name: 'VN Tech' };
  const users = [{ id: 'u-1', fullName: 'Nguyễn Văn A', systemRole: 'LEADER', active: true }];
  const partners = [
    { id: 'inst-1', name: 'Đội Lạnh A', type: 'INSTALLER', active: true },
    { id: 'inst-2', name: 'Đội Lạnh B', type: 'INSTALLER', active: true }
  ];
  const locations = [{ id: 'loc-a', projectId: 'proj-1', name: 'Điểm trường A', active: true, parentId: null }];
  const products = [
    { id: 'p-ac', name: 'Điều hòa 12000BTU', code: 'AC-12K', unit: 'Bộ', requiresInstallation: true }
  ];
  const allocations = [
    { id: 'alloc-ac', productId: 'p-ac', requiresInstallation: true, locationNodeId: 'loc-a', totalQty: 50 }
  ];
  const deliveries = [
    {
      id: 'del-1',
      code: 'GN-01',
      batchName: 'Lô Điều hòa',
      locationNodeId: 'loc-a',
      requiresInstallation: true,
      items: [{ allocationId: 'alloc-ac', productId: 'p-ac', productName: 'Điều hòa 12000BTU', totalDeliveredQty: 50 }]
    }
  ];
  const constructions = [
    {
      id: 'tc-1',
      code: 'TC-01',
      workTitle: 'Lắp điều hòa đợt 1',
      assigneeId: 'u-1',
      locationNodeId: 'loc-a',
      installerId: 'inst-1',
      constructionStatus: 'dang_nhan_lam',
      items: [{ allocationId: 'alloc-ac', productId: 'p-ac', productName: 'Điều hòa 12000BTU', qty: 20, completedQty: 12 }],
      laborCost: 0,
      allowanceExtraCosts: [],
      totalConstructionCost: 0
    }
  ];

  function renderPanel(props = {}) {
    return render(
      <AuthProvider currentUser={users[0]}>
        <FileViewerProvider>
          <Step4ConstructionPanel
            project={project}
            constructions={constructions}
            procurements={[]}
            deliveries={deliveries}
            allocations={allocations}
            products={products}
            partners={partners}
            locations={locations}
            users={users}
            onCreateConstruction={vi.fn()}
            onUpdateConstruction={vi.fn()}
            onAddCommitmentFile={vi.fn()}
            {...props}
          />
        </FileViewerProvider>
      </AuthProvider>
    );
  }

  it('renders order-grouped product progress tab by default and expands to show assigned teams', () => {
    renderPanel();
    expect(screen.getByText('Theo Đơn hàng & Sản phẩm (1)')).toBeTruthy();
    expect(screen.getByText('Theo Phiếu / Đội thợ (1)')).toBeTruthy();
    expect(screen.getByText('Đơn hàng GN-01')).toBeTruthy();
    expect(screen.getByText('Điều hòa 12000BTU')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Xem đội thợ/i }));
    expect(screen.getByText(/Đội Lạnh A/)).toBeTruthy();
    expect(screen.getByText(/12\/20/)).toBeTruthy();
  });

  it('switches to tickets tab and opens partial failure modal on Không làm được', () => {
    renderPanel();
    fireEvent.click(screen.getByText('Theo Phiếu / Đội thợ (1)'));
    expect(screen.getByText('Lắp điều hòa đợt 1')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Không làm được' }));
    expect(screen.getByText(/SL đã làm được trước khi dừng/i)).toBeTruthy();
  });
});
