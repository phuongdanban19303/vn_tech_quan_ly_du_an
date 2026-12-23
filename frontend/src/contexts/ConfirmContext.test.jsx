import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmProvider, useConfirm } from './ConfirmContext.jsx';

function DeleteButtonHarness({ onDelete }) {
  const confirm = useConfirm();
  const handleClick = async () => {
    const ok = await confirm({
      title: 'Xác nhận xóa',
      message: 'Xóa mục "ABC"?'
    });
    if (ok) onDelete();
  };
  return <button type="button" onClick={handleClick}>Xóa ABC</button>;
}

describe('ConfirmContext: modal xác nhận trước khi xóa', () => {
  it('bấm Hủy thì KHÔNG gọi hàm xóa', async () => {
    const onDelete = vi.fn();
    render(
      <ConfirmProvider>
        <DeleteButtonHarness onDelete={onDelete} />
      </ConfirmProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Xóa ABC' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Xóa mục "ABC"?')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('bấm Xác nhận xóa thì gọi hàm xóa', async () => {
    const onDelete = vi.fn();
    render(
      <ConfirmProvider>
        <DeleteButtonHarness onDelete={onDelete} />
      </ConfirmProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Xóa ABC' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận xóa' }));
    await waitFor(() => expect(onDelete).toHaveBeenCalledTimes(1));
  });
});
