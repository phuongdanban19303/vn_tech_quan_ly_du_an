import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import Step1OrderTreeModal from './Step1OrderTreeModal.jsx';

describe('SPEC-020 & SPEC-021: Step1OrderTreeModal', () => {
  it('hiển thị sơ đồ cây phân nhánh, bấm node hiện chi tiết và bấm Đi đến vị trí nhảy đúng đơn', () => {
    const onJumpToStep = vi.fn();
    const onClose = vi.fn();
    const batch = {
      id: 'proc-1',
      code: 'NM-YB04-01',
      batchName: 'Đơn Thiết bị Bảo Sơn',
      status: 'received',
      supplierId: 'sup-1',
      assigneeId: 'u-1',
      totalAmount: 1851109000,
      orderedAt: '2026-12-12',
      receivedAt: '2026-12-18',
      items: [{ productId: 'p-1', productName: 'Tivi 65 inch', qty: 10 }]
    };

    render(
      <Step1OrderTreeModal
        batch={batch}
        deliveries={[
          {
            id: 'del-1',
            procurementBatchId: 'proc-1',
            code: 'GN-01',
            batchName: 'Đợt giao MN Vân Hòa',
            locationNodeId: 'loc-1',
            assigneeId: 'u-1',
            status: 'delivered',
            items: [{ allocationId: 'a-1', productName: 'Tivi 65 inch', totalDeliveredQty: 10 }]
          }
        ]}
        constructions={[
          {
            id: 'con-1',
            deliveryBatchId: 'del-1',
            procurementBatchId: 'proc-1',
            code: 'TC-01',
            workTitle: 'Lắp đặt Tivi MN Vân Hòa',
            locationNodeId: 'loc-1',
            installerId: 'ins-1',
            assigneeId: 'u-1',
            constructionStatus: 'da_xong',
            items: [{ productId: 'p-1', productName: 'Tivi 65 inch', qty: 10, completedQty: 10 }]
          }
        ]}
        acceptance={{ acceptanceStatus: 'chua_duoc_duyet', documents: [{ id: 'f1' }] }}
        locations={[{ id: 'loc-1', name: 'MN Vân Hòa' }]}
        partners={[
          { id: 'sup-1', name: 'Bảo Sơn' },
          { id: 'ins-1', name: 'Đội Tuấn' }
        ]}
        users={[{ id: 'u-1', fullName: 'Minh Tâm' }]}
        onJumpToStep={onJumpToStep}
        onClose={onClose}
      />
    );

    expect(screen.getByText(/Sơ đồ cây đơn hàng: NM-YB04-01/i)).toBeInTheDocument();

    // Bấm vào node Giao nhận GN-01 -> Panel chi tiết chuyển sang Bước 2 Giao nhận
    fireEvent.click(screen.getByRole('button', { name: /GN-01/i }));
    const detailPanel = screen.getByTestId('tree-node-detail');
    expect(detailPanel).toHaveTextContent('Bước 2 · Giao nhận');
    expect(detailPanel).toHaveTextContent('MN Vân Hòa');

    fireEvent.click(screen.getByRole('button', { name: /Đi đến vị trí/i }));
    expect(onJumpToStep).toHaveBeenCalledWith(2, 'del-1');
    expect(onClose).toHaveBeenCalled();
  });
});
