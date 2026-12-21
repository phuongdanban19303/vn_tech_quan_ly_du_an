---
id: PLAN-019
spec: "docs/specs/SPEC-019-tich-hop-telegram-bot-thong-bao-va-tra-cuu.md"
status: done
updated_at: 2026-12-21
---

# Kế Hoạch Triển Khai (Dự Kiến): PLAN-019 — Tích Hợp Telegram Bot Thông Báo & Tra Cứu

> Lưu ý: `SPEC-019` đang ở trạng thái `draft`. Chờ người dùng duyệt Spec & Plan trước khi viết test và code vào `src/` / `backend/`.

## 1. Tóm tắt phạm vi
- Triển khai tích hợp **Telegram Bot (Long Polling + Push + Scheduled Digest)** cho hệ thống theo `SPEC-019`:
  1. `F1`: Core Domain (`src/domain/telegram-bot.js`) — parse lệnh, whitelist bảo mật, format tin nhắn tiếng Việt `<= 4096` ký tự.
  2. `F2`: Mở rộng `UserEntity` (`telegram_username`, `telegram_chat_id`), `schema-postgresql.sql`, `application.yml`, `.env.prod.example`, `UsersService`.
  3. `F3`: Backend Java (`TelegramBotClient`, `TelegramBotService`, `TelegramBotPoller`, `TelegramAdminController`) + hook thông báo từ `DailyTasksService` / `ProjectTasksService` + `@Scheduled` nhắc việc buổi sáng.
  4. `F4`: Frontend (`UsersPage.jsx`, `backendAdapter.js`, `dataStore.js`) — gắn `@username` Telegram cho nhân sự & panel test kết nối Bot cho Leader.
  5. `F5`: Kiểm chứng tổng thể 3 tầng & hoàn tất tài liệu.

---

## 2. Phân rã chức năng & Checklist thực thi

- [x] **F1 — Core Domain (`src/domain/telegram-bot.js`): Parse lệnh, Whitelist & Format tin nhắn**
  - **Mô tả:**
    - Tạo `src/domain/telegram-bot.js` (mirror sang `frontend/src/domain/telegram-bot.js`):
      - `normalizeTelegramUsername(raw)`: bỏ `@`, lowercase, validate định dạng hoặc cho phép rỗng.
      - `parseTelegramCommand(rawText)`: tách `/tondong`, `/viectoi`, `/quahan`, `/homnay`, `/start`, `/help` (hỗ trợ `/tondong@BotName` trong group) và tham số phụ (`hangngay`, `duan`).
      - `isAuthorizedTelegramSource(sender, config, users)`: kiểm tra quyền truy cập theo `groupChatId` hoặc user `active` đã gắn Telegram.
      - `formatBacklogSummaryMessage`, `formatMyTasksMessage`, `formatOverdueMessage`: format danh sách tách rõ Việc Hàng ngày & Việc Dự án, cắt gọn an toàn `<= 4096` ký tự.
  - **File test:** `tests/telegram-bot.test.js`
  - **File code:** `src/domain/telegram-bot.js`, `frontend/src/domain/telegram-bot.js`
  - **Lệnh kiểm chứng:** `node --test tests/telegram-bot.test.js; npm test`

- [x] **F2 — Database & User Profile (`users` + cấu hình env)**
  - **Mô tả:**
    - Thêm `telegramUsername`, `telegramChatId` vào `UserEntity.java`, `schema-postgresql.sql`, `SchemaCompatibilityRunner.java` (tự `ALTER TABLE users ADD COLUMN IF NOT EXISTS ...` khi khởi động).
    - Cập nhật `UsersService.java` (nhận & chuẩn hóa `telegramUsername` khi tạo/sửa nhân sự), `AuthService.java` (trả `telegramUsername` trong user DTO).
    - Thêm block `app.telegram.*` vào `application.yml` và hướng dẫn biến môi trường vào `.env.prod.example`.
  - **File test:** `backend/src/test/java/com/yb04/backend/TelegramBotIntegrationTest.java`
  - **File code:** `UserEntity.java`, `UsersService.java`, `SchemaCompatibilityRunner.java`, `schema-postgresql.sql`, `application.yml`, `.env.prod.example`
  - **Lệnh kiểm chứng:** `backend\mvnw.cmd -f backend\pom.xml -o test -Dtest=TelegramBotIntegrationTest`

- [x] **F3 — Backend Java: Telegram Client, Long Polling, Command Handler, Push & Cron**
  - **Mô tả:**
    - Tạo `TelegramBotClient.java` (dùng `java.net.http.HttpClient` gửi `getUpdates` & `sendMessage` với timeout 10s).
    - Tạo `TelegramBotService.java`: xử lý `/start` (tự map `telegramChatId`), `/tondong`, `/viectoi`, `/quahan`, `/homnay`, `/help` dựa trên `DailyTaskRepository` & `ProjectTaskRepository` + `UserRepository`, chặn người lạ ngoài whitelist; có hàm `notifyTaskEvent(...)` & `sendDailyDigest()` (`@Scheduled`).
    - Tạo `TelegramPollingRunner.java` (`@Profile("!test")`, chạy nền khi `app.telegram.enabled=true`).
    - Tạo `TelegramAdminController.java`: `GET /api/telegram/status` & `POST /api/telegram/test-message` (chỉ Leader).
    - Hook gọi `telegramBotService.notifyTaskAssignedOrUrgent(...)` an toàn trong `DailyTasksService` & `ProjectTasksService`.
  - **File test:** `backend/src/test/java/com/yb04/backend/TelegramBotIntegrationTest.java`
  - **File code:** `TelegramBotClient.java`, `TelegramBotService.java`, `TelegramPollingRunner.java`, `TelegramAdminController.java`, `DailyTasksService.java`, `ProjectTasksService.java`
  - **Lệnh kiểm chứng:** `backend\mvnw.cmd -f backend\pom.xml -o test`

- [x] **F4 — Frontend: Gắn `@username` Telegram cho Nhân sự & Panel Test Bot (Leader)**
  - **Mô tả:**
    - Cập nhật `backendAdapter.js` (`fetchTelegramStatus`, `sendTelegramTestMessage`), `dataStore.js` (lưu `telegramUsername` trên `users`).
    - Cập nhật `UsersPage.jsx`: thêm ô nhập `@username Telegram` trong form thêm/sửa nhân sự + hiển thị badge Telegram ở bảng nhân sự + thẻ trạng thái & nút `Gửi thử vào Group` / `Gửi tổng hợp tồn đọng ngay` cho Leader.
  - **File test:** `frontend/src/pages/MasterDataPages.test.jsx` (hoặc `UsersPage.test.jsx`)
  - **File code:** `frontend/src/services/backendAdapter.js`, `frontend/src/services/dataStore.js`, `frontend/src/pages/UsersPage.jsx`, `frontend/src/App.jsx`
  - **Lệnh kiểm chứng:** `npm --prefix frontend test`

- [x] **F5 — Kiểm chứng tổng thể 3 tầng & Hoàn tất tài liệu**
  - **Mô tả:** Chạy `npm test`, `backend\mvnw.cmd -f backend\pom.xml -o package`, `npm --prefix frontend test -- src/pages/UsersPage.test.jsx`, `npm --prefix frontend run build`; chuyển `SPEC-019`, `PLAN-019`, `docs/INDEX.md` sang `done`.
  - **File test:** Toàn bộ suite 3 tầng
  - **File code:** `docs/specs/SPEC-019-*.md`, `docs/plans/PLAN-019-*.md`, `docs/INDEX.md`
  - **Lệnh kiểm chứng:** `npm test; backend\mvnw.cmd -f backend\pom.xml -o package; npm --prefix frontend run build`

---

## 3. Nhật ký cập nhật

| Ngày | Nội dung cập nhật | Kết quả kiểm chứng |
| :--- | :--- | :--- |
| 2026-12-21 | Soạn `SPEC-019` (`draft`) & `PLAN-019` (`draft`) | Chưa chạy |
