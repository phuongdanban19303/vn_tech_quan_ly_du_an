---
id: PLAN-018
spec: "docs/specs/SPEC-018-cong-viec-hang-ngay-va-tong-quan.md"
status: done
updated_at: 2026-12-20
---

# Kế Hoạch Triển Khai: PLAN-018 — Quản Lý Công Việc Hàng Ngày (Ngoài Dự Án)

## 1. Tóm tắt phạm vi
- Thực hiện 1-1 theo `SPEC-018` (`status: approved`), xây dựng phân hệ **Công việc Hàng ngày** hoàn toàn tách biệt khỏi Dự án / Đấu thầu:
  1. `F1`: Core Domain (`src/domain/daily-tasks.js`) & Backend Java 21 (`DailyTaskEntity`, `DailyTaskRepository`, `DailyTasksService`, `DailyTasksController`, SQL `daily_tasks`).
  2. `F2`: Màn hình 1 — `Giao và nhận việc hàng ngày` (`/daily-tasks`) gồm 4 tab (`Tất cả công việc`, `Bảng Kanban` 4 cột kéo thả được, `Tồn đọng`, `Hoàn thành`).
  3. `F3`: Màn hình 2 — `Việc hàng ngày của tôi` (`/my-daily-tasks`) gồm 2 tab (`Danh sách` và `Lịch` tháng `T2–CN`).
  4. `F4`: Màn hình 3 — `Tổng quan công việc hàng ngày` (`/daily-overview`) gồm 3 khối: Tổng quan trạng thái (bấm xổ list sắp xếp theo ngày tạo), Tiến độ nhân sự (bấm xổ việc của nhân sự + `X/Y xong`), và Biểu đồ tròn Khối lượng công việc (lọc `Ngày` / `Tuần` / `Tháng`).
  5. `F5`: Sidebar (`Công việc Hàng ngày` với 3 menu), Router, `App.jsx`, `backendAdapter.js`, `dataStore.js` và kiểm chứng 3 tầng.

---

## 2. Phân rã chức năng & Checklist thực thi

- [x] **F1 — Core Domain & Backend Java 21: `daily_tasks` CRUD, Claim, RBAC & Overview Analytics**
  - **Mô tả:**
    - `src/domain/daily-tasks.js` (mirror sang `frontend/src/domain/daily-tasks.js`):
      - Hằng số `DAILY_TASK_PRIORITIES` (`urgent`, `medium`), `DAILY_TASK_STATUSES` (`backlog`, `in_progress`, `completed`, `cancelled`).
      - `createDailyTask(input, context)`, `updateDailyTask(taskId, updates, existing, context)`, `claimDailyTask(taskId, existing, context)`, `deleteDailyTask(taskId, existing, context)`: kiểm tra đầu vào (`title` không rỗng, `priority`/`status` hợp lệ, `dueDate >= createdDate`, `assigneeId` active, `STAFF` chỉ thao tác việc của mình / tự nhận việc mở, chặn nhận trùng `409`).
      - `buildDailyTasksOverview(tasks, users, { period, date, workloadScope, now })`: tính `statusSummary` (4 trạng thái + danh sách sắp xếp theo `createdAt`), `personnelProgress` (`totalTasks`, `completedTasks`, `completionRate`, `overdueCount`, `tasks`), và `workloadPie` lọc chuẩn theo `day` / `week` / `month` / `all`.
    - Backend Java 21 + PostgreSQL:
      - `DailyTaskEntity.java`, `DailyTaskRepository.java`, `schema-postgresql.sql` (bảng `daily_tasks` độc lập).
      - `DailyTasksService.java` & `DailyTasksController.java`: `GET /api/daily-tasks`, `POST /api/daily-tasks`, `PATCH /api/daily-tasks/{id}`, `POST /api/daily-tasks/{id}/claim`, `DELETE /api/daily-tasks/{id}`, `GET /api/daily-tasks/overview`.
  - **File test:** `tests/daily-tasks.test.js`, `backend/src/test/java/com/yb04/backend/DailyTasksIntegrationTest.java`
  - **File code:** `src/domain/daily-tasks.js`, `frontend/src/domain/daily-tasks.js`, `backend/src/main/java/com/yb04/backend/entity/DailyTaskEntity.java`, `DailyTaskRepository.java`, `DailyTasksService.java`, `DailyTasksController.java`, `backend/src/main/resources/db/schema-postgresql.sql`
  - **Lệnh kiểm chứng:** `node --test tests/daily-tasks.test.js; npm test; backend\mvnw.cmd -f backend\pom.xml -o test`

- [x] **F2 — Frontend Màn hình 1: `Giao và nhận việc hàng ngày` (`DailyTasksPage.jsx`)**
  - **Mô tả:**
    - Tạo `frontend/src/pages/DailyTasksPage.jsx` + `frontend/src/components/DailyTasks/DailyTaskKanbanBoard.jsx` + modal Thêm/Sửa việc hàng ngày (nhập tiêu đề, mô tả, người thực hiện hoặc để trống, ngày tạo, ngày kết thúc, mức độ `Khẩn cấp` / `Trung bình`, trạng thái `Tồn đọng` / `Đang làm` / `Hoàn thành` / `Hủy`, kết quả & file đính kèm).
    - 4 tab trên thanh tab: `Tất cả công việc` | `Bảng Kanban` (4 cột: `Tồn đọng`, `Đang làm`, `Hoàn thành`, `Hủy` có kéo thả HTML5 Drag & Drop + nút chuyển nhanh) | `Tồn đọng` | `Hoàn thành`.
  - **File test:** `frontend/src/pages/DailyTasksPage.test.jsx`
  - **File code:** `frontend/src/pages/DailyTasksPage.jsx`, `frontend/src/components/DailyTasks/DailyTaskKanbanBoard.jsx`
  - **Lệnh kiểm chứng:** `npm --prefix frontend test -- src/pages/DailyTasksPage.test.jsx`

- [x] **F3 — Frontend Màn hình 2: `Việc hàng ngày của tôi` (`MyDailyTasksPage.jsx`)**
  - **Mô tả:**
    - Tạo `frontend/src/pages/MyDailyTasksPage.jsx`: tự lọc các việc hàng ngày của `currentUser.id` (kèm dòng đếm `X việc đang làm · Y trễ hạn · Z đã xong`).
    - 2 tab: `Danh sách` (danh sách việc của tôi, chuyển trạng thái nhanh, sửa kết quả/file) và `Lịch` (lưới tháng `T2 → CN` có nút `<`, `Tháng MM YYYY`, `>`, `Hôm nay`, hiển thị việc theo ngày và click xem/cập nhật).
  - **File test:** `frontend/src/pages/MyDailyTasksPage.test.jsx`
  - **File code:** `frontend/src/pages/MyDailyTasksPage.jsx`
  - **Lệnh kiểm chứng:** `npm --prefix frontend test -- src/pages/MyDailyTasksPage.test.jsx`

- [x] **F4 — Frontend Màn hình 3: `Tổng quan công việc hàng ngày` (`DailyOverviewPage.jsx`)**
  - **Mô tả:**
    - Tạo `frontend/src/pages/DailyOverviewPage.jsx` gồm 3 khối:
      1. **Tổng quan trạng thái:** Thanh tiến độ màu + 4 thẻ (`Tồn đọng`, `Đang làm`, `Hoàn thành`, `Hủy`); bấm thẻ nào hiện danh sách công việc thuộc trạng thái đó sắp xếp theo thời gian tạo.
      2. **Tiến độ công việc theo Nhân sự:** Thanh tiến độ `X/Y xong` (`%`, cảnh báo quá hạn); bấm vào nhân sự sổ danh sách việc + tỷ lệ hoàn thành của người đó.
      3. **% Khối lượng công việc (Donut chart):** Lọc `Tất cả` / `Đang làm` và lọc thời gian `Ngày` / `Tuần` / `Tháng` / `Tất cả`.
  - **File test:** `frontend/src/pages/DailyOverviewPage.test.jsx`
  - **File code:** `frontend/src/pages/DailyOverviewPage.jsx`
  - **Lệnh kiểm chứng:** `npm --prefix frontend test -- src/pages/DailyOverviewPage.test.jsx`

- [x] **F5 — Sidebar, Router, Store, Adapter & Kiểm chứng tổng thể**
  - **Mô tả:**
    - Cập nhật `Sidebar.jsx` & `Topbar.jsx` thêm nhóm `Công việc Hàng ngày` với 3 menu (`daily_tasks`, `my_daily_tasks`, `daily_overview`) cho cả Leader & Nhân viên.
    - Cập nhật `router.js` (`/daily-tasks`, `/my-daily-tasks`, `/daily-overview`), `backendAdapter.js`, `dataStore.js`, `App.jsx` (cả chế độ `live` PostgreSQL lẫn `offline/test`).
    - Chạy toàn bộ test 3 tầng (`npm test`, `mvnw -o package`, `npm --prefix frontend test`, `npm --prefix frontend run build`) và cập nhật `SPEC-018`, `PLAN-018`, `docs/INDEX.md` sang `done`.
  - **File test:** `frontend/src/utils/router.test.js`, `frontend/src/pages/AuthRbac.test.jsx`
  - **File code:** `frontend/src/components/Layout/Sidebar.jsx`, `Topbar.jsx`, `frontend/src/utils/router.js`, `frontend/src/services/backendAdapter.js`, `dataStore.js`, `frontend/src/App.jsx`
  - **Lệnh kiểm chứng:** `npm test; backend\mvnw.cmd -f backend\pom.xml -o package; npm --prefix frontend test; npm --prefix frontend run build`

---

## 3. Nhật ký cập nhật

| Ngày | Nội dung cập nhật | Kết quả kiểm chứng |
| :--- | :--- | :--- |
| 2026-12-20 | Lập `PLAN-018` từ `SPEC-018` (`status: approved`) | Chưa chạy |
| 2026-12-20 | Hoàn tất F1–F5: Core Domain, Java Backend `daily_tasks`, 3 màn Sidebar Công việc Hàng ngày + Kanban kéo thả + Lịch tháng + Tổng quan lọc Ngày/Tuần/Tháng | `npm test` (86/86), `mvnw -o package` (20/20), `vite build` PASS; `vitest run` (19/20 files PASS; 1 fail có sẵn ở `FulfillmentPage.test.jsx` do `Step3ClassificationPanel`) |
