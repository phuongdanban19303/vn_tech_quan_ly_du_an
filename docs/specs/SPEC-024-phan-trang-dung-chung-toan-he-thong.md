---
id: SPEC-024
title: "Phân Trang Dùng Chung (Pagination) Cho Toàn Hệ Thống"
status: done
updated_at: 2026-12-22
---

# Đặc Tả Kỹ Thuật: SPEC-024 — Phân Trang Dùng Chung Cho Toàn Hệ Thống

## 1. Mục tiêu
- Bổ sung thanh phân trang (`PaginationBar`) và logic phân trang dùng chung (`paginateItems` + `usePagination`) để giảm độ dài cuộn trang và tăng tốc độ hiển thị trên toàn bộ các màn hình danh sách / bảng dữ liệu trong hệ thống VN Tech.
- Giữ nguyên cấu trúc REST API Backend hiện hành (phân trang phía Client sau khi lọc/tìm kiếm), đảm bảo mượt, không gây hồi quy dữ liệu hay phá vỡ luồng lọc/drill-down hiện có.

## 2. Danh sách chức năng chính
- `F1` (**Pure Pagination Helper & Hook**):
  - Hàm thuần `paginateItems(items, page, pageSize)` tính toán: `pageItems`, `currentPage`, `totalItems`, `totalPages`, `startIndex`, `endIndex`, `pageSize`.
  - Hàm thuần `buildPageNumbers(currentPage, totalPages)` sinh dãy số trang rút gọn kèm dấu `…` (ví dụ: `[1, '…', 4, 5, 6, '…', 20]`).
  - Hook `usePagination(items, { defaultPageSize = 10, resetDeps = [] })`: quản lý `page` & `pageSize`, tự động reset về trang 1 khi `resetDeps` thay đổi (từ khóa tìm kiếm, bộ lọc trạng thái, dự án...) và tự kẹp `page` về `totalPages` khi danh sách ngắn đi (sau khi xóa bản ghi).
- `F2` (**UI Component `<PaginationBar />`**):
  - Hiển thị rõ: **`Hiển thị X–Y / Z mục`** (tiếng Việt thống nhất).
  - Bộ chọn số dòng mỗi trang: **`10 / 20 / 50`** (mặc định **`10`** hoặc `20` tùy trang; `ProductsPage` mặc định `20`).
  - Nút **`Trước`** / **`Sau`** (disable đúng ở trang đầu/cuối) + các nút số trang rút gọn (`aria-current="page"` cho trang hiện tại).
  - Khi `totalItems === 0`: không hiển thị thanh phân trang. Khi `totalPages <= 1` nhưng có dữ liệu: hiển thị gọn dòng tổng số mục + dropdown đổi `pageSize` (để người dùng thấy rõ hệ thống đang có phân trang).
- `F3` (**Tích hợp vào các trang danh sách chính**):
  - Danh mục nền: `ProductsPage`, `PartnersPage`, `UsersPage`, `AllocationsPage` (nếu có bảng).
  - Đấu thầu & Công việc: `BiddingPage`, `DailyTasksPage` *(chỉ áp dụng ở chế độ danh sách, không áp dụng ở tab `Bảng công việc`)*, `MyDailyTasksPage` *(chế độ danh sách)*, `GlobalTasksPage`, `ProjectTasksPage` *(chế độ danh sách)*.
  - Kho tài liệu: `ProjectDocumentsPage`, `DailyDocumentsPage`.

## 3. Hợp đồng Input / Output
- **Input (`paginateItems`):**
  - `items`: `Array` (nếu không phải mảng/`null`/`undefined` thì coi là `[]`).
  - `page`: số nguyên ≥ 1 (nếu sai kiểu, `NaN`, ≤ 0 thì kẹp về `1`; nếu > `totalPages` thì kẹp về `totalPages`).
  - `pageSize`: số nguyên ≥ 1 (nếu sai kiểu, `NaN`, ≤ 0 thì dùng hằng số `DEFAULT_PAGE_SIZE = 10`).
- **Output (`paginateItems`):**
  ```js
  {
    pageItems: Array,   // mảng con đã cắt cho trang hiện tại
    currentPage: Number, // 1..totalPages
    pageSize: Number,
    totalItems: Number,
    totalPages: Number,  // >= 1
    startItem: Number,   // 0 nếu rỗng, ngược lại 1-indexed
    endItem: Number      // 0 nếu rỗng
  }
  ```
- **Props (`<PaginationBar />`):**
  - `currentPage`, `totalPages`, `totalItems`, `pageSize`, `startItem`, `endItem`
  - `pageSizeOptions` (mặc định `[10, 20, 50]`)
  - `onPageChange(nextPage)`
  - `onPageSizeChange(nextPageSize)`
  - `itemLabel` (mặc định `'mục'`, có thể truyền `'sản phẩm'`, `'công việc'`, `'tài liệu'`, `'gói thầu'`...)
- **Ngoài phạm vi (Out of Scope):**
  - Phân trang server-side (`LIMIT/OFFSET` ở Backend Spring Boot). Sẽ triển khai sau khi dữ liệu thực tế vượt ngưỡng lớn (> 2.000 bản ghi/bảng).

## 4. Ràng buộc & Edge Cases
- `items` là `null`, `undefined`, không phải `Array` → trả `pageItems: []`, `totalItems: 0`, `totalPages: 1`, `startItem: 0`, `endItem: 0`.
- `page` âm, `0`, `NaN`, lớn hơn `totalPages` → tự động kẹp về `[1, totalPages]`.
- `pageSize` âm, `0`, `NaN` → tự động fallback về `DEFAULT_PAGE_SIZE = 10`.
- Khi lọc/tìm kiếm khiến kết quả từ 50 mục (trang 4) tụt xuống 3 mục → tự động reset về trang 1, không bao giờ hiện trang trống!
- Khi đang ở chế độ Kanban (`Bảng công việc`) hoặc Lịch (`Calendar`) → không cắt bớt dữ liệu theo trang để tránh mất card/lịch.
- Không phá vỡ các bài test hiện có (với bộ dữ liệu seed ≤ 10 dòng/bảng, toàn bộ dòng vẫn hiển thị đầy đủ trên trang 1).

## 5. Tiêu chí hoàn thành (DoD)
- [x] Có unit test cho `paginateItems`, `buildPageNumbers`, `usePagination` và component `<PaginationBar />` (RED → GREEN).
- [x] Đã tích hợp `<PaginationBar />` vào các màn hình trong mục `F3`.
- [x] `npx vitest run --run` và `npm run build` trong `frontend/` PASS 100%.
- [x] Cập nhật trạng thái `PLAN-024`, `SPEC-024` và `docs/INDEX.md`.
