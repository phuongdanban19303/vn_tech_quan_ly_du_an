import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import DailyDocumentsPage from './DailyDocumentsPage';

describe('SPEC-028 F6: DailyDocumentsPage (Mobile)', () => {
  it('tổng hợp giấy tờ nhận lại + tệp đính kèm, lọc Chưa nhận và bấm Đã nhận trực tiếp', async () => {
    const onUpdateTask = vi.fn().mockResolvedValue(undefined);
    render(
      <DailyDocumentsPage
        tasks={[
          {
            id: 't-1',
            title: 'Nhận chứng từ NCC',
            status: 'in_progress',
            attachments: [{ id: 'a1', fileName: 'HopDong.pdf' }],
            handoverDocs: [
              { id: 'h1', name: 'Hóa đơn đỏ', status: 'chua_nhan' },
              { id: 'h2', name: 'Biên bản giao hàng', status: 'da_nhan', receivedAt: '2026-12-28T10:00:00+07:00' }
            ]
          }
        ]}
        onUpdateTask={onUpdateTask}
      />
    );

    expect(screen.getByText('Hóa đơn đỏ')).toBeInTheDocument();
    expect(screen.getByText('HopDong.pdf')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Chưa nhận \(1\)/i }));
    expect(screen.queryByText('Biên bản giao hàng')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Đánh dấu đã nhận/i }));
    expect(onUpdateTask).toHaveBeenCalledWith(
      't-1',
      expect.objectContaining({
        handoverDocs: expect.arrayContaining([
          expect.objectContaining({ id: 'h1', status: 'da_nhan' })
        ])
      })
    );
  });
});
