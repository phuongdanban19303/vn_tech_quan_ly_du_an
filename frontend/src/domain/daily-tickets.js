/**
 * Pure Domain Logic for Daily Tickets (SPEC-031).
 * Lightweight rectangular note/ticket pool supporting instant drag-drop / paste
 * and multi-staff task creation with full ticket evidence traceability.
 */

export const DAILY_TICKET_FILTERS = Object.freeze({
  ALL: 'all',
  OPEN: 'open',
  CONVERTED: 'converted'
});

const CODE_PAD_LENGTH = 3;

function toArray(val) {
  return Array.isArray(val) ? val : [];
}

function generateNextTicketCode(existingTickets, isoNow) {
  const datePart = typeof isoNow === 'string' && isoNow.length >= 7
    ? isoNow.slice(0, 7).replace('-', '')
    : new Date().toISOString().slice(0, 7).replace('-', '');
  const prefix = `TK-${datePart}-`;
  let maxSeq = 0;
  for (const item of toArray(existingTickets)) {
    const code = item?.code;
    if (typeof code === 'string' && code.startsWith(prefix)) {
      const seq = Number.parseInt(code.slice(prefix.length), 10);
      if (Number.isFinite(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(CODE_PAD_LENGTH, '0')}`;
}

export function createDailyTicket(input, { actor = null, existingTickets = [], now = new Date().toISOString() } = {}) {
  if (!input || typeof input !== 'object') {
    throw new Error('Dữ liệu Ticket không hợp lệ.');
  }

  const content = typeof input.content === 'string' ? input.content.trim() : '';
  const attachments = toArray(input.attachments).filter(Boolean);

  if (!content && attachments.length === 0) {
    throw new Error('Vui lòng nhập nội dung ghi chú hoặc đính kèm ít nhất 1 ảnh/tệp.');
  }

  const id = input.id && String(input.id).trim()
    ? String(input.id).trim()
    : `dticket-${Date.now()}-${toArray(existingTickets).length + 1}`;

  return {
    id,
    code: input.code && String(input.code).trim()
      ? String(input.code).trim()
      : generateNextTicketCode(existingTickets, now),
    content,
    attachments,
    linkedTasks: [],
    createdBy: actor?.id || input.createdBy || '',
    createdByName: actor?.fullName || actor?.username || input.createdByName || 'Thành viên',
    createdAt: now,
    updatedAt: now
  };
}

export function linkTaskToDailyTicket(ticket, task, { actor = null, now = new Date().toISOString() } = {}) {
  if (!ticket || typeof ticket !== 'object' || !ticket.id) {
    throw new Error('Ticket không hợp lệ.');
  }
  if (!task || typeof task !== 'object' || !task.id) {
    throw new Error('Công việc liên kết không hợp lệ.');
  }

  const entry = {
    taskId: task.id,
    taskTitle: String(task.title || '').trim() || 'Công việc hàng ngày',
    createdBy: actor?.id || '',
    createdByName: actor?.fullName || actor?.username || 'Nhân sự',
    createdAt: now
  };

  return {
    ...ticket,
    linkedTasks: [...toArray(ticket.linkedTasks), entry],
    updatedAt: now
  };
}

export function filterDailyTickets(tickets, { statusFilter = DAILY_TICKET_FILTERS.ALL, query = '' } = {}) {
  const safeList = toArray(tickets).filter(Boolean);
  const q = typeof query === 'string' ? query.trim().toLowerCase() : '';

  return safeList.filter((ticket) => {
    const linkedCount = toArray(ticket.linkedTasks).length;
    if (statusFilter === DAILY_TICKET_FILTERS.OPEN && linkedCount > 0) {
      return false;
    }
    if (statusFilter === DAILY_TICKET_FILTERS.CONVERTED && linkedCount === 0) {
      return false;
    }
    if (!q) return true;

    const haystack = [
      ticket.code,
      ticket.content,
      ticket.createdByName,
      ...toArray(ticket.attachments).map((f) => f?.fileName || ''),
      ...toArray(ticket.linkedTasks).map((lt) => `${lt?.createdByName || ''} ${lt?.taskTitle || ''}`)
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return haystack.includes(q);
  });
}

export function canManageDailyTicket(ticket, currentUser, isLeader = false) {
  if (!ticket || !currentUser) return false;
  if (isLeader) return true;
  return Boolean(currentUser.id && ticket.createdBy && currentUser.id === ticket.createdBy);
}

/**
 * Remove Vietnamese diacritics and lowercase for accent-insensitive @mention matching.
 */
export function normalizeMentionSearch(str) {
  if (!str || typeof str !== 'string') return '';
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim();
}

/**
 * Detect active `@query` mention token right before cursorPos.
 * Does not trigger inside email addresses (e.g. `abc@gmail.com`).
 */
export function extractMentionQueryAtCursor(text, cursorPos) {
  if (typeof text !== 'string' || typeof cursorPos !== 'number' || cursorPos < 0) {
    return null;
  }
  const before = text.slice(0, cursorPos);
  const atIdx = before.lastIndexOf('@');
  if (atIdx < 0) return null;
  if (atIdx > 0 && !/\s/.test(before[atIdx - 1])) {
    return null;
  }
  const query = before.slice(atIdx + 1);
  if (query.includes('\n') || query.length > 40) {
    return null;
  }
  return { start: atIdx, end: cursorPos, query };
}

/**
 * Split ticket text into plain and highlighted `@FullName` mention segments.
 */
export function splitContentWithMentions(content, users = []) {
  if (!content || typeof content !== 'string') return [];
  const names = toArray(users)
    .map((u) => (u && typeof u.fullName === 'string' ? u.fullName.trim() : ''))
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);

  if (names.length === 0) {
    return [{ text: content, isMention: false }];
  }

  const escaped = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const regex = new RegExp(`(@(?:${escaped.join('|')}))`, 'gi');
  const parts = content.split(regex).filter((p) => p !== '');
  return parts.map((part) => ({
    text: part,
    isMention: part.startsWith('@') && names.some((n) => part.slice(1).toLowerCase() === n.toLowerCase())
  }));
}
