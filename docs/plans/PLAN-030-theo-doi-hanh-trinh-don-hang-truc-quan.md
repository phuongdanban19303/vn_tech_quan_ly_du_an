---
id: PLAN-030
spec: "docs/specs/SPEC-030-theo-doi-hanh-trinh-don-hang-truc-quan.md"
status: done
updated_at: 2026-12-30
---

# Kế Hoạch Triển Khai: PLAN-030 — Theo dõi Hành trình Đơn hàng Trực quan & Tồn Kho Tập Kết

## 1. Tóm tắt phạm vi
- Hiện thực hóa đầy đủ `SPEC-030`: xây dựng pure domain tổng hợp hành trình phân nhánh vật lý của từng đơn nhập mua (`B1 → Kho/Tập kết → Điều chuyển → Điểm LĐ → Thi công`) và bảng tồn kho tập kết, gắn menu **`Theo dõi đơn hàng`** vào Sidebar Không gian Dự án (`/projects/:projectId/order-tracking`), thiết kế sơ đồ trực quan tương tác trên `OrderTrackingPage.jsx` và liên kết nhảy thẳng sang bước/phiếu tương ứng ở `FulfillmentPage.jsx`.

## 2. Phân rã chức năng & Checklist thực thi

- [x] **F1 — Pure Domain Tổng hợp Hành trình Đơn hàng & Tồn Kho Tập Kết**
  - **Mô tả:** Viết hàm thuần `buildProjectOrderTrackingReport` chuẩn hóa dữ liệu đơn mua, phiếu giao nhận (TH1/TH2/TH3/Kho tạm/Điều chuyển 2.1), phiếu thi công, phân bổ SL theo 4 chặng vật lý, tạo cây nhánh trạm (`stations`) kèm người phụ trách/ngày tháng/mặt hàng và gom nhóm tồn kho tập kết (`hubGroups`). Kiểm tra đầy đủ biên `null/undefined`, đơn chưa giao, đơn lưu kho chờ điều chuyển, đơn tách nhiều đợt.
  - **File test:** `frontend/src/domain/order-tracking.test.js`
  - **File code:** `frontend/src/domain/order-tracking.js`
  - **Lệnh kiểm chứng:** `npx vitest run src/domain/order-tracking.test.js`

- [x] **F2 — Định tuyến SPA, Menu Sidebar Không gian Dự án & Topbar**
  - **Mô tả:** Bổ sung `order_tracking` (`/projects/:projectId/order-tracking` và `/projects/:projectId/order_tracking`) vào `router.js`, thêm mục **`Theo dõi đơn hàng`** vào `KHÔNG GIAN DỰ ÁN` trong `Sidebar.jsx` (có khóa mềm khi chưa mở khóa GĐ2) và tiêu đề trên `Topbar.jsx`.
  - **File test:** `frontend/src/utils/router.test.js`, `frontend/src/components/Layout/Sidebar.test.jsx`
  - **File code:** `frontend/src/utils/router.js`, `frontend/src/components/Layout/Sidebar.jsx`, `frontend/src/components/Layout/Topbar.jsx`
  - **Lệnh kiểm chứng:** `npx vitest run src/utils/router.test.js src/components/Layout/Sidebar.test.jsx`

- [x] **F3 — Màn hình Trực quan `OrderTrackingPage.jsx` & Tích hợp Điều hướng `App.jsx` / `FulfillmentPage.jsx`**
  - **Mô tả:** Xây dựng `OrderTrackingPage.jsx` gồm 5 thẻ KPI lọc theo vị trí hàng, thanh tìm kiếm + lọc người phụ trách + chuyển chế độ xem (`Sơ đồ theo Đơn hàng` / `Tồn theo Kho & Điểm tập kết`), sơ đồ phân nhánh ngang trực quan có hiệu ứng làm mờ các đơn bên cạnh khi mở xổ, hộp chi tiết trạm khi click vào từng trạm (xem mặt hàng, liên hệ, biên bản đính kèm) và nút nhảy thẳng sang Bước 1/2/3 đúng bản ghi (`__jumpTargetId`) trên `FulfillmentPage.jsx`; nạp dữ liệu route `order_tracking` trong `App.jsx`.
  - **File test:** `frontend/src/pages/OrderTrackingPage.test.jsx`
  - **File code:** `frontend/src/pages/OrderTrackingPage.jsx`, `frontend/src/pages/FulfillmentPage.jsx`, `frontend/src/App.jsx`
  - **Lệnh kiểm chứng:** `npx vitest run src/pages/OrderTrackingPage.test.jsx`

## 3. Nhật ký cập nhật

| Ngày | Nội dung cập nhật | Kết quả kiểm thử |
| :--- | :--- | :--- |
| 2026-12-30 | Khởi tạo `SPEC-030` & `PLAN-030` sau khi người dùng duyệt phương án thiết kế và yêu cầu chạy local | Chưa chạy |
| 2026-12-30 | Hoàn thành TDD `F1..F3`, chạy toàn bộ Vitest & Vite build trên local (chưa push git) | 58/58 files (170/170 tests PASS) + `vite build` PASS |
