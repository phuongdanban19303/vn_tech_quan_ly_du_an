# Hướng Dẫn Kết Nối Bot Telegram (Group Công Ty & Cá Nhân)

Tài liệu này hướng dẫn từng bước để kết nối **ứng dụng Telegram thật** với hệ thống Quản lý Dự án Yên Bài 04 (hoàn toàn miễn phí, không cần tên miền/Webhook).

---

## Phần 1: Tạo Bot Telegram trên `@BotFather` (2 phút)

1. Mở ứng dụng **Telegram** trên điện thoại hoặc máy tính.
2. Ở ô tìm kiếm, gõ **`@BotFather`** (chọn tài khoản có dấu tích xanh chính chủ của Telegram) → bấm **Start**.
3. Gõ lệnh:
   ```text
   /newbot
   ```
4. Nhập **Tên hiển thị** của Bot (ví dụ: `Trợ lý Dự án YB04`).
5. Nhập **Username** của Bot — **bắt buộc kết thúc bằng `bot`** (ví dụ: `yb04_project_bot`).
6. `@BotFather` sẽ trả về một đoạn mã có dạng:
   ```text
   7123456789:AAHxxxxxxxxxxxxxxxxxxxxxxxxxxxx
   ```
   → Đây là **`TELEGRAM_BOT_TOKEN`**. Lưu lại cẩn thận, không chia sẻ ra ngoài.

### (Quan trọng) Mở quyền đọc tin nhắn trong Group cho Bot
Mặc định Bot chỉ đọc được lệnh có dấu `/` hoặc `@BotName`. Để Bot hoạt động ổn định trong Group công ty:
1. Chat với `@BotFather`, gõ `/setprivacy`.
2. Chọn tên Bot vừa tạo (`@yb04_project_bot`).
3. Chọn **`Disable`** (cho phép Bot đọc tin nhắn/lệnh trong Group).

---

## Phần 2: Tạo Group Công Ty & Lấy `TELEGRAM_GROUP_CHAT_ID`

1. Tạo một **Group Telegram mới** (ví dụ: `YB04 - Quản lý Dự án & Công việc`).
2. Thêm toàn bộ nhân sự cần nhận thông báo vào Group.
3. **Thêm con Bot vừa tạo** (`@yb04_project_bot`) vào Group đó (nên cấp quyền **Admin** cho Bot trong Group để không bị giới hạn gửi tin).
4. Để lấy **ID của Group (`TELEGRAM_GROUP_CHAT_ID`)**:
   - **Cách nhanh nhất:** Thêm tạm bot **`@RawDataBot`** (hoặc `@userinfobot`) vào Group.
   - Bot đó sẽ tự nhắn ra một đoạn JSON; tìm dòng `"chat": { "id": -100xxxxxxxxxx, ... }`.
   - Số âm **`-100xxxxxxxxxx`** (nhớ lấy cả dấu trừ `-`) chính là **`TELEGRAM_GROUP_CHAT_ID`**.
   - Lấy xong có thể xóa `@RawDataBot` khỏi Group cho gọn.

*(Mẹo: nếu gửi `/tondong` trong Group mà chưa được, hãy nâng Group lên Supergroup bằng cách đặt Group lịch sử hiển thị cho thành viên mới: Group Info → Edit → Chat History for New Members → Visible; khi đó ID sẽ đổi sang dạng `-100...`, hãy cập nhật lại ID mới này).*

---

## Phần 3: Cấu Hình Vào Backend

### Cách A: Khi chạy Backend bằng IntelliJ IDEA (Local / Test dữ liệu thật)
1. Mở **Run → Edit Configurations...** trên thanh công cụ IntelliJ.
2. Chọn cấu hình chạy **`Yb04BackendApplication`**.
3. Tìm mục **Environment variables** (bấm biểu tượng bên phải để mở bảng nhập) và thêm 3 biến sau:

| Tên biến | Giá trị ví dụ | Ý nghĩa |
|---|---|---|
| `TELEGRAM_ENABLED` | `true` | Bật tính năng Telegram Bot |
| `TELEGRAM_BOT_TOKEN` | `7123456789:AAHxxx...` | Token lấy từ `@BotFather` |
| `TELEGRAM_GROUP_CHAT_ID` | `-1001234567890` | ID Group công ty (có dấu `-`) |

*(Tùy chọn)* Thêm `TELEGRAM_DAILY_DIGEST_CRON=0 0 8 * * MON-SAT` nếu muốn đổi giờ gửi bản tin tổng hợp buổi sáng (mặc định **08:00 sáng Thứ 2 – Thứ 7** theo giờ Việt Nam).

4. Bấm **Apply → OK**, sau đó **Restart** lại `Yb04BackendApplication`.
5. Nhìn log khởi động trong IntelliJ, thấy dòng sau là đã chạy thành công:
   ```text
   Telegram Bot Long Polling started.
   ```

### Cách B: Khi chạy bằng Docker / Máy chủ công ty (`.env`)
Mở file `.env` (tham khảo mẫu tại `.env.prod.example`) và điền:
```env
TELEGRAM_ENABLED=true
TELEGRAM_BOT_TOKEN=7123456789:AAHxxx...
TELEGRAM_GROUP_CHAT_ID=-1001234567890
TELEGRAM_DAILY_DIGEST_CRON=0 0 8 * * MON-SAT
```
Sau đó khởi động lại container backend (`docker compose up -d --build backend` hoặc `docker compose restart backend`).

---

## Phần 4: Liên Kết Nhân Sự & Kiểm Tra Kết Nối

1. Đăng nhập vào hệ thống web bằng tài khoản **Leader** (`admin@yb04.vn`).
2. Vào menu **Nhân sự**:
   - Cuộn xuống khung **Kênh Telegram Công ty & Bot Thông báo** để kiểm tra trạng thái hiện **`Bot đang bật`**.
   - Bấm nút **Gửi tin nhắn thử tới Group**. Nếu Group Telegram công ty nhận được tin nhắn từ Bot là kết nối thông suốt 100%.
3. Bấm **Sửa** trên từng nhân sự → điền ô **`@username Telegram`** (ví dụ: `nam_yb04`, có thể gõ có hoặc không có ký tự `@`) → **Lưu**.
4. Nhắc từng nhân sự mở **app Telegram**, tìm tên con Bot (`@yb04_project_bot`) và nhắn **`/start`** 1 lần để Bot tự lưu `chat_id` riêng (từ lúc này nhân sự đó sẽ nhận được thông báo riêng khi được giao việc và dùng được lệnh `/viectoi`).

---

## Phần 5: Danh Sách Lệnh Sử Dụng Trên App Telegram

Nhân sự và Leader có thể gõ trực tiếp các lệnh sau vào **Group công ty** hoặc **chat riêng với Bot**:

| Lệnh | Chức năng |
|---|---|
| `/start` | Liên kết tài khoản Telegram cá nhân với hệ thống YB04 |
| `/tondong` | Xem thống kê và Top 10 việc đang tồn đọng |
| `/viectoi` | Xem danh sách việc hàng ngày & đầu việc dự án đang giao cho bạn |
| `/quahan` | Xem các công việc đã quá hạn |
| `/homnay` | Xem các việc tạo hôm nay hoặc đến hạn hôm nay |
| `/help` | Hiển thị danh sách lệnh |

---

## Xử Lý Nhanh Khi Gặp Lỗi

- **Bấm "Gửi tin nhắn thử tới Group" báo lỗi không gửi được:**
  - Kiểm tra lại `TELEGRAM_BOT_TOKEN` xem có dư dấu cách hoặc sai ký tự không.
  - Kiểm tra `TELEGRAM_GROUP_CHAT_ID` có đúng dấu `-` ở đầu (ví dụ `-100...`) chưa.
  - Đảm bảo con Bot đã được mời vào đúng Group đó.
- **Gõ `/tondong` trong Group nhưng Bot im lặng:**
  - Kiểm tra đã `/setprivacy` → `Disable` trong `@BotFather` chưa, hoặc thử gõ `/tondong@<ten_bot_cua_ban>`.
- **Nhắn riêng `/start` cho Bot bị báo "chưa được liên kết":**
  - Tài khoản nhân sự trên web chưa được Leader điền đúng `@username Telegram` ở mục **Nhân sự**, hoặc tài khoản nhân sự đang bị khóa (`active = false`).
