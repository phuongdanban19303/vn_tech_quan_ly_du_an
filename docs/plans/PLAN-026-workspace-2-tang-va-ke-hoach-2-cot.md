---
id: PLAN-026
spec: "docs/specs/SPEC-026-workspace-2-tang-va-ke-hoach-2-cot.md"
status: done
updated_at: 2026-12-23
---

# Kế Hoạch Triển Khai: PLAN-026 — Workspace Dự Án 2 Tầng & Kế Hoạch Giao Việc 2 Cột

> **Plan dự kiến** (chờ người dùng duyệt `SPEC-026` ở **Checkpoint 1** và `PLAN-026` ở **Checkpoint 2**). Tuyệt đối không sửa code production trước khi duyệt.

## 1. Tóm tắt phạm vi
- Tái cấu trúc Sidebar & điều hướng Frontend sang mô hình 2 tầng (Toàn công ty → Ngữ cảnh 1 Dự án), bỏ mục `Tài liệu toàn công ty`.
- Chia màn `Kế hoạch & Giao việc` thành 2 cột cạnh nhau ngay từ `lg:` (`≥ 1024px`) với khóa mềm GĐ2 khi GĐ1 chưa ký hợp đồng.
- Thuần Frontend (không đổi schema SQL hay Backend API).

## 2. Phân rã chức năng & Checklist thực thi

- [x] **F1 — Pure helper hợp nhất thực thể dự án & trạng thái khóa mềm**
  - **Mô tả:** Viết `buildUnifiedProjectEntities`, `resolveEntityContext`, `filterProjectScopedTasks`, `filterProjectScopedDocs`, xử lý đầy đủ đầu vào `null`/`undefined`/mảng rỗng, liên kết chéo `bidPackageId ↔ projectId` và cờ `isExecutionUnlocked`.
  - **File test:** `frontend/src/utils/workspaceContext.test.js`
  - **File code:** `frontend/src/utils/workspaceContext.js`
  - **Lệnh kiểm chứng:** `cd frontend; npx vitest run src/utils/workspaceContext.test.js`

- [x] **F2 — Sidebar 2 tầng (Toàn công ty / Ngữ cảnh 1 Dự án) & bỏ `Tài liệu toàn công ty`**
  - **Mô tả:** Cập nhật `Sidebar.jsx` để hiển thị 2 chế độ: ngoài cùng chỉ gồm `Công việc Hàng ngày`, `Dự án` (`Báo cáo tổng quan` cho Admin + `Danh sách Dự án & Gói thầu`), `Danh mục dùng chung`; khi đã chọn 1 dự án thì sổ ra Sidebar ngữ cảnh với nút `← Tất cả dự án`, badge trạng thái, nút `⇄ Đổi nhanh` (`ProjectPickerModal`) và menu con đúng dự án đó (có icon 🔒 mềm cho `GĐ2: Triển khai` khi chưa ký HĐ).
  - **File test:** `frontend/src/components/Layout/Sidebar.test.jsx`
  - **File code:** `frontend/src/components/Layout/Sidebar.jsx`
  - **Lệnh kiểm chứng:** `cd frontend; npx vitest run src/components/Layout/Sidebar.test.jsx`

- [x] **F3 — Trang trung tâm `Danh sách Dự án & Gói thầu` + Điều hướng sau khi tạo mới**
  - **Mô tả:** Xây dựng màn danh sách thống nhất (lọc `Tất cả / Đang đấu thầu / Đang triển khai / Hoàn thành`, tìm kiếm, nút `+ Tạo mới Dự án / Gói thầu`). Bấm vào 1 mục hoặc tạo mới xong tự mở ngữ cảnh dự án và vào thẳng bước phù hợp.
  - **File test:** `frontend/src/pages/ProjectsHubPage.test.jsx`
  - **File code:** `frontend/src/pages/ProjectsHubPage.jsx`, `frontend/src/App.jsx`
  - **Lệnh kiểm chứng:** `cd frontend; npx vitest run src/pages/ProjectsHubPage.test.jsx`

- [x] **F4 — Màn `Kế hoạch & Giao việc` 2 cột song song (`lg:grid-cols-2`) & Khóa mềm GĐ2**
  - **Mô tả:** Bỏ dropdown lọc dự án & giai đoạn khi đang ở trong ngữ cảnh 1 dự án. Render 2 cột cạnh nhau từ `lg:` (`1024px+`): trái `GĐ1: Đấu thầu`, phải `GĐ2: Triển khai` (card gọn không khoảng trắng thừa). Khi `!isExecutionUnlocked`, hiện banner khóa mềm 🔒: Admin vẫn gán `assigneeId` chuẩn bị trước được, Nhân viên bị khóa nút `Nhận việc` & sửa ở cột GĐ2. Giữ bộ lọc `Tất cả | Chờ nhận việc | Việc của tôi` & chuyển `Danh sách | Kanban`.
  - **File test:** `frontend/src/pages/ProjectTasksPage.test.jsx`
  - **File code:** `frontend/src/pages/ProjectTasksPage.jsx`
  - **Lệnh kiểm chứng:** `cd frontend; npx vitest run src/pages/ProjectTasksPage.test.jsx`

- [x] **F5 — Gắn ngữ cảnh dự án cho `Tài liệu Dự án`, `App.jsx` & URL/Thông báo**
  - **Mô tả:** Cập nhật `App.jsx` lưu `activeEntityKey` (fallback về Toàn công ty nếu entity không còn tồn tại), tự khóa lọc `ProjectDocumentsPage` theo dự án đang mở, và đồng bộ các lối nhảy từ `PortfolioReportPage`, Chuông thông báo, `onJumpToLocation`.
  - **File test:** `frontend/src/pages/ProjectDocumentsPage.test.jsx`, `frontend/src/pages/MasterDataPages.test.jsx`
  - **File code:** `frontend/src/pages/ProjectDocumentsPage.jsx`, `frontend/src/App.jsx`
  - **Lệnh kiểm chứng:** `cd frontend; npx vitest run src/pages/ProjectDocumentsPage.test.jsx src/pages/MasterDataPages.test.jsx`

- [x] **F6 — Kiểm chứng toàn bộ test, build & cập nhật tài liệu**
  - **Mô tả:** Chạy toàn bộ `npx vitest run --run` và `npm run build` trong `frontend/`, rà lại giao diện trên màn laptop `1024px–1440px`, cập nhật `SPEC-026`, `PLAN-026`, `docs/INDEX.md`.
  - **Lệnh kiểm chứng:** `cd frontend; npx vitest run --run; npm run build`

## 3. Nhật ký cập nhật

| Ngày | Nội dung cập nhật | Kết quả test |
| :--- | :--- | :--- |
| 2026-12-23 | Khởi tạo Plan dự kiến từ `SPEC-026` (`draft`) | Chưa chạy |
| 2026-12-23 | Hoàn tất F1–F6 (Sidebar 2 tầng, ProjectsHubPage, ProjectTasksPage 2 cột + khóa mềm GĐ2, ProjectDocuments theo ngữ cảnh) | `40/40` file, `98/98` test PASS, `vite build` PASS |
