---
id: SPEC-021
title: "Thông Báo Realtime (SSE), Icon Chuông Topbar, Email & Phân Luồng Telegram Chống Nhiễu"
status: done
updated_at: 2026-12-21
---

# Đặc Tả Kỹ Thuật: SPEC-021 — Thông Báo Realtime (SSE), Email & Phân Luồng Telegram

## 1. Mục tiêu
- Thay thế badge `PostgreSQL Live` trên Topbar bằng **Icon Chuông Thông báo Realtime** (hiển thị số lượng chưa đọc, dropdown xem thông báo & nhảy thẳng tới công việc/tài liệu).
- Xây dựng hệ thống đẩy thông báo tức thì qua **SSE (Server-Sent Events)** kết hợp lưu trữ bền vững trong bảng `notifications` và quét nhắc hạn tự động bằng **Spring Scheduler**.
- Lọc thông báo theo đúng vai trò (Nhân sự vs Leader) để tránh loãng thông tin, đồng thời gửi qua **Email** và **Telegram phân luồng thông minh**.

## 2. Danh sách chức năng chính
- `F1`: **Quy tắc lọc thông báo theo Vai trò (Anti-Noise)**
  - **Nhân sự (Staff — chỉ nhận thông báo của chính mình):**
    - Được giao công việc mới (cả Việc hàng ngày & Việc trong dự án).
    - Công việc sắp đến hạn: **còn 1 ngày**, **trong hôm nay**, **còn 1 giờ**.
    - File tài liệu của mình được Leader **duyệt** hoặc **từ chối** (kèm lý do nếu có).
  - **Leader hệ thống:**
    - Công việc của nhân sự **đã hoàn thành** hoặc **bị hủy**.
    - Công việc **sắp quá hạn** (còn 1 ngày / hôm nay / 1 giờ) hoặc **đã quá hạn**.
- `F2`: **Backend Realtime SSE + Lưu trữ `notifications` + Scheduler quét hạn**
  - Bảng `notifications` (`id`, `recipient_user_id`, `event_type`, `title`, `message`, `target_type`, `target_id`, `project_id`, `is_read`, `dedupe_key`, `created_at`).
  - Endpoint `GET /api/notifications/stream` (`SseEmitter`), `GET /api/notifications`, `PATCH /api/notifications/{id}/read`, `POST /api/notifications/read-all`.
  - Scheduler định kỳ (mỗi 5 phút) kiểm tra hạn hoàn thành `dueDate` của `daily_tasks` và `project_tasks` để sinh thông báo mốc `1 ngày` / `hôm nay` / `1 giờ` / `quá hạn`, dùng `dedupe_key` chống gửi trùng lặp.
  - Cấu hình Nginx (`deploy/nginx/default.conf`) tắt `proxy_buffering off` cho `/api/notifications/stream`.
- `F3`: **Gửi Email & Phân luồng Telegram chống nhiễu**
  - **Telegram 2 kênh tách bạch:**
    1. *Chat riêng từng Nhân sự (`telegram_chat_id`)*: giao việc mới, nhắc hạn (1 ngày / hôm nay / 1 giờ), duyệt/từ chối file.
    2. *Group chung công ty (`TELEGRAM_GROUP_CHAT_ID`)*: tổng hợp đầu ngày (8:00), việc mở chưa ai nhận / việc Khẩn cấp, nhân sự **hoàn thành** / **hủy** công việc, và việc **sắp quá hạn** / **đã quá hạn**.
  - **Email (`spring-boot-starter-mail`):** gửi bất đồng bộ (`@Async`) tới email của đúng nhân sự (theo kênh 1) và email của Leader (theo các sự kiện quản lý: hoàn thành/hủy, sắp quá hạn/quá hạn); bật/tắt qua biến `MAIL_ENABLED` trong `.env.prod`.
- `F4`: **Frontend Topbar (Bỏ `PostgreSQL Live` → Icon Thông báo Realtime)**
  - Bỏ badge `PostgreSQL Live` trong `Topbar.jsx`.
  - Thêm nút **Icon Chuông** có badge số chưa đọc, kết nối `EventSource` (hoặc fetch stream kèm JWT) nhận thông báo realtime + hiển thị Toast popup nhẹ khi có thông báo mới.
  - Dropdown danh sách thông báo, nút *Đánh dấu đã đọc tất cả*, và bấm vào từng thông báo để nhảy tới đúng màn hình công việc/tài liệu.

## 3. Hợp đồng Input / Output
- `GET /api/notifications` → `{ unreadCount: number, items: Notification[] }` (chỉ trả về thông báo có `recipientUserId == currentUser.id`).
- `GET /api/notifications/stream?token=<jwt>` → `text/event-stream` phát sự kiện `notification` ngay khi có bản ghi mới cho user đó.
- `PATCH /api/notifications/{id}/read` → đánh dấu 1 thông báo đã đọc.
- `POST /api/notifications/read-all` → đánh dấu tất cả thông báo của user hiện tại đã đọc.

## 4. Ràng buộc & Edge Cases
- Nhân sự A tuyệt đối không nhận/xem được thông báo của Nhân sự B (`403` hoặc lọc theo `currentUser.id`).
- Scheduler không được gửi trùng thông báo cho cùng 1 công việc + cùng 1 mốc thời gian (chống trùng bằng `dedupe_key` unique).
- Lỗi gửi Email hoặc Telegram (sai mật khẩu SMTP, mất mạng tạm thời) chỉ log warning, không làm crash thao tác chính trên web.

## 5. Tiêu chí hoàn thành (DoD)
- [ ] Unit test cho bộ lọc thông báo theo vai trò & chống trùng mốc hạn.
- [ ] Backend SSE + `notifications` + Email + Telegram phân luồng hoạt động ổn định.
- [ ] Topbar bỏ `PostgreSQL Live`, thay bằng Icon Chuông Realtime.
- [ ] Cập nhật `PLAN-021` và `docs/INDEX.md`.
