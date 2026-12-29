import React, { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth, type AppUser } from './contexts/AuthContext';
import { apiRequest } from './api/client';
import BottomTabBar, { type AppTabId } from './components/Layout/BottomTabBar';
import MobileHeader from './components/Layout/MobileHeader';
import MoreMenuDrawer from './components/Layout/MoreMenuDrawer';
import LoginPage from './pages/LoginPage';
import HomePage from './pages/HomePage';
import MyTasksPage from './pages/MyTasksPage';
import DailyTasksPage from './pages/DailyTasksPage';
import DailyDocumentsPage from './pages/DailyDocumentsPage';
import NotificationsPage, { type NotificationItem } from './pages/NotificationsPage';
import type { DailyTaskItem } from './utils/taskHelpers';

const TAB_TITLES: Record<Exclude<AppTabId, 'more'>, string> = {
  home: 'Tổng quan công việc hàng ngày',
  my_tasks: 'Việc hàng ngày của tôi',
  daily_tasks: 'Giao & nhận việc hàng ngày',
  daily_documents: 'Quản lý tài liệu & giấy tờ',
  notifications: 'Thông báo'
};

function AppShell() {
  const { user, loading, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<Exclude<AppTabId, 'more'>>('home');
  const [moreOpen, setMoreOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const [tasks, setTasks] = useState<DailyTaskItem[]>([]);
  const [users, setUsers] = useState<Array<AppUser & { active?: boolean }>>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const loadCoreData = useCallback(async () => {
    if (!user) return;
    setSyncing(true);
    try {
      const [taskList, notifList, userList] = await Promise.all([
        apiRequest<DailyTaskItem[]>('/api/daily-tasks'),
        apiRequest<NotificationItem[]>('/api/notifications'),
        apiRequest<Array<AppUser & { active?: boolean }>>('/api/users').catch(() => [])
      ]);
      setTasks(Array.isArray(taskList) ? taskList : []);
      setNotifications(Array.isArray(notifList) ? notifList : []);
      setUsers(Array.isArray(userList) ? userList : []);
    } catch {
      // Errors handled gracefully
    } finally {
      setSyncing(false);
    }
  }, [user]);

  useEffect(() => {
    loadCoreData();
  }, [loadCoreData]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-xs text-slate-500">
        Đang tải ứng dụng VN Tech...
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleTabChange = (tab: AppTabId) => {
    if (tab === 'more') {
      setMoreOpen(true);
      return;
    }
    setActiveTab(tab);
  };

  const handleUpdateTask = async (id: string, patch: Record<string, unknown>) => {
    await apiRequest(`/api/daily-tasks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch)
    });
    await loadCoreData();
  };

  const handleClaimTask = async (id: string) => {
    await apiRequest(`/api/daily-tasks/${id}/claim`, { method: 'POST' });
    await loadCoreData();
  };

  const handleCreateTask = async (payload: Record<string, unknown>) => {
    await apiRequest('/api/daily-tasks', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    await loadCoreData();
  };

  const handleDeleteTask = async (id: string) => {
    await apiRequest(`/api/daily-tasks/${id}`, { method: 'DELETE' });
    await loadCoreData();
  };

  const handleMarkRead = async (id: string) => {
    await apiRequest(`/api/notifications/${id}/read`, { method: 'POST' });
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  };

  const handleMarkAllRead = async () => {
    await apiRequest('/api/notifications/read-all', { method: 'POST' });
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-20">
      <MobileHeader
        title={TAB_TITLES[activeTab]}
        subtitle={user.fullName}
        user={user}
        unreadCount={unreadCount}
        onOpenNotifications={() => setActiveTab('notifications')}
        onLogout={logout}
      />

      <main className="max-w-md mx-auto p-3.5">
        {activeTab === 'home' && (
          <HomePage
            user={user}
            users={users}
            tasks={tasks}
            unreadCount={unreadCount}
            onNavigate={(t) => handleTabChange(t)}
          />
        )}
        {activeTab === 'my_tasks' && (
          <MyTasksPage
            user={user}
            users={users}
            tasks={tasks}
            onUpdateTask={handleUpdateTask}
          />
        )}
        {activeTab === 'daily_tasks' && (
          <DailyTasksPage
            user={user}
            users={users}
            tasks={tasks}
            loading={syncing}
            onRefreshTasks={loadCoreData}
            onClaimTask={handleClaimTask}
            onCreateTask={handleCreateTask}
            onUpdateTask={handleUpdateTask}
            onDeleteTask={handleDeleteTask}
          />
        )}
        {activeTab === 'daily_documents' && (
          <DailyDocumentsPage tasks={tasks} onUpdateTask={handleUpdateTask} />
        )}
        {activeTab === 'notifications' && (
          <NotificationsPage
            notifications={notifications}
            onMarkRead={handleMarkRead}
            onMarkAllRead={handleMarkAllRead}
          />
        )}
      </main>

      <BottomTabBar
        activeTab={activeTab}
        onChange={handleTabChange}
        unreadCount={unreadCount}
      />

      <MoreMenuDrawer
        open={moreOpen}
        user={user}
        unreadCount={unreadCount}
        onClose={() => setMoreOpen(false)}
        onNavigate={(t) => handleTabChange(t)}
        onLogout={logout}
      />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  );
}
