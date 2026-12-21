---
id: SPEC-019
title: "Tích Hợp Telegram Bot Thông Báo Tự Động & Tra Cứu Công Việc (Group + Cá Nhân)"
status: done
updated_at: 2026-12-21
---

# Đặc Tả Kỹ Thuật: SPEC-019 — Tích Hợp Telegram Bot (Group Công Ty & Nhân Sự)

## 1. Mục tiêu
- Kết nối trực tiếp **Backend Java 21 (Spring Boot 3)** với **Telegram Bot API** (miễn phí 100%) thông qua cơ chế **Long Polling** (không cần mở port webhook riêng, chạy ổn định cả ở `localhost` lẫn máy chủ nội bộ qua Cloudflare Tunnel).
- Biến **Group Telegram công ty** thành kênh giao tiếp & theo dõi tiến độ theo thời gian thực:
  1. **Tự động gửi thông báo (Push)** khi giao việc mới / việc `Khẩn cấp` / nhắc việc buổi sáng mỗi ngày.
  2. **Hỏi Bot tra cứu tức thì (Pull / Commands)** ngay trong Group hoặc chat riêng: `/tondong`, `/viectoi`, `/quahan`, `/homnay`, `/help`.
  3. **Bảo mật dữ liệu nội bộ tuyệt đối:** Khóa whitelist theo `TELEGRAM_GROUP_CHAT_ID` của công ty và tài khoản đã liên kết trong bảng `users`.

---

## 2. Phạm vi & Danh sách chức năng chính

- **`F1`: Core Domain (`src/domain/telegram-bot.js`) — Parse lệnh, Format tin nhắn & Kiểm tra quyền Telegram**
  - `normalizeTelegramUsername(raw)`: chuẩn hóa `@username` -> chữ thường không có `@`, kiểm tra độ dài & ký tự hợp lệ (`[a-z0-9_]{5,32}` hoặc rỗng).
  - `parseTelegramCommand(rawText)`: tách lệnh (`/tondong`, `/viectoi`, `/quahan`, `/homnay`, `/start`, `/help`, bỏ hậu tố `@BotName` nếu gọi trong group) và tham số lọc tùy chọn (vd `/tondong hangngay` hoặc `/tondong duan`).
  - `isAuthorizedTelegramSource({ chatId, telegramUserId, telegramUsername }, config, users)`: kiểm tra whitelist chặt — chỉ cho phép nếu `chatId === config.groupChatId` HOẶC người gửi là nhân sự `active === true` có `telegramUserId` / `telegramUsername` khớp trong bảng `users`.
  - `formatBacklogSummaryMessage(...)`, `formatMyTasksMessage(...)`, `formatOverdueMessage(...)`, `formatTaskNotificationMessage(...)`: định dạng tin nhắn tiếng Việt rõ ràng, tách bạch **Công việc Hàng ngày** và **Công việc Dự án / Đấu thầu**, kèm `@tag` nhân sự nếu có `telegramUsername`, tự cắt gộp an toàn dưới giới hạn `4096` ký tự của Telegram.

- **`F2`: Mở rộng Hồ sơ Nhân sự (`users`) & Cấu hình Telegram (`application.yml`, `.env.prod.example`)**
  - Bổ sung 2 cột tùy chọn vào `UserEntity` & `schema-postgresql.sql`:
    - `telegram_username VARCHAR(64)` (tùy chọn, VD: `minhnv_yb04`)
    - `telegram_chat_id VARCHAR(64)` (tự động lưu khi nhân sự nhắn `/start` với Bot hoặc nhập tay)
  - Bổ sung cấu hình biến môi trường (tắt an toàn mặc định `enabled: false` nếu chưa điền token):
    - `TELEGRAM_BOT_ENABLED` (`false` mặc định)
    - `TELEGRAM_BOT_TOKEN`
    - `TELEGRAM_BOT_USERNAME`
    - `TELEGRAM_GROUP_CHAT_ID` (ID Group công ty, VD `-100xxxxxxxxxx`)
    - `TELEGRAM_DAILY_DIGEST_CRON` (mặc định `0 0 8 * * MON-SAT` — 8h00 sáng thứ 2 đến thứ 7)
  - Cập nhật `UsersService` / `UsersController` & trang `UsersPage.jsx` cho phép Leader điền/sửa `telegramUsername` của nhân sự (và hiện trạng thái đã liên kết DM hay chưa).

- **`F3`: Backend Java 21 — `TelegramBotClient`, `TelegramBotService` & Long Polling + `@Scheduled`**
  - `TelegramBotClient`: gọi REST tới `https://api.telegram.org/bot{token}/getUpdates` và `sendMessage` (dùng `RestClient` / `HttpClient` chuẩn của Java 21, không cần thêm thư viện nặng, timeout rõ ràng, không làm sập luồng chính nếu mất mạng).
  - `TelegramCommandHandler` / `TelegramBotService`:
    - **Long Polling Loop** (tự động tắt trong profile `test` và khi `enabled=false` hoặc `token` rỗng): đọc `offset` tăng dần để không xử lý trùng tin nhắn.
    - Xử lý lệnh:
      - `/start`: nếu người dùng có `telegramUsername` khớp 1 user `active` trong DB, tự lưu `telegramChatId` để Bot nhắn riêng được; nếu người lạ không nằm trong whitelist → từ chối lịch sự.
      - `/tondong`: tổng hợp toàn bộ việc `backlog` / `in_progress` (nhóm riêng **Việc Hàng ngày** ưu tiên `Khẩn cấp` lên đầu, và **Việc Dự án / Đấu thầu**).
      - `/viectoi`: nhận diện người gõ qua `telegramChatId` hoặc `telegramUsername`, trả về danh sách việc đang làm / tồn đọng của người đó.
      - `/quahan`: liệt kê các việc có `dueDate <= today` chưa hoàn thành (cả hàng ngày & dự án).
      - `/homnay`: tóm tắt nhanh số lượng tồn đọng, đang làm, khẩn cấp, quá hạn trong ngày.
  - **Thông báo sự kiện (Event Push) + Nhắc việc buổi sáng:**
    - Hook bất đồng bộ (`@Async` / safe try-catch không làm lỗi transaction lưu DB):
      - Khi tạo / gán `DailyTaskEntity` (nhất là `priority = urgent` hoặc khi gán cho nhân sự mới) → gửi thông báo vào Group công ty (`@tag` người thực hiện) + DM nếu nhân sự đã liên kết `telegramChatId`.
      - Khi tạo / gán `ProjectTaskEntity` → gửi thông báo vào Group công ty.
    - `@Scheduled` buổi sáng gửi tóm tắt `/homnay` + `/quahan` vào `TELEGRAM_GROUP_CHAT_ID`.
  - **API quản trị cho Leader (`TelegramAdminController`):**
    - `GET /api/telegram/status`: trả về trạng thái kết nối Bot, số nhân sự đã gắn Telegram, có `groupChatId` chưa (không bao giờ lộ `botToken` ra API).
    - `POST /api/telegram/test-message`: Leader bấm nút *"Gửi thử tin nhắn vào Group"* từ giao diện Web để kiểm tra kết nối ngay.

- **`F4`: Giao diện Cấu hình & Liên kết Telegram cho Leader (`UsersPage.jsx` + `TelegramAdminModal` / Panel)**
  - Trên trang **Nhân sự & Phân quyền (`UsersPage.jsx`)**:
    - Thêm cột/ô nhập **`Telegram (@username)`** khi tạo hoặc sửa nhân sự + badge trạng thái (`Đã gắn @username`, `Đã bật DM`).
    - Thêm khối gọn **"Kết nối Kênh Telegram Công ty"** (chỉ Leader thấy): hiển thị trạng thái Bot (`Đang bật` / `Chưa cấu hình`), hướng dẫn 3 dòng lấy Token + Group ID, và nút **`Gửi tin nhắn test vào Group`** + **`Gửi tổng hợp Tồn đọng ngay`**.

---

## 3. Hợp đồng Input / Output
- **Cập nhật User (`POST /api/users`, `PATCH /api/users/{id}`):**
  - Thêm trường tùy chọn: `telegramUsername` (chuỗi, tự bỏ ký tự `@` đầu), `telegramChatId` (chỉ đọc/tự cập nhật hoặc xóa liên kết).
- **Trạng thái Bot (`GET /api/telegram/status`, Leader only):**
  ```json
  {
    "enabled": true,
    "configured": true,
    "botUsername": "Yb04ProjectBot",
    "hasGroupChatId": true,
    "linkedUsersCount": 4
  }
  ```
- **Gửi thử (`POST /api/telegram/test-message`, Leader only):**
  - Body tùy chọn `{ "type": "ping" | "backlog_digest" }` → gửi tin vào `TELEGRAM_GROUP_CHAT_ID` và trả về `{ "sent": true, "chatIdMasked": "-100***789" }`.

---

## 4. Ràng buộc & Edge Cases
- **Không lộ Token:** `TELEGRAM_BOT_TOKEN` chỉ đọc từ env/config trên server, tuyệt đối không trả về trong bất kỳ API JSON hay log lỗi nào.
- **Không làm chết nghiệp vụ chính:** Mọi lỗi mạng khi gọi Telegram API (timeout, sai token, mất kết nối) chỉ ghi log `WARN` — giao dịch tạo/sửa công việc trên Web vẫn thành công 100%.
- **An toàn môi trường Test:** Tự động vô hiệu hóa Long Polling & Scheduler khi chạy `mvn test` (`@Profile("!test")`).
- **Whitelist bắt buộc:** Nếu `TELEGRAM_GROUP_CHAT_ID` chưa cấu hình và người gửi không khớp user `active` nào trong DB → Bot **không trả dữ liệu** công việc, chỉ báo *"Tài khoản Telegram chưa được cấp quyền truy cập hệ thống"*.
- **Giới hạn 4096 ký tự Telegram:** Khi số lượng việc tồn đọng quá lớn, hiển thị top việc ưu tiên (`Khẩn cấp` / gần hạn nhất) kèm tổng số lượng và link xem đầy đủ trên Web.

---

## 5. Tiêu chí hoàn thành (DoD)
- [ ] Core Domain (`npm test`) PASS 100% với unit test cho `parseTelegramCommand`, `isAuthorizedTelegramSource`, `formatBacklogSummaryMessage`, cắt chuỗi `<= 4096`.
- [ ] Backend Java 21 (`mvnw -o package`) PASS 100% với integration/unit test giả lập `TelegramBotClient` kiểm tra `/tondong`, `/viectoi`, `/quahan`, whitelist bảo mật, `/start` liên kết `telegramChatId` và API `/api/telegram/status`.
- [ ] Frontend (`npm --prefix frontend test` & `vite build`) PASS 100% cho phần nhập `telegramUsername` tại `UsersPage` và panel kiểm tra Bot.
- [ ] Cập nhật `SPEC-019`, `PLAN-019`, `docs/INDEX.md` sang `done`.
