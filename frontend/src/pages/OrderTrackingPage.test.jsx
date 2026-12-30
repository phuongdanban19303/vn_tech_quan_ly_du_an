import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FileViewerProvider } from '../contexts/FileViewerContext.jsx';
import OrderTrackingPage from './OrderTrackingPage.jsx';

describe('SPEC-030 F3: OrderTrackingPage visual branching journey & hub inventory view', () => {
  const sampleProps = {
    project: { id: 'p1', code: 'NM-YB04-2026', name: 'Dự án Yên Bài 04' },
    users: [
      { id: 'u1', fullName: 'Việt Phương' },
      { id: 'u2', fullName: 'Ngọc Điệp' }
    ],
    partners: [
      { id: 'sup1', name: 'Công ty TNHH Inox Tiến Thọ', type: 'SUPPLIER' }
    ],
    locations: [
      { id: 'loc-wh', projectId: 'p1', name: 'Kho tập kết Hải Sơn' },
      { id: 'loc-school', projectId: 'p1', name: 'Trường Mầm non Vân Hòa' }
    ],
    products: [
      { id: 'pr-1', sku: 'NOID100L', name: 'Nồi nấu cháo bằng điện 100L', unit: 'Chiếc' },
      { id: 'pr-2', sku: 'TV65', name: 'Tivi 65 inch', unit: 'Chiếc' }
    ],
    allocations: [
      { id: 'al-1', projectId: 'p1', productId: 'pr-1', locationNodeId: 'loc-school' },
      { id: 'al-2', projectId: 'p1', productId: 'pr-2', locationNodeId: 'loc-school' }
    ],
    procurements: [
      {
        id: 'po-hub',
        projectId: 'p1',
        code: 'NM-YB04-2026-27',
        batchName: 'Đơn nhập mua Nồi nấu cháo bằng điện 100L',
        supplierId: 'sup1',
        assigneeId: 'u2',
        orderedAt: '2026-12-12',
        expectedReadyAt: '2026-12-20',
        requiresInstallation: false,
        items: [{ productId: 'pr-1', sku: 'NOID100L', productName: 'Nồi nấu cháo bằng điện 100L', unit: 'Chiếc', qty: 4 }]
      },
      {
        id: 'po-site',
        projectId: 'p1',
        code: 'NM-YB04-2026-01',
        batchName: 'Đơn nhập mua Tivi 65 inch',
        supplierId: 'sup1',
        assigneeId: 'u1',
        orderedAt: '2026-12-13',
        requiresInstallation: true,
        items: [{ productId: 'pr-2', sku: 'TV65', productName: 'Tivi 65 inch', unit: 'Chiếc', qty: 10 }]
      }
    ],
    deliveries: [
      {
        id: 'del-hub',
        projectId: 'p1',
        code: 'GN-YB04-2026-36',
        procurementBatchId: 'po-hub',
        batchName: 'Phiếu nhận Đợt 1',
        deliveryDestinationType: 'COMPANY_WAREHOUSE',
        hubLocationNote: 'Kho tập kết Liên danh VN Tech - Hải Sơn',
        locationNodeId: 'loc-wh',
        assigneeId: 'u2',
        deliveredAt: '2026-12-30',
        forwardStatus: 'pending',
        requiresInstallation: false,
        status: 'delivered',
        items: [{ allocationId: 'al-1', totalDeliveredQty: 4, siteReceivedQty: 4, offsiteStoredQty: 0 }]
      },
      {
        id: 'del-site',
        projectId: 'p1',
        code: 'GN-YB04-2026-01',
        procurementBatchId: 'po-site',
        batchName: 'Phiếu nhận Đợt 1',
        deliveryDestinationType: 'DIRECT_TO_SITE',
        locationNodeId: 'loc-school',
        assigneeId: 'u1',
        deliveredAt: '2026-12-20',
        requiresInstallation: true,
        status: 'delivered',
        items: [{ allocationId: 'al-2', totalDeliveredQty: 10, siteReceivedQty: 10, offsiteStoredQty: 0 }]
      }
    ],
    constructions: []
  };

  function renderPage(extraProps = {}) {
    return render(
      <FileViewerProvider>
        <OrderTrackingPage {...sampleProps} {...extraProps} />
      </FileViewerProvider>
    );
  }

  it('renders 5 location KPI filter cards, filters orders at warehouse, and expands branching journey map with jump button', () => {
    const onJumpToFulfillmentStep = vi.fn();
    renderPage({ onJumpToFulfillmentStep });

    expect(screen.getByText('NM-YB04-2026-27')).toBeInTheDocument();
    expect(screen.getByText('NM-YB04-2026-01')).toBeInTheDocument();

    // Filter by "Đang lưu Kho / Tập kết"
    fireEvent.click(screen.getByRole('button', { name: /Đang lưu Kho \/ Tập kết/i }));
    expect(screen.getByText('NM-YB04-2026-27')).toBeInTheDocument();
    expect(screen.queryByText('NM-YB04-2026-01')).not.toBeInTheDocument();

    // Expand the order journey diagram
    fireEvent.click(screen.getByRole('button', { name: /Mở sơ đồ hành trình NM-YB04-2026-27/i }));

    // Verify visual stations show warehouse name, manager, and date
    expect(screen.getAllByText(/Kho tập kết Liên danh VN Tech - Hải Sơn/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Ngọc Điệp/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/30\/12\/2026/i).length).toBeGreaterThan(0);

    // Click warehouse station node to inspect details & jump to Step 2
    const whNodeBtn = screen.getByRole('button', { name: /Xem trạm Kho GN-YB04-2026-36/i });
    fireEvent.click(whNodeBtn);

    const jumpBtn = screen.getByRole('button', { name: /Mở xử lý tại Bước 2/i });
    fireEvent.click(jumpBtn);
    expect(onJumpToFulfillmentStep).toHaveBeenCalledWith(2, 'del-hub');
  });

  it('switches to Warehouse & Hub Inventory tab and lists stored items by warehouse', () => {
    const onJumpToFulfillmentStep = vi.fn();
    renderPage({ onJumpToFulfillmentStep });

    fireEvent.click(screen.getByRole('button', { name: /Tồn theo Kho & Điểm tập kết/i }));

    const hubCard = screen.getByTestId('hub-group-card-0');
    expect(within(hubCard).getByText(/Kho tập kết Liên danh VN Tech - Hải Sơn/i)).toBeInTheDocument();
    expect(within(hubCard).getByText(/NM-YB04-2026-27/i)).toBeInTheDocument();
    expect(within(hubCard).getByText(/Ngọc Điệp/i)).toBeInTheDocument();

    fireEvent.click(within(hubCard).getByRole('button', { name: /Điều phối ở Bước 2/i }));
    expect(onJumpToFulfillmentStep).toHaveBeenCalledWith(2, 'del-hub');
  });
});
