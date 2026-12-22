---
id: PLAN-024
spec: "docs/specs/SPEC-024-phan-trang-dung-chung-toan-he-thong.md"
status: done
updated_at: 2026-12-22
---

# Kế Hoạch Triển Khai: PLAN-024 — Phân Trang Dùng Chung Cho Toàn Hệ Thống

## 1. Tóm tắt phạm vi
- Triển khai `F1`, `F2`, `F3` theo `SPEC-024`: pure pagination helper + React hook (`usePagination`), component UI `<PaginationBar />`, và tích hợp vào 11 màn hình danh sách/bảng chính trên Frontend (phân trang phía Client sau khi lọc/tìm kiếm, không thay đổi REST API Backend).

## 2. Phân rã chức năng & Checklist thực thi

- [x] **F1 — Pure helper `paginateItems`, `buildPageNumbers` & hook `usePagination`**
  - **Mô tả:** Xử lý đầy đủ input validation (`null`, `undefined`, non-array, `NaN`, số ≤ 0, vượt `totalPages`), cắt trang chính xác, sinh dãy số trang rút gọn có dấu `…`, và tự reset về trang 1 khi `resetDeps` thay đổi.
  - **File test:** `frontend/src/utils/pagination.test.js`
  - **File code:** `frontend/src/utils/pagination.js`, `frontend/src/hooks/usePagination.js`
  - **Lệnh kiểm chứng:** `cd frontend; npx vitest run src/utils/pagination.test.js`

- [x] **F2 — UI Component `<PaginationBar />`**
  - **Mô tả:** Hiển thị `Hiển thị X–Y / Z <itemLabel>`, dropdown `pageSize` (`10 / 20 / 50`), nút `Trước` / số trang rút gọn / `Sau` với `aria-current="page"`, ẩn hoàn toàn khi `totalItems === 0`, thu gọn khi `totalPages <= 1`.
  - **File test:** `frontend/src/components/Common/PaginationBar.test.jsx`
  - **File code:** `frontend/src/components/Common/PaginationBar.jsx`
  - **Lệnh kiểm chứng:** `cd frontend; npx vitest run src/components/Common/PaginationBar.test.jsx`

- [x] **F3a — Tích hợp nhóm Danh mục nền (`ProductsPage`, `PartnersPage`, `UsersPage`, `AllocationsPage`)**
  - **Mô tả:** Áp dụng `usePagination` + `<PaginationBar />` sau bước lọc/tìm kiếm (`ProductsPage` mặc định `20`/trang, các trang còn lại `10`/trang), reset về trang 1 khi đổi bộ lọc/từ khóa.
  - **File test:** `frontend/src/pages/MasterDataPages.test.jsx` (và mở rộng kiểm tra phân trang ở `ProductsPage` / `PaginationBar`)
  - **File code:** `frontend/src/pages/ProductsPage.jsx`, `frontend/src/pages/PartnersPage.jsx`, `frontend/src/pages/UsersPage.jsx`, `frontend/src/pages/AllocationsPage.jsx`
  - **Lệnh kiểm chứng:** `cd frontend; npx vitest run src/pages/MasterDataPages.test.jsx src/pages/UsersTelegram.test.jsx`

- [x] **F3b — Tích hợp nhóm Đấu thầu & Công việc (`BiddingPage`, `DailyTasksPage`, `MyDailyTasksPage`, `GlobalTasksPage`, `ProjectTasksPage`)**
  - **Mô tả:** Phân trang ở chế độ Danh sách (`defaultPageSize: 10`), KHÔNG cắt dữ liệu khi ở chế độ `Bảng công việc` (Kanban) hoặc `Lịch` (Calendar).
  - **File test:** `frontend/src/pages/BiddingPage.test.jsx`, `frontend/src/pages/DailyTasksPage.test.jsx`, `frontend/src/pages/MyDailyTasksPage.test.jsx`, `frontend/src/pages/GlobalTasksPage.test.jsx`
  - **File code:** `frontend/src/pages/BiddingPage.jsx`, `frontend/src/pages/DailyTasksPage.jsx`, `frontend/src/pages/MyDailyTasksPage.jsx`, `frontend/src/pages/GlobalTasksPage.jsx`, `frontend/src/pages/ProjectTasksPage.jsx`
  - **Lệnh kiểm chứng:** `cd frontend; npx vitest run src/pages/BiddingPage.test.jsx src/pages/DailyTasksPage.test.jsx src/pages/MyDailyTasksPage.test.jsx src/pages/GlobalTasksPage.test.jsx`

- [x] **F3c — Tích hợp nhóm Kho tài liệu (`ProjectDocumentsPage`, `DailyDocumentsPage`)**
  - **Mô tả:** Phân trang danh sách tài liệu dự án & tài liệu hàng ngày (`defaultPageSize: 10`), reset về trang 1 khi đổi bộ lọc/tab/từ khóa.
  - **File test:** `frontend/src/pages/ProjectDocumentsPage.test.jsx`, `frontend/src/pages/DailyDocumentsPage.test.jsx`
  - **File code:** `frontend/src/pages/ProjectDocumentsPage.jsx`, `frontend/src/pages/DailyDocumentsPage.jsx`
  - **Lệnh kiểm chứng:** `cd frontend; npx vitest run src/pages/ProjectDocumentsPage.test.jsx src/pages/DailyDocumentsPage.test.jsx`

- [x] **F4 — Kiểm chứng toàn bộ test & build**
  - **Mô tả:** Chạy toàn bộ test suite (`npx vitest run --run`) và `npm run build` trong `frontend/`.
  - **Lệnh kiểm chứng:** `cd frontend; npx vitest run --run; npm run build`

## 3. Nhật ký cập nhật

| Ngày | Nội dung cập nhật | Kết quả test |
| :--- | :--- | :--- |
| 2026-12-22 | Hoàn tất `F1..F4`, `vitest` 32/32 file (82/82 test) & `vite build` | PASS 100% |
