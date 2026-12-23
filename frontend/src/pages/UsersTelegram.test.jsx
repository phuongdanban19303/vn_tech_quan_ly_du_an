import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { ToastProvider } from '../contexts/ToastContext.jsx';
import UsersPage from './UsersPage.jsx';

afterEach(() => {
  cleanup();
});

describe('UsersPage Telegram Integration', () => {
  it('renders @username Telegram badge, edits telegramUsername, and sends test message as Leader', async () => {
    const onUpdateUser = vi.fn().mockResolvedValue({});
    const onFetchTelegramStatus = vi.fn().mockResolvedValue({
      enabled: true,
      ready: true,
      tokenConfigured: true,
      groupConfigured: true,
      groupChatId: '-100999888',
      linkedUsersCount: 1,
      chatLinkedCount: 1,
      totalActiveUsers: 2
    });
    const onSendTelegramTest = vi.fn().mockResolvedValue({ sent: true });

    const users = [
      {
        id: 'u-1',
        fullName: 'Nguyễn Văn Minh',
        phone: '0901234567',
        email: 'admin@yb04.vn',
        systemRole: 'LEADER',
        telegramUsername: 'minh_yb04',
        telegramChatId: '112233'
      }
    ];

    render(
      <ToastProvider>
        <UsersPage
          users={users}
          isLeader={true}
          onAddUser={vi.fn()}
          onUpdateUser={onUpdateUser}
          onFetchTelegramStatus={onFetchTelegramStatus}
          onSendTelegramTest={onSendTelegramTest}
        />
      </ToastProvider>
    );

    expect(screen.getByText('@minh_yb04')).toBeTruthy();
    expect(screen.getByText('Đã liên kết Bot')).toBeTruthy();
    expect(await screen.findByText('Bot đang bật')).toBeTruthy();
    expect(screen.getByText('-100999888')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Sửa/i }));
    const tgInput = screen.getByLabelText('Username Telegram');
    const chatIdInput = screen.getByLabelText('Telegram Chat ID');
    fireEvent.change(tgInput, { target: { value: '@Minh_Updated' } });
    fireEvent.change(chatIdInput, { target: { value: '99887766' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu nhân sự/i }));

    await waitFor(() => {
      expect(onUpdateUser).toHaveBeenCalledWith('u-1', expect.objectContaining({
        telegramUsername: '@Minh_Updated',
        telegramChatId: '99887766'
      }));
    });

    const testMsgInput = screen.getByLabelText('Nội dung tin nhắn thử nghiệm Telegram');
    fireEvent.change(testMsgInput, { target: { value: 'Xin chào Group YB04' } });
    fireEvent.click(screen.getByRole('button', { name: /Gửi tin nhắn thử tới Group/i }));

    await waitFor(() => {
      expect(onSendTelegramTest).toHaveBeenCalledWith('Xin chào Group YB04');
    });
  });
});
