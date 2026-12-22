import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import LoginPage, { REMEMBERED_LOGIN_ID_KEY } from './LoginPage.jsx';
import { clearJwtToken, getJwtToken, setJwtToken, JWT_STORAGE_KEY } from '../services/apiClient.js';

describe('LoginPage — Ghi nhớ đăng nhập & Bỏ mật khẩu mặc định', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    clearJwtToken();
  });

  it('không điền sẵn mật khẩu mặc định, không hiển thị gợi ý 123456 và ẩn khối tài khoản mẫu khi rỗng', () => {
    render(<LoginPage users={[]} onLogin={vi.fn()} onQuickLogin={vi.fn()} backendMode="live" />);

    expect(screen.getByLabelText(/Email hoặc Tên đăng nhập/i)).toHaveValue('');
    expect(screen.getByLabelText(/^Mật khẩu$/i)).toHaveValue('');
    expect(screen.queryByText(/Mật khẩu mặc định/i)).not.toBeInTheDocument();
    expect(screen.queryByText('123456')).not.toBeInTheDocument();
    expect(screen.queryByText(/Đăng nhập nhanh tài khoản mẫu/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Ghi nhớ đăng nhập/i)).not.toBeChecked();
  });

  it('lưu email và truyền remember=true khi tick Ghi nhớ đăng nhập, xóa email khi bỏ tick', async () => {
    const onLogin = vi.fn().mockResolvedValue(undefined);
    const { unmount } = render(
      <LoginPage users={[]} onLogin={onLogin} onQuickLogin={vi.fn()} backendMode="live" />
    );

    fireEvent.change(screen.getByLabelText(/Email hoặc Tên đăng nhập/i), {
      target: { value: 'leader@vntech.vn' }
    });
    fireEvent.change(screen.getByLabelText(/^Mật khẩu$/i), {
      target: { value: 'Secret@2026' }
    });
    fireEvent.click(screen.getByLabelText(/Ghi nhớ đăng nhập/i));
    fireEvent.click(screen.getByRole('button', { name: /^Đăng nhập$/i }));

    await waitFor(() => {
      expect(onLogin).toHaveBeenCalledWith('leader@vntech.vn', 'Secret@2026', true);
    });
    expect(window.localStorage.getItem(REMEMBERED_LOGIN_ID_KEY)).toBe('leader@vntech.vn');

    unmount();

    // Lần mở lại sau sẽ tự điền sẵn email đã nhớ và giữ checkbox đang tick
    render(<LoginPage users={[]} onLogin={onLogin} onQuickLogin={vi.fn()} backendMode="live" />);
    expect(screen.getByLabelText(/Email hoặc Tên đăng nhập/i)).toHaveValue('leader@vntech.vn');
    expect(screen.getByLabelText(/^Mật khẩu$/i)).toHaveValue('');
    expect(screen.getByLabelText(/Ghi nhớ đăng nhập/i)).toBeChecked();

    // Bỏ tick rồi đăng nhập -> xóa email đã nhớ và truyền remember=false
    fireEvent.click(screen.getByLabelText(/Ghi nhớ đăng nhập/i));
    fireEvent.change(screen.getByLabelText(/^Mật khẩu$/i), {
      target: { value: 'Secret@2026' }
    });
    fireEvent.click(screen.getByRole('button', { name: /^Đăng nhập$/i }));

    await waitFor(() => {
      expect(onLogin).toHaveBeenLastCalledWith('leader@vntech.vn', 'Secret@2026', false);
    });
    expect(window.localStorage.getItem(REMEMBERED_LOGIN_ID_KEY)).toBeNull();
  });

  it('apiClient lưu JWT vào localStorage khi remember=true và sessionStorage khi remember=false', () => {
    setJwtToken('tok-remember', true);
    expect(window.localStorage.getItem(JWT_STORAGE_KEY)).toBe('tok-remember');
    expect(window.sessionStorage.getItem(JWT_STORAGE_KEY)).toBeNull();
    expect(getJwtToken()).toBe('tok-remember');

    setJwtToken('tok-session', false);
    expect(window.localStorage.getItem(JWT_STORAGE_KEY)).toBeNull();
    expect(window.sessionStorage.getItem(JWT_STORAGE_KEY)).toBe('tok-session');
    expect(getJwtToken()).toBe('tok-session');

    clearJwtToken();
    expect(window.localStorage.getItem(JWT_STORAGE_KEY)).toBeNull();
    expect(window.sessionStorage.getItem(JWT_STORAGE_KEY)).toBeNull();
    expect(getJwtToken()).toBeNull();
  });
});
