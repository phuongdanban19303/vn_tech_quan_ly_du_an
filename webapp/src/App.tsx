import React, { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth, type AppUser } from './contexts/AuthContext';
import { apiRequest } from './api/client';
import BottomTabBar, { type AppTabId } from './components/Layout/BottomTabBar';
import MobileHeader from './components/Layout/MobileHeader';
import MoreMenuDrawer from './components/Layout/MoreMenuDrawer';
import TaskFormModal from './components/DailyTasks/TaskFormModal';
import LoginPage from './pages/LoginPage';
import HomePage from './pages/HomePage';
import TicketsPage from './pages/TicketsPage';
import MyTasksPage from './pages/MyTasksPage';
import DailyTasksPage from './pages/DailyTasksPage';
import DailyDocumentsPage from './pages/DailyDocumentsPage';
import NotificationsPage, { type NotificationItem } from './pages/NotificationsPage';
import type { AttachmentItem, DailyTaskItem } from './utils/taskHelpers';
import { type DailyTicketItem, getLinkedTasksForTicket } from './utils/ticketHelpers';

const TAB_TITLES: Record<Exclude<AppTabId, 'more'>, string> = {
  home: 'Tổng quan công việc hàng ngày',
  tickets: 'Tổng hợp Ticket Hàng ngày',
  my_tasks: 'Việc hàng ngày của tôi',
  daily_tasks: 'Giao & nhận việc hàng ngày',
  daily_documents: 'Quản lý tài liệu & giấy tờ',
  notifications: 'Thông báo'
};

function normalizeNotificationsResponse(raw: unknown): NotificationItem[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as { items?: unknown[] }).items)
    ? (raw as { items: unknown[] }).items
    : [];
  return list
    .filter((item): item is NotificationItem => Boolean(item && typeof item === 'object'))
    .map((item) => {
      const isRead = Boolean(item.isRead ?? item.read);
      return { ...item, isRead, read: isRead };
    });
}

function AppShell() {
  const { user, loading, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<Exclude<AppTabId, 'more'>>('home');
  const [moreOpen, setMoreOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const [tasks, setTasks] = useState<DailyTaskItem[]>([]);
  const [tickets, setTickets] = useState<DailyTicketItem[]>([]);
  const [users, setUsers] = useState<Array<AppUser & { active?: boolean }>>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const [highlightTicketId, setHighlightTicketId] = useState('');
  const [creatingFromTicket, setCreatingFromTicket] = useState<DailyTicketItem | null>(null);
  const [viewingTaskFromTicket, setViewingTaskFromTicket] = useState<DailyTaskItem | null>(null);

  const loadCoreData = useCallback(async () => {
    if (!user) return;
    setSyncing(true);
    try {
      const [taskList, ticketList, notifRes, userList] = await Promise.all([
        apiRequest<DailyTaskItem[]>('/api/daily-tasks'),
        apiRequest<DailyTicketItem[]>('/api/daily-tickets').catch(() => []),
        apiRequest<unknown>('/api/notifications').catch(() => []),
        apiRequest<Array<AppUser & { active?: boolean }>>('/api/users').catch(() => [])
      ]);
      setTasks(Array.isArray(taskList) ? taskList : []);
      setTickets(Array.isArray(ticketList) ? ticketList : []);
      setNotifications(normalizeNotificationsResponse(notifRes));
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

  const unreadCount = notifications.filter((n) => !(n.isRead ?? n.read)).length;
  const pendingTicketCount = tickets.filter(
    (tk) => !tk.convertedTaskId && getLinkedTasksForTicket(tk, tasks).length === 0
  ).length;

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

  const handleCreateTicket = async (payload: {
    content: string;
    attachments: AttachmentItem[];
    mentionedUserIds: string[];
  }) => {
    await apiRequest('/api/daily-tickets', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    await loadCoreData();
  };

  const handleUpdateTicket = async (
    id: string,
    payload: {
      content: string;
      attachments: AttachmentItem[];
      mentionedUserIds: string[];
    }
  ) => {
    await apiRequest(`/api/daily-tickets/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload)
    });
    await loadCoreData();
  };

  const handleDeleteTicket = async (id: string) => {
    await apiRequest(`/api/daily-tickets/${id}`, { method: 'DELETE' });
    await loadCoreData();
  };

  const handleMarkRead = async (id: string) => {
    await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH', body: JSON.stringify({}) });
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true, read: true } : n)));
  };

  const handleMarkAllRead = async () => {
    await apiRequest('/api/notifications/read-all', { method: 'POST' });
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true, read: true })));
  };

  const handleSelectNotification = (item: NotificationItem) => {
    if (item.targetType === 'daily_ticket') {
      setHighlightTicketId(item.targetId || '');
      setActiveTab('tickets');
    } else if (item.targetType === 'daily_task' || item.targetType === 'DAILY') {
      setActiveTab('my_tasks');
    }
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
        {activeTab === 'tickets' && (
          <TicketsPage
            user={user}
            users={users}
            tickets={tickets}
            tasks={tasks}
            highlightTicketId={highlightTicketId}
            onCreateTicket={handleCreateTicket}
            onUpdateTicket={handleUpdateTicket}
            onDeleteTicket={handleDeleteTicket}
            onCreateTaskFromTicket={(ticket) => setCreatingFromTicket(ticket)}
            onOpenTaskDetail={(task) => setViewingTaskFromTicket(task)}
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
            onSelectNotification={handleSelectNotification}
          />
        )}
      </main>

      <TaskFormModal
        open={Boolean(creatingFromTicket)}
        mode="create"
        sourceTicket={creatingFromTicket}
        users={users}
        currentUser={user}
        onClose={() => setCreatingFromTicket(null)}
        onSubmit={async (payload) => {
          if (!creatingFromTicket) return;
          await apiRequest(`/api/daily-tickets/${creatingFromTicket.id}/convert-to-task`, {
            method: 'POST',
            body: JSON.stringify(payload)
          });
          await loadCoreData();
        }}
      />

      <TaskFormModal
        open={Boolean(viewingTaskFromTicket)}
        mode="edit"
        initialTask={viewingTaskFromTicket}
        users={users}
        currentUser={user}
        onClose={() => setViewingTaskFromTicket(null)}
        onSubmit={async (payload) => {
          if (!viewingTaskFromTicket) return;
          await handleUpdateTask(viewingTaskFromTicket.id, payload);
        }}
      />

      <BottomTabBar
        activeTab={activeTab}
        onChange={handleTabChange}
        unreadCount={unreadCount}
        pendingTicketCount={pendingTicketCount}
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
