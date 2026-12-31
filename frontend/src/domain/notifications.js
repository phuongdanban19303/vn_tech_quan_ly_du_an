export const NOTIFICATION_EVENT_TYPES = Object.freeze({
  TICKET_MENTION: 'TICKET_MENTION',
  TASK_ASSIGNED: 'TASK_ASSIGNED',
  DUE_1D: 'DUE_1D',
  DUE_TODAY: 'DUE_TODAY',
  DUE_1H: 'DUE_1H',
  OVERDUE: 'OVERDUE',
  DOC_APPROVED: 'DOC_APPROVED',
  DOC_REJECTED: 'DOC_REJECTED',
  TASK_COMPLETED: 'TASK_COMPLETED',
  TASK_CANCELLED: 'TASK_CANCELLED'
});

const META_MAP = {
  [NOTIFICATION_EVENT_TYPES.TICKET_MENTION]: { label: 'Được gắn thẻ trong Ticket', tone: 'indigo' },
  [NOTIFICATION_EVENT_TYPES.TASK_ASSIGNED]: { label: 'Được giao việc', tone: 'blue' },
  [NOTIFICATION_EVENT_TYPES.DUE_1D]: { label: 'Còn 1 ngày đến hạn', tone: 'amber' },
  [NOTIFICATION_EVENT_TYPES.DUE_TODAY]: { label: 'Đến hạn hôm nay', tone: 'amber' },
  [NOTIFICATION_EVENT_TYPES.DUE_1H]: { label: 'Còn 1 giờ đến hạn', tone: 'rose' },
  [NOTIFICATION_EVENT_TYPES.OVERDUE]: { label: 'Đã quá hạn', tone: 'rose' },
  [NOTIFICATION_EVENT_TYPES.DOC_APPROVED]: { label: 'Tài liệu đã duyệt', tone: 'emerald' },
  [NOTIFICATION_EVENT_TYPES.DOC_REJECTED]: { label: 'Tài liệu bị từ chối', tone: 'rose' },
  [NOTIFICATION_EVENT_TYPES.TASK_COMPLETED]: { label: 'Hoàn thành việc', tone: 'emerald' },
  [NOTIFICATION_EVENT_TYPES.TASK_CANCELLED]: { label: 'Hủy công việc', tone: 'slate' }
};

export function filterNotificationsForUser(items = [], userId = '') {
  if (!Array.isArray(items) || !userId) return [];
  return items.filter((item) => item && item.recipientUserId === userId);
}

export function formatNotificationMeta(eventType) {
  return META_MAP[eventType] || { label: 'Thông báo', tone: 'slate' };
}
