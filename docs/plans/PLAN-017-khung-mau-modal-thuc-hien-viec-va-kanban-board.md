---
id: PLAN-017
spec: "docs/specs/SPEC-017-khung-mau-modal-thuc-hien-viec-va-kanban-board.md"
status: done
updated_at: 2026-12-19
---

# Kế Hoạch Triển Khai: PLAN-017 — Modal Khung Mẫu 2 Giai Đoạn, Thực Hiện Việc Trỏ Đúng Bước & Bảng Kanban

## 1. Tóm tắt phạm vi
- Triển khai trọn vẹn 4 chức năng `F1..F4` theo `SPEC-017` (`status: approved`):
  1. `F1`: Core Domain (`resolveTaskExecutionTarget`, `buildTasksFromTemplateItems`) & Backend Java (`applyTemplate` / `applyTemplateForBid` hỗ trợ `items` + `fill_missing`).
  2. `F2`: Modal Khung mẫu 2 Giai đoạn tại `ProjectTasksPage` + fix `App.jsx` (`workspaceTasksData.scopes`), `backendAdapter.js`, `dataStore.js`.
  3. `F3`: Nhấn vào đầu việc mở Chi tiết & nút `Thực hiện công việc này →` trỏ đúng Bước (1..4 Đấu thầu qua `BiddingPage.initialStep` hoặc 1..5 Triển khai qua `FulfillmentPage`).
  4. `F4`: Chế độ hiển thị `Bảng Kanban` 4 cột (`Chờ nhận việc`, `Cần làm`, `Đang làm`, `Hoàn thành`) có thêm nhanh, nhận việc, cảnh báo trễ hạn và click mở thực hiện.
  5. `F5`: Kiểm chứng tổng thể 3 tầng (`npm test`, `mvnw package`, `vitest run`, `vite build`) và hoàn tất tài liệu.

---

## 2. Phân rã chức năng & Checklist thực thi

- [x] **F1 — Core Domain & Backend Java 21: Điều hướng bước đích & Nạp khung mẫu linh hoạt (`items` / `fill_missing`)**
  - **Mô tả:**
    - `src/domain/project-tasks.js` (mirror sang `frontend/src/domain/project-tasks.js`):
      - Viết `resolveTaskExecutionTarget(task, bidPackages = [], projects = [])`: phân giải đích (`phase`, `stepCode`, `stepNumber`, `bidPackageId`, `projectId`, `canJumpToStep`, `blockedReason`, `fallbackToBidStep4`), xử lý trường hợp `GĐ2` nhưng chưa chuyển giao thành Dự án.
      - Viết `buildTasksFromTemplateItems(selectedItems, options = {})`: kiểm tra đầu vào (mảng không rỗng, từng item có `title`, `stepCode` hợp lệ, `assigneeId` active nếu truyền, `dueDate` hợp lệ), lọc trùng tiêu đề khi `skipExistingTitles` bật.
    - Backend `ProjectTasksService.java`, `ProjectTasksController.java`, `BidTasksController.java`:
      - Mở rộng `applyTemplate` và `applyTemplateForBid` nhận `items` (nếu có) và hỗ trợ `mode = "fill_missing"` (chỉ thêm những đầu việc mẫu chưa có tiêu đề tương ứng), không bị kẹt khi gói thầu/dự án mới chỉ có việc ở 1 giai đoạn.
  - **File test:** `tests/project-tasks-lifecycle.test.js`, `backend/src/test/java/com/yb04/backend/ProjectTasksIntegrationTest.java`
  - **File code:** `src/domain/project-tasks.js`, `frontend/src/domain/project-tasks.js`, `backend/src/main/java/com/yb04/backend/module/tasks/ProjectTasksService.java`, `ProjectTasksController.java`, `BidTasksController.java`
  - **Lệnh kiểm chứng:** `npm test; backend\mvnw.cmd -f backend\pom.xml -o test`

- [x] **F2 — Modal `Khung mẫu Đầu việc 2 Giai đoạn` & Sửa đồng bộ `App.jsx` (`scopes`) / `backendAdapter.js` / `dataStore.js`**
  - **Mô tả:**
    - Sửa `App.jsx`: đọc `workspaceTasksData?.scopes?.projects` và `workspaceTasksData?.scopes?.bidPackages`; nâng cấp `onApplyTemplate(payload, target)` hỗ trợ truyền `{ mode, items }`.
    - Cập nhật `backendAdapter.js` (`applyProjectTaskTemplate`, `applyBidTaskTemplate`) và `dataStore.js` hỗ trợ `{ mode, items }` và `fill_missing`.
    - Cập nhật `ProjectTasksPage.jsx`: tạo Modal **Khung mẫu Đầu việc 2 Giai đoạn** (bật khi Leader bấm `Nạp khung mẫu 2 Giai đoạn` kể cả ở filter `ALL`, chọn scope đích, đánh dấu việc đã có, tick chọn, `Chỉ chọn việc còn thiếu`, chọn người phụ trách & hạn, bấm `Nạp X đầu việc` và tự bỏ chặn `phaseFilter` nếu nạp xong đang ẩn).
  - **File test:** `frontend/src/pages/ProjectTasksPage.test.jsx`, `frontend/src/services/dataStore.test.js`
  - **File code:** `frontend/src/services/backendAdapter.js`, `frontend/src/services/dataStore.js`, `frontend/src/App.jsx`, `frontend/src/pages/ProjectTasksPage.jsx`
  - **Lệnh kiểm chứng:** `npx --prefix frontend vitest run src/services/dataStore.test.js src/pages/ProjectTasksPage.test.jsx`

- [x] **F3 — Nhấn Đầu việc mở Chi tiết & Nút `Thực hiện công việc này →` trỏ đúng Bước (2 Giai đoạn)**
  - **Mô tả:**
    - Cập nhật `BiddingPage.jsx` nhận `initialStep` và `jumpStamp` để khi nhảy từ việc `DT_B1..DT_B4` sẽ mở đúng Gói thầu, đúng tab `Quy trình Đấu thầu (4 Bước)` và đúng Bước `1..4`.
    - Cập nhật `App.jsx` truyền `biddingJumpState = { bidId, step, stamp }` vào `BiddingPage`, và hỗ trợ nhảy tới Bước 4 Đấu thầu nếu việc `B1..B5` thuộc gói chưa chuyển sang Dự án.
    - Cập nhật `ProjectTasksPage.jsx`: bấm vào bất kỳ đầu việc nào mở Modal Chi tiết & Thực hiện Đầu việc (hiển thị đầy đủ mô tả, bước, trạng thái, ghi chú kết quả, tệp đính kèm, nhận việc nếu đang mở, và nút **`Thực hiện công việc này`**); đồng thời hiện nút nhanh **`Thực hiện công việc này →`** ngay trên từng dòng/thẻ việc.
  - **File test:** `frontend/src/pages/ProjectTasksPage.test.jsx`, `frontend/src/pages/BiddingPage.test.jsx`
  - **File code:** `frontend/src/pages/BiddingPage.jsx`, `frontend/src/pages/ProjectTasksPage.jsx`, `frontend/src/App.jsx`
  - **Lệnh kiểm chứng:** `npx --prefix frontend vitest run src/pages/ProjectTasksPage.test.jsx src/pages/BiddingPage.test.jsx`

- [x] **F4 — Chế độ Hiển thị `Bảng Kanban` 4 Cột Trạng thái tại `Kế hoạch & Giao việc`**
  - **Mô tả:**
    - Tách component sạch `frontend/src/components/Tasks/TaskKanbanBoard.jsx` hiển thị 4 cột trạng thái: **Chờ nhận việc**, **Cần làm**, **Đang thực hiện**, **Hoàn thành** (header có chấm màu, số lượng, nút `+` thêm nhanh cho Leader; card có mã Gói/DA + Bước, tiêu đề bấm mở Chi tiết & Thực hiện, avatar chữ cái + tên người làm, hạn hoàn thành + cảnh báo trễ hạn màu đỏ, nút `Nhận việc`, nút `Thực hiện →` và nút chuyển trạng thái nhanh).
    - Tích hợp thanh chuyển đổi **`Theo Bước`** | **`Bảng Kanban`** vào `ProjectTasksPage.jsx` giữ nguyên toàn bộ bộ lọc phạm vi/gói thầu/giai đoạn/bước/tìm kiếm.
  - **File test:** `frontend/src/pages/ProjectTasksPage.test.jsx`, `frontend/src/pages/GlobalTasksPage.test.jsx`
  - **File code:** `frontend/src/components/Tasks/TaskKanbanBoard.jsx`, `frontend/src/pages/ProjectTasksPage.jsx`
  - **Lệnh kiểm chứng:** `npm --prefix frontend test`

- [x] **F5 — Kiểm chứng tổng thể 3 tầng & Hoàn tất tài liệu**
  - **Mô tả:** Chạy `npm test`, `backend\mvnw.cmd -f backend\pom.xml -o package`, `npm --prefix frontend test`, `npm --prefix frontend run build`; cập nhật trạng thái `done` cho `SPEC-017`, `PLAN-017`, `docs/INDEX.md`.
  - **File test:** Toàn bộ suite 3 tầng
  - **File code:** `docs/specs/SPEC-017-*.md`, `docs/plans/PLAN-017-*.md`, `docs/INDEX.md`
  - **Lệnh kiểm chứng:** `npm test; backend\mvnw.cmd -f backend\pom.xml -o package; npm --prefix frontend test; npm --prefix frontend run build`

---

## 3. Nhật ký cập nhật

| Ngày | Nội dung cập nhật | Kết quả kiểm chứng |
| :--- | :--- | :--- |
| 2026-12-19 | Lập `PLAN-017` từ `SPEC-017` (`status: approved`) | Chưa chạy |
| 2026-12-19 | Hoàn tất F1–F5: Modal Khung mẫu 2 GĐ, bấm việc mở Chi tiết + nút Thực hiện trỏ đúng Bước (B1..4 ĐT / B1..5 Triển khai), và chế độ Bảng Kanban 4 cột | `npm test` (83/83), `mvnw -o package` (19/19), `vitest run` (17/17 files, 50/50 tests), `vite build` PASS |
