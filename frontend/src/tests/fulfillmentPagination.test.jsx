import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { AuthProvider } from '../contexts/AuthContext.jsx';
import { FileViewerProvider } from '../contexts/FileViewerContext.jsx';
import Step1ProcurementPanel from '../components/Fulfillment/Step1ProcurementPanel.jsx';
import Step2DeliveryPanel from '../components/Fulfillment/Step2DeliveryPanel.jsx';
import Step4ConstructionPanel from '../components/Fulfillment/Step4ConstructionPanel.jsx';

const LEADER = { id: 'u1', fullName: 'Nguyễn Văn Minh', systemRole: 'LEADER', active: true };
const PROJECT = { id: 'proj-1', code: 'YB04', name: 'Yên Bài 04' };
const LOCATIONS = [
  { id: 'loc-a', projectId: 'proj-1', parentId: null, code: 'DA', name: 'Điểm trường A', levelType: 'FACILITY', active: true }
];
const PARTNERS = [
  { id: 'sup-1', code: 'NCC-1', name: 'NCC A', type: 'SUPPLIER', active: true },
  { id: 'inst-1', code: 'DT-1', name: 'Đội Lắp A', type: 'INSTALLER', active: true }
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

function makeProducts(count) {
  return Array.from({ length: count }, (_, i) => ({
    id: `p-${i + 1}`,
    sku: `SP-${String(i + 1).padStart(2, '0')}`,
    code: `SP-${String(i + 1).padStart(2, '0')}`,
    name: `Thiết bị mẫu ${i + 1}`,
    unit: 'Chiếc',
    unitPriceVat: 1000000,
    requiresInstallation: true,
    active: true
  }));
}

function makeAllocations(products) {
  return products.map((p, i) => ({
    id: `alloc-${i + 1}`,
    projectId: 'proj-1',
    productId: p.id,
    locationNodeId: 'loc-a',
    totalQty: 10,
    unitPriceVat: 1000000,
    requiresInstallation: true
  }));
}

describe('Fulfillment Steps 1, 2, 3 Pagination (10 / 20 / 50)', () => {
  it('Step1ProcurementPanel paginates PO cards and product summary (10/20/50) and auto-jumps on focusTarget', () => {
    const products = makeProducts(15);
    const allocations = makeAllocations(products);
    const procurements = Array.from({ length: 15 }, (_, i) => ({
      id: `po-${i + 1}`,
      projectId: 'proj-1',
      code: `NM-${String(i + 1).padStart(2, '0')}`,
      batchName: `Đơn nhập ${i + 1}`,
      assigneeId: 'u1',
      supplierId: 'sup-1',
      orderedAt: '2026-12-20',
      status: 'ordered',
      deliveryDestinationType: 'DIRECT_TO_SITE',
      destinationLocationNodeId: 'loc-a',
      totalAmount: 10000000,
      items: [{ productId: products[i].id, allocationId: allocations[i].id, sku: products[i].sku, productName: products[i].name, unit: 'Chiếc', qty: 10, unitPrice: 1000000, lineTotal: 10000000 }],
      documents: []
    }));

    const { rerender } = render(
      wrap(
        <Step1ProcurementPanel
          project={PROJECT}
          procurements={procurements}
          allocations={allocations}
          products={products}
          partners={PARTNERS}
          locations={LOCATIONS}
          users={[LEADER]}
          onCreateProcurement={vi.fn()}
          onUpdateProcurement={vi.fn()}
          onAddProcurementFile={vi.fn()}
        />
      )
    );

    expect(screen.getByText('NM-01')).toBeInTheDocument();
    expect(screen.getByText('NM-10')).toBeInTheDocument();
    expect(screen.queryByText('NM-11')).not.toBeInTheDocument();

    const sizeSelect = screen.getByLabelText('Số dòng mỗi trang');
    expect(Array.from(sizeSelect.options).map((o) => o.value)).toEqual(['10', '20', '50']);

    fireEvent.click(screen.getByRole('button', { name: '2' }));
    expect(screen.getByText('NM-11')).toBeInTheDocument();
    expect(screen.getByText('NM-15')).toBeInTheDocument();
    expect(screen.queryByText('NM-01')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Số dòng mỗi trang'), { target: { value: '20' } });
    expect(screen.getByText('NM-01')).toBeInTheDocument();
    expect(screen.getByText('NM-15')).toBeInTheDocument();

    // Switch back to 10 and jump via focusTarget to po-12 on page 2
    fireEvent.change(screen.getByLabelText('Số dòng mỗi trang'), { target: { value: '10' } });
    expect(screen.queryByText('NM-12')).not.toBeInTheDocument();
    rerender(
      wrap(
        <Step1ProcurementPanel
          project={PROJECT}
          procurements={procurements}
          allocations={allocations}
          products={products}
          partners={PARTNERS}
          locations={LOCATIONS}
          users={[LEADER]}
          focusTarget={{ targetId: 'po-12', stamp: 1 }}
          onCreateProcurement={vi.fn()}
          onUpdateProcurement={vi.fn()}
          onAddProcurementFile={vi.fn()}
        />
      )
    );
    expect(screen.getByText('NM-12')).toBeInTheDocument();

    // View 2: Tổng hợp theo Mặt hàng (15 products -> paginated 10/page)
    fireEvent.click(screen.getByRole('button', { name: /Tổng hợp theo Mặt hàng/i }));
    expect(screen.getByText('SP-01')).toBeInTheDocument();
    expect(screen.queryByText('SP-11')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '2' }));
    expect(screen.getByText('SP-11')).toBeInTheDocument();
  });

  it('Step2DeliveryPanel paginates entries (10/20/50) and auto-jumps on focusTarget', () => {
    const products = makeProducts(15);
    const deliveries = Array.from({ length: 15 }, (_, i) => ({
      id: `del-${i + 1}`,
      projectId: 'proj-1',
      code: `GN-${String(i + 1).padStart(2, '0')}`,
      batchName: `Đợt giao ${i + 1}`,
      assigneeId: 'u1',
      locationNodeId: 'loc-a',
      deliveryDestinationType: 'DIRECT_TO_SITE',
      plannedDeliveryAt: '2026-12-22',
      status: 'delivered',
      items: [{ productId: products[i].id, productName: products[i].name, totalDeliveredQty: 5, siteReceivedQty: 5, offsiteStoredQty: 0 }],
      handoverReceiptFiles: []
    }));

    const { rerender } = render(
      wrap(
        <Step2DeliveryPanel
          project={PROJECT}
          procurements={[]}
          deliveries={deliveries}
          allocations={[]}
          products={products}
          partners={PARTNERS}
          locations={LOCATIONS}
          users={[LEADER]}
          onCreateDelivery={vi.fn()}
          onUpdateDelivery={vi.fn()}
          onAddDeliveryFile={vi.fn()}
        />
      )
    );

    expect(screen.getByText('GN-01')).toBeInTheDocument();
    expect(screen.getByText('GN-10')).toBeInTheDocument();
    expect(screen.queryByText('GN-11')).not.toBeInTheDocument();

    const sizeSelect = screen.getByLabelText('Số dòng mỗi trang');
    expect(Array.from(sizeSelect.options).map((o) => o.value)).toEqual(['10', '20', '50']);

    fireEvent.click(screen.getByRole('button', { name: '2' }));
    expect(screen.getByText('GN-14')).toBeInTheDocument();
    expect(screen.queryByText('GN-01')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Số dòng mỗi trang'), { target: { value: '50' } });
    expect(screen.getByText('GN-01')).toBeInTheDocument();
    expect(screen.getByText('GN-15')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Số dòng mỗi trang'), { target: { value: '10' } });
    expect(screen.queryByText('GN-14')).not.toBeInTheDocument();

    rerender(
      wrap(
        <Step2DeliveryPanel
          project={PROJECT}
          procurements={[]}
          deliveries={deliveries}
          allocations={[]}
          products={products}
          partners={PARTNERS}
          locations={LOCATIONS}
          users={[LEADER]}
          focusTarget={{ targetId: 'del-14', stamp: 1 }}
          onCreateDelivery={vi.fn()}
          onUpdateDelivery={vi.fn()}
          onAddDeliveryFile={vi.fn()}
        />
      )
    );
    expect(screen.getByText('GN-14')).toBeInTheDocument();
  });

  it('Step4ConstructionPanel paginates both products tab and tickets tab (10/20/50) and auto-jumps on focusTarget', () => {
    const products = makeProducts(15);
    const allocations = makeAllocations(products);
    const deliveries = [
      {
        id: 'del-1',
        code: 'GN-01',
        batchName: 'Lô 1',
        locationNodeId: 'loc-a',
        requiresInstallation: true,
        status: 'delivered',
        items: products.map((p, i) => ({
          allocationId: allocations[i].id,
          productId: p.id,
          productName: p.name,
          totalDeliveredQty: 10
        }))
      }
    ];
    const constructions = Array.from({ length: 15 }, (_, i) => ({
      id: `con-${i + 1}`,
      projectId: 'proj-1',
      code: `TC-${String(i + 1).padStart(2, '0')}`,
      workTitle: `Lắp đặt ${i + 1}`,
      assigneeId: 'u1',
      locationNodeId: 'loc-a',
      installerId: 'inst-1',
      constructionStatus: 'dang_nhan_lam',
      items: [{ allocationId: allocations[i].id, productId: products[i].id, productName: products[i].name, qty: 5, completedQty: 0 }]
    }));

    const { rerender } = render(
      wrap(
        <Step4ConstructionPanel
          project={PROJECT}
          constructions={constructions}
          procurements={[]}
          deliveries={deliveries}
          allocations={allocations}
          products={products}
          partners={PARTNERS}
          locations={LOCATIONS}
          users={[LEADER]}
          onCreateConstruction={vi.fn()}
          onUpdateConstruction={vi.fn()}
          onAddCommitmentFile={vi.fn()}
        />
      )
    );

    // Tab 1: Tổng hợp Sản phẩm cần lắp (15 -> page 1 shows 10)
    expect(screen.getByText('Thiết bị mẫu 1')).toBeInTheDocument();
    expect(screen.queryByText('Thiết bị mẫu 11')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '2' }));
    expect(screen.getByText('Thiết bị mẫu 11')).toBeInTheDocument();

    // Tab 2: Phiếu lắp đặt (15 -> page 1 shows 10)
    fireEvent.click(screen.getByRole('button', { name: /Phiếu lắp đặt \(15\)/i }));
    expect(screen.getByText('TC-01')).toBeInTheDocument();
    expect(screen.queryByText('TC-13')).not.toBeInTheDocument();

    const nav = screen.getByRole('navigation', { name: 'Phân trang' });
    fireEvent.click(within(nav).getByRole('button', { name: '2' }));
    expect(screen.getByText('TC-13')).toBeInTheDocument();

    fireEvent.click(within(screen.getByRole('navigation', { name: 'Phân trang' })).getByRole('button', { name: '1' }));
    expect(screen.queryByText('TC-13')).not.toBeInTheDocument();

    rerender(
      wrap(
        <Step4ConstructionPanel
          project={PROJECT}
          constructions={constructions}
          procurements={[]}
          deliveries={deliveries}
          allocations={allocations}
          products={products}
          partners={PARTNERS}
          locations={LOCATIONS}
          users={[LEADER]}
          focusTarget={{ targetId: 'con-13', stamp: 1 }}
          onCreateConstruction={vi.fn()}
          onUpdateConstruction={vi.fn()}
          onAddCommitmentFile={vi.fn()}
        />
      )
    );
    expect(screen.getByText('TC-13')).toBeInTheDocument();
  });
});
