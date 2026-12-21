import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TELEGRAM_MAX_MESSAGE_LENGTH,
  formatBacklogSummaryMessage,
  formatMyTasksMessage,
  formatTaskNotificationMessage,
  isAuthorizedTelegramSource,
  normalizeTelegramUsername,
  parseTelegramCommand
} from '../src/domain/telegram-bot.js';
import { ERROR_CODES } from '../src/domain/errors.js';

const USERS = [
  { id: 'u1', fullName: 'Nguyễn Văn Minh', telegramUsername: 'minhnv_yb04', telegramChatId: '1001', active: true },
  { id: 'u2', fullName: 'Trần Thị Hương', telegramUsername: 'huongtt', telegramChatId: '', active: true },
  { id: 'u3', fullName: 'Nhân sự Nghỉ', telegramUsername: 'nghi_viec', telegramChatId: '1003', active: false }
];

test('SPEC-019 F1: normalizeTelegramUsername chuẩn hóa @username và chặn định dạng sai', () => {
  assert.equal(normalizeTelegramUsername(' @MinhNV_YB04 '), 'minhnv_yb04');
  assert.equal(normalizeTelegramUsername('   '), '');
  assert.equal(normalizeTelegramUsername(null), '');
  assert.throws(
    () => normalizeTelegramUsername('ab'),
    (err) => err.code === ERROR_CODES.INVALID_INPUT
  );
  assert.throws(
    () => normalizeTelegramUsername('user name có dấu'),
    (err) => err.code === ERROR_CODES.INVALID_INPUT
  );
});

test('SPEC-019 F1: parseTelegramCommand tách lệnh, bỏ @BotName và nhận tham số lọc', () => {
  assert.deepEqual(parseTelegramCommand('/tondong@Yb04Bot hangngay'), {
    command: 'tondong',
    args: 'hangngay'
  });
  assert.deepEqual(parseTelegramCommand('/viectoi'), {
    command: 'viectoi',
    args: ''
  });
  assert.equal(parseTelegramCommand('tin nhắn chat bình thường'), null);
  assert.equal(parseTelegramCommand(''), null);
});

test('SPEC-019 F1: isAuthorizedTelegramSource chặn người lạ ngoài group và ngoài danh sách nhân sự active', () => {
  const config = { groupChatId: '-100999888' };

  // Đúng Group công ty -> cho phép
  assert.equal(isAuthorizedTelegramSource({ chatId: '-100999888', telegramUsername: 'batky' }, config, USERS), true);
  // Đúng nhân sự active qua username hoặc chatId -> cho phép
  assert.equal(isAuthorizedTelegramSource({ chatId: '1001', telegramUsername: 'minhnv_yb04' }, config, USERS), true);
  assert.equal(isAuthorizedTelegramSource({ chatId: '9999', telegramUsername: 'huongtt' }, config, USERS), true);
  // Nhân sự bị khóa (active=false) hoặc người lạ -> chặn
  assert.equal(isAuthorizedTelegramSource({ chatId: '1003', telegramUsername: 'nghi_viec' }, config, USERS), false);
  assert.equal(isAuthorizedTelegramSource({ chatId: '7777', telegramUsername: 'nguoi_la' }, config, USERS), false);
});

test('SPEC-019 F1: formatBacklogSummaryMessage, formatMyTasksMessage & formatTaskNotificationMessage tách rõ nguồn và giới hạn <= 4096 ký tự', () => {
  const dailyTasks = Array.from({ length: 60 }, (_, idx) => ({
    id: `dt-${idx}`,
    title: `Công việc hàng ngày số ${idx + 1} cần xử lý gấp trong hôm nay cho nhà cung cấp`,
    priority: idx === 0 ? 'urgent' : 'medium',
    status: idx % 2 === 0 ? 'backlog' : 'in_progress',
    assigneeId: idx === 0 ? 'u1' : 'u2',
    dueDate: '2026-12-21'
  }));
  const projectTasks = [
    { id: 'pt-1', title: 'Gửi báo giá Sơn Tây', stepCode: 'DT_B1', status: 'in_progress', assigneeId: 'u1', dueDate: '2026-12-22' }
  ];

  const summaryMsg = formatBacklogSummaryMessage(dailyTasks, projectTasks, USERS);
  assert.ok(summaryMsg.includes('VIỆC HÀNG NGÀY'));
  assert.ok(summaryMsg.includes('VIỆC DỰ ÁN'));
  assert.ok(summaryMsg.length <= TELEGRAM_MAX_MESSAGE_LENGTH);

  const myMsg = formatMyTasksMessage(USERS[0], dailyTasks.slice(0, 3), projectTasks, USERS);
  assert.ok(myMsg.includes('Nguyễn Văn Minh'));
  assert.ok(myMsg.includes('Gửi báo giá Sơn Tây'));

  const pushMsg = formatTaskNotificationMessage(
    { title: 'Xử lý gấp hóa đơn VAT', priority: 'urgent', dueDate: '2026-12-21' },
    USERS[0],
    'DAILY'
  );
  assert.ok(pushMsg.includes('@minhnv_yb04'));
  assert.ok(pushMsg.includes('KHẨN CẤP'));
});
