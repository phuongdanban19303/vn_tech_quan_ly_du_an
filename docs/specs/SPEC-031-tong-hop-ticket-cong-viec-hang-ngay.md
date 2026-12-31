---
id: SPEC-031
title: "Tổng hợp Ticket Hàng ngày (Bảng ghi chú nhanh dạng lưới ô chữ nhật & Chuyển thành Công việc có Dẫn chứng)"
status: done
updated_at: 2026-12-31
---

# Đặc Tả Kỹ Thuật: SPEC-031 — Tổng hợp Ticket Hàng ngày

## 1. Mục tiêu
- Bổ sung mục **`Tổng hợp Ticket`** (`/daily-tickets`) trong nhóm **Công việc Hàng ngày** trên Sidebar để Sếp và nhân viên ghi nhận tức thì các vấn đề/đoạn chat/ảnh chụp/file tài liệu phát sinh mà không phải điền form công việc phức tạp.
- Hiển thị dạng **lưới các ô chữ nhật (Grid)** với **ô dấu `+` lớn ở đầu lưới**: kéo thả ảnh/file (`PNG/JPG/WEBP`, `Word`, `PDF`, `Excel`...) hoặc `Ctrl+V` ảnh trực tiếp vào màn hình là **tự động tạo ngay 1 ô Ticket mới** không cần bấm nút Tạo; bấm vào ô `+` để dán chữ / ghi chú nhanh rồi bấm `Tạo Ticket`.
- Cho phép **1 hoặc nhiều nhân sự** bấm **`+ Tạo công việc`** ngay trên cùng 1 Ticket để mở form tạo Công việc hàng ngày (để trống ô Tiêu đề, tự động gắn khối **Dẫn chứng gốc từ Ticket `TK-...`** và đính kèm file/ảnh dẫn chứng). Ticket đã có công việc sẽ tự động làm mờ đi và hiển thị danh sách nhân sự + công việc đã tạo; bên màn *Giao và nhận việc hàng ngày* hiển thị nhãn dẫn chứng `TK-...` để truy vết ngược lại Ticket gốc.

## 2. Danh sách chức năng chính
- `F1` — **Backend `daily_tickets` & Liên kết `daily_tasks` (`DailyTicketEntity`, `DailyTicketRepository`, `DailyTicketsService`, `DailyTicketsController`, `DailyTaskEntity`):**
  - Lưu trữ `DailyTicketEntity` (`id`, `code` dạng `TK-YYYYMM-NNN`, `content`, `attachments` JSON, `linkedTasks` JSON gồm `{ taskId, taskTitle, createdBy, createdByName, createdAt }`, `createdBy`, `createdAt`, `updatedAt`).
  - API: `GET /api/daily-tickets`, `POST /api/daily-tickets`, `PATCH /api/daily-tickets/{id}`, `DELETE /api/daily-tickets/{id}`, `POST /api/daily-tickets/{id}/create-task` (tạo `DailyTask` mới có `sourceTicketId`, `sourceTicketCode`, `sourceTicketContent`, `sourceTicketAttachments` và nối vào `linkedTasks` của Ticket — cho phép nhiều nhân sự cùng tạo nhiều công việc từ 1 Ticket).
- `F2` — **Pure Domain `daily-tickets.js` & Định tuyến / Sidebar / Topbar:**
  - Pure domain chuẩn hóa tạo/lọc/sửa/xóa/tạo công việc từ Ticket, kiểm tra đầu vào (chỉ cần có nội dung văn bản HOẶC ít nhất 1 tệp đính kèm).
  - Thêm route `/daily-tickets` (`daily_tickets`) vào `router.js`, menu **`Tổng hợp Ticket`** vào `DAILY_NAV` trong `Sidebar.jsx`, và tiêu đề trong `Topbar.jsx`.
- `F3` — **Màn hình Lưới ô chữ nhật `DailyTicketsPage.jsx` & Badge Dẫn chứng trên `DailyTasksPage.jsx`:**
  - Lưới ô chữ nhật (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-3`): ô đầu tiên có dấu `+` lớn ở giữa; kéo thả file/ảnh vào màn hình hoặc `Ctrl+V` ảnh tạo Ticket ngay lập tức.
  - Thẻ Ticket hiển thị ảnh preview (click phóng to bằng `FileViewerModal`), chip file Word/PDF/Excel, nội dung, nút **`+ Tạo công việc`**; thẻ đã có `>= 1` công việc sẽ làm mờ (`opacity-55 hover:opacity-100`) và hiện danh sách `Đã tạo việc bởi [Tên] → [Tên công việc]`.
  - Modal tạo công việc từ Ticket để **trống ô Tiêu đề**, hiện khối **Dẫn chứng gốc từ Ticket `TK-...`** và mang ảnh/file dẫn chứng sang công việc mới.
  - Bên `DailyTasksPage.jsx` hiển thị nhãn `Ticket: TK-...` trên công việc có nguồn từ Ticket, bấm vào xem lại nội dung & ảnh/file dẫn chứng gốc.

## 3. Hợp đồng Input / Output
- **POST `/api/daily-tickets`:** `{ content?: string, attachments?: Array<Attachment> }` (bắt buộc `content.trim().length > 0 || attachments.length > 0`) → `DailyTicketEntity`.
- **POST `/api/daily-tickets/{id}/create-task`:** Payload tạo `DailyTask` chuẩn (`title` bắt buộc, `description`, `assigneeIds`, `priority`, `dueDate`, `attachments`, `handoverDocs`, ...) → `{ ticket: DailyTicketEntity, task: DailyTaskEntity }`.

## 4. Ràng buộc & Edge Cases
- Đầu vào `null`, `undefined`, cả `content` rỗng lẫn `attachments` rỗng → từ chối bằng lỗi 400 rõ ràng.
- Nhiều nhân sự cùng bấm `+ Tạo công việc` trên 1 Ticket: đều tạo được công việc riêng và cùng xuất hiện trong `linkedTasks` của Ticket.
- Ticket chỉ có ảnh/file (không có chữ): vẫn tạo bình thường, hiển thị gọn đẹp, dẫn chứng sang công việc đầy đủ.
- Quyền xóa Ticket: người tạo hoặc Leader mới được xóa.

## 5. Tiêu chí hoàn thành (DoD)
- [x] Người dùng đã xem mockup tương tác và duyệt triển khai lên nhánh `dev`.
- [x] Backend Maven test cho `DailyTicketsIntegrationTest` PASS 100%.
- [x] Frontend Vitest + Vite build PASS 100%.
- [x] Đã cập nhật `PLAN-031`, `docs/INDEX.md` và đẩy lên nhánh `dev` (không đẩy `main`).
