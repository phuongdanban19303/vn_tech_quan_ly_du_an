---
id: PLAN-014
spec: "docs/specs/SPEC-014-ke-hoach-giao-viec-du-an-va-phan-quyen-tai-khoan.md"
status: done
updated_at: 2026-12-18
---

# Kế Hoạch Triển Khai: PLAN-014 — Kế Hoạch Đầu Việc Dự Án & Phân Quyền Gắn Trên Tài Khoản

## 1. Tóm tắt phạm vi
- Đơn giản hóa quản lý nhân sự: gắn thẳng `systemRole` + `department` (Chức danh: *Quản lý dự án*, *Kế toán*, *Mua hàng*, *Kho vận & Giao nhận*, *Kỹ thuật Triển khai*...) ngay khi tạo/sửa tài khoản, gỡ bỏ khái niệm "Vai trò động" chọn lại ở từng bước và bỏ rào cản Leader phải tích chọn trước thành viên dự án.
- Bổ sung hệ thống **Kế hoạch & Giao việc Dự án** (`project_tasks`): tự động nạp **Khung mẫu 5 Bước (`B1` → `B5`)** khi tạo dự án mới, cho phép Leader thêm/sửa/xóa tại 1 bảng duy nhất, giao đích danh hoặc để trống `"Chờ nhận việc"` để nhân sự tự vào bấm nhận (`claim`), điền kết quả/file đính kèm hoặc nhảy thẳng sang bước `B1`–`B5` tương ứng, và đồng bộ lên biểu đồ `Tổng quan Dự án`.

---

## 2. Phân rã chức năng & Checklist thực thi

- [x] **F1 — Core Domain: Mô hình `ProjectTask`, Khung mẫu 5 Bước, `claimProjectTask`, Quyền xem mở & Đơn giản hóa Tài khoản**
  - **Mô tả:**
    - Tạo `src/domain/project-tasks.js`: hằng số `PROJECT_TASK_STEPS` (`B1`, `B2`, `B3`, `B4`, `B5`, `CHUNG`), `PROJECT_TASK_STATUSES` (`pending`, `in_progress`, `completed`), `DEFAULT_PROJECT_TASK_TEMPLATE`, và các hàm pure `buildDefaultProjectTasks`, `createProjectTask`, `updateProjectTask`, `claimProjectTask` (chặn `409 TASK_ALREADY_CLAIMED` khi đã có `assigneeId`), `deleteProjectTask`, `canEditProjectTask`.
    - Cập nhật `src/domain/auth-rbac.js`: `getVisibleProjects(actor, projects, projectTasks)` cho phép `STAFF` tự động thấy các dự án có đầu việc mở (`assigneeId == null`) hoặc có đầu việc giao cho mình (`assigneeId === actor.id`) ngoài `memberIds`.
    - Cập nhật `src/domain/users-roles.js`: bổ sung `JOB_TITLE_SUGGESTIONS` (Kế toán, Quản lý dự án, Mua hàng, Kho vận & Giao nhận, Kỹ thuật Triển khai, Vận hành & Hồ sơ, Giám sát), hỗ trợ chuẩn hóa chức danh trực tiếp khi tạo/sửa user.
    - Cập nhật `src/domain/reports-dashboard.js`: cộng thêm đầu việc từ `projectTasks` vào thống kê khối lượng & tiến độ theo nhân sự trong `buildProjectOverviewReport`.
    - Đồng bộ các domain file sang mirror `frontend/src/domain/`.
  - **File test:** `tests/project-tasks.test.js`, `tests/auth-rbac.test.js`
  - **File code:** `src/domain/project-tasks.js`, `src/domain/auth-rbac.js`, `src/domain/users-roles.js`, `src/domain/reports-dashboard.js`, `frontend/src/domain/*`
  - **Lệnh kiểm chứng:** `npm test`

- [x] **F2 — Backend Java 21 & PostgreSQL Schema: `project_tasks`, API `/tasks`, Auto-template & Visible Projects**
  - **Mô tả:**
    - Cập nhật `backend/src/main/resources/db/schema-postgresql.sql`: thêm bảng `project_tasks` + indexes.
    - Tạo `ProjectTaskEntity.java`, `ProjectTaskRepository.java`, `ProjectTasksService.java`, `ProjectTasksController.java`:
      - `GET /api/projects/{projectId}/tasks`
      - `POST /api/projects/{projectId}/tasks` (Leader only)
      - `POST /api/projects/{projectId}/tasks/apply-template` (Leader only)
      - `PATCH /api/projects/{projectId}/tasks/{taskId}` (Leader toàn quyền; Staff chỉ sửa `status`, `resultNote`, `attachments` khi `assigneeId == actor.id`)
      - `POST /api/projects/{projectId}/tasks/{taskId}/claim` (Chống nhận trùng `@Transactional` → `409 TASK_ALREADY_CLAIMED`, tự thêm `actor.id` vào `project.memberIds`)
      - `DELETE /api/projects/{projectId}/tasks/{taskId}` (Leader only)
    - Cập nhật `ProjectsService.java`:
      - Tự động nạp bộ đầu việc khung mẫu 5 Bước khi tạo dự án mới (mặc định bật, tôn trọng cờ `autoApplyTaskTemplate = false` nếu truyền).
      - Cập nhật `findVisible` cho `STAFF`: thấy dự án nếu là thành viên, có đầu việc giao cho mình, **hoặc dự án có ít nhất 1 đầu việc mở chưa ai nhận**.
    - Cập nhật `FulfillmentWorkspaceController.java` & `ReportsService.java`: trả `projectTasks` trong `/fulfillment/workspace` và cộng gộp `projectTasks` vào biểu đồ nhân sự ở `OverviewReport`.
  - **File test:** `backend/src/test/java/com/yb04/backend/ProjectTasksIntegrationTest.java`
  - **File code:** `backend/src/main/resources/db/schema-postgresql.sql`, `ProjectTaskEntity.java`, `ProjectTaskRepository.java`, `ProjectTasksService.java`, `ProjectTasksController.java`, `ProjectsService.java`, `FulfillmentWorkspaceController.java`, `ReportsService.java`
  - **Lệnh kiểm chứng:** `backend\mvnw.cmd -f backend\pom.xml -o test`

- [x] **F3 — Frontend Navigation, Router, DataStore & Đơn giản hóa `UsersPage` / Bỏ Vai trò động ở Bước 1 & Bước 5**
  - **Mô tả:**
    - Cập nhật `Sidebar.jsx`, `Topbar.jsx`, `router.js`:
      - Thêm mục `Kế hoạch & Giao việc` (`tasks`, `/projects/:id/tasks`) vào `PROJECT_NAV` ngay dưới `Tổng quan Dự án`.
      - Đổi nhãn `Nhân sự (Vai trò động)` → `Nhân sự & Phân quyền`.
    - Cập nhật `backendAdapter.js`, `dataStore.js`, `App.jsx`: thêm state `projectTasks` và các action `addProjectTask`, `applyProjectTaskTemplate`, `updateProjectTask`, `claimProjectTask`, `deleteProjectTask`, tự sinh template khi tạo dự án mới ở local store & kết nối REST API.
    - Cập nhật `UsersPage.jsx`: chọn thẳng `systemRole` (`LEADER`/`STAFF`) + Chức danh/Phòng ban (combo chọn nhanh *Quản lý dự án*, *Kế toán*, *Mua hàng*, *Kho vận*, *Kỹ thuật Triển khai*... + nhập tay) ngay trong modal Tạo/Sửa nhân sự; bỏ nút ép chọn dự án rườm rà hoặc giữ thông tin hiển thị gọn hơn.
    - Cập nhật `Step1OrderFormModal.jsx`, `Step1ProcurementPanel.jsx`, `Step5AcceptancePanel.jsx`: bỏ ô/badge chọn vai trò động (`assigneeRole`), hiển thị `<Họ tên> (<Chức danh>)`.
  - **File test:** `frontend/src/utils/router.test.js`, `frontend/src/pages/MasterDataPages.test.jsx`, `frontend/src/pages/AuthRbac.test.jsx`
  - **File code:** `Sidebar.jsx`, `Topbar.jsx`, `router.js`, `backendAdapter.js`, `dataStore.js`, `App.jsx`, `UsersPage.jsx`, `Step1OrderFormModal.jsx`, `Step1ProcurementPanel.jsx`, `Step5AcceptancePanel.jsx`
  - **Lệnh kiểm chứng:** `npm --prefix frontend test -- src/utils/router.test.js src/pages/MasterDataPages.test.jsx src/pages/AuthRbac.test.jsx`

- [x] **F4 — Frontend Trang `Kế hoạch & Giao việc` (`ProjectTasksPage.jsx`) & Đồng bộ `FulfillmentPage` / `DashboardPage`**
  - **Mô tả:**
    - Tạo `frontend/src/pages/ProjectTasksPage.jsx`:
      - Thanh KPI nhanh: Tổng đầu việc, Chờ nhận, Đang làm, Hoàn thành.
      - Bộ lọc: `Tất cả`, `Chờ nhận việc`, `Việc của tôi`, và lọc theo Bước (`B1`–`B5`, `Chung`).
      - Thanh công cụ Leader: `+ Thêm đầu việc`, `Nạp khung mẫu 5 Bước`.
      - Nhóm đầu việc theo từng Bước (`B1` → `B5` + `Việc chung`) trên 1 danh sách tập trung:
        - Leader chỉnh sửa trực tiếp, đổi người nhận (hoặc trả về `Chờ nhận việc`), xóa đầu việc.
        - Nhân viên thấy nút **"✋ Nhận việc"** trên dòng chưa có người nhận; trên việc của mình có nút **"Điền thông tin / Kết quả"** (nhập `resultNote`, tải file minh chứng, đổi trạng thái) và phím tắt **"Mở Bước B1/B2/B3/B4/B5 →"** nhảy thẳng sang đúng bước ở `FulfillmentPage`.
    - Cập nhật `FulfillmentPage.jsx`: hỗ trợ nhận `initialStep` (prop/state từ nút phím tắt ở `ProjectTasksPage`) để nhảy thẳng tới Bước B1/B2/B3/B4/B5 tương ứng.
    - Cập nhật `DashboardPage.jsx`: đảm bảo biểu đồ nhân sự hiển thị cả khối lượng & tiến độ của `projectTasks`.
  - **File test:** `frontend/src/pages/ProjectTasksPage.test.jsx`, `frontend/src/pages/DashboardPage.test.jsx`
  - **File code:** `frontend/src/pages/ProjectTasksPage.jsx`, `frontend/src/pages/FulfillmentPage.jsx`, `frontend/src/pages/DashboardPage.jsx`, `frontend/src/App.jsx`
  - **Lệnh kiểm chứng:** `npm --prefix frontend test -- src/pages/ProjectTasksPage.test.jsx src/pages/DashboardPage.test.jsx`

- [x] **F5 — Kiểm chứng tổng thể 3 tầng & Cập nhật tài liệu**
  - **Mô tả:** Chạy toàn bộ test 3 tầng (`npm test`, `backend\mvnw.cmd -f backend\pom.xml -o test`, `npm --prefix frontend test`, `npm --prefix frontend run build`), đánh dấu `[x]` toàn bộ `PLAN-014`, chuyển `SPEC-014`, `PLAN-014` và `docs/INDEX.md` sang `done`.
  - **Lệnh kiểm chứng:** `npm test; backend\mvnw.cmd -f backend\pom.xml -o test; npm --prefix frontend test; npm --prefix frontend run build`

---

## 3. Nhật ký cập nhật

| Ngày | Nội dung cập nhật | Kết quả kiểm chứng |
| :--- | :--- | :--- |
| 2026-12-18 | Lập `PLAN-014` từ `SPEC-014` (`status: approved`) | Chưa chạy |
| 2026-12-18 | Hoàn thành F1-F5: `ProjectTasks` (auto-template 5 bước, claim 409, auto-access dự án mở) & đơn giản hóa Tài khoản/Chức danh | Core `75/75`, Backend `15/15`, Frontend `40/40` (16 files), Vite build PASS |
