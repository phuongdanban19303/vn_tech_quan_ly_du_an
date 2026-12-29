import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AuthProvider } from '../contexts/AuthContext.jsx';
import { FileViewerProvider } from '../contexts/FileViewerContext.jsx';
import Step2DeliveryPanel from '../components/Fulfillment/Step2DeliveryPanel.jsx';
import Step5AcceptancePanel from '../components/Fulfillment/Step5AcceptancePanel.jsx';
import Step3DocumentChecklist from '../components/Bidding/Step3DocumentChecklist.jsx';
import { createDataStore } from '../services/dataStore.js';

const LEADER = { id: 'u1', fullName: 'Leader A', systemRole: 'LEADER', active: true };
const STAFF = { id: 'u2', fullName: 'Staff B', systemRole: 'STAFF', active: true };
const USERS = [LEADER, STAFF];

function wrap(ui) {
  return (
    <AuthProvider currentUser={LEADER}>
      <FileViewerProvider onOpenFile={() => {}}>
        {ui}
      </FileViewerProvider>
    </AuthProvider>
  );
}

describe('API Efficiency & Assignment Persistence Parity', () => {
  it('Step2DeliveryPanel supports inline reassignment and hides legacy hub distribution flow per SPEC-022', () => {
    const onCreateDelivery = vi.fn();
    const onBulkImportDeliveries = vi.fn().mockResolvedValue([]);
    const onUpdateDelivery = vi.fn().mockResolvedValue({});

    const project = { id: 'proj-1', code: 'P1', name: 'Dự án 1' };
    const locations = [
      { id: 'loc-1', projectId: 'proj-1', code: 'L1', name: 'Điểm 1', active: true },
      { id: 'loc-2', projectId: 'proj-1', code: 'L2', name: 'Điểm 2', active: true }
    ];
    const allocations = [
      {
        id: 'al-1',
        projectId: 'proj-1',
        productId: 'prod-1',
        totalQty: 10,
        siteAllocations: [
          { locationNodeId: 'loc-1', qty: 6 },
          { locationNodeId: 'loc-2', qty: 4 }
        ]
      }
    ];
    const procurements = [
      {
        id: 'proc-1',
        projectId: 'proj-1',
        code: 'NM-P1-01',
        batchName: 'Lô TV',
        status: 'received',
        assigneeId: 'u1',
        requiresInstallation: true,
        items: [{ allocationId: 'al-1', qty: 10 }]
      }
    ];
    const deliveries = [
      {
        id: 'del-1',
        projectId: 'proj-1',
        code: 'GN-P1-01',
        batchName: 'Lô đã có',
        assigneeId: 'u1',
        locationNodeId: 'loc-1',
        status: 'in_delivery',
        items: [],
        handoverReceiptFiles: []
      }
    ];

    render(
      wrap(
        <Step2DeliveryPanel
          project={project}
          procurements={procurements}
          deliveries={deliveries}
          allocations={allocations}
          products={[{ id: 'prod-1', name: 'TV 65', unit: 'Chiếc' }]}
          locations={locations}
          users={USERS}
          onCreateDelivery={onCreateDelivery}
          onBulkImportDeliveries={onBulkImportDeliveries}
          onUpdateDelivery={onUpdateDelivery}
          onAddDeliveryFile={vi.fn()}
        />
      )
    );

    // Inline reassignment by Leader triggers 1 PATCH with new assigneeId
    const assigneeSelect = screen.getByLabelText('Phụ trách giao nhận GN-P1-01');
    fireEvent.change(assigneeSelect, { target: { value: 'u2' } });
    expect(onUpdateDelivery).toHaveBeenCalledTimes(1);
    expect(onUpdateDelivery).toHaveBeenCalledWith('del-1', { assigneeId: 'u2' });

    // Legacy "Phân phát lô này" flow removed per SPEC-022
    expect(screen.queryByRole('button', { name: /Phân phát lô này/i })).not.toBeInTheDocument();
  });

  it('Step5AcceptancePanel commits stakeholderNotes only on blur (not per keystroke)', () => {
    const onUpdateMeta = vi.fn().mockResolvedValue({});
    const dossier = {
      id: 'acc-1',
      projectId: 'proj-1',
      assigneeId: null,
      assigneeRole: 'NGUOI_PHU_TRACH_DA',
      stakeholderNotes: '',
      acceptanceStatus: 'in_progress',
      documents: []
    };

    render(
      wrap(
        <Step5AcceptancePanel
          dossier={dossier}
          users={USERS}
          procurements={[]}
          deliveries={[]}
          constructions={[]}
          onUpdateMeta={onUpdateMeta}
          onAddDoc={vi.fn()}
          onUploadFile={vi.fn()}
          onUpdateDocStatus={vi.fn()}
          onCompleteAcceptance={vi.fn()}
        />
      )
    );

    const input = screen.getByPlaceholderText(/Chủ đầu tư, BGH nhà trường/i);
    fireEvent.change(input, { target: { value: 'A' } });
    fireEvent.change(input, { target: { value: 'AB' } });
    fireEvent.change(input, { target: { value: 'ABC' } });
    expect(onUpdateMeta).not.toHaveBeenCalled();

    fireEvent.blur(input);
    expect(onUpdateMeta).toHaveBeenCalledTimes(1);
    expect(onUpdateMeta).toHaveBeenCalledWith({ stakeholderNotes: 'ABC' });
  });

  it('Step3DocumentChecklist shows blank unassigned option so selecting first user triggers onChange', () => {
    const onUpdateDocConfig = vi.fn();
    const step3 = {
      assigneeId: 'u1',
      requiredDocuments: [
        {
          id: 'doc-1',
          name: 'Hồ sơ pháp lý',
          isRequired: true,
          ownerId: null,
          targetDueAt: null,
          status: 'missing',
          files: []
        }
      ]
    };

    render(
      wrap(
        <Step3DocumentChecklist
          step3={step3}
          docStatuses={[]}
          users={USERS}
          onUpdateDocConfig={onUpdateDocConfig}
          onUploadDocFile={vi.fn()}
          onRemoveDocFile={vi.fn()}
          onReviewDoc={vi.fn()}
          onUnlockDoc={vi.fn()}
          onAddCustomDoc={vi.fn()}
        />
      )
    );

    const select = screen.getByLabelText('Người phụ trách Hồ sơ pháp lý');
    expect(select.value).toBe('');
    fireEvent.change(select, { target: { value: 'u1' } });
    expect(onUpdateDocConfig).toHaveBeenCalledWith('doc-1', { ownerId: 'u1' });
  });

  it('dataStore mergeSlice (global) and upsertEntity preserve assignments without extra GETs', () => {
    const store = createDataStore({ empty: true });
    store.mergeSlice({
      users: USERS,
      projects: [{ id: 'proj-1', code: 'P1', name: 'P1', memberIds: ['u1'] }],
      procurements: [{ id: 'proc-1', projectId: 'proj-1', code: 'NM-1', assigneeId: 'u2' }],
      deliveries: [{ id: 'del-1', projectId: 'proj-1', code: 'GN-1', assigneeId: 'u2' }],
      constructions: [],
      acceptances: [{ id: 'acc-1', projectId: 'proj-1', assigneeId: 'u2' }]
    });

    expect(store.getState().procurements).toHaveLength(1);
    expect(store.getState().acceptances[0].assigneeId).toBe('u2');

    store.upsertEntity('projects', { id: 'proj-1', code: 'P1', name: 'P1', memberIds: ['u1', 'u2'] });
    expect(store.getState().projects[0].memberIds).toEqual(['u1', 'u2']);

    store.upsertEntity('bidPackages', {
      id: 'bid-1',
      code: 'B1',
      step3: { requiredDocuments: [{ id: 'd1', ownerId: 'u2' }] }
    });
    expect(store.getState().bidPackages[0].step3.documents[0].ownerId).toBe('u2');
  });

  it('Step2DeliveryPanel shows deliveries directly without legacy hub distribution badges per SPEC-022', () => {
    const project = { id: 'proj-1', code: 'P1', name: 'Dự án 1' };
    const locations = [
      { id: 'loc-1', projectId: 'proj-1', code: 'L1', name: 'Điểm 1', active: true },
      { id: 'loc-2', projectId: 'proj-1', code: 'L2', name: 'Điểm 2', active: true }
    ];
    const allocations = [
      {
        id: 'al-1',
        projectId: 'proj-1',
        productId: 'prod-1',
        totalQty: 10,
        siteAllocations: [
          { locationNodeId: 'loc-1', qty: 6 },
          { locationNodeId: 'loc-2', qty: 4 }
        ]
      }
    ];
    const procurements = [
      {
        id: 'proc-done',
        projectId: 'proj-1',
        code: 'NM-DONE',
        batchName: 'Lô đã chia đủ',
        status: 'received',
        assigneeId: 'u1',
        items: [{ allocationId: 'al-1', qty: 10 }]
      },
      {
        id: 'proc-part',
        projectId: 'proj-1',
        code: 'NM-PART',
        batchName: 'Lô còn dư',
        status: 'received',
        assigneeId: 'u1',
        items: [{ allocationId: 'al-1', qty: 10 }]
      }
    ];
    const deliveries = [
      {
        id: 'del-done',
        projectId: 'proj-1',
        code: 'GN-01',
        procurementBatchId: 'proc-done',
        batchName: 'Lô đã chia đủ',
        assigneeId: 'u1',
        locationNodeId: 'loc-1',
        status: 'scheduled',
        items: [{ allocationId: 'al-1', totalDeliveredQty: 10 }],
        handoverReceiptFiles: []
      },
      {
        id: 'del-part',
        projectId: 'proj-1',
        code: 'GN-02',
        procurementBatchId: 'proc-part',
        batchName: 'Lô còn dư',
        assigneeId: 'u1',
        locationNodeId: 'loc-1',
        status: 'scheduled',
        items: [{ allocationId: 'al-1', totalDeliveredQty: 6 }],
        handoverReceiptFiles: []
      }
    ];

    render(
      wrap(
        <Step2DeliveryPanel
          project={project}
          procurements={procurements}
          deliveries={deliveries}
          allocations={allocations}
          products={[{ id: 'prod-1', name: 'TV 65', unit: 'Chiếc' }]}
          locations={locations}
          users={USERS}
          onCreateDelivery={vi.fn()}
          onBulkImportDeliveries={vi.fn()}
          onUpdateDelivery={vi.fn()}
          onAddDeliveryFile={vi.fn()}
        />
      )
    );

    for (const btn of screen.getAllByRole('button', { name: /Mở các đợt giao của đơn/i })) {
      fireEvent.click(btn);
    }
    expect(screen.getByText(/GN-01/i)).toBeInTheDocument();
    expect(screen.getByText(/GN-02/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Phân phát phần còn lại/i })).not.toBeInTheDocument();
  });

  it('Step2DeliveryPanel allows uploading Biên bản bàn giao both during creation and on delivery cards', async () => {
    const onCreateDelivery = vi.fn().mockResolvedValue({});
    const onAddDeliveryFile = vi.fn().mockResolvedValue({});
    const project = { id: 'proj-1', code: 'P1', name: 'Dự án 1' };
    const locations = [{ id: 'loc-1', projectId: 'proj-1', code: 'L1', name: 'Điểm 1', levelType: 'FACILITY', active: true }];
    const deliveries = [
      {
        id: 'del-1',
        projectId: 'proj-1',
        code: 'GN-P1-01',
        batchName: 'Lô TV',
        assigneeId: 'u1',
        locationNodeId: 'loc-1',
        plannedDeliveryAt: '2026-12-24',
        status: 'scheduled',
        items: [{ allocationId: 'al-1', productId: 'p1', productName: 'Tivi 65 inch', totalDeliveredQty: 5, siteReceivedQty: 5, offsiteStoredQty: 0 }],
        handoverReceiptFiles: []
      }
    ];

    render(
      wrap(
        <Step2DeliveryPanel
          project={project}
          procurements={[
            {
              id: 'proc-create',
              projectId: 'proj-1',
              code: 'NM-CREATE',
              batchName: 'Lô mới có BB',
              deliveryDestinationType: 'DIRECT_TO_SITE',
              destinationLocationNodeId: 'loc-1',
              items: [{ productId: 'p-1', productName: 'Thiết bị A', qty: 2 }]
            }
          ]}
          deliveries={deliveries}
          allocations={[]}
          products={[]}
          locations={locations}
          users={USERS}
          onCreateDelivery={onCreateDelivery}
          onBulkImportDeliveries={vi.fn()}
          onUpdateDelivery={vi.fn()}
          onAddDeliveryFile={onAddDeliveryFile}
        />
      )
    );

    // Không hiển thị pill "Lên lịch giao", "Đang giao hàng" hoặc các note chi tiết (Ngày giao, Tại điểm nhận, Có LĐ) bên ngoài
    expect(screen.queryByText(/Lên lịch giao|Đang giao hàng/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Chuyển tiếp:/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Ngày giao:/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Tại điểm nhận:/i)).not.toBeInTheDocument();
    expect(screen.getByText(/CP giao nhận:/i)).toBeInTheDocument();

    // Mặc định đóng dropdown: không hiển thị khung Biên bản bàn giao hay Xem chi tiết SP bên ngoài
    expect(screen.queryByRole('button', { name: /Xem chi tiết SP/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Mở chi tiết đợt giao nhận GN-P1-01/i }));
    expect(screen.getByText(/24\/12\/2026/)).toBeInTheDocument();

    // Upload on expanded card
    fireEvent.click(screen.getByRole('button', { name: /Biên bản bàn giao/i }));
    const cardInput = document.querySelector('input[type="file"][multiple]');
    const cardFile = new File(['hello'], 'bien-ban-ban-giao-diem1.pdf', { type: 'application/pdf' });
    fireEvent.change(cardInput, { target: { files: [cardFile] } });
    await waitFor(() => expect(onAddDeliveryFile).toHaveBeenCalledTimes(1));
    expect(onAddDeliveryFile.mock.calls[0][1].fileName).toBe('bien-ban-ban-giao-diem1.pdf');

    // Mở Popup Xem chi tiết đợt giao nhận bằng icon mắt
    fireEvent.click(screen.getByRole('button', { name: /Xem chi tiết đợt giao nhận GN-P1-01/i }));
    expect(screen.getByText(/Chi tiết Đợt Giao nhận — GN-P1-01/i)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Đã nhận/i }).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: /^Đóng$/i }));
    expect(screen.queryByText(/Chi tiết Đợt Giao nhận — GN-P1-01/i)).not.toBeInTheDocument();

    // Upload inside Create Delivery modal opened from parent order card
    fireEvent.click(screen.getByRole('button', { name: /Tạo phiếu nhận cho đơn NM-CREATE/i }));
    const modalFileInput = screen.getByLabelText('Tải Biên bản bàn giao khi tạo');
    const modalFile = new File(['pdf'], 'bb-ban-giao-moi.pdf', { type: 'application/pdf' });
    fireEvent.change(modalFileInput, { target: { files: [modalFile] } });
    await waitFor(() => expect(screen.getByText('bb-ban-giao-moi.pdf')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /Lưu đợt giao nhận/i }));
    await waitFor(() => expect(onCreateDelivery).toHaveBeenCalledTimes(1));
    expect(onCreateDelivery.mock.calls[0][0].handoverReceiptFiles).toHaveLength(1);
    expect(onCreateDelivery.mock.calls[0][0].handoverReceiptFiles[0].fileName).toBe('bb-ban-giao-moi.pdf');
  });

  it('Step2DeliveryPanel shows pending B1 orders with collapsible items, outer contacts from Supplier/Location, Phụ trách dropdown, and Step 2.1 CARRIER', async () => {
    const onCreateDelivery = vi.fn().mockResolvedValue({});
    const onUpdateDelivery = vi.fn().mockResolvedValue({});
    const project = { id: 'proj-1', code: 'P1', name: 'Dự án 1' };
    const locations = [
      {
        id: 'loc-1',
        projectId: 'proj-1',
        code: 'L1',
        name: 'Điểm trường A',
        levelType: 'FACILITY',
        active: true,
        contacts: [
          { contactName: 'Cô Hiệu trưởng', contactRole: 'MANAGER', phone: '0911000111' },
          { contactName: 'Bác Bảo Vệ', contactRole: 'RECEIVER', phone: '0977333444' }
        ]
      }
    ];
    const partners = [
      {
        id: 'sup-1',
        type: 'SUPPLIER',
        code: 'NCC-01',
        name: 'NCC Điện tử Sony',
        contacts: [
          { contactName: 'Anh Nam', contactRole: 'MANAGER', phone: '0904556677' },
          { contactName: 'Lái xe Tùng', contactRole: 'DRIVER', phone: '0988111222' }
        ],
        active: true
      },
      {
        id: 'car-1',
        type: 'CARRIER',
        code: 'VC-01',
        name: 'Nhà xe Minh Anh',
        contacts: [{ contactName: 'Anh Tuấn', contactRole: 'MANAGER', phone: '0912345678' }],
        active: true
      }
    ];
    const pendingProc = {
      id: 'proc-hub',
      projectId: 'proj-1',
      code: 'NM-01',
      batchName: 'Đơn Tivi gửi kho Cty',
      supplierId: 'sup-1',
      deliveryDestinationType: 'COMPANY_WAREHOUSE',
      destinationLocationNodeId: 'loc-1',
      hubLocationNote: 'Kho chính Công ty',
      items: [{ productId: 'p1', productCode: 'TV65', productName: 'Tivi 65', unit: 'Chiếc', qty: 10, unitPrice: 1000000 }]
    };
    const existingHubDel = {
      id: 'del-hub',
      projectId: 'proj-1',
      code: 'GN-02',
      procurementBatchId: 'proc-existing',
      batchName: 'Đơn Bàn ghế qua kho',
      deliveryDestinationType: 'COMPANY_WAREHOUSE',
      hubLocationNote: 'Kho chính Công ty',
      assigneeId: 'u1',
      status: 'delivered',
      items: [],
      handoverReceiptFiles: []
    };

    render(
      wrap(
        <Step2DeliveryPanel
          project={project}
          procurements={[pendingProc]}
          deliveries={[existingHubDel]}
          allocations={[]}
          products={[]}
          partners={partners}
          locations={locations}
          users={USERS}
          onCreateDelivery={onCreateDelivery}
          onBulkImportDeliveries={vi.fn()}
          onUpdateDelivery={onUpdateDelivery}
          onAddDeliveryFile={vi.fn()}
        />
      )
    );

    // Pending B1 order appears as a unified 0-receipt parent card; Xem chi tiết opens summary popup with B1 items
    expect(screen.getByText('NM-01')).toBeInTheDocument();
    expect(screen.getByText('Chưa lập phiếu')).toBeInTheDocument();
    expect(screen.queryByText('TV65')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Xem chi tiết đơn NM-01/i }));
    expect(screen.getByText('TV65')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Đóng chi tiết đơn giao nhận/i }));

    // Clicking "+ Tạo phiếu nhận" inherits destination & Supplier/Location contacts and creates in_delivery receipt
    fireEvent.click(screen.getByRole('button', { name: /Tạo phiếu nhận cho đơn NM-01/i }));
    fireEvent.click(screen.getByRole('button', { name: /Lưu đợt giao nhận/i }));
    await waitFor(() => expect(onCreateDelivery).toHaveBeenCalledTimes(1));
    expect(onCreateDelivery.mock.calls[0][0].deliveryDestinationType).toBe('COMPANY_WAREHOUSE');
    expect(onCreateDelivery.mock.calls[0][0].status).toBe('in_delivery');
    expect(onCreateDelivery.mock.calls[0][0].senderContactName).toBe('Lái xe Tùng');
    expect(onCreateDelivery.mock.calls[0][0].senderContactPhone).toBe('0988111222');
    expect(onCreateDelivery.mock.calls[0][0].receiverContactName).toBe('Bác Bảo Vệ');
    expect(onCreateDelivery.mock.calls[0][0].receiverContactPhone).toBe('0977333444');

    // Thanh chuyển tiếp gọn bên ngoài: Trạng thái 1 -> hiện tag "Chưa chuyển hàng về điểm lắp đặt" + nút "Chuyển hàng"
    expect(screen.getByText(/Chưa chuyển hàng về điểm lắp đặt/i)).toBeInTheDocument();
    expect(screen.queryByText(/Đơn vị \/ Người vận chuyển:/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Chuyển hàng$/i }));
    fireEvent.change(screen.getByLabelText('Đơn vị vận chuyển chuyển hàng'), { target: { value: 'car-1' } });
    fireEvent.change(screen.getByLabelText('Người phụ trách chuyển hàng'), { target: { value: 'u2' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu thông tin chuyển hàng/i }));

    await waitFor(() => expect(onUpdateDelivery).toHaveBeenCalledTimes(1));
    expect(onUpdateDelivery.mock.calls[0][1].forwardCarrierId).toBe('car-1');
    expect(onUpdateDelivery.mock.calls[0][1].forwardCarrierName).toBe('Nhà xe Minh Anh');
    expect(onUpdateDelivery.mock.calls[0][1].forwardCarrierPhone).toBe('0912345678');
    expect(onUpdateDelivery.mock.calls[0][1].forwardAssigneeId).toBe('u2');
  });

  it('Step2DeliveryPanel shows Điểm lắp đặt đích + Đã nhận after forward info is filled, and transitions to Đã giao hàng', async () => {
    const onUpdateDelivery = vi.fn().mockResolvedValue({});
    const project = { id: 'proj-1', code: 'P1', name: 'Dự án 1' };
    const locations = [
      { id: 'loc-1', projectId: 'proj-1', code: 'L1', name: 'Điểm trường A', levelType: 'FACILITY', active: true }
    ];
    const baseDelivery = {
      id: 'del-hub',
      projectId: 'proj-1',
      code: 'GN-02',
      batchName: 'Đơn Tivi qua kho',
      deliveryDestinationType: 'COMPANY_WAREHOUSE',
      hubLocationNote: 'Kho chính Công ty',
      assigneeId: 'u1',
      status: 'delivered',
      forwardLocationNodeId: 'loc-1',
      forwardCarrierName: 'Nhà xe Minh Anh',
      forwardStatus: 'pending',
      items: [],
      handoverReceiptFiles: []
    };

    const { rerender } = render(
      wrap(
        <Step2DeliveryPanel
          project={project}
          procurements={[]}
          deliveries={[baseDelivery]}
          allocations={[]}
          products={[]}
          partners={[]}
          locations={locations}
          users={USERS}
          onCreateDelivery={vi.fn()}
          onUpdateDelivery={onUpdateDelivery}
          onAddDeliveryFile={vi.fn()}
        />
      )
    );

    // Trạng thái 2: Đã điền thông tin chuyển -> hiện Điểm lắp đặt đích + nút Đã nhận (không hiện cả cục chi tiết)
    expect(screen.getByText(/Điểm lắp đặt đích:/i)).toBeInTheDocument();
    expect(screen.getByText(/Điểm trường A/i)).toBeInTheDocument();
    expect(screen.queryByText(/Đơn vị \/ Người vận chuyển:/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Đã nhận chuyển tiếp GN-02/i }));
    await waitFor(() => expect(onUpdateDelivery).toHaveBeenCalledWith('del-hub', { forwardStatus: 'delivered' }));

    // Trạng thái 3: Sau khi bấm Đã nhận -> hiện tag Đã giao hàng + Điểm lắp đặt đích
    rerender(
      wrap(
        <Step2DeliveryPanel
          project={project}
          procurements={[]}
          deliveries={[{ ...baseDelivery, forwardStatus: 'delivered' }]}
          allocations={[]}
          products={[]}
          partners={[]}
          locations={locations}
          users={USERS}
          onCreateDelivery={vi.fn()}
          onUpdateDelivery={onUpdateDelivery}
          onAddDeliveryFile={vi.fn()}
        />
      )
    );
    expect(screen.getByText(/Đã giao hàng/i)).toBeInTheDocument();
    expect(screen.getByText(/Điểm trường A/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Đã nhận chuyển tiếp GN-02/i })).not.toBeInTheDocument();

    // Edit delivery button opens modal with temp-warehouse split, note & extra cost fields
    fireEvent.click(screen.getByRole('button', { name: /Sửa đợt giao nhận GN-02/i }));
    expect(screen.getByText(/Cập nhật đợt Giao nhận \[GN-02\]/i)).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText(/Kho trường chỉ nhận được/i), { target: { value: 'Gửi tạm kho 2 ngày' } });
    fireEvent.change(screen.getByPlaceholderText(/Phí kho tạm \/ bốc xếp/i), { target: { value: 'Bốc xếp' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu cập nhật/i }));

    await waitFor(() => expect(onUpdateDelivery).toHaveBeenCalledTimes(2));
    expect(onUpdateDelivery.mock.calls[1][0]).toBe('del-hub');
    expect(onUpdateDelivery.mock.calls[1][1].offsiteWarehouseNote).toBe('Gửi tạm kho 2 ngày');
    expect(onUpdateDelivery.mock.calls[1][1].extraCosts[0].name).toBe('Bốc xếp');
  });

  it('Step2DeliveryPanel shows compact wave completion pills (Đợt 1/2, Đợt cuối · Đã giao hết, Còn thiếu SP + Giao tiếp)', () => {
    const project = { id: 'proj-1', code: 'P1', name: 'Dự án 1' };
    const locations = [
      { id: 'loc-1', projectId: 'proj-1', code: 'L1', name: 'Điểm trường A', levelType: 'FACILITY', active: true }
    ];
    const procurements = [
      {
        id: 'proc-multi',
        code: 'NM-01',
        batchName: 'Đơn Giá treo (10 chiếc)',
        deliveryDestinationType: 'DIRECT_TO_SITE',
        destinationLocationNodeId: 'loc-1',
        items: [{ allocationId: 'al-1', productId: 'p-1', productName: 'Giá treo', qty: 10 }]
      },
      {
        id: 'proc-partial',
        code: 'NM-02',
        batchName: 'Đơn Tivi (10 chiếc)',
        deliveryDestinationType: 'DIRECT_TO_SITE',
        destinationLocationNodeId: 'loc-1',
        items: [{ allocationId: 'al-2', productId: 'p-2', productName: 'Tivi 65', qty: 10 }]
      }
    ];
    const deliveries = [
      {
        id: 'del-1',
        projectId: 'proj-1',
        code: 'GN-01',
        procurementBatchId: 'proc-multi',
        batchName: 'Đợt 1 - Giá treo',
        deliveryDestinationType: 'DIRECT_TO_SITE',
        locationNodeId: 'loc-1',
        assigneeId: 'u1',
        status: 'delivered',
        items: [{ allocationId: 'al-1', productId: 'p-1', productName: 'Giá treo', totalDeliveredQty: 6, siteReceivedQty: 6, offsiteStoredQty: 0 }],
        handoverReceiptFiles: []
      },
      {
        id: 'del-2',
        projectId: 'proj-1',
        code: 'GN-02',
        procurementBatchId: 'proc-multi',
        batchName: 'Đợt 2 - Giá treo',
        deliveryDestinationType: 'DIRECT_TO_SITE',
        locationNodeId: 'loc-1',
        assigneeId: 'u1',
        status: 'delivered',
        items: [{ allocationId: 'al-1', productId: 'p-1', productName: 'Giá treo', totalDeliveredQty: 4, siteReceivedQty: 4, offsiteStoredQty: 0 }],
        handoverReceiptFiles: []
      },
      {
        id: 'del-3',
        projectId: 'proj-1',
        code: 'GN-03',
        procurementBatchId: 'proc-partial',
        batchName: 'Đợt 1 - Tivi',
        deliveryDestinationType: 'DIRECT_TO_SITE',
        locationNodeId: 'loc-1',
        assigneeId: 'u1',
        status: 'delivered',
        items: [{ allocationId: 'al-2', productId: 'p-2', productName: 'Tivi 65', totalDeliveredQty: 4, siteReceivedQty: 4, offsiteStoredQty: 0 }],
        handoverReceiptFiles: []
      },
      {
        id: 'del-4',
        projectId: 'proj-1',
        code: 'GN-04',
        procurementBatchId: 'proc-partial',
        batchName: 'Đợt 2 - Tivi',
        deliveryDestinationType: 'DIRECT_TO_SITE',
        locationNodeId: 'loc-1',
        assigneeId: 'u1',
        status: 'delivered',
        items: [{ allocationId: 'al-2', productId: 'p-2', productName: 'Tivi 65', totalDeliveredQty: 3, siteReceivedQty: 3, offsiteStoredQty: 0 }],
        handoverReceiptFiles: []
      }
    ];

    render(
      wrap(
        <Step2DeliveryPanel
          project={project}
          procurements={procurements}
          deliveries={deliveries}
          allocations={[]}
          products={[]}
          partners={[]}
          locations={locations}
          users={USERS}
          onCreateDelivery={vi.fn()}
          onUpdateDelivery={vi.fn()}
          onAddDeliveryFile={vi.fn()}
        />
      )
    );

    // SPEC-029: đơn nhiều đợt được gộp dưới thẻ cha; mở rộng cả 2 đơn để kiểm tra pill từng đợt
    fireEvent.click(screen.getByRole('button', { name: /Mở các đợt giao của đơn NM-01/i }));
    fireEvent.click(screen.getByRole('button', { name: /Mở các đợt giao của đơn NM-02/i }));

    expect(screen.getByText('Đợt 1/2')).toBeInTheDocument();
    expect(screen.getByText('Đợt cuối (2/2) · Đã giao hết')).toBeInTheDocument();
    // Với đơn giao nhiều đợt còn thiếu: Đợt 1 chỉ hiện "Đợt 1", chỉ Đợt mới nhất (Đợt 2) hiện "Đợt 2 · Còn 3 SP chưa giao"
    expect(screen.getByText('Đợt 1')).toBeInTheDocument();
    expect(screen.getByText('Đợt 2 · Còn 3 SP chưa giao')).toBeInTheDocument();
    expect(screen.getByText('Còn 3 SP chưa lập phiếu')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Tạo phiếu nhận/i })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /Tạo phiếu nhận cho đơn NM-02/i }));
    expect(screen.getByText(/Tạo đợt Giao nhận mới/i)).toBeInTheDocument();
  });
});
