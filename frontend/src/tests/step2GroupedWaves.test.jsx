import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { AuthProvider } from '../contexts/AuthContext.jsx';
import { FileViewerProvider } from '../contexts/FileViewerContext.jsx';
import { createDataStore } from '../services/dataStore.js';
import { buildStep2GroupedEntries } from '../domain/fulfillment-pull-through.js';
import Step2DeliveryPanel from '../components/Fulfillment/Step2DeliveryPanel.jsx';

const LEADER = { id: 'user-1', fullName: 'Nguyễn Văn Minh', systemRole: 'LEADER', active: true };
const PROJECT = { id: 'proj-1', code: 'YB04', name: 'Yên Bài 04' };
const LOCATIONS = [
  { id: 'loc-a', projectId: 'proj-1', parentId: null, code: 'DA', name: 'Điểm trường A', levelType: 'FACILITY', active: true },
  { id: 'loc-b', projectId: 'proj-1', parentId: null, code: 'DB', name: 'Điểm trường B', levelType: 'FACILITY', active: true }
];
const PARTNERS = [
  {
    id: 'sup-1',
    code: 'NCC-01',
    name: 'Nội thất A',
    type: 'SUPPLIER',
    contacts: [{ contactName: 'Lái xe Bình', contactRole: 'DRIVER', phone: '0988111222' }],
    active: true
  }
];

function wrap(ui) {
  return (
    <AuthProvider currentUser={LEADER}>
      <FileViewerProvider onOpenFile={() => {}}>
        {ui}
      </FileViewerProvider>
    </AuthProvider>
  );
}

describe('SPEC-029: 2-Tier Step 2 Architecture (Parent Order Card 1-1 from Step 1 & Child Receipts)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('F1: dataStore.addProcurement does NOT create ghost scheduled delivery rows; Step 2 derives parent card 0/12 SP directly', () => {
    const store = createDataStore();
    const stateBefore = store.getState();
    const ybProj = stateBefore.projects.find((p) => p.id === 'proj-yb04');
    const supplier = stateBefore.partners.find((p) => p.type === 'SUPPLIER');
    const alloc = stateBefore.allocations.find((a) => a.projectId === 'proj-yb04');
    const leafLoc = stateBefore.locations.find((l) => l.projectId === 'proj-yb04' && l.levelType === 'FACILITY');

    const createdProc = store.addProcurement(ybProj.id, {
      code: 'NM-AUTO-01',
      batchName: 'Đơn nhập mua Bàn ghế mới',
      assigneeId: 'user-1',
      supplierId: supplier.id,
      orderedAt: '2026-12-29',
      supplierPromisedAt: '2026-12-30',
      deliveryDestinationType: 'DIRECT_TO_SITE',
      destinationLocationNodeId: leafLoc.id,
      items: [
        {
          allocationId: alloc.id,
          productId: alloc.productId,
          productName: 'Bàn ghế mẫu',
          qty: 12,
          unitPrice: 1000000
        }
      ]
    });

    const afterAdd = store.getState();
    const linkedDeliveries = afterAdd.deliveries.filter((d) => d.procurementBatchId === createdProc.id);
    expect(linkedDeliveries).toHaveLength(0);

    const groups = buildStep2GroupedEntries({
      procurements: [createdProc],
      deliveries: linkedDeliveries
    });
    expect(groups).toHaveLength(1);
    expect(groups[0].kind).toBe('group');
    expect(groups[0].waves).toHaveLength(0);
    expect(groups[0].totalOrderedQty).toBe(12);
    expect(groups[0].totalDeliveredQty).toBe(0);
    expect(groups[0].remainingQty).toBe(12);
  });

  it('F2: buildStep2GroupedEntries unifies 0-wave, 1-wave, and multi-wave Step 1 orders into kind=group and keeps standalone deliveries', () => {
    const procurements = [
      {
        id: 'proc-1',
        code: 'NM-01',
        batchName: 'Đơn Giá treo (40 bộ)',
        items: [{ allocationId: 'al-1', productId: 'p-1', productName: 'Giá treo', qty: 40 }]
      },
      {
        id: 'proc-2',
        code: 'NM-02',
        batchName: 'Đơn Loa kéo (2 chiếc)',
        items: [{ allocationId: 'al-2', productId: 'p-2', productName: 'Loa kéo', qty: 2 }]
      }
    ];
    const deliveries = [
      {
        id: 'del-1',
        code: 'GN-01',
        procurementBatchId: 'proc-1',
        batchName: 'Đơn Giá treo (40 bộ)',
        status: 'delivered',
        totalDeliveryCost: 100000,
        items: [{ allocationId: 'al-1', productId: 'p-1', totalDeliveredQty: 14, siteReceivedQty: 14, offsiteStoredQty: 0 }]
      },
      {
        id: 'del-2',
        code: 'GN-02',
        procurementBatchId: 'proc-1',
        batchName: 'Đơn Giá treo (40 bộ)',
        status: 'delivered',
        totalDeliveryCost: 50000,
        items: [{ allocationId: 'al-1', productId: 'p-1', totalDeliveredQty: 4, siteReceivedQty: 4, offsiteStoredQty: 0 }]
      },
      {
        id: 'del-standalone',
        code: 'GN-LE',
        procurementBatchId: null,
        batchName: 'Phiếu lẻ ngoài đơn',
        status: 'in_delivery',
        totalDeliveryCost: 20000,
        items: [{ productId: 'p-9', totalDeliveredQty: 3, siteReceivedQty: 3, offsiteStoredQty: 0 }]
      }
    ];

    const groups = buildStep2GroupedEntries({ procurements, deliveries });
    expect(groups).toHaveLength(3);

    expect(groups[0].kind).toBe('group');
    expect(groups[0].waves).toHaveLength(2);
    expect(groups[0].totalOrderedQty).toBe(40);
    expect(groups[0].totalDeliveredQty).toBe(18);
    expect(groups[0].remainingQty).toBe(22);
    expect(groups[0].totalGroupCost).toBe(150000);

    expect(groups[1].kind).toBe('group');
    expect(groups[1].waves).toHaveLength(0);
    expect(groups[1].totalOrderedQty).toBe(2);
    expect(groups[1].totalDeliveredQty).toBe(0);
    expect(groups[1].remainingQty).toBe(2);

    expect(groups[2].kind).toBe('standalone');
    expect(groups[2].waves).toHaveLength(1);
  });

  it('F3: Step2DeliveryPanel renders unified parent cards, opens summary popup via Xem chi tiết, and creates child receipt for remaining qty', () => {
    const procurements = [
      {
        id: 'proc-multi',
        code: 'NM-10',
        batchName: 'Đơn Giá treo tivi',
        supplierId: 'sup-1',
        assigneeId: 'user-1',
        deliveryDestinationType: 'DIRECT_TO_SITE',
        destinationLocationNodeId: 'loc-a',
        items: [{ allocationId: 'al-1', productId: 'p-1', productName: 'Giá treo tivi', qty: 40 }]
      },
      {
        id: 'proc-single',
        code: 'NM-11',
        batchName: 'Đơn Bàn ghế đơn 1',
        supplierId: 'sup-1',
        assigneeId: 'user-1',
        deliveryDestinationType: 'DIRECT_TO_SITE',
        destinationLocationNodeId: 'loc-b',
        items: [{ allocationId: 'al-2', productId: 'p-2', productName: 'Bàn ghế', qty: 10 }]
      }
    ];
    const deliveries = [
      {
        id: 'del-w1',
        projectId: 'proj-1',
        code: 'GN-10-1',
        procurementBatchId: 'proc-multi',
        batchName: 'Đơn Giá treo tivi',
        deliveryDestinationType: 'DIRECT_TO_SITE',
        locationNodeId: 'loc-a',
        assigneeId: 'user-1',
        status: 'delivered',
        totalDeliveryCost: 120000,
        items: [{ allocationId: 'al-1', productId: 'p-1', productName: 'Giá treo tivi', totalDeliveredQty: 14, siteReceivedQty: 14, offsiteStoredQty: 0 }],
        handoverReceiptFiles: []
      },
      {
        id: 'del-w2',
        projectId: 'proj-1',
        code: 'GN-10-2',
        procurementBatchId: 'proc-multi',
        batchName: 'Đơn Giá treo tivi',
        deliveryDestinationType: 'DIRECT_TO_SITE',
        locationNodeId: 'loc-b',
        assigneeId: 'user-1',
        status: 'delivered',
        totalDeliveryCost: 80000,
        items: [{ allocationId: 'al-1', productId: 'p-1', productName: 'Giá treo tivi', totalDeliveredQty: 4, siteReceivedQty: 4, offsiteStoredQty: 0 }],
        handoverReceiptFiles: []
      },
      {
        id: 'del-single',
        projectId: 'proj-1',
        code: 'GN-11',
        procurementBatchId: 'proc-single',
        batchName: 'Đơn Bàn ghế đơn 1',
        deliveryDestinationType: 'DIRECT_TO_SITE',
        locationNodeId: 'loc-b',
        assigneeId: 'user-1',
        status: 'in_delivery',
        totalDeliveryCost: 0,
        items: [{ allocationId: 'al-2', productId: 'p-2', productName: 'Bàn ghế', totalDeliveredQty: 10, siteReceivedQty: 10, offsiteStoredQty: 0 }],
        handoverReceiptFiles: []
      }
    ];

    render(
      wrap(
        <Step2DeliveryPanel
          project={PROJECT}
          procurements={procurements}
          deliveries={deliveries}
          allocations={[]}
          products={[]}
          partners={PARTNERS}
          locations={LOCATIONS}
          users={[LEADER]}
          onCreateDelivery={vi.fn()}
          onUpdateDelivery={vi.fn()}
          onAddDeliveryFile={vi.fn()}
        />
      )
    );

    expect(screen.getByText('NM-10')).toBeInTheDocument();
    expect(screen.getByText('Đơn Giá treo tivi')).toBeInTheDocument();
    expect(screen.getByText(/2 phiếu nhận/i)).toBeInTheDocument();
    expect(screen.getByText(/Còn 22 SP chưa lập phiếu/i)).toBeInTheDocument();
    expect(screen.queryByText('GN-10-1')).not.toBeInTheDocument();
    expect(screen.queryByText('GN-10-2')).not.toBeInTheDocument();

    // NM-11 has 10/10 SP allocated -> no "Tạo phiếu nhận" button on NM-11, and Xem chi tiết opens detail popup
    expect(screen.queryByRole('button', { name: /Tạo phiếu nhận cho đơn NM-11/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Xem chi tiết đơn NM-11/i }));
    expect(screen.getByText(/Danh sách phiếu nhận con \(1 phiếu\)/i)).toBeInTheDocument();
    expect(screen.getByText('GN-11')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Đóng chi tiết đơn giao nhận/i }));

    // Expand multi-wave card -> renders both sub-waves inside without duplicate "Tạo phiếu nhận" buttons
    fireEvent.click(screen.getByRole('button', { name: /Mở các đợt giao của đơn NM-10/i }));
    expect(screen.getByText('GN-10-1')).toBeInTheDocument();
    expect(screen.getByText('GN-10-2')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Tạo phiếu nhận/i })).toHaveLength(1);

    // Click "+ Tạo phiếu nhận" on NM-10 -> opens Create modal prefilled with NM-10 and remaining qty (22)
    fireEvent.click(screen.getByRole('button', { name: /Tạo phiếu nhận cho đơn NM-10/i }));
    expect(screen.getByText(/Tạo đợt Giao nhận mới/i)).toBeInTheDocument();
    const qtyInput = screen.getByLabelText(/SL nhận Giá treo tivi/i);
    expect(Number(qtyInput.value)).toBe(22);
  });

  it('F4: auto-expands parent group when focusTarget points to a child wave', () => {
    const procurements = [
      {
        id: 'proc-multi',
        code: 'NM-10',
        batchName: 'Đơn Giá treo tivi',
        assigneeId: 'user-1',
        items: [{ allocationId: 'al-1', productId: 'p-1', productName: 'Giá treo tivi', qty: 20 }]
      }
    ];
    const deliveries = [
      {
        id: 'del-w1',
        projectId: 'proj-1',
        code: 'GN-10-1',
        procurementBatchId: 'proc-multi',
        batchName: 'Đơn Giá treo tivi',
        deliveryDestinationType: 'DIRECT_TO_SITE',
        locationNodeId: 'loc-a',
        assigneeId: 'user-1',
        status: 'delivered',
        items: [{ allocationId: 'al-1', totalDeliveredQty: 10, siteReceivedQty: 10, offsiteStoredQty: 0 }]
      }
    ];

    render(
      wrap(
        <Step2DeliveryPanel
          project={PROJECT}
          procurements={procurements}
          deliveries={deliveries}
          allocations={[]}
          products={[]}
          partners={PARTNERS}
          locations={LOCATIONS}
          users={[LEADER]}
          focusTarget={{ targetId: 'del-w1', stamp: 1 }}
          onCreateDelivery={vi.fn()}
          onUpdateDelivery={vi.fn()}
          onAddDeliveryFile={vi.fn()}
        />
      )
    );

    expect(screen.getByText('GN-10-1')).toBeInTheDocument();
  });

  it('F5: full 3-stage lifecycle (0 receipts -> partial 4/10 receipt -> full 10/10 hides Tạo phiếu nhận)', async () => {
    const onCreateDelivery = vi.fn().mockResolvedValue({});
    const procurements = [
      {
        id: 'proc-full',
        code: 'NM-20',
        batchName: 'Đơn nhập mua Tivi 65 inch - 29/12/2026',
        supplierId: 'sup-1',
        assigneeId: 'user-1',
        deliveryDestinationType: 'DIRECT_TO_SITE',
        destinationLocationNodeId: 'loc-a',
        items: [{ allocationId: 'al-1', productId: 'p-1', productName: 'Tivi 65 inch', qty: 10 }]
      }
    ];

    // Stage 1: Newly created from Step 1 (0 receipts)
    const { rerender } = render(
      wrap(
        <Step2DeliveryPanel
          project={PROJECT}
          procurements={procurements}
          deliveries={[]}
          allocations={[]}
          products={[]}
          partners={PARTNERS}
          locations={LOCATIONS}
          users={[LEADER]}
          onCreateDelivery={onCreateDelivery}
          onUpdateDelivery={vi.fn()}
          onAddDeliveryFile={vi.fn()}
        />
      )
    );

    expect(screen.getByText('Chưa lập phiếu')).toBeInTheDocument();
    expect(screen.getByText('Chờ nhận 10 SP')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Tạo phiếu nhận/i })).toHaveLength(1);

    // Click "+ Tạo phiếu nhận" and enter partial qty = 4
    fireEvent.click(screen.getByRole('button', { name: /Tạo phiếu nhận cho đơn NM-20/i }));
    const qtyInput1 = screen.getByLabelText(/SL nhận Tivi 65 inch/i);
    expect(Number(qtyInput1.value)).toBe(10);
    fireEvent.change(qtyInput1, { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu đợt giao nhận/i }));

    await vi.waitFor(() => {
      expect(onCreateDelivery).toHaveBeenCalledWith(
        expect.objectContaining({
          procurementBatchId: 'proc-full',
          batchName: 'Phiếu nhận Đợt 1',
          status: 'in_delivery',
          items: [expect.objectContaining({ totalDeliveredQty: 4, siteReceivedQty: 4 })]
        })
      );
    });

    // Stage 2: 1 partial receipt (4/10 SP) -> auto-expanded, child has "Đã bàn giao", parent keeps "+ Tạo phiếu nhận" for remaining 6 SP
    const wave1 = {
      id: 'del-20-1',
      projectId: 'proj-1',
      code: 'GN-20-1',
      procurementBatchId: 'proc-full',
      batchName: 'Đơn nhập mua Tivi 65 inch - 29/12/2026',
      deliveryDestinationType: 'DIRECT_TO_SITE',
      locationNodeId: 'loc-a',
      assigneeId: 'user-1',
      status: 'in_delivery',
      items: [{ allocationId: 'al-1', productId: 'p-1', productName: 'Tivi 65 inch', totalDeliveredQty: 4, siteReceivedQty: 4, offsiteStoredQty: 0 }]
    };

    rerender(
      wrap(
        <Step2DeliveryPanel
          project={PROJECT}
          procurements={procurements}
          deliveries={[wave1]}
          allocations={[]}
          products={[]}
          partners={PARTNERS}
          locations={LOCATIONS}
          users={[LEADER]}
          onCreateDelivery={onCreateDelivery}
          onUpdateDelivery={vi.fn()}
          onAddDeliveryFile={vi.fn()}
        />
      )
    );

    expect(screen.getByText('Còn 6 SP chưa lập phiếu')).toBeInTheDocument();
    expect(screen.getByText('GN-20-1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Đã bàn giao/i })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Tạo phiếu nhận/i })).toHaveLength(1);

    // Stage 3: Second wave completes 10/10 SP -> "+ Tạo phiếu nhận" disappears completely
    const wave2 = {
      ...wave1,
      id: 'del-20-2',
      code: 'GN-20-2',
      items: [{ allocationId: 'al-1', productId: 'p-1', productName: 'Tivi 65 inch', totalDeliveredQty: 6, siteReceivedQty: 6, offsiteStoredQty: 0 }]
    };

    rerender(
      wrap(
        <Step2DeliveryPanel
          project={PROJECT}
          procurements={procurements}
          deliveries={[wave1, wave2]}
          allocations={[]}
          products={[]}
          partners={PARTNERS}
          locations={LOCATIONS}
          users={[LEADER]}
          onCreateDelivery={onCreateDelivery}
          onUpdateDelivery={vi.fn()}
          onAddDeliveryFile={vi.fn()}
        />
      )
    );

    expect(screen.queryByRole('button', { name: /Tạo phiếu nhận/i })).not.toBeInTheDocument();
    expect(screen.getByText('Đã lập đủ SL')).toBeInTheDocument();
  });

  it('F6: TH2/TH3 hub orders show forwarding status on parent card & in Xem chi tiết popup until forwarded to installation site', () => {
    const procurements = [
      {
        id: 'proc-hub',
        code: 'NM-HUB-01',
        batchName: 'Đơn Nồi nấu cháo qua Kho',
        supplierId: 'sup-1',
        assigneeId: 'user-1',
        deliveryDestinationType: 'COMPANY_WAREHOUSE',
        hubLocationNote: 'Kho tập kết Yên Bài',
        items: [{ allocationId: 'al-1', productId: 'p-1', productName: 'Nồi nấu cháo 100L', qty: 4 }]
      }
    ];
    const pendingForwardWave = {
      id: 'del-hub-1',
      projectId: 'proj-1',
      code: 'GN-HUB-01',
      procurementBatchId: 'proc-hub',
      batchName: 'Phiếu nhận Đợt 1',
      deliveryDestinationType: 'COMPANY_WAREHOUSE',
      hubLocationNote: 'Kho tập kết Yên Bài',
      assigneeId: 'user-1',
      status: 'delivered',
      forwardStatus: 'pending',
      items: [{ allocationId: 'al-1', productId: 'p-1', productName: 'Nồi nấu cháo 100L', totalDeliveredQty: 4, siteReceivedQty: 4, offsiteStoredQty: 0 }]
    };

    const { rerender } = render(
      wrap(
        <Step2DeliveryPanel
          project={PROJECT}
          procurements={procurements}
          deliveries={[pendingForwardWave]}
          allocations={[]}
          products={[]}
          partners={PARTNERS}
          locations={LOCATIONS}
          users={[LEADER]}
          onCreateDelivery={vi.fn()}
          onUpdateDelivery={vi.fn()}
          onAddDeliveryFile={vi.fn()}
        />
      )
    );

    // Chưa chuyển từ kho -> hiện "Đã nhận tại kho" + pill "Chờ chuyển về điểm LĐ (0/1 phiếu)", không hiện "Đã nhận đủ"
    expect(screen.getByText('Đã nhận tại kho')).toBeInTheDocument();
    expect(screen.queryByText('Đã nhận đủ')).not.toBeInTheDocument();
    expect(screen.getByText(/Chờ chuyển về điểm LĐ \(0\/1 phiếu\)/i)).toBeInTheDocument();

    // Mở popup Xem chi tiết -> hiện trạng thái "Chưa chuyển về điểm LĐ" + nút "Chuyển hàng"
    fireEvent.click(screen.getByRole('button', { name: /Xem chi tiết đơn NM-HUB-01/i }));
    expect(screen.getByText('Chưa chuyển về điểm LĐ')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Chuyển hàng$/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Đóng chi tiết đơn giao nhận/i }));

    // Sau khi đã chuyển xong về điểm lắp đặt -> hiện "Đã nhận đủ" + "Đã chuyển đến điểm LĐ"
    rerender(
      wrap(
        <Step2DeliveryPanel
          project={PROJECT}
          procurements={procurements}
          deliveries={[{ ...pendingForwardWave, forwardStatus: 'delivered', forwardLocationNodeId: 'loc-a' }]}
          allocations={[]}
          products={[]}
          partners={PARTNERS}
          locations={LOCATIONS}
          users={[LEADER]}
          onCreateDelivery={vi.fn()}
          onUpdateDelivery={vi.fn()}
          onAddDeliveryFile={vi.fn()}
        />
      )
    );

    expect(screen.getByText('Đã nhận đủ')).toBeInTheDocument();
    expect(screen.getByText('Đã chuyển đến điểm LĐ')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Xem chi tiết đơn NM-HUB-01/i }));
    expect(screen.getByText('Đã chuyển về điểm LĐ')).toBeInTheDocument();
    expect(screen.getByText('Điểm trường A')).toBeInTheDocument();
  });
});
