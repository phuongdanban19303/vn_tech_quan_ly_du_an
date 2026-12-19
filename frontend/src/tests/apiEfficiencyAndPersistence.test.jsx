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
  it('Step2DeliveryPanel "Phân phát lô này" sends 1 bulk request instead of N individual requests and allows inline reassignment', async () => {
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
        status: 'scheduled',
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

    // Hub distribution calls onBulkImportDeliveries ONCE with 2 rows and non-colliding codes
    fireEvent.click(screen.getByRole('button', { name: /Phân phát lô này/i }));
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận phân phát \(2 điểm\)/i }));

    await waitFor(() => {
      expect(onBulkImportDeliveries).toHaveBeenCalledTimes(1);
    });
    expect(onCreateDelivery).not.toHaveBeenCalled();
    const sentRows = onBulkImportDeliveries.mock.calls[0][0];
    expect(sentRows).toHaveLength(2);
    expect(sentRows[0].code).toBe('GN-P1-02');
    expect(sentRows[1].code).toBe('GN-P1-03');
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

  it('Step2DeliveryPanel shows "Đã phân phát đủ" when 100% distributed and subtracts already-sent qty for partial batches', async () => {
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

    expect(screen.getByText('Đã phân phát đủ')).toBeTruthy();
    expect(screen.getByText(/Còn 4 ĐV chờ phân phát/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Phân phát phần còn lại/i })).toBeTruthy();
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
        status: 'scheduled',
        items: [],
        handoverReceiptFiles: []
      }
    ];

    render(
      wrap(
        <Step2DeliveryPanel
          project={project}
          procurements={[]}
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

    // Upload on existing card
    const cardInput = document.querySelector('input[type="file"][multiple]');
    const cardFile = new File(['hello'], 'bien-ban-ban-giao-diem1.pdf', { type: 'application/pdf' });
    fireEvent.change(cardInput, { target: { files: [cardFile] } });
    await waitFor(() => expect(onAddDeliveryFile).toHaveBeenCalledTimes(1));
    expect(onAddDeliveryFile.mock.calls[0][1].fileName).toBe('bien-ban-ban-giao-diem1.pdf');

    // Upload inside Create Delivery modal
    fireEvent.click(screen.getByRole('button', { name: /Tạo đợt giao nhận/i }));
    fireEvent.change(screen.getByPlaceholderText(/Lô Chăn màn bán trú/i), { target: { value: 'Lô mới có BB' } });
    const modalFileInput = screen.getByLabelText('Tải Biên bản bàn giao khi tạo');
    const modalFile = new File(['pdf'], 'bb-ban-giao-moi.pdf', { type: 'application/pdf' });
    fireEvent.change(modalFileInput, { target: { files: [modalFile] } });
    await waitFor(() => expect(screen.getByText('bb-ban-giao-moi.pdf')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /Lưu đợt giao nhận/i }));
    await waitFor(() => expect(onCreateDelivery).toHaveBeenCalledTimes(1));
    expect(onCreateDelivery.mock.calls[0][0].handoverReceiptFiles).toHaveLength(1);
    expect(onCreateDelivery.mock.calls[0][0].handoverReceiptFiles[0].fileName).toBe('bb-ban-giao-moi.pdf');
  });
});
