---
id: SPEC-018
title: "Quản Lý Công Việc Hàng Ngày (Ngoài Dự Án): Giao & Nhận Việc, Việc Của Tôi & Tổng Quan"
status: done
updated_at: 2026-12-20
---

# Đặc Tả Kỹ Thuật: SPEC-018 — Quản Lý Công Việc Hàng Ngày (Ngoài Dự Án)

## 1. Mục tiêu
- Xây dựng phân hệ **Công việc Hàng ngày** hoàn toàn **độc lập, không gắn và không ảnh hưởng tới các công việc trong Dự án / Đấu thầu**.
- Bổ sung nhóm menu mới trên Sidebar gồm **3 mục**:
  1. **`Giao và nhận việc hàng ngày`** (`/daily-tasks`)
  2. **`Việc hàng ngày của tôi`** (`/my-daily-tasks`)
  3. **`Tổng quan công việc hàng ngày`** (`/daily-overview`)

---

## 2. Phạm vi & Danh sách chức năng chính

- **`F1`: Core Domain (`src/domain/daily-tasks.js`) & PostgreSQL Entity / API (`daily_tasks`)**
  - Lưu trữ độc lập trong bảng `daily_tasks` (không có `project_id`, `bid_package_id`).
  - Các trường dữ liệu của 1 công việc hàng ngày:
    - `id` (String PK)
    - `title` (String, bắt buộc)
    - `description` (Text, tùy chọn)
    - `assigneeId` (String, tùy chọn — `null` nghĩa là việc đang mở để nhân sự tự nhận)
    - `priority` (**2 mức độ**): `'urgent'` (**Khẩn cấp**) | `'medium'` (**Trung bình**, mặc định)
    - `status` (**4 trạng thái**):
      - `'backlog'` (**Tồn đọng**)
      - `'in_progress'` (**Đang làm**)
      - `'completed'` (**Hoàn thành**)
      - `'cancelled'` (**Hủy**)
    - `createdDate` (`YYYY-MM-DD`, mặc định ngày tạo hiện tại theo UTC+7) & `createdAt` (ISO timestamp)
    - `dueDate` (`YYYY-MM-DD`, Ngày kết thúc / Hạn hoàn thành, tùy chọn)
    - `completedAt` (ISO timestamp khi chuyển `completed`)
    - `resultNote` (Text kết quả thực hiện)
    - `attachments` (JSONB danh sách file đính kèm)
    - `createdBy` (String ID người tạo)
  - Quyền thao tác (RBAC):
    - **Leader:** tạo, sửa, gán nhân sự, đổi mức độ/trạng thái/hạn, xóa mọi việc hàng ngày; xem toàn bộ.
    - **Nhân viên (`STAFF`):** xem việc hàng ngày, tự bấm **Nhận việc** trên việc chưa có `assigneeId`, tạo việc cá nhân/cập nhật trạng thái + ghi chú + file trên các việc giao cho mình (`assigneeId === currentUser.id`) hoặc do mình tạo.
  - Endpoints REST chuẩn `ApiResponse`:
    - `GET /api/daily-tasks` (hỗ trợ filter `status`, `priority`, `assigneeId`, `mineOnly`, `query`)
    - `POST /api/daily-tasks`
    - `PATCH /api/daily-tasks/{id}`
    - `POST /api/daily-tasks/{id}/claim`
    - `DELETE /api/daily-tasks/{id}`
    - `GET /api/daily-tasks/overview` (hỗ trợ `period=day|week|month|all`, `date=YYYY-MM-DD`, `workloadScope=all|in_progress`)

- **`F2`: Màn hình 1 — `Giao và nhận việc hàng ngày` (`/daily-tasks`)**
  - Gồm **4 tab** trên thanh điều hướng:
    1. **`Tất cả công việc`**: danh sách công việc kèm bộ lọc nhanh (Mức độ: Khẩn cấp / Trung bình, Trạng thái, Nhân sự, Tìm kiếm), nút `+ Thêm việc hàng ngày`, nút `Nhận việc`, đổi trạng thái nhanh, sửa/xóa.
    2. **`Bảng Kanban`**: 4 cột tương ứng 4 trạng thái (**`Tồn đọng`** · **`Đang làm`** · **`Hoàn thành`** · **`Hủy`**), hỗ trợ **kéo thả thẻ giữa các cột** (Drag & Drop) và nút chuyển trạng thái nhanh trên thẻ, hiển thị badge mức độ (`Khẩn cấp` đỏ / `Trung bình`), người thực hiện, ngày tạo & ngày kết thúc, nút `+` thêm nhanh.
    3. **`Tồn đọng`**: hiển thị chuyên biệt các công việc đang ở trạng thái `Tồn đọng` (`backlog`), ưu tiên việc Khẩn cấp & sắp xếp theo hạn/ngày tạo.
    4. **`Hoàn thành`**: hiển thị các công việc đã `Hoàn thành` (`completed`) kèm ngày hoàn thành & kết quả.

- **`F3`: Màn hình 2 — `Việc hàng ngày của tôi` (`/my-daily-tasks`)**
  - Lọc tự động các công việc hàng ngày gắn với tài khoản đang đăng nhập (`assigneeId === currentUser.id`), kèm tóm tắt `X việc đang làm · Y trễ hạn · Z đã xong`.
  - Gồm **2 tab**:
    1. **`Danh sách`**: hiển thị danh sách việc của tôi (nhóm hoặc lọc theo trạng thái/mức độ), cho phép cập nhật trạng thái (`Đang làm` / `Hoàn thành` / `Hủy`), ghi chú kết quả và đính kèm file.
    2. **`Lịch`**: giao diện lịch tháng dạng lưới **`T2` → `CN`** với nút điều hướng **`<`**, **`Tháng MM YYYY`**, **`>`**, **`Hôm nay`**; hiển thị các công việc lên đúng ô ngày kết thúc (`dueDate`, hoặc `createdDate` nếu chưa đặt hạn) với màu theo mức độ/trạng thái; bấm vào thẻ trên lịch để mở chi tiết & cập nhật.

- **`F4`: Màn hình 3 — `Tổng quan công việc hàng ngày` (`/daily-overview`)**
  - **Phần 1 — Tổng quan trạng thái:**
    - Thanh tỷ lệ màu ngang + 4 thẻ trạng thái tương tác (**`Tồn đọng`**, **`Đang làm`**, **`Hoàn thành`**, **`Hủy`**).
    - **Khi nhấn vào thẻ trạng thái nào**, hiển thị ngay danh sách các công việc thuộc trạng thái đó, **sắp xếp theo thời gian tạo (`createdAt` giảm dần hoặc tăng dần có nhãn rõ ràng — mặc định mới nhất trước)**.
  - **Phần 2 — Tiến độ công việc theo Nhân sự:**
    - Thanh tiến độ cho từng nhân sự (`X/Y xong`, `%`, cảnh báo trễ hạn nếu có).
    - **Khi nhấn vào tên/thanh của một nhân sự**, sổ/mở rộng ngay bên dưới (accordion) danh sách công việc của nhân sự đó kèm thông tin **`X/Y hoàn thành`** và chi tiết từng việc.
  - **Phần 3 — Khối lượng công việc (Biểu đồ tròn Donut):**
    - Biểu đồ tròn `% Khối lượng công việc` theo nhân sự (hỗ trợ lọc **`Tất cả` / `Đang làm`**).
    - Bổ sung bộ lọc thời gian **`Theo Ngày` | `Theo Tuần` | `Theo Tháng`** (kèm chọn ngày/tháng hoặc `Tất cả`) để tính đúng khối lượng công việc trong kỳ được chọn.

- **`F5`: Sidebar, Router & Tách biệt hoàn toàn khỏi Dự án**
  - Thêm nhóm **`Công việc Hàng ngày`** vào `Sidebar.jsx` & `Topbar.jsx` với 3 mục: `Giao và nhận việc hàng ngày`, `Việc hàng ngày của tôi`, `Tổng quan công việc hàng ngày` (hiển thị cho cả **Leader** và **Nhân viên**, nằm độc lập khỏi nhóm Dự án).
  - Cập nhật `router.js` (`GLOBAL_TABS`) cho `/daily-tasks`, `/my-daily-tasks`, `/daily-overview`.
  - Xác nhận không làm thay đổi số liệu Báo cáo Tổng quan Dự án hay Kế hoạch & Giao việc Dự án.

---

## 3. Hợp đồng Input / Output
- **Create / Update Payload (`POST /api/daily-tasks`, `PATCH /api/daily-tasks/{id}`):**
  ```json
  {
    "title": "Kiểm tra đối chiếu công nợ NCC tháng 12",
    "description": "Gọi xác nhận số dư trước 17h",
    "assigneeId": "user-2",
    "priority": "urgent",
    "status": "in_progress",
    "createdDate": "2026-12-20",
    "dueDate": "2026-12-22",
    "resultNote": "",
    "attachments": []
  }
  ```
- **Overview Output (`GET /api/daily-tasks/overview?period=day|week|month|all&date=2026-12-20`):**
  - `statusSummary`: `{ total, counts: { backlog, in_progress, completed, cancelled }, tasksByStatus: { backlog: [], in_progress: [], completed: [], cancelled: [] } }` (mỗi mảng sắp xếp theo `createdAt`).
  - `personnelProgress`: `[{ userId, fullName, totalTasks, completedTasks, completionRate, overdueCount, tasks: [] }]`.
  - `workloadPie`: `{ period, rangeStart, rangeEnd, totalTasks, items: [{ userId, fullName, taskCount, percentage }] }`.

---

## 4. Ràng buộc & Edge Cases
- `title` rỗng / chỉ có khoảng trắng → trả lỗi `400 INVALID_INPUT`.
- `priority` ngoài `['urgent', 'medium']` → trả lỗi `400 INVALID_INPUT`.
- `status` ngoài `['backlog', 'in_progress', 'completed', 'cancelled']` → trả lỗi `400 INVALID_INPUT`.
- `dueDate < createdDate` (nếu cả hai đều có) → trả lỗi `400 INVALID_INPUT` (*"Ngày kết thúc không được nhỏ hơn ngày tạo"*).
- `claim` việc đã có người khác nhận → trả lỗi `409 TASK_ALREADY_CLAIMED`.
- `STAFF` cố sửa/xóa việc của người khác → trả lỗi `403 FORBIDDEN`.
- Khi `tasks` trống hoàn toàn: lịch tháng vẫn vẽ đủ lưới `T2–CN`, biểu đồ tròn & tiến độ hiện trạng thái rỗng an toàn không chia cho 0 (`NaN`).

---

## 5. Tiêu chí hoàn thành (DoD)
- [ ] Core Domain (`npm test`) PASS 100% với đầy đủ unit tests cho CRUD, claim, validation biên, phân nhóm 4 trạng thái, lịch & thống kê ngày/tuần/tháng.
- [ ] Backend Java 21 (`mvnw -o package`) PASS 100% các integration tests `/api/daily-tasks` & `/api/daily-tasks/overview`.
- [ ] Frontend (`npm --prefix frontend test` & `vite build`) PASS 100% cho cả 3 màn Sidebar, kéo thả Kanban 4 cột, Lịch tháng, và Tổng quan tương tác.
- [ ] Cập nhật `SPEC-018`, `PLAN-018`, `docs/INDEX.md` sang `done`.
