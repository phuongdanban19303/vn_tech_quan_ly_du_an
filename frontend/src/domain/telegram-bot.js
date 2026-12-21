import { DomainError, ERROR_CODES } from './errors.js';

export const TELEGRAM_MAX_MESSAGE_LENGTH = 4096;
const TELEGRAM_SAFE_TRUNCATE_AT = 3900;
const USERNAME_REGEX = /^[a-z0-9_]{5,32}$/;

/**
 * Normalize a Telegram @username to lowercase without leading '@', or '' if empty.
 * @param {unknown} raw
 * @returns {string}
 */
export function normalizeTelegramUsername(raw) {
  if (raw === undefined || raw === null) return '';
  const trimmed = String(raw).trim().replace(/^@+/, '').toLowerCase();
  if (!trimmed) return '';
  if (!USERNAME_REGEX.test(trimmed)) {
    throw new DomainError(
      ERROR_CODES.INVALID_INPUT,
      400,
      'Username Telegram không hợp lệ (5-32 ký tự chữ, số hoặc gạch dưới).'
    );
  }
  return trimmed;
}

/**
 * Parse a Telegram slash command (supports /cmd@BotName args).
 * @param {unknown} rawText
 * @returns {{ command: string, args: string } | null}
 */
export function parseTelegramCommand(rawText) {
  if (typeof rawText !== 'string') return null;
  const trimmed = rawText.trim();
  if (!trimmed.startsWith('/')) return null;

  const firstSpace = trimmed.search(/\s/);
  const head = firstSpace === -1 ? trimmed.slice(1) : trimmed.slice(1, firstSpace);
  const args = firstSpace === -1 ? '' : trimmed.slice(firstSpace + 1).trim();
  const atIdx = head.indexOf('@');
  const command = (atIdx === -1 ? head : head.slice(0, atIdx)).trim().toLowerCase();
  if (!command) return null;
  return { command, args };
}

/**
 * Check whether an incoming Telegram message is from the authorized company group or an active linked user.
 * @param {{ chatId?: string | number, telegramUsername?: string }} sender
 * @param {{ groupChatId?: string }} config
 * @param {Array<Record<string, any>>} users
 * @returns {boolean}
 */
export function isAuthorizedTelegramSource(sender = {}, config = {}, users = []) {
  const chatId = sender?.chatId !== undefined && sender?.chatId !== null ? String(sender.chatId).trim() : '';
  const groupId = config?.groupChatId ? String(config.groupChatId).trim() : '';
  if (groupId && chatId && chatId === groupId) {
    return true;
  }

  const username = sender?.telegramUsername ? String(sender.telegramUsername).trim().replace(/^@+/, '').toLowerCase() : '';
  const activeUsers = (Array.isArray(users) ? users : []).filter((u) => u && u.active !== false);
  return activeUsers.some((u) => {
    const userChat = u.telegramChatId ? String(u.telegramChatId).trim() : '';
    const userHandle = u.telegramUsername ? String(u.telegramUsername).trim().replace(/^@+/, '').toLowerCase() : '';
    if (chatId && userChat && userChat === chatId) return true;
    if (username && userHandle && userHandle === username) return true;
    return false;
  });
}

function truncateTelegramText(text) {
  if (text.length <= TELEGRAM_MAX_MESSAGE_LENGTH) return text;
  return `${text.slice(0, TELEGRAM_SAFE_TRUNCATE_AT)}\n\n... (Còn tiếp — xem đầy đủ trên hệ thống Web)`;
}

function formatUserTag(assigneeId, userMap) {
  if (!assigneeId) return 'Chờ nhận việc';
  const u = userMap.get(assigneeId);
  if (!u) return assigneeId;
  return u.telegramUsername ? `${u.fullName} (@${u.telegramUsername})` : u.fullName;
}

/**
 * Format /tondong summary message separating Daily Tasks and Project/Bidding Tasks.
 */
export function formatBacklogSummaryMessage(dailyTasks = [], projectTasks = [], users = []) {
  const userMap = new Map((Array.isArray(users) ? users : []).filter(Boolean).map((u) => [u.id, u]));
  const openDaily = (Array.isArray(dailyTasks) ? dailyTasks : [])
    .filter((t) => t && (t.status === 'backlog' || t.status === 'in_progress'))
    .sort((a, b) => (a.priority === 'urgent' ? -1 : 1) - (b.priority === 'urgent' ? -1 : 1));
  const openProj = (Array.isArray(projectTasks) ? projectTasks : [])
    .filter((t) => t && t.status !== 'completed');

  const lines = [`📊 TỔNG HỢP VIỆC TỒN ĐỌNG (${openDaily.length + openProj.length} việc)`];

  lines.push(`\n📌 VIỆC HÀNG NGÀY (${openDaily.length}):`);
  if (openDaily.length === 0) {
    lines.push('• Không có việc tồn đọng.');
  } else {
    for (const t of openDaily.slice(0, 15)) {
      const badge = t.priority === 'urgent' ? '🔴 [KHẨN CẤP]' : '🟡';
      const due = t.dueDate ? ` · Hạn ${t.dueDate}` : '';
      lines.push(`• ${badge} ${t.title} — ${formatUserTag(t.assigneeId, userMap)}${due}`);
    }
    if (openDaily.length > 15) lines.push(`  ... và ${openDaily.length - 15} việc hàng ngày khác`);
  }

  lines.push(`\n🏗️ VIỆC DỰ ÁN & ĐẤU THẦU (${openProj.length}):`);
  if (openProj.length === 0) {
    lines.push('• Không có việc tồn đọng.');
  } else {
    for (const t of openProj.slice(0, 15)) {
      const due = t.dueDate ? ` · Hạn ${t.dueDate}` : '';
      lines.push(`• [${t.stepCode || 'CHUNG'}] ${t.title} — ${formatUserTag(t.assigneeId, userMap)}${due}`);
    }
    if (openProj.length > 15) lines.push(`  ... và ${openProj.length - 15} việc dự án khác`);
  }

  return truncateTelegramText(lines.join('\n'));
}

/**
 * Format /viectoi message for a linked user.
 */
export function formatMyTasksMessage(user, dailyTasks = [], projectTasks = []) {
  const uid = user?.id;
  const myDaily = (Array.isArray(dailyTasks) ? dailyTasks : [])
    .filter((t) => t && t.assigneeId === uid && (t.status === 'backlog' || t.status === 'in_progress'));
  const myProj = (Array.isArray(projectTasks) ? projectTasks : [])
    .filter((t) => t && t.assigneeId === uid && t.status !== 'completed');

  const lines = [`👤 VIỆC CỦA ${user?.fullName || 'BẠN'} (${myDaily.length + myProj.length} việc)`];
  if (myDaily.length > 0) {
    lines.push('\n📌 Việc Hàng ngày:');
    for (const t of myDaily.slice(0, 15)) {
      lines.push(`• ${t.priority === 'urgent' ? '🔴 ' : ''}${t.title}${t.dueDate ? ` (Hạn ${t.dueDate})` : ''}`);
    }
  }
  if (myProj.length > 0) {
    lines.push('\n🏗️ Việc Dự án / Đấu thầu:');
    for (const t of myProj.slice(0, 15)) {
      lines.push(`• [${t.stepCode || 'CHUNG'}] ${t.title}${t.dueDate ? ` (Hạn ${t.dueDate})` : ''}`);
    }
  }
  if (myDaily.length === 0 && myProj.length === 0) {
    lines.push('\n✅ Bạn hiện không có việc nào tồn đọng.');
  }
  return truncateTelegramText(lines.join('\n'));
}

/**
 * Format push notification when a task is created or assigned.
 */
export function formatTaskNotificationMessage(task, assigneeUser = null, source = 'DAILY') {
  const isUrgent = task?.priority === 'urgent';
  const tag = assigneeUser
    ? (assigneeUser.telegramUsername ? `${assigneeUser.fullName} (@${assigneeUser.telegramUsername})` : assigneeUser.fullName)
    : 'Chờ nhân sự nhận việc';
  const prefix = source === 'DAILY' ? '📌 VIỆC HÀNG NGÀY MỚI' : '🏗️ VIỆC DỰ ÁN MỚI';
  const urgentLabel = isUrgent ? ' 🔴 KHẨN CẤP' : '';
  const dueLine = task?.dueDate ? `\n⏰ Hạn kết thúc: ${task.dueDate}` : '';
  return truncateTelegramText(`${prefix}${urgentLabel}\n• ${task?.title || ''}\n👤 Phụ trách: ${tag}${dueLine}`);
}
