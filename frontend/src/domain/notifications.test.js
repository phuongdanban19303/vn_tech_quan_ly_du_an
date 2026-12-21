import { describe, expect, it } from 'vitest';
import {
  NOTIFICATION_EVENT_TYPES,
  filterNotificationsForUser,
  formatNotificationMeta
} from './notifications.js';

describe('SPEC-021 F1: notifications domain', () => {
  it('lọc đúng thông báo theo recipientUserId của từng nhân sự / leader', () => {
    const items = [
      { id: 'n1', recipientUserId: 'u-staff', eventType: NOTIFICATION_EVENT_TYPES.TASK_ASSIGNED, isRead: false },
      { id: 'n2', recipientUserId: 'u-other', eventType: NOTIFICATION_EVENT_TYPES.TASK_ASSIGNED, isRead: false },
      { id: 'n3', recipientUserId: 'u-leader', eventType: NOTIFICATION_EVENT_TYPES.TASK_COMPLETED, isRead: true }
    ];
    expect(filterNotificationsForUser(items, 'u-staff').map((x) => x.id)).toEqual(['n1']);
    expect(filterNotificationsForUser(items, 'u-leader').map((x) => x.id)).toEqual(['n3']);
  });

  it('trả về nhãn & màu sắc đúng cho từng loại thông báo', () => {
    expect(formatNotificationMeta(NOTIFICATION_EVENT_TYPES.DUE_1H).label).toMatch(/1 giờ/i);
    expect(formatNotificationMeta(NOTIFICATION_EVENT_TYPES.DOC_REJECTED).tone).toBe('rose');
    expect(formatNotificationMeta(NOTIFICATION_EVENT_TYPES.DOC_APPROVED).tone).toBe('emerald');
  });
});
