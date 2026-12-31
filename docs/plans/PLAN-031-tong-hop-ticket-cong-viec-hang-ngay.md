---
id: PLAN-031
spec: "docs/specs/SPEC-031-tong-hop-ticket-cong-viec-hang-ngay.md"
status: done
updated_at: 2026-12-31
---

# Kế Hoạch Triển Khai: PLAN-031 — Tổng hợp Ticket Hàng ngày

## 1. Tóm tắt phạm vi
- Hiện thực hóa đầy đủ `SPEC-031` trên nhánh `dev`: Backend Java 21 (`daily_tickets` + liên kết `daily_tasks`), Pure Domain & Routing/Sidebar Frontend, màn hình lưới ô chữ nhật `DailyTicketsPage.jsx` hỗ trợ kéo thả / `Ctrl+V` tạo Ticket tức thì, và truy vết dẫn chứng Ticket trên `DailyTasksPage.jsx`.

## 2. Phân rã chức năng & Checklist thực thi

- [x] **F1 — Backend `daily_tickets` & Liên kết dẫn chứng trong `daily_tasks`**
  - **Mô tả:** Tạo `DailyTicketEntity`, `DailyTicketRepository`, `DailyTicketsService`, `DailyTicketsController`; bổ sung `sourceTicketId`, `sourceTicketCode`, `sourceTicketContent`, `sourceTicketAttachments` vào `DailyTaskEntity` & `DailyTasksService`; cho phép tạo Ticket nhanh (chỉ cần chữ hoặc file) và nhiều nhân sự cùng tạo nhiều công việc từ 1 Ticket qua `POST /api/daily-tickets/{id}/create-task`.
  - **File test:** `backend/src/test/java/com/yb04/backend/DailyTicketsIntegrationTest.java`
  - **File code:** `backend/src/main/java/com/yb04/backend/entity/DailyTicketEntity.java`, `DailyTicketRepository.java`, `DailyTicketsService.java`, `DailyTicketsController.java`, `DailyTaskEntity.java`, `DailyTasksService.java`
  - **Lệnh kiểm chứng:** `.\mvnw.cmd test -Dtest=DailyTicketsIntegrationTest`

- [x] **F2 — Pure Domain `daily-tickets.js` & Router / Sidebar / Topbar**
  - **Mô tả:** Cài đặt hàm thuần tạo/sửa/xóa/tạo công việc từ Ticket và kiểm tra biên; thêm `/daily-tickets` vào `router.js`, mục **`Tổng hợp Ticket`** vào `DAILY_NAV` trong `Sidebar.jsx`, và tiêu đề `Topbar.jsx`.
  - **File test:** `frontend/src/domain/daily-tickets.test.js`, `frontend/src/utils/router.test.js`, `frontend/src/components/Layout/Sidebar.test.jsx`
  - **File code:** `frontend/src/domain/daily-tickets.js`, `frontend/src/utils/router.js`, `frontend/src/components/Layout/Sidebar.jsx`, `frontend/src/components/Layout/Topbar.jsx`
  - **Lệnh kiểm chứng:** `npx vitest run src/domain/daily-tickets.test.js src/utils/router.test.js src/components/Layout/Sidebar.test.jsx`

- [x] **F3 — Màn hình Lưới ô chữ nhật `DailyTicketsPage.jsx`, Truy vết trên `DailyTasksPage.jsx` & Đấu nối `App.jsx`**
  - **Mô tả:** Xây dựng `DailyTicketsPage.jsx` dạng lưới ô chữ nhật với ô `+` ở đầu (kéo thả hoặc `Ctrl+V` ảnh tự động tạo Ticket ngay lập tức; click ô `+` để nhập chữ/file), thẻ Ticket làm mờ khi đã có người tạo công việc, giữ nút **`+ Tạo công việc`** mở modal để trống ô Tiêu đề kèm khối Dẫn chứng gốc; bổ sung nhãn `Ticket: TK-...` xem lại dẫn chứng trên `DailyTasksPage.jsx` và đấu nối `backendAdapter.js`, `dataStore.js`, `App.jsx`.
  - **File test:** `frontend/src/pages/DailyTicketsPage.test.jsx`
  - **File code:** `frontend/src/pages/DailyTicketsPage.jsx`, `frontend/src/pages/DailyTasksPage.jsx`, `frontend/src/services/backendAdapter.js`, `frontend/src/services/dataStore.js`, `frontend/src/App.jsx`
  - **Lệnh kiểm chứng:** `npx vitest run && npx vite build`

## 3. Nhật ký cập nhật

| Ngày | Nội dung cập nhật | Kết quả kiểm thử |
| :--- | :--- | :--- |
| 2026-12-31 | Khởi tạo `SPEC-031` & `PLAN-031` sau khi người dùng duyệt mockup lưới ô chữ nhật và yêu cầu đẩy lên `dev` | Chưa chạy |
| 2026-12-31 | Hoàn thành `F1..F3` Backend + Frontend, chạy kiểm thử toàn bộ và đẩy lên nhánh `dev` | Backend `DailyTickets+DailyTasks` 2/2 PASS; Frontend 60/60 files (176/176 tests PASS) + `vite build` PASS |
