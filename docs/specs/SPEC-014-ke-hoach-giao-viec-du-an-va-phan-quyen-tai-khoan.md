---
id: SPEC-014
title: "Kế Hoạch Đầu Việc Dự Án (Khung Mẫu 5 Bước, Tự Nhận Việc) & Phân Quyền Gắn Trực Tiếp Trên Tài Khoản"
status: done
updated_at: 2026-12-18
---

# Đặc Tả Kỹ Thuật: SPEC-014 — Kế Hoạch & Giao Việc Dự Án và Phân Quyền Gắn Trên Tài Khoản

## 1. Mục tiêu
- **Đơn giản hóa hoàn toàn Phân quyền & Chức danh nhân sự:** Bỏ cơ chế "Vai trò động" rườm rà phải chọn lại ở từng bước/dự án; khi tạo hoặc sửa tài khoản nhân sự, Leader gán thẳng **Quyền hệ thống** (`LEADER` / `STAFF`) và **Chức danh / Vị trí** cố định (VD: *Quản lý dự án*, *Kế toán*, *Mua hàng*, *Kho vận*, *Kỹ thuật triển khai*...). Ai đảm nhiệm bước nào (kế toán đi mua hàng hay nhận bàn giao…) chỉ cần hiện đúng tên + chức danh của tài khoản đó.
- **Khởi tạo 1 Danh sách Đầu việc tập trung cho toàn Dự án ngay từ đầu:** Không bắt Leader phải chờ đến từng bước hay mở từng tab B1–B5 để phân người, cũng **không bắt phải chọn trước danh sách nhân sự tham gia dự án** và **không cần chia bộ phận cho đầu việc**.
- **Dùng Khung mẫu Đầu việc chuẩn theo luồng 5 Bước (B1 → B5):** Khi tạo dự án mới (hoặc bấm tải khung mẫu), hệ thống nạp sẵn danh sách các đầu việc chuẩn theo luồng 5 bước để Leader **thêm, sửa, xóa** thoải mái tại 1 nơi, giao đích danh **hoặc** để trống *"Chờ nhận việc"* cho nhân sự tự vào nhận và điền thông tin.

---

## 2. Danh sách chức năng chính

- **`F1` — Đơn giản hóa Tài khoản, Chức danh & Quyền (Gỡ bỏ Vai trò động theo bước):**
  - Đổi tên mục Sidebar `Nhân sự (Vai trò động)` → **`Nhân sự & Phân quyền`**.
  - Trong form Tạo / Sửa nhân sự (`UsersPage.jsx`, `UserEntity`, `users-roles.js`):
    - Giữ **Quyền hệ thống** (`systemRole`: `LEADER` | `STAFF`) chọn trực tiếp khi tạo/sửa tài khoản.
    - Đổi trường `department` thành **Chức danh / Vị trí công việc** (có gợi ý chuẩn: *Quản lý dự án*, *Kế toán*, *Mua hàng*, *Kho vận & Giao nhận*, *Kỹ thuật Triển khai*, *Hành chính / Hồ sơ*, *Giám sát* hoặc nhập tay).
    - **Gỡ bỏ** các dropdown ép chọn vai trò động (`assigneeRole`: `Người mua hàng / Kế toán mua hàng`, `Kế toán BGNThu / Phụ trách DA`) khi gán việc ở Bước 1, Bước 5 và trong bảng đầu việc; thay vào đó hiển thị thống nhất `<Họ tên> (<Chức danh>)`. (Giữ tương thích dữ liệu cũ ở DB nếu cột `assignee_role` đã tồn tại bằng giá trị mặc định/không bắt buộc).
    - **Gỡ bỏ bước rào cản chọn thành viên dự án thủ công:** Nhân viên (`STAFF`) **tự động thấy** các dự án đang có đầu việc mở chờ nhận (`assigneeId == null`), dự án có đầu việc được giao cho mình, hoặc dự án mình tham gia ở B1–B5/Đấu thầu — Leader không phải ngồi tích tay từng nhân sự vào từng dự án trước.

- **`F2` — Khung mẫu Đầu việc chuẩn 5 Bước & Quản lý Danh sách Đầu việc tập trung (`Kế hoạch & Giao việc`):**
  - Thêm mục **`Kế hoạch & Giao việc`** trong Sidebar nhóm *Triển khai Dự án* (`/projects/:id/tasks`), đặt ngay dưới `Tổng quan Dự án`.
  - Khi **tạo Dự án mới** (tạo trực tiếp hoặc chuyển giao từ Đấu thầu Bước 4), hệ thống **tự động sinh sẵn Bộ Khung mẫu Đầu việc chuẩn theo 5 Bước** (tùy chọn tắt checkbox nếu muốn tự nhập trắng). Với dự án cũ chưa có đầu việc, có nút **"Nạp khung mẫu 5 Bước"**.
  - Bộ khung mẫu mặc định gồm các đầu việc đặc trưng theo đúng luồng hiện tại:
    - **B1 — Nhập mua:** `Rà soát danh mục / Định mức SP hợp đồng`, `Tạo Đơn nhập mua & đặt hàng NCC`, `Theo dõi & thu thập Hóa đơn đầu vào, CO-CQ / GTCNXX`.
    - **B2 — Giao nhận:** `Điều phối lịch giao nhận đến các điểm trường / kho`, `Cập nhật chi phí vận chuyển & tải Biên bản giao nhận`.
    - **B3 — Phân loại LĐ:** `Kiểm tra phân loại lô Có lắp đặt / Không lắp đặt`.
    - **B4 — Thi công (Có LĐ):** `Phân công thợ / đội thi công tại các điểm`, `Nghiệm thu hoàn thành thi công & chứng từ chi phí ngoài`.
    - **B5 — Bàn giao Nghiệm thu:** `Hoàn thiện bộ hồ sơ bàn giao nghiệm thu tổng & lưu ký`.
  - Leader có toàn quyền **Thêm đầu việc mới** vào bất kỳ bước nào (`B1`, `B2`, `B3`, `B4`, `B5`, `CHUNG`), **Sửa** tên/hướng dẫn/hạn/người làm, hoặc **Xóa** đầu việc không dùng tới ngay trên cùng 1 màn hình (không cần mở từng bước).

- **`F3` — Cơ chế 1 List chung: Giao đích danh HOẶC Nhân viên tự vào Nhận việc (`Claim`):**
  - Trên bảng `Kế hoạch & Giao việc`, mỗi đầu việc có thể:
    - **Đã giao đích danh (`assigneeId` != null):** Leader chọn ngay nhân sự phụ trách qua dropdown trên dòng việc (hoặc trong modal tạo/sửa).
    - **Chờ nhận việc (`assigneeId` == null):** Để trống cho bất kỳ nhân sự nào phù hợp tự nhận.
  - Khi **Nhân viên (`STAFF`)** vào tab `Kế hoạch & Giao việc`:
    - Có bộ lọc nhanh: `Tất cả`, `Chờ nhận việc`, `Việc của tôi`, `Theo từng Bước (B1→B5)`.
    - Với dòng đang **Chờ nhận việc**, Nhân viên bấm nút **"✋ Nhận việc"** → gọi API `POST /api/projects/{projectId}/tasks/{taskId}/claim`, gán `assigneeId = currentUser.id`, chuyển trạng thái sang `in_progress`, và tự đồng bộ `memberIds` nếu cần.
    - Không cho nhận trùng nếu việc đã có người nhận (trả lỗi `409 TASK_ALREADY_CLAIMED` nếu 2 người bấm cùng lúc).

- **`F4` — Điền thông tin / Kết quả trên Đầu việc & Điều hướng thẳng sang Bước 1–5:**
  - Nhân viên được giao (hoặc vừa tự nhận việc) và Leader có thể bấm **"Cập nhật / Điền thông tin"** trực tiếp trên dòng đầu việc:
    - Điền **Nội dung / Kết quả thực hiện (`resultNote`)**.
    - Tải lên **File đính kèm minh chứng (`attachments`)** qua API `POST /api/files` hiện có và xem trực tiếp bằng `FileViewerModal`.
    - Cập nhật trạng thái: `Chờ làm (pending)` → `Đang làm (in_progress)` → `Hoàn thành (completed)`.
  - Với các đầu việc thuộc `B1`, `B2`, `B3`, `B4`, `B5`, hiển thị nút phím tắt **"Mở Bước B1/B2/B3/B4/B5 →"** để chuyển thẳng sang tab `Quy trình Cấp hàng (5 Bước)` đúng bước đó điền phiếu nhập mua / giao nhận / thi công / nghiệm thu.
  - Nhân viên không sở hữu đầu việc (`assigneeId !== me` và đã có người khác nhận) chỉ có quyền **xem**.

- **`F5` — Đồng bộ Tổng quan Dự án (`DashboardPage.jsx`) & Backend REST API (`PostgreSQL`):**
  - **PostgreSQL + Spring Boot:** Tạo bảng `project_tasks`, Entity `ProjectTaskEntity`, `ProjectTasksService`, `ProjectTasksController` (`GET /tasks`, `POST /tasks`, `POST /tasks/apply-template`, `PATCH /tasks/{taskId}`, `POST /tasks/{taskId}/claim`, `DELETE /tasks/{taskId}`) và gộp `projectTasks` vào `GET /api/projects/{projectId}/fulfillment/workspace` + `OverviewReport`.
  - **Dashboard Tổng quan Dự án:** Biểu đồ **Khối lượng công việc & Tiến độ theo Nhân sự** tổng hợp thêm tiến độ của `projectTasks` để Leader theo dõi ngay từ đầu dự án khi chưa phát sinh lô hàng ở Bước 2–5.

---

## 3. Hợp đồng Input / Output

### 3.1. Bảng SQL (`project_tasks` — PostgreSQL 16)
```sql
CREATE TABLE IF NOT EXISTS project_tasks (
    id VARCHAR(64) PRIMARY KEY,
    project_id VARCHAR(64) NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
    step_code VARCHAR(32) NOT NULL DEFAULT 'CHUNG'
        CHECK (step_code IN ('B1', 'B2', 'B3', 'B4', 'B5', 'CHUNG')),
    sort_order INTEGER NOT NULL DEFAULT 0,
    title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    assignee_id VARCHAR(64) REFERENCES users (id) ON DELETE SET NULL,
    claimed_at VARCHAR(64),
    due_date VARCHAR(64),
    completed_at VARCHAR(64),
    status VARCHAR(32) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'in_progress', 'completed')),
    result_note TEXT NOT NULL DEFAULT '',
    attachments_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_by VARCHAR(64) REFERENCES users (id) ON DELETE SET NULL,
    created_at VARCHAR(64) NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_project_tasks_project_step ON project_tasks (project_id, step_code);
CREATE INDEX IF NOT EXISTS idx_project_tasks_assignee ON project_tasks (assignee_id);
```

### 3.2. REST API Endpoints
- `GET /api/projects/{projectId}/tasks` — Lấy danh sách đầu việc của dự án (Leader & Staff được phép xem dự án).
- `POST /api/projects/{projectId}/tasks` — Leader tạo đầu việc mới (gán sẵn `assigneeId` hoặc để `null` cho tự nhận).
- `POST /api/projects/{projectId}/tasks/apply-template` — Leader nạp bộ khung mẫu đầu việc 5 bước (`mode`: `skip_if_exists` | `append`).
- `PATCH /api/projects/{projectId}/tasks/{taskId}` — Leader sửa tất cả trường; Staff chỉ được sửa `status`, `resultNote`, `attachments` trên task có `assigneeId == currentUser.id`.
- `POST /api/projects/{projectId}/tasks/{taskId}/claim` — Nhân sự tự nhận đầu việc đang trống (`assigneeId == null`); trả `409 TASK_ALREADY_CLAIMED` nếu đã có người nhận.
- `DELETE /api/projects/{projectId}/tasks/{taskId}` — Chỉ Leader được xóa đầu việc.

### 3.3. Lỗi / Mã trạng thái
- `400 INVALID_INPUT`: thiếu `title`, `stepCode` không thuộc `B1|B2|B3|B4|B5|CHUNG`, `status` không hợp lệ.
- `403 FORBIDDEN`: Nhân viên thêm/xóa đầu việc hoặc sửa đầu việc đã giao cho người khác.
- `404 ENTITY_NOT_FOUND`: `projectId`, `taskId`, hoặc `assigneeId` không tồn tại.
- `409 TASK_ALREADY_CLAIMED`: Đầu việc đã có người nhận trước khi nhân viên hiện tại bấm nhận.

---

## 4. Ràng buộc & Edge Cases
- **Guard Clauses & Input Validation:** Mọi hàm public kiểm tra `null`, `undefined`, chuỗi rỗng, `stepCode` hợp lệ, trạng thái hợp lệ.
- **Đồng thời 2 nhân viên cùng bấm "Nhận việc":** Backend thực hiện trong `@Transactional`, kiểm tra `assigneeId == null` trước khi gán để chống tranh chấp nhận trùng.
- **Tương thích ngược dữ liệu cũ:** Các API Bước 1 / Bước 5 vẫn chấp nhận payload có hoặc không có `assigneeRole` (nếu thiếu thì mặc định từ hệ thống, không báo lỗi). Các dự án đã tạo trước khi nâng cấp có thể bấm nút **"Nạp khung mẫu 5 Bước"** bất cứ lúc nào.
- **Xóa sạch dữ liệu nhưng vẫn giữ luồng:** Khi Leader xóa hết đầu việc trong khung mẫu, hệ thống vẫn cho phép thêm mới thủ công hoặc nạp lại khung mẫu.

---

## 5. Tiêu chí hoàn thành (DoD)
- [x] Core Domain (`npm test`): unit test cho Khung mẫu đầu việc 5 bước, tạo/sửa/xóa/nhận việc (`claim`), kiểm tra quyền xem dự án tự động cho nhân viên và đơn giản hóa `users-roles` PASS 100%.
- [x] Backend Java 21 (`mvnw.cmd -o test` & `package`): integration test cho `ProjectTasksController` (auto-seed template khi tạo dự án, claim 200/409, RBAC 403, visible projects khi có task mở) PASS 100%.
- [x] Frontend (`npm --prefix frontend test` & `build`): toàn bộ test cũ + mới cho trang `Kế hoạch & Giao việc`, `UsersPage` (gán quyền & chức danh trực tiếp, bỏ vai trò động), nút tự nhận việc, điền thông tin & chuyển bước PASS 100%.
- [x] Cập nhật `docs/plans/PLAN-014-...md` và `docs/INDEX.md` sang trạng thái `done`.
