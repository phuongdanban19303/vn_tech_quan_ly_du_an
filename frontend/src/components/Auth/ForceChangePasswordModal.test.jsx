import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import ForceChangePasswordModal from './ForceChangePasswordModal.jsx';

afterEach(() => cleanup());

describe('ForceChangePasswordModal', () => {
  it('does not require current password on first login, validates mismatch, and submits directly', async () => {
    const onSubmit = vi.fn().mockResolvedValue({});
    const onLogout = vi.fn();

    render(
      <ForceChangePasswordModal
        user={{ id: 'u1', fullName: 'Phan Duy Phương', mustChangePassword: true }}
        onSubmit={onSubmit}
        onLogout={onLogout}
      />
    );

    expect(screen.getByText(/Bắt buộc đổi mật khẩu lần đầu/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Mật khẩu hiện tại/i)).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^Mật khẩu mới/i), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText(/Nhập lại mật khẩu mới/i), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: /Đổi mật khẩu & Tiếp tục/i }));

    expect(await screen.findByText(/không khớp/i)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Nhập lại mật khẩu mới/i), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: /Đổi mật khẩu & Tiếp tục/i }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith('', '1');
    });

    fireEvent.click(screen.getByRole('button', { name: /Đăng xuất/i }));
    expect(onLogout).toHaveBeenCalledTimes(1);
  });

  it('requires current password when requireCurrentPassword is true', async () => {
    const onSubmit = vi.fn().mockResolvedValue({});

    render(
      <ForceChangePasswordModal
        user={{ id: 'u1', fullName: 'Phan Duy Phương', mustChangePassword: false }}
        requireCurrentPassword={true}
        onSubmit={onSubmit}
        onLogout={vi.fn()}
      />
    );

    expect(screen.getByLabelText(/Mật khẩu hiện tại/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^Mật khẩu mới/i), { target: { value: 'abc' } });
    fireEvent.change(screen.getByLabelText(/Nhập lại mật khẩu mới/i), { target: { value: 'abc' } });
    fireEvent.click(screen.getByRole('button', { name: /Đổi mật khẩu & Tiếp tục/i }));

    expect(await screen.findByText(/Vui lòng nhập mật khẩu hiện tại/i)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
