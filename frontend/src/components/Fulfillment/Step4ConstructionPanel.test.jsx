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
      status: 'delivered',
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

  it('renders merged product progress tab across orders and expands to show assigned teams', () => {
    renderPanel();
    expect(screen.getByText('Tổng hợp Sản phẩm cần lắp (1)')).toBeTruthy();
    expect(screen.getByText('Phiếu lắp đặt (1)')).toBeTruthy();
    expect(screen.getByText('GN-01')).toBeTruthy();
    expect(screen.getByText('Điều hòa 12000BTU')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Xem đội thợ/i }));
    expect(screen.getByText(/Đội Lạnh A/)).toBeTruthy();
    expect(screen.getByText(/12\/20/)).toBeTruthy();
  });

  it('merges same product from multiple orders, allows selecting all products in 1 ticket, and splitting large qty', () => {
    const onCreateConstruction = vi.fn().mockResolvedValue({});
    const multiDeliveries = [
      {
        id: 'del-1',
        code: 'GN-01',
        batchName: 'Đơn 1',
        locationNodeId: 'loc-a',
        requiresInstallation: true,
        status: 'delivered',
        items: [{ allocationId: 'alloc-ac', productId: 'p-ac', productName: 'Điều hòa 12000BTU', totalDeliveredQty: 30 }]
      },
      {
        id: 'del-2',
        code: 'GN-02',
        batchName: 'Đơn 2',
        locationNodeId: 'loc-a',
        requiresInstallation: true,
        status: 'delivered',
        items: [
          { allocationId: 'alloc-ac', productId: 'p-ac', productName: 'Điều hòa 12000BTU', totalDeliveredQty: 20 },
          { allocationId: 'alloc-tv', productId: 'p-tv', productName: 'Tivi 65 inch', totalDeliveredQty: 15 }
        ]
      }
    ];
    const multiAllocations = [
      ...allocations,
      { id: 'alloc-tv', productId: 'p-tv', requiresInstallation: true, locationNodeId: 'loc-a', totalQty: 15 }
    ];
    const multiProducts = [
      ...products,
      { id: 'p-tv', name: 'Tivi 65 inch', code: 'TV65', unit: 'Chiếc', requiresInstallation: true }
    ];

    renderPanel({
      deliveries: multiDeliveries,
      allocations: multiAllocations,
      products: multiProducts,
      constructions: [],
      onCreateConstruction
    });

    // 2 merged products (Điều hòa merged 30+20=50 across GN-01 & GN-02, Tivi=15)
    expect(screen.getByText('Tổng hợp Sản phẩm cần lắp (2)')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Tạo phiếu thi công/i }));

    // Select all products in 1 ticket, then split Điều hòa to 25 (leaving 25 for another team)
    fireEvent.click(screen.getByRole('button', { name: /Chọn tất cả \(2\)/i }));
    fireEvent.change(screen.getByLabelText('SL giao Điều hòa 12000BTU'), { target: { value: '25' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu phiếu thi công/i }));

    expect(onCreateConstruction).toHaveBeenCalledTimes(1);
    expect(onCreateConstruction.mock.calls[0][0].items).toHaveLength(2);
    expect(onCreateConstruction.mock.calls[0][0].items[0].qty).toBe(25);
    expect(onCreateConstruction.mock.calls[0][0].items[1].qty).toBe(15);
  });

  it('switches to tickets tab, renders compact 2-row card with collapsed details, opens detail popup and partial failure modal', () => {
    renderPanel({
      constructions: [
        {
          ...constructions[0],
          promisedHandoverAt: '2026-12-20',
          laborCost: 1500000,
          allowanceExtraCosts: [{ id: 'ac-1', name: 'Phụ cấp di chuyển', amount: 300000 }],
          totalConstructionCost: 1800000,
          note: 'Lắp buổi chiều sau giờ học'
        }
      ]
    });
    fireEvent.click(screen.getByText('Phiếu lắp đặt (1)'));
    expect(screen.getByText('Lắp điều hòa đợt 1')).toBeTruthy();
    expect(screen.getByText(/CP thi công:/i)).toBeTruthy();
    expect(screen.getByText(/Điểm thi công: Điểm trường A/i)).toBeTruthy();
    expect(screen.getByText(/20\/12\/2026/)).toBeTruthy();

    // Collapsed by default: cost breakdown, items dropdown, note and Không làm được live inside card dropdown
    expect(screen.queryByText(/Chi phí thuê thợ:/i)).toBeNull();
    expect(screen.queryByText(/Hạng mục sản phẩm giao đội này/i)).toBeNull();
    expect(screen.queryByText(/Lắp buổi chiều sau giờ học/i)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Không làm được' })).toBeNull();

    // Click Xem chi tiết -> opens popup with complete ticket info
    fireEvent.click(screen.getByRole('button', { name: /Xem chi tiết phiếu thi công TC-01/i }));
    expect(screen.getByText(/Chi tiết Phiếu Thi công — TC-01/i)).toBeTruthy();
    expect(screen.getByText(/Phụ cấp di chuyển/i)).toBeTruthy();
    expect(screen.getByText(/Lắp buổi chiều sau giờ học/i)).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: /SL giao/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^Đóng$/i }));
    expect(screen.queryByText(/Chi tiết Phiếu Thi công — TC-01/i)).toBeNull();

    // Expand card dropdown -> shows details & Không làm được button
    fireEvent.click(screen.getByRole('button', { name: /Mở chi tiết phiếu thi công TC-01/i }));
    expect(screen.getByText(/Chi phí thuê thợ:/i)).toBeTruthy();
    expect(screen.getByText(/Hạng mục sản phẩm giao đội này/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Không làm được' }));
    expect(screen.getByText(/SL đã làm được trước khi dừng/i)).toBeTruthy();
  });

  it('hides status action buttons (Đang nhận làm / Không làm được) once ticket is Đã xong and formats dates as dd/MM/yyyy', () => {
    renderPanel({
      constructions: [
        {
          ...constructions[0],
          constructionStatus: 'da_xong',
          handoverConfirmed: true,
          promisedHandoverAt: '2026-12-20',
          completedAt: '2026-12-24'
        }
      ]
    });
    fireEvent.click(screen.getByText('Phiếu lắp đặt (1)'));
    expect(screen.getByText(/20\/12\/2026/)).toBeTruthy();
    expect(screen.getByText(/24\/12\/2026/)).toBeTruthy();
    expect(screen.queryByText('2026-12-24')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Đang nhận làm' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Không làm được' })).toBeNull();
  });
});
