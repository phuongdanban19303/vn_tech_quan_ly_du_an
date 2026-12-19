---
id: PLAN-016
spec: "docs/specs/SPEC-016-hop-nhat-ke-hoach-giao-viec-vao-toan-trinh-dau-thau.md"
status: done
updated_at: 2026-12-18
---

# Kế Hoạch Triển Khai: PLAN-016 — Hợp Nhất Kế Hoạch Giao Việc Thành 1 Màn Duy Nhất & Tạo Việc Ngay Từ Đấu Thầu

## 1. Tóm tắt phạm vi
- Thực hiện 1-1 theo `SPEC-016` (`status: approved`):
  1. Cho phép tùy chỉnh / tạo danh sách công việc (`initialTasks` hoặc mặc định 13 đầu việc 2 giai đoạn) ngay khi khởi tạo Gói thầu Đấu thầu.
  2. Gộp 2 màn hình `Bảng việc chung` và `Kế hoạch & Giao việc` thành **1 màn hình duy nhất (`Kế hoạch & Giao việc` — `/tasks`)** nằm ở nhóm **Toàn Công ty & Tiền Dự án** trên Sidebar.
  3. Gỡ bỏ hoàn toàn mục `Kế hoạch & Giao việc` khỏi nhóm **Theo dõi 1 Dự án đang chọn (Triển khai)** trong Sidebar và tương thích ngược cho các route `/my-tasks` và `/projects/:id/tasks`.

---

## 2. Phân rã chức năng & Checklist thực thi

- [x] **F1 — Core Domain: `buildInitialBidTasks` (`initialTasks` tùy chỉnh vs mặc định 13 đầu việc)**
  - **Mô tả:**
    - Cập nhật `src/domain/project-tasks.js` (và mirror sang `frontend/src/domain/project-tasks.js`):
      - Viết hàm `buildInitialBidTasks(bidPackageId, options = {})`: hỗ trợ `initialTasks` (nếu là mảng hợp lệ → validate từng item qua `createProjectTask` với `bidPackageId`, `projectId`, kiểm tra `stepCode`, `title`, `assigneeId` active, `dueDate`; nếu không truyền `initialTasks` & `autoApplyTaskTemplate !== false` → gọi `buildDefaultBidTasks`; nếu `initialTasks` là non-array như string/object/number → throw `DomainError(INVALID_INPUT, 400)`).
      - Kiểm tra edge cases: `bidPackageId` rỗng/null, item trong `initialTasks` thiếu `title` hoặc sai `stepCode`, `assigneeId` không tồn tại hoặc inactive, `initialTasks: []` + `autoApplyTaskTemplate: false` trả về `[]`.
  - **File test:** `tests/project-tasks-lifecycle.test.js`
  - **File code:** `src/domain/project-tasks.js`, `frontend/src/domain/project-tasks.js`
  - **Lệnh kiểm chứng:** `node --test tests/project-tasks-lifecycle.test.js; npm test`

- [x] **F2 — Backend Java 21: Hỗ trợ `initialTasks` trong `POST /api/bid-packages` & mở rộng `GET /api/tasks/workspace`**
  - **Mô tả:**
    - Cập nhật `BiddingService.java` (`create`): kiểm tra nếu `body.containsKey("initialTasks")` (khác null phải là `List<?>`, sai kiểu trả `400 INVALID_INPUT`); từng item gọi `ProjectTasksService.instantiateCustomBidTask` / lưu gắn `bidPackageId` (`projectId = null`), gán `assigneeId` active, `dueDate`, `phase` tự suy diễn theo `stepCode`; nếu không truyền `initialTasks` và `autoApplyTaskTemplate` khác `false` vẫn tự sinh 13 đầu việc chuẩn.
    - Cập nhật `ProjectTasksService.java` (`getWorkspaceTasks`) & `GlobalTasksController.java`: nhận thêm `bidPackageId`, `projectId` filter query params; trả về thêm `scopes: { bidPackages, projects }` (chứa các Gói thầu & Dự án mà user hiện tại có quyền thấy) để màn hình gộp tạo đầu việc trực tiếp và gộp nhãn cặp liên kết không trùng.
  - **File test:** `backend/src/test/java/com/yb04/backend/ProjectTasksIntegrationTest.java`
  - **File code:**
    - `backend/src/main/java/com/yb04/backend/module/bidding/BiddingService.java`
    - `backend/src/main/java/com/yb04/backend/module/tasks/ProjectTasksService.java`
    - `backend/src/main/java/com/yb04/backend/module/tasks/GlobalTasksController.java`
  - **Lệnh kiểm chứng:** `backend\mvnw.cmd -f backend\pom.xml -o test`

- [x] **F3 — Frontend Navigation, Store & Adapter: Gộp 1 mục `Kế hoạch & Giao việc` ở nhóm trên, bỏ khỏi nhóm Triển khai Dự án**
  - **Mô tả:**
    - Cập nhật `frontend/src/utils/router.js`:
      - Chuyển `'tasks'` từ `PROJECT_SCOPED_TABS` sang `GLOBAL_TABS` (đường dẫn chuẩn `/tasks`, cả Leader và Staff đều vào được).
      - Giữ tương thích ngược `parseRoute`: `/my-tasks` → `{ tab: 'tasks', projectId: '' }`, `/projects/:id/tasks` → `{ tab: 'tasks', projectId: id }` (dùng `id` làm bộ lọc ban đầu cho màn gộp).
    - Cập nhật `frontend/src/components/Layout/Sidebar.jsx` & `Topbar.jsx`:
      - Đưa `{ id: 'tasks', label: 'Kế hoạch & Giao việc', icon: ListTodo }` lên đầu `COMPANY_NAV` (**Toàn Công ty & Tiền Dự án**), cho phép cả Leader & Staff thấy.
      - Xóa mục `tasks` ra khỏi `PROJECT_NAV` (**Theo dõi 1 Dự án đang chọn**) → nhóm Triển khai chỉ còn 3 mục (`Tổng quan Dự án`, `Cây Địa điểm Triển khai`, `Quy trình Cấp hàng (5 Bước)`).
      - Cập nhật `Topbar.jsx`: `tasks` nằm ở nhóm breadcrumb `Toàn Công ty & Tiền Dự án`.
    - Cập nhật `frontend/src/services/backendAdapter.js` & `frontend/src/services/dataStore.js`:
      - `fetchWorkspaceTasks` gửi thêm `bidPackageId`, `projectId` nếu có.
      - `dataStore.addBidPackage(input)` dùng `buildInitialBidTasks(created.id, { initialTasks: input?.initialTasks, autoApplyTaskTemplate: input?.autoApplyTaskTemplate, users: state.users, createdBy: created.createdBy })`.
  - **File test:** `frontend/src/utils/router.test.js`, `frontend/src/pages/AuthRbac.test.jsx`
  - **File code:**
    - `frontend/src/utils/router.js`
    - `frontend/src/components/Layout/Sidebar.jsx`
    - `frontend/src/components/Layout/Topbar.jsx`
    - `frontend/src/services/backendAdapter.js`
    - `frontend/src/services/dataStore.js`
  - **Lệnh kiểm chứng:** `npx --prefix frontend vitest run src/utils/router.test.js src/pages/AuthRbac.test.jsx`

- [x] **F4 — Frontend UI Hợp nhất: Modal Tạo Gói thầu giao việc ngay & Màn hình duy nhất `Kế hoạch & Giao việc` (`UnifiedTasksPage` / hợp nhất `GlobalTasksPage` + `ProjectTasksPage`)**
  - **Mô tả:**
    - Cập nhật `frontend/src/components/Bidding/BidPackageList.jsx`:
      - Trong modal `Tạo Thư mục Gói thầu Mới`, bổ sung phần **"Khởi tạo Kế hoạch Đầu việc (Đấu thầu & Triển khai)"** (mặc định mở gọn / cho tùy chỉnh): hiển thị sẵn 13 đầu việc mẫu 2 giai đoạn để Leader tick chọn/bỏ, gán nhanh người phụ trách, điền hạn, hoặc bấm `+ Thêm việc` ngay lúc tạo gói thầu; kèm lựa chọn **"Tạo gói thầu"** hoặc **"Tạo & Giao việc"** (tạo xong mở thẳng sang bảng việc của gói thầu đó).
    - Hợp nhất màn `GlobalTasksPage.jsx` + `ProjectTasksPage.jsx` thành **1 màn hình thống nhất** (giữ tên export tương thích hoặc hợp nhất thành `UnifiedTasksPage.jsx` / nâng cấp `ProjectTasksPage.jsx` hỗ trợ cả chế độ toàn công ty lẫn chế độ lọc 1 gói thầu/dự án):
      - Thanh lọc hợp nhất: Dropdown **Gói thầu / Dự án** (gộp cặp đã liên kết không lặp), pill **Phạm vi** (`Tất cả` / `Chờ nhận việc` / `Việc của tôi`), select **Giai đoạn** (`Cả 2 giai đoạn` / `GĐ1 · Đấu thầu` / `GĐ2 · Triển khai`), **Bước** (`DT_B1..DT_B4`, `B1..B5`, `CHUNG`), **Trạng thái**, thanh tìm kiếm.
      - Khi mở từ `Đấu thầu` (`BiddingPage` tab `Kế hoạch & Giao việc`) hoặc chọn cụ thể 1 Gói thầu/Dự án: dùng **cùng 1 component** duy nhất với chế độ nhúng gọn hoặc chuyển thẳng tới `/tasks`, giữ trọn bộ nút `Nạp / Bổ sung từ khung mẫu`, `+ Thêm đầu việc` (chọn được Gói thầu/Dự án đích ngay trong modal), `Sửa / Giao việc / Xóa`, `Nhận việc`, `Điền thông tin / File đính kèm`, `Mở Bước ĐT B1..4`, `Mở Bước B1..5`.
    - Cập nhật `frontend/src/App.jsx` nối toàn bộ vào `effectiveTab === 'tasks'`, xóa nhánh render 2 màn tách rời `/my-tasks` vs `/projects/:id/tasks`.
  - **File test:**
    - `frontend/src/pages/ProjectTasksPage.test.jsx`
    - `frontend/src/pages/BiddingPage.test.jsx`
    - `frontend/src/pages/GlobalTasksPage.test.jsx` (cập nhật / hợp nhất kiểm tra màn hợp nhất)
  - **File code:**
    - `frontend/src/components/Bidding/BidPackageList.jsx`
    - `frontend/src/pages/BiddingPage.jsx`
    - `frontend/src/pages/ProjectTasksPage.jsx` (và/hoặc `frontend/src/pages/GlobalTasksPage.jsx` tái sử dụng trực tiếp để không lặp code UI)
    - `frontend/src/App.jsx`
  - **Lệnh kiểm chứng:** `npm --prefix frontend test`

- [x] **F5 — Kiểm chứng tổng thể 3 tầng & Hoàn tất tài liệu**
  - **Mô tả:** Chạy toàn bộ test 3 tầng (`npm test`, `backend\mvnw.cmd -f backend\pom.xml -o test`, `npm --prefix frontend test`, `npm --prefix frontend run build`), cập nhật checklist `[x]` trong `PLAN-016` và chuyển `SPEC-016`, `PLAN-016`, `docs/INDEX.md` sang trạng thái `done`.
  - **File test:** Toàn bộ suite hiện có (`tests/*.test.js`, `backend/src/test/...`, `frontend/src/**/*.test.*`)
  - **File code:** `docs/specs/SPEC-016-*.md`, `docs/plans/PLAN-016-*.md`, `docs/INDEX.md`
  - **Lệnh kiểm chứng:** `npm test; backend\mvnw.cmd -f backend\pom.xml -o package; npm --prefix frontend test; npm --prefix frontend run build`

---

## 3. Nhật ký cập nhật

| Ngày | Nội dung cập nhật | Kết quả kiểm chứng |
| :--- | :--- | :--- |
| 2026-12-18 | Lập `PLAN-016` từ `SPEC-016` (`status: approved`) | Chưa chạy |
| 2026-12-18 | Hoàn tất F1–F5: hợp nhất `/tasks` vào nhóm Toàn Công ty & Tiền Dự án, xóa khỏi Triển khai, cho tùy chọn/tạo `initialTasks` ngay khi tạo Gói thầu | `npm test` (81/81), `mvnw -o package` (18/18 + JAR), `vitest run` (17/17 files, 47/47 tests), `vite build` PASS |
