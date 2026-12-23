import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import ForceChangePasswordModal from './ForceChangePasswordModal.jsx';

afterEach(() => cleanup());

describe('ForceChangePasswordModal', () => {
  it('validates mismatch and calls onSubmit with any non-empty password', async () => {
    const onSubmit = vi.fn().mockResolvedValue({});
    const onLogout = vi.fn();

    render(
      <ForceChangePasswordModal
        user={{ id: 'u1', fullName: 'Phan Duy Phương' }}
        onSubmit={onSubmit}
        onLogout={onLogout}
      />
    );

    expect(screen.getByText(/Bắt buộc đổi mật khẩu lần đầu/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Mật khẩu hiện tại/i), { target: { value: '123456' } });
    fireEvent.change(screen.getByLabelText(/^Mật khẩu mới/i), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText(/Nhập lại mật khẩu mới/i), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: /Đổi mật khẩu & Tiếp tục/i }));

    expect(await screen.findByText(/không khớp/i)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Nhập lại mật khẩu mới/i), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: /Đổi mật khẩu & Tiếp tục/i }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith('123456', '1');
    });

    fireEvent.click(screen.getByRole('button', { name: /Đăng xuất/i }));
    expect(onLogout).toHaveBeenCalledTimes(1);
  });
});
