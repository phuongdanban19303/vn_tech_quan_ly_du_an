import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import Topbar from './Topbar.jsx';

describe('Topbar', () => {
  it('hides PostgreSQL Live badge and renders Notification Bell with unread count', () => {
    const onMarkNotificationRead = vi.fn();
    const onMarkAllNotificationsRead = vi.fn();

    render(
      <Topbar
        activeProject={{ code: 'DA01', name: 'VN Tech' }}
        activeTab="dashboard"
        searchQuery=""
        onSearchChange={() => {}}
        onOpenMobileMenu={() => {}}
        currentUser={{ id: 'u1', fullName: 'Nguyễn Văn A' }}
        isLeader={false}
        backendMode="live"
        notifications={[
          {
            id: 'n1',
            eventType: 'TASK_ASSIGNED',
            title: 'Bạn được giao việc mới',
            message: 'Kiểm tra thiết bị',
            read: false,
            createdAt: '2026-12-21T08:00:00+07:00'
          }
        ]}
        unreadCount={1}
        onMarkNotificationRead={onMarkNotificationRead}
        onMarkAllNotificationsRead={onMarkAllNotificationsRead}
      />
    );

    expect(screen.queryByText(/PostgreSQL Live/i)).toBeNull();
    const bellBtn = screen.getByRole('button', { name: /Thông báo/i });
    expect(bellBtn).toBeTruthy();
    expect(screen.getByText('1')).toBeTruthy();

    fireEvent.click(bellBtn);
    expect(screen.getByText('Bạn được giao việc mới')).toBeTruthy();

    fireEvent.click(screen.getByText('Đọc tất cả'));
    expect(onMarkAllNotificationsRead).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText('Bạn được giao việc mới'));
    expect(onMarkNotificationRead).toHaveBeenCalledWith('n1');
  });

  it('renders realtime popup anchored below the Bell icon and supports dismiss', () => {
    const onDismissPopup = vi.fn();
    render(
      <Topbar
        activeProject={{ code: 'DA01', name: 'VN Tech' }}
        activeTab="dashboard"
        searchQuery=""
        onSearchChange={() => {}}
        onOpenMobileMenu={() => {}}
        currentUser={{ id: 'u1', fullName: 'Nguyễn Văn A' }}
        backendMode="live"
        popupNotif={{
          id: 'n2',
          eventType: 'DUE_1H',
          title: 'Sắp đến hạn (còn 1 giờ)',
          message: 'Nộp báo cáo ngày'
        }}
        onDismissPopup={onDismissPopup}
      />
    );

    expect(screen.getByText('Sắp đến hạn (còn 1 giờ)')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Đóng thông báo' }));
    expect(onDismissPopup).toHaveBeenCalledTimes(1);
  });
});
