---
id: PLAN-021
spec: SPEC-021
status: done # pending | in-progress | done
updated_at: 2026-12-21
---

# Kế Hoạch Triển Khai: PLAN-021 — Thông Báo Realtime (SSE), Email & Phân Luồng Telegram

## 1. Phân rã Chức năng & Task (TDD)

- [x] **F1: Domain & Unit Test Lọc Thông Báo Theo Vai Trò & Nhắc Hạn**
  - **File test:** `frontend/src/domain/notifications.test.js`
  - **File code:** `frontend/src/domain/notifications.js` (quy tắc hiển thị, định dạng mốc hạn `1 ngày` / `hôm nay` / `1 giờ` / `quá hạn`, label loại sự kiện)
  - **Kiểm chứng:** `vitest run --run src/domain/notifications.test.js`

- [x] **F2: Backend `notifications` + SSE Realtime (`/api/notifications/stream`) + Scheduler Quét Hạn + Nginx SSE**
  - **File code:**
    - `backend/src/main/resources/db/schema-postgresql.sql` (bảng `notifications`)
    - `backend/src/main/java/com/yb04/backend/entity/NotificationEntity.java` & `NotificationRepository.java`
    - `backend/src/main/java/com/yb04/backend/module/notifications/NotificationsService.java` (lưu DB, phát SSE `SseEmitter`, chống trùng `dedupeKey`, quét `@Scheduled` nhắc hạn 1 ngày / hôm nay / 1 giờ / quá hạn)
    - `backend/src/main/java/com/yb04/backend/module/notifications/NotificationsController.java` (`GET /api/notifications`, `GET /api/notifications/stream`, `PATCH /{id}/read`, `POST /read-all`)
    - `backend/src/main/java/com/yb04/backend/config/WebMvcAuthConfig.java` (cho phép `/api/notifications/stream?token=...` xác thực JWT qua query param)
    - `deploy/nginx/default.conf` (`proxy_buffering off` cho `/api/notifications/stream`)
  - **Kiểm chứng:** Backend compile & Docker build pass.

- [x] **F3: Gửi Email (`spring-boot-starter-mail`) & Phân Luồng Telegram (Nhân sự riêng vs Group công ty)**
  - **File code:**
    - `backend/pom.xml`, `application.yml`, `.env.prod.example`, `docker-compose.prod.yml` (thêm `spring-boot-starter-mail` + biến `MAIL_*`)
    - `backend/src/main/java/com/yb04/backend/module/notifications/EmailNotificationService.java` (gửi mail bất đồng bộ an toàn)
    - `backend/src/main/java/com/yb04/backend/module/telegram/TelegramBotService.java` (gửi riêng nhân sự vs gửi vào Group chung công ty theo đúng SPEC-021)
    - Gắn trigger từ `DailyTasksService`, `ProjectTasksService`, `ProjectDocumentsService` (hoặc `AcceptanceDossier` duyệt/từ chối file).

- [x] **F4: Frontend Topbar (Bỏ `PostgreSQL Live` → Icon Chuông Realtime + Dropdown)**
  - **File test:** `frontend/src/components/Layout/Topbar.test.jsx`
  - **File code:**
    - `frontend/src/components/Layout/Topbar.jsx` (bỏ `PostgreSQL Live`, thêm Icon Chuông + badge chưa đọc + dropdown thông báo)
    - `frontend/src/services/backendAdapter.js` (`fetchNotifications`, `markNotificationRead`, `markAllNotificationsRead`)
    - `frontend/src/App.jsx` (kết nối SSE `EventSource` khi `backendMode === 'live'`, hiển thị Toast khi có thông báo mới, điều hướng khi bấm vào thông báo)
  - **Kiểm chứng:** `vitest run` + `npm run build` + `docker compose up -d --build`.
