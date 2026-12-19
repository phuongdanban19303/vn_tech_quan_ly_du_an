---
id: PLAN-015
spec: "docs/specs/SPEC-015-ke-hoach-giao-viec-toan-trinh-va-bao-cao-2-giai-doan.md"
status: done
updated_at: 2026-12-18
---

# Kế Hoạch Triển Khai: PLAN-015 — Kế Hoạch Giao Việc Toàn Trình & Báo Cáo Hợp Nhất 2 Giai Đoạn

## 1. Tóm tắt phạm vi
- Nâng cấp `ProjectTask` hỗ trợ xuyên suốt từ lúc mở Gói thầu (`bidPackageId`, bước `DT_B1`..`DT_B4`) cho đến lúc chuyển sang Dự án (`projectId`, bước `B1`..`B5`, `CHUNG`), tự động nạp khung mẫu 13 đầu việc 2 giai đoạn khi tạo Gói thầu mới và kế thừa liền mạch khi chuyển sang Dự án.
- Bổ sung màn hình **`Bảng việc chung (Việc mở & Của tôi)`** (`/my-tasks`), tab **Kế hoạch & Giao việc** ngay trong chi tiết Gói thầu (`BiddingPage.jsx`), và phân khu 2 giai đoạn trong `ProjectTasksPage.jsx`.
- Hợp nhất dữ liệu Báo cáo `Tổng quan Dự án` (`DashboardPage`) & `Báo cáo tổng Các dự án` (`PortfolioReportPage`) lấy đủ cả **GĐ1 (Đấu thầu)** và **GĐ2 (Triển khai)** trên biểu đồ nhân sự + biểu đồ 2 giai đoạn.

---

## 2. Phân rã chức năng & Checklist thực thi

- [x] **F1 — Core Domain: `ProjectTask` Toàn trình (`bidPackageId` / `projectId`), Kế thừa khi Chuyển dự án & Báo cáo 2 Giai đoạn**
  - **Mô tả:**
    - Cập nhật `src/domain/project-tasks.js`: thêm `DT_B1`, `DT_B2`, `DT_B3`, `DT_B4` vào `PROJECT_TASK_STEPS` & `PROJECT_TASK_STEP_LABELS`; thêm `PROJECT_TASK_PHASES` (`PRE_PROJECT`, `EXECUTION`); mở rộng `DEFAULT_PROJECT_TASK_TEMPLATE` thành 13 đầu việc toàn trình (4 đầu việc GĐ1 Đấu thầu + 9 đầu việc GĐ2 Triển khai); hỗ trợ `bidPackageId` hoặc `projectId` khi tạo task và `buildDefaultProjectTasks({ projectId, bidPackageId, phaseScope }, createdBy)`; viết hàm `linkBidTasksToProject(tasks, bidPackageId, projectId)` chuyển tiếp toàn bộ task của gói thầu sang dự án mới.
    - Cập nhật `src/domain/auth-rbac.js`: `getAccessibleBidPackages` cho phép `STAFF` tự động thấy Gói thầu có ít nhất 1 đầu việc mở (`assigneeId == null`) hoặc giao cho mình trong `state.projectTasks`.
    - Cập nhật `src/domain/project-analytics.js`:
      - `buildProjectOverviewReport`: bổ sung `extractPreProjectTasks(linkedBids, projectMap, nowMs)` + toàn bộ `projectTasks` (gắn `projectId` hoặc `bidPackageId` của `linkedBids`) vào `allTasks` để tính `workloadPie`, `workloadPieActive`, `personnelProgress`.
      - `buildPortfolioReport`: bao gồm cả `projectTasks` gắn `bidPackageId` chưa tạo thành `Project` vào `allTasks`.
    - Đồng bộ các domain file sang `frontend/src/domain/`.
  - **File test:** `tests/project-tasks.test.js`, `tests/project-analytics.test.js`
  - **File code:** `src/domain/project-tasks.js`, `src/domain/auth-rbac.js`, `src/domain/project-analytics.js`, `frontend/src/domain/*`
  - **Lệnh kiểm chứng:** `npm test`

- [x] **F2 — Backend Java 21 & PostgreSQL Schema: `project_tasks.bid_package_id`, API Đấu thầu / Workspace chung & Reports 2 Giai đoạn**
  - **Mô tả:**
    - Cập nhật `schema-postgresql.sql` & `ProjectTaskEntity.java`: `project_id` nullable, thêm `bid_package_id`, `phase`, mở rộng check `step_code` (`DT_B1`..`DT_B4`, `B1`..`B5`, `CHUNG`), và thêm `SchemaCompatibilityRunner` idempotent (chạy `ALTER TABLE project_tasks ...` khi khởi động nếu DB đã có bảng `project_tasks` từ `SPEC-014` để đảm bảo PostgreSQL không vướng constraint cũ).
    - Mở rộng `ProjectTaskRepository.java` (`findByBidPackageIdOrderBySortOrderAscCreatedAtAsc`, `findByBidPackageIdAndId`, `existsByBidPackageId`, `existsByBidPackageIdAndAssigneeIdIsNull`, `existsByBidPackageIdAndAssigneeId`).
    - Mở rộng `ProjectTasksService.java` & thêm `BidTasksController.java` (`/api/bid-packages/{bidId}/tasks`, `/apply-template`, `/{taskId}/claim`, `PATCH`, `DELETE`) và `GlobalTasksController.java` (`GET /api/tasks/workspace`).
    - Cập nhật `BiddingService.java`: tự sinh khung mẫu 13 đầu việc khi tạo gói thầu mới; trong `convertToProject`, gắn `projectId` cho toàn bộ task hiện có của gói thầu.
    - Cập nhật `ProjectsService.java`: khi tạo dự án từ `sourceBidPackageId`, gắn `projectId` cho các task của gói thầu gốc và **không** sinh trùng thêm khung mẫu nếu gói thầu đã có task.
    - Cập nhật `AuthService.java`: `isUserInBidPackage` kiểm tra thêm task mở hoặc task được giao của gói thầu.
    - Cập nhật `ReportsService.java`: `getProjectOverview` gộp `extractPreProjectTasks(linkedBids, ...)` + `projectTasks` (gắn `projectId` và `bidPackageId`); `getPortfolio` gộp cả task đang ở gói thầu.
  - **File test:** `backend/src/test/java/com/yb04/backend/ProjectTasksIntegrationTest.java`, `backend/src/test/java/com/yb04/backend/ReportsIntegrationTest.java`
  - **File code:** `schema-postgresql.sql`, `ProjectTaskEntity.java`, `ProjectTaskRepository.java`, `ProjectTasksService.java`, `BidTasksController.java`, `GlobalTasksController.java`, `BiddingService.java`, `ProjectsService.java`, `AuthService.java`, `ReportsService.java`, `SchemaCompatibilityRunner.java`
  - **Lệnh kiểm chứng:** `backend\mvnw.cmd -f backend\pom.xml -o test`

- [x] **F3 — Frontend Navigation, Store, `Bảng việc chung` (`/my-tasks`), Tab Kế hoạch trong `BiddingPage` & `ProjectTasksPage` 2 Giai đoạn**
  - **Mô tả:**
    - Cập nhật `router.js`, `Sidebar.jsx`, `Topbar.jsx`, `backendAdapter.js`, `dataStore.js`, `App.jsx`:
      - Thêm global route **`Bảng việc chung`** (`my_tasks`, URL `/my-tasks`, hiển thị cho cả Leader và Nhân viên ở nhóm *Toàn Công ty & Tiền Dự án*).
      - Bổ sung API/store cho bid tasks (`fetchBidTasks`, `createBidTask`, `applyBidTaskTemplate`, `updateBidTask`, `claimBidTask`, `deleteBidTask`, `fetchTasksWorkspace`) + kế thừa task khi `addBidPackage` / `convertBidToProject` ở `dataStore.js`.
    - Tạo `frontend/src/pages/GlobalTasksPage.jsx`: gom toàn bộ đầu việc từ mọi Gói thầu & Dự án mà user thấy, lọc *Việc chờ nhận* / *Việc của tôi* / *Giai đoạn (Đấu thầu / Triển khai)*, bấm **"✋ Nhận việc"**, **"Điền thông tin"**, hoặc **"Mở Gói thầu / Dự án →"**.
    - Cập nhật `frontend/src/components/Fulfillment/ProjectTasksBoard.jsx` / `ProjectTasksPage.jsx`: tách rõ khối **GĐ1 — Đấu thầu & Nhận dự án (`DT_B1`..`DT_B4`)** & **GĐ2 — Triển khai & Cấp hàng (`B1`..`B5`, `CHUNG`)** kèm phím tắt điều hướng sang bước tương ứng, tái sử dụng trực tiếp trong tab mới **"Kế hoạch & Giao việc (Toàn trình)"** của `BiddingPage.jsx`!
  - **File test:** `frontend/src/utils/router.test.js`, `frontend/src/pages/ProjectTasksPage.test.jsx`, `frontend/src/pages/BiddingPage.test.jsx`
  - **File code:** `router.js`, `Sidebar.jsx`, `Topbar.jsx`, `backendAdapter.js`, `dataStore.js`, `App.jsx`, `ProjectTasksPage.jsx`, `GlobalTasksPage.jsx`, `BiddingPage.jsx`
  - **Lệnh kiểm chứng:** `npm --prefix frontend test -- src/utils/router.test.js src/pages/ProjectTasksPage.test.jsx src/pages/BiddingPage.test.jsx`

- [x] **F4 — Frontend `DashboardPage.jsx`: Hiển thị Báo cáo Tổng hợp đủ 2 Giai đoạn**
  - **Mô tả:**
    - Bỏ prop `executionOnly` trên `<TwoPhaseProgressChart />` ở `DashboardPage.jsx` → hiển thị song song **GĐ1 (Tiền dự án & Đấu thầu)** và **GĐ2 (Mua hàng, Giao nhận, Thi công & Bàn giao)** ngay trên `Tổng quan Dự án`.
    - Cập nhật Thẻ KPI #2 hiển thị Tiến độ tổng thể 2 Giai đoạn (`% hoàn thành`, kèm chi tiết `Đấu thầu: X% · Triển khai: Y%`).
  - **File test:** `frontend/src/pages/DashboardPage.test.jsx`
  - **File code:** `frontend/src/pages/DashboardPage.jsx`
  - **Lệnh kiểm chứng:** `npm --prefix frontend test -- src/pages/DashboardPage.test.jsx`

- [x] **F5 — Kiểm chứng tổng thể 3 tầng & Cập nhật tài liệu**
  - **Mô tả:** Chạy toàn bộ test 3 tầng (`npm test`, `backend\mvnw.cmd -f backend\pom.xml -o test`, `npm --prefix frontend test`, `npm --prefix frontend run build`), đánh dấu `[x]` toàn bộ `PLAN-015`, chuyển `SPEC-015`, `PLAN-015` và `docs/INDEX.md` sang `done`.
  - **Lệnh kiểm chứng:** `npm test; backend\mvnw.cmd -f backend\pom.xml -o test; npm --prefix frontend test; npm --prefix frontend run build`

---

## 3. Nhật ký cập nhật

| Ngày | Nội dung cập nhật | Kết quả kiểm chứng |
| :--- | :--- | :--- |
| 2026-12-18 | Lập `PLAN-015` từ `SPEC-015` (`status: approved`) | Chưa chạy |
| 2026-12-18 | Hoàn tất F1–F5: Core (80/80), Backend (`17/17` + `package`), Frontend (`17 files / 45 tests` + `vite build`) | PASS 100% |
