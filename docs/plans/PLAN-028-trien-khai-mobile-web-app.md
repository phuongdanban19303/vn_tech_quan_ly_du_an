---
id: PLAN-028
spec: "docs/specs/SPEC-028-trien-khai-mobile-web-app.md"
status: done
updated_at: 2026-12-28
---

# Kế Hoạch Triển Khai: PLAN-028 — Mobile Web-App Quản Lý Công Việc Hàng Ngày (`webapp/`)

## 1. Tóm tắt phạm vi
- Gỡ bỏ phần Triển khai dự án (`FulfillmentPage`) khỏi `webapp/`, thay thế bằng bộ chức năng **đầy đủ 100% Quản lý Công việc & Tạo Công việc Hàng ngày**: Tổng quan tiến độ theo trạng thái & nhân sự, Giao & Nhận việc (tạo/sửa/xóa/nhân bản/chọn nhiều người/lọc đa chiều/upload file/giấy tờ nhận lại), Việc của tôi, và Quản lý Tài liệu & Giấy tờ nhận lại hàng ngày.

## 2. Phân rã chức năng & Checklist thực thi

- [x] **F1 — Khởi tạo `webapp/` độc lập + Cấu hình PWA**
- [x] **F2 — API Client, Auth (JWT) & Telegram Mini App (`initData`)**
- [x] **F3 — Mobile Shell, Bottom Tab Bar & Thông báo**
- [x] **F4 — Nâng cấp Tổng quan Công việc Hàng ngày (`HomePage.tsx`) & Bỏ phần Dự án/Hợp đồng**
  - **Mô tả:** Gỡ `FulfillmentPage.tsx` và các API dự án khỏi `webapp/`. Nâng cấp `HomePage.tsx` thành màn **Tổng quan công việc hàng ngày** đầy đủ (4 thẻ trạng thái `Tồn đọng / Đang làm / Hoàn thành / Hủy` + thanh tiến độ + danh sách drill-down theo trạng thái + thống kê tiến độ từng nhân sự).
  - **File test:** `webapp/src/pages/HomePage.test.tsx`
  - **File code:** `webapp/src/pages/HomePage.tsx`, `webapp/src/App.tsx`, `webapp/src/components/Layout/BottomTabBar.tsx`
  - **Lệnh kiểm chứng:** `cd webapp; npx vitest run src/pages/HomePage.test.tsx src/components/Layout/BottomTabBar.test.tsx`

- [x] **F5 — Hoàn thiện Đầy Đủ Chức năng Tạo/Sửa/Lọc Công việc Hàng ngày (`DailyTasksPage.tsx` & `MyTasksPage.tsx`)**
  - **Mô tả:** Bổ sung đầy đủ: tìm kiếm từ khóa, lọc phạm vi (`Tất cả`, `Chờ nhận`, `Việc của tôi`), lọc trạng thái (`Tồn đọng`, `Đang làm`, `Hoàn thành`, `Quá hạn`), lọc mức độ, lọc theo nhân sự, lọc ngày (`Tất cả`, `Hôm nay`, `Hôm qua`); Form Tạo & Sửa hỗ trợ **chọn nhiều nhân sự**, **ngày giờ tạo & kết thúc**, **mô tả & kết quả**, **upload file thật (`/api/files/upload`) + nút Đã nhận (chỉ 1 lần)**, danh sách **Giấy tờ nhận lại** (thêm/xóa dòng, trạng thái, thời gian, ghi chú, file, nút Đã nhận), nút **Lưu việc và nhân bản**, nút **Xóa việc** & **Xem file**.
  - **File test:** `webapp/src/pages/DailyTasksPage.test.tsx`, `webapp/src/pages/MyTasksPage.test.tsx`
  - **File code:** `webapp/src/pages/DailyTasksPage.tsx`, `webapp/src/pages/MyTasksPage.tsx`, `webapp/src/components/DailyTasks/TaskFormModal.tsx`, `webapp/src/components/DailyTasks/HandoverDocsEditor.tsx`, `webapp/src/utils/taskHelpers.ts`
  - **Lệnh kiểm chứng:** `cd webapp; npx vitest run src/pages/DailyTasksPage.test.tsx src/pages/MyTasksPage.test.tsx`

- [x] **F6 — Màn hình Quản lý Tài liệu & Giấy tờ Hàng ngày (`DailyDocumentsPage.tsx`)**
  - **Mô tả:** Xây dựng màn hình Tab 4 (`Tài liệu`) tổng hợp toàn bộ **Giấy tờ nhận lại** (`Chưa nhận` / `Đã nhận`) và **Tệp đính kèm** của công việc hàng ngày; hỗ trợ lọc nhanh `Tất cả`, `Chưa nhận`, `Đã nhận`, bấm đánh dấu `Đã nhận` hoặc mở file trực tiếp.
  - **File test:** `webapp/src/pages/DailyDocumentsPage.test.tsx`
  - **File code:** `webapp/src/pages/DailyDocumentsPage.tsx`, `webapp/src/App.tsx`
  - **Lệnh kiểm chứng:** `cd webapp; npx vitest run` và `npx tsc --noEmit` và `npx vite build`

## 3. Nhật ký cập nhật

| Ngày | Nội dung cập nhật | Kết quả kiểm thử |
| :--- | :--- | :--- |
| 2026-12-28 | Điều chỉnh theo phản hồi: bỏ Dự án/Hợp đồng khỏi `webapp/`, bổ sung đầy đủ tính năng Quản lý & Tạo Công việc Hàng ngày + Tài liệu hàng ngày | `vitest run` PASS 8/8 files (12/12 tests), `tsc --noEmit` PASS, `vite build` PASS (1.97s) |
