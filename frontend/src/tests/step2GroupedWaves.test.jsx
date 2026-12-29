import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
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

describe('SPEC-029: Auto Step 2 Delivery from Step 1 & Grouped Sub-Waves in Step 2', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('F1: dataStore.addProcurement automatically creates 1 default scheduled Step 2 delivery with 100% items', () => {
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
    expect(linkedDeliveries).toHaveLength(1);
    expect(linkedDeliveries[0].code).toBe('GN-AUTO-01');
    expect(linkedDeliveries[0].status).toBe('scheduled');
    expect(linkedDeliveries[0].batchName).toBe('Đơn nhập mua Bàn ghế mới');
    expect(linkedDeliveries[0].locationNodeId).toBe(leafLoc.id);
    expect(linkedDeliveries[0].items).toHaveLength(1);
    expect(linkedDeliveries[0].items[0].totalDeliveredQty).toBe(12);
    expect(linkedDeliveries[0].items[0].siteReceivedQty).toBe(12);

    // Deleting untouched procurement cleans up its draft scheduled Step 2 delivery
    store.deleteProcurement(createdProc.id);
    expect(store.getState().deliveries.some((d) => d.procurementBatchId === createdProc.id)).toBe(false);
  });

  it('F2: buildStep2GroupedEntries merges multi-wave deliveries into 1 parent group per Step 1 order', () => {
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
        batchName: 'Đợt 1 - Giá treo',
        status: 'delivered',
        totalDeliveryCost: 100000,
        items: [{ allocationId: 'al-1', productId: 'p-1', totalDeliveredQty: 14, siteReceivedQty: 14, offsiteStoredQty: 0 }]
      },
      {
        id: 'del-2',
        code: 'GN-02',
        procurementBatchId: 'proc-1',
        batchName: 'Đợt 2 - Giá treo',
        status: 'delivered',
        totalDeliveryCost: 50000,
        items: [{ allocationId: 'al-1', productId: 'p-1', totalDeliveredQty: 4, siteReceivedQty: 4, offsiteStoredQty: 0 }]
      },
      {
        id: 'del-3',
        code: 'GN-03',
        procurementBatchId: 'proc-2',
        batchName: 'Đơn Loa kéo (2 chiếc)',
        status: 'scheduled',
        totalDeliveryCost: 0,
        items: [{ allocationId: 'al-2', productId: 'p-2', totalDeliveredQty: 2, siteReceivedQty: 2, offsiteStoredQty: 0 }]
      }
    ];

    const groups = buildStep2GroupedEntries({ procurements, deliveries });
    expect(groups).toHaveLength(2);
    expect(groups[0].kind).toBe('group');
    expect(groups[0].waves).toHaveLength(2);
    expect(groups[0].totalOrderedQty).toBe(40);
    expect(groups[0].totalDeliveredQty).toBe(18);
    expect(groups[0].remainingQty).toBe(22);
    expect(groups[0].totalGroupCost).toBe(150000);

    expect(groups[1].kind).toBe('group');
    expect(groups[1].waves).toHaveLength(1);
    expect(groups[1].remainingQty).toBe(0);
  });

  it('F3: Step2DeliveryPanel groups multi-wave deliveries into 1 outer card, expands sub-waves inside, and opens split modal with remaining qty', () => {
    const procurements = [
      {
        id: 'proc-multi',
        code: 'NM-10',
        batchName: 'Đơn Giá treo tivi',
        assigneeId: 'user-1',
        deliveryDestinationType: 'DIRECT_TO_SITE',
        destinationLocationNodeId: 'loc-a',
        items: [{ allocationId: 'al-1', productId: 'p-1', productName: 'Giá treo tivi', unit: 'Bộ', qty: 40 }]
      },
      {
        id: 'proc-single',
        code: 'NM-11',
        batchName: 'Đơn Bàn ghế đơn 1',
        assigneeId: 'user-1',
        deliveryDestinationType: 'DIRECT_TO_SITE',
        destinationLocationNodeId: 'loc-b',
        items: [{ allocationId: 'al-2', productId: 'p-2', productName: 'Bàn ghế', unit: 'Bộ', qty: 10 }]
      }
    ];
    const deliveries = [
      {
        id: 'del-w1',
        projectId: 'proj-1',
        code: 'GN-10-1',
        procurementBatchId: 'proc-multi',
        batchName: 'Đợt 1 - Giá treo',
        deliveryDestinationType: 'DIRECT_TO_SITE',
        locationNodeId: 'loc-a',
        assigneeId: 'user-1',
        status: 'delivered',
        totalDeliveryCost: 200000,
        items: [{ allocationId: 'al-1', productId: 'p-1', productName: 'Giá treo tivi', totalDeliveredQty: 14, siteReceivedQty: 14, offsiteStoredQty: 0 }],
        handoverReceiptFiles: []
      },
      {
        id: 'del-w2',
        projectId: 'proj-1',
        code: 'GN-10-2',
        procurementBatchId: 'proc-multi',
        batchName: 'Đợt 2 - Giá treo',
        deliveryDestinationType: 'DIRECT_TO_SITE',
        locationNodeId: 'loc-b',
        assigneeId: 'user-1',
        status: 'delivered',
        totalDeliveryCost: 100000,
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
        status: 'scheduled',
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

    // Multi-wave order NM-10 shows ONE unified outer card (individual child waves hidden until expanded)
    expect(screen.getByText('NM-10')).toBeInTheDocument();
    expect(screen.getByText('Đơn Giá treo tivi')).toBeInTheDocument();
    expect(screen.getByText(/2 đợt giao/i)).toBeInTheDocument();
    expect(screen.getByText(/Còn 22 SP chưa giao/i)).toBeInTheDocument();
    expect(screen.queryByText('GN-10-1')).not.toBeInTheDocument();
    expect(screen.queryByText('GN-10-2')).not.toBeInTheDocument();

    // Single-wave order NM-11 also renders unified parent card; clicking "Xem chi tiết" opens detail popup with child GN-11
    expect(screen.getByText('NM-11')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Xem chi tiết đơn NM-11/i }));
    expect(screen.getByText(/Danh sách phiếu nhận con \(1 phiếu\)/i)).toBeInTheDocument();
    expect(screen.getByText('GN-11')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Đóng chi tiết đơn giao nhận/i }));

    // Expand multi-wave card -> renders both sub-waves inside
    fireEvent.click(screen.getByRole('button', { name: /Mở các đợt giao của đơn NM-10/i }));
    expect(screen.getByText('GN-10-1')).toBeInTheDocument();
    expect(screen.getByText('GN-10-2')).toBeInTheDocument();

    // Click "+ Tạo phiếu nhận tiếp" -> opens Create modal prefilled with NM-10 and remaining qty (22)
    fireEvent.click(screen.getAllByRole('button', { name: /\+ Tạo phiếu nhận tiếp/i })[0]);
    expect(screen.getByText(/Tạo đợt Giao nhận mới/i)).toBeInTheDocument();
    const qtyInput = screen.getByLabelText(/SL nhận Giá treo tivi/i);
    expect(Number(qtyInput.value)).toBe(22);
  });

  it('F4: auto-expands parent group when focusTarget points to a child wave inside a multi-wave order', () => {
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
        batchName: 'Đợt 1',
        deliveryDestinationType: 'DIRECT_TO_SITE',
        locationNodeId: 'loc-a',
        assigneeId: 'user-1',
        status: 'delivered',
        items: [{ allocationId: 'al-1', totalDeliveredQty: 10, siteReceivedQty: 10, offsiteStoredQty: 0 }]
      },
      {
        id: 'del-w2',
        projectId: 'proj-1',
        code: 'GN-10-2',
        procurementBatchId: 'proc-multi',
        batchName: 'Đợt 2',
        deliveryDestinationType: 'DIRECT_TO_SITE',
        locationNodeId: 'loc-b',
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
          focusTarget={{ targetId: 'del-w2', stamp: 1 }}
          onCreateDelivery={vi.fn()}
          onUpdateDelivery={vi.fn()}
          onAddDeliveryFile={vi.fn()}
        />
      )
    );

    expect(screen.getByText('GN-10-2')).toBeInTheDocument();
  });

  it('F5: hides "+ Tạo phiếu nhận tiếp" & "Đã giao hết" on scheduled wave, then shows "+ Tạo phiếu nhận tiếp" when partial qty is received', async () => {
    const onCreateDelivery = vi.fn().mockResolvedValue({});
    const procurements = [
      {
        id: 'proc-full',
        code: 'NM-20',
        batchName: 'Đơn nhập mua Tivi 65 inch - 29/12/2026',
        assigneeId: 'user-1',
        deliveryDestinationType: 'DIRECT_TO_SITE',
        destinationLocationNodeId: 'loc-a',
        items: [{ allocationId: 'al-1', productId: 'p-1', productName: 'Tivi 65 inch', qty: 10 }]
      }
    ];
    const scheduledWave = {
      id: 'del-full-1',
      projectId: 'proj-1',
      code: 'GN-20-1',
      procurementBatchId: 'proc-full',
      batchName: 'Đơn nhập mua Tivi 65 inch - 29/12/2026',
      deliveryDestinationType: 'DIRECT_TO_SITE',
      locationNodeId: 'loc-a',
      assigneeId: 'user-1',
      status: 'scheduled',
      items: [{ allocationId: 'al-1', productId: 'p-1', productName: 'Tivi 65 inch', totalDeliveredQty: 10, siteReceivedQty: 10, offsiteStoredQty: 0 }]
    };

    const { rerender } = render(
      wrap(
        <Step2DeliveryPanel
          project={PROJECT}
          procurements={procurements}
          deliveries={[scheduledWave]}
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

    expect(screen.queryByRole('button', { name: /\+ Tạo phiếu nhận tiếp/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Đã giao hết/i)).not.toBeInTheDocument();

    // Sau khi người nhận lập phiếu nhận 5/10 SP -> chuyển sang in_delivery và hiện "+ Tạo phiếu nhận tiếp"
    rerender(
      wrap(
        <Step2DeliveryPanel
          project={PROJECT}
          procurements={procurements}
          deliveries={[{
            ...scheduledWave,
            status: 'in_delivery',
            items: [{ allocationId: 'al-1', productId: 'p-1', productName: 'Tivi 65 inch', totalDeliveredQty: 5, siteReceivedQty: 5, offsiteStoredQty: 0 }]
          }]}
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

    const nextWaveBtn = screen.getByRole('button', { name: /\+ Tạo phiếu nhận tiếp/i });
    fireEvent.click(nextWaveBtn);
    const qtyInput = screen.getByLabelText(/SL nhận Tivi 65 inch/i);
    expect(Number(qtyInput.value)).toBe(5);

    fireEvent.click(screen.getByRole('button', { name: /Lưu đợt giao nhận/i }));
    await vi.waitFor(() => {
      expect(onCreateDelivery).toHaveBeenCalledWith(
        expect.objectContaining({
          procurementBatchId: 'proc-full',
          batchName: 'Đơn nhập mua Tivi 65 inch - 29/12/2026',
          items: [expect.objectContaining({ totalDeliveredQty: 5, siteReceivedQty: 5 })]
        })
      );
    });
  });

  it('F6: scheduled Step 2 order shows "Tạo phiếu nhận" in row 2 and hides "Đã nhận" until receipt is created (in_delivery)', async () => {
    const onUpdateDelivery = vi.fn().mockResolvedValue({});
    const procurements = [
      {
        id: 'proc-sched',
        code: 'NM-30',
        batchName: 'Đơn nhập mua Máy xay thịt',
        assigneeId: 'user-1',
        deliveryDestinationType: 'COMPANY_WAREHOUSE',
        hubLocationNote: 'Kho chính Công ty',
        items: [{ allocationId: 'al-1', productId: 'p-1', productName: 'Máy xay thịt', qty: 4 }]
      }
    ];
    const scheduledDel = {
      id: 'del-sched-1',
      projectId: 'proj-1',
      code: 'GN-30-1',
      procurementBatchId: 'proc-sched',
      batchName: 'Đơn nhập mua Máy xay thịt',
      deliveryDestinationType: 'COMPANY_WAREHOUSE',
      hubLocationNote: 'Kho chính Công ty',
      assigneeId: 'user-1',
      status: 'scheduled',
      items: [{ allocationId: 'al-1', productId: 'p-1', productName: 'Máy xay thịt', totalDeliveredQty: 4, siteReceivedQty: 4, offsiteStoredQty: 0 }]
    };

    const { rerender } = render(
      wrap(
        <Step2DeliveryPanel
          project={PROJECT}
          procurements={procurements}
          deliveries={[scheduledDel]}
          allocations={[]}
          products={[]}
          partners={PARTNERS}
          locations={LOCATIONS}
          users={[LEADER]}
          onCreateDelivery={vi.fn()}
          onUpdateDelivery={onUpdateDelivery}
          onAddDeliveryFile={vi.fn()}
        />
      )
    );

    expect(screen.queryByRole('button', { name: /Đã nhận/i })).not.toBeInTheDocument();
    const createReceiptBtn = screen.getByRole('button', { name: /Tạo phiếu nhận/i });
    fireEvent.click(createReceiptBtn);

    expect(screen.getByText(/Tạo phiếu nhận \[GN-30-1\]/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Lưu phiếu nhận/i }));

    await vi.waitFor(() => {
      expect(onUpdateDelivery).toHaveBeenCalledWith(
        'del-sched-1',
        expect.objectContaining({ status: 'in_delivery' })
      );
    });

    rerender(
      wrap(
        <Step2DeliveryPanel
          project={PROJECT}
          procurements={procurements}
          deliveries={[{ ...scheduledDel, status: 'in_delivery' }]}
          allocations={[]}
          products={[]}
          partners={PARTNERS}
          locations={LOCATIONS}
          users={[LEADER]}
          onCreateDelivery={vi.fn()}
          onUpdateDelivery={onUpdateDelivery}
          onAddDeliveryFile={vi.fn()}
        />
      )
    );

    expect(screen.queryByRole('button', { name: /Tạo phiếu nhận/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Mở các đợt giao của đơn NM-30/i }));
    expect(screen.getByRole('button', { name: /Đã nhận/i })).toBeInTheDocument();
  });
});
