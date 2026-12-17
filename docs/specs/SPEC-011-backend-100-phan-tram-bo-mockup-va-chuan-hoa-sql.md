---
id: SPEC-011
title: "Chuyển 100% Nghiệp vụ sang Backend Java 21, Bỏ Dữ liệu Mock-up Frontend & Chuẩn hóa Schema SQL PostgreSQL"
status: done
updated_at: 2026-12-17
---

# Đặc Tả Kỹ Thuật: SPEC-011 — 100% Backend Java 21, Bỏ Mock-up Frontend & Chuẩn hóa SQL PostgreSQL

## 1. Mục tiêu
- Đảm bảo **100% dữ liệu và toàn bộ nghiệp vụ của hệ thống** (từ Xác thực JWT, Phân quyền RBAC, Đấu thầu 4 bước + SLA, Cấp hàng & Thi công 5 bước Hub-and-Spoke, Bảng kê BOM, Cây Địa điểm, Báo cáo Tổng quan Dự án và Báo cáo Tổng Các dự án) đều được xử lý và phục vụ trực tiếp từ **Backend Java 21 + Spring Boot 3 + PostgreSQL**.
- **Loại bỏ hoàn toàn dữ liệu mô phỏng (mock-up / `seedData.json` / chế độ Offline mẫu / lưu state nghiệp vụ vào `localStorage`)** ở runtime Frontend ReactJS.
- **Rà soát và chuẩn hóa toàn bộ 12 bảng SQL PostgreSQL** (bổ sung `UNIQUE`, `INDEX`, `FOREIGN KEY`, cột `JSONB NOT NULL`, `assignee_id` nullable ở `acceptance_dossiers`, file DDL chuẩn `schema-postgresql.sql` để dễ đối chiếu và vận hành thực tế).

---

## 2. Kết quả Rà soát Bảng SQL PostgreSQL (12 Bảng)

| # | Tên bảng | Trạng thái hiện tại | Chuẩn hóa cần bổ sung trong SPEC-011 |
| :--- | :--- | :--- | :--- |
| 1 | `users` | Đủ cột (`id`, `full_name`, `phone`, `email`, `username`, `password_hash`, `system_role`, `department`, `active`) | Thêm `UNIQUE` cho `username` và `email` (khi khác rỗng), thêm `INDEX (active, system_role)` |
| 2 | `partners` | Đã có `UNIQUE (type, code)` | Giữ nguyên, thêm `INDEX (type, active)`, đảm bảo `contacts_json` không null (`DEFAULT '[]'::jsonb`) |
| 3 | `products` | Đã có `UNIQUE (sku)` | Thêm `FOREIGN KEY (manufacturer_id) -> partners(id)` (nullable), `INDEX (category, active)` |
| 4 | `projects` | Đã có `UNIQUE (code)`, `member_ids_json`, `source_bid_package_id` | Thêm `UNIQUE (source_bid_package_id)` (1 gói thầu chỉ chuyển sang tối đa 1 dự án), `FK (leader_id) -> users(id)`, `INDEX (status)` |
| 5 | `location_nodes` | Thiếu ràng buộc duy nhất mã theo dự án | Thêm `UNIQUE (project_id, code)`, `FK (project_id) -> projects(id)`, `FK (parent_id) -> location_nodes(id)`, `INDEX (project_id, parent_id)` |
| 6 | `project_allocations` | Đủ cột tiến độ & phân loại LĐ/Nguồn gốc | Thêm `FK (project_id) -> projects(id)`, `FK (product_id) -> products(id)`, `INDEX (project_id)` |
| 7 | `bid_packages` | Đã có `UNIQUE (code)` & `step1..4_json` | Thêm `FK (created_by) -> users(id)`, `INDEX (folder_period, overall_status)` |
| 8 | `procurement_batches` | Đã có `hub_location_note`, `origin_scope`, `requires_installation` | Thêm `UNIQUE (project_id, code)`, `FK (project_id) -> projects(id)`, `FK (assignee_id) -> users(id)`, `FK (supplier_id) -> partners(id)`, `INDEX (project_id, status)` |
| 9 | `delivery_batches` | Đã có `site_received_percent`, `offsite_stored_percent`, `offsite_warehouse_note` | Thêm `UNIQUE (project_id, code)`, `FK (project_id) -> projects(id)`, `FK (procurement_batch_id) -> procurement_batches(id)`, `FK (location_node_id) -> location_nodes(id)`, `INDEX (project_id, status)` |
| 10 | `construction_tasks` | Đủ cột NCTM, chi phí, trạng thái 3 giá trị | Thêm `UNIQUE (project_id, code)`, `FK (project_id) -> projects(id)`, `FK (delivery_batch_id) -> delivery_batches(id)`, `FK (location_node_id) -> location_nodes(id)`, `INDEX (project_id, construction_status)` |
| 11 | `acceptance_dossiers` | Đã sửa `assignee_id` thành `nullable = true`, `UNIQUE (project_id)` | Đảm bảo DDL PostgreSQL có `assignee_id VARCHAR(64) NULL`, `FK (project_id) -> projects(id)` |
| 12 | `stored_files` | Lưu metadata file thật (PDF/Ảnh/Word/Excel) | Thêm `INDEX (uploaded_by)`, `FK (uploaded_by) -> users(id)` (nullable) |

> **Lưu ý về `JSONB` và Tiền tệ:**
> - Các cột danh sách phụ (`contacts_json`, `items_json`, `documents_json`, `extra_costs_json`, `step1..4_json`...) giữ kiểu `JSONB` trên PostgreSQL để tối ưu truy vấn và tránh join phức tạp, kèm giá trị mặc định `'[]'::jsonb` / `'{}'::jsonb`.
> - Trong file DDL chuẩn `backend/src/main/resources/db/schema-postgresql.sql`, các cột tiền tệ định nghĩa chuẩn `NUMERIC(18,2)` (PostgreSQL) tương thích hoàn toàn với JPA.

---

## 3. Danh sách Chức năng Chính (`F1` – `F5`)

- **`F1` — Chuẩn hóa JPA Entities, Constraints/Indexes & File DDL PostgreSQL chuẩn:**
  - Cập nhật `@Table(uniqueConstraints = ..., indexes = ...)` trên toàn bộ Entity (`UserEntity`, `ProjectEntity`, `LocationNodeEntity`, `ProjectAllocationEntity`, `BidPackageEntity`, `ProcurementBatchEntity`, `DeliveryBatchEntity`, `ConstructionTaskEntity`, `StoredFileEntity`).
  - Xuất file [schema-postgresql.sql](file:///c:/Users/Asus/Documents/Quan_ly_du_an/backend/src/main/resources/db/schema-postgresql.sql) chứa toàn bộ câu lệnh `CREATE TABLE`, `FOREIGN KEY`, `UNIQUE`, `CHECK`, `INDEX` chuẩn PostgreSQL 16 để người dùng kiểm tra trực tiếp hoặc chạy khởi tạo DB sạch.

- **`F2` — Hoàn thiện 100% Nghiệp vụ Backend còn nằm ở Frontend:**
  - **Hub-and-Spoke Summary (`SPEC-009`) ở Backend:**
    - Thêm `GET /api/projects/{id}/fulfillment/summary` trả về:
      - `unprocuredAllocations`: danh sách mặt hàng từ Bảng kê BOM còn số lượng chưa lập lô nhập mua ở Bước 1.
      - `hubInventory`: danh sách lô/hàng đã nhận tại kho tập kết (Bước 1 `status = received`) còn số lượng chưa phân phát hết ở Bước 2.
    - Trong `FulfillmentService.createProcurement`: tự động suy luận `requiresInstallation` từ các mặt hàng `items` (nếu client không truyền tường minh).
  - **Hoàn thiện Bước 3 Đấu thầu (`BiddingService`):**
    - Hỗ trợ trường `targetDurationDays` (số ngày hoàn thành nội bộ từng bộ hồ sơ, bắt buộc nguyên dương và `< biddingDurationDays`), tự tính `targetDueAt`.
    - Hỗ trợ tự tính `submissionDeadline` (`17:00:00+07:00`) khi chỉ cung cấp `biddingStartAt` + `biddingDurationDays`.
    - Đảm bảo `GET /api/bid-packages/{id}/step3/evaluation` trả đủ dữ liệu tóm tắt thời gian theo định dạng `X ngày Y giờ` (không để >24 giờ).
  - **Chế độ DB sạch cho dữ liệu thật (`BootstrapAdminInitializer`):**
    - Tách riêng `app.seed.enabled` (mặc định `false` khi chạy dữ liệu thật, hoặc bật `true` bằng biến môi trường `SEED_ENABLED=true` nếu muốn nạp bộ mẫu Yên Bài 04).
    - Khi bảng `users` trống và `app.seed.enabled=false`, tự tạo duy nhất **1 tài khoản Leader quản trị gốc** (từ `ADMIN_EMAIL` / `ADMIN_PASSWORD`, mặc định `admin@yb04.vn` / `123456`) để người dùng đăng nhập và nhập dữ liệu thật từ đầu.

- **`F3` — Chuyển 2 Màn hình Báo cáo sang 100% API Backend:**
  - `DashboardPage` (Tổng quan Dự án): gọi trực tiếp `GET /api/projects/{id}/overview-report` từ Backend (không gọi `store.getProjectOverviewReport` ở Frontend nữa).
  - `PortfolioReportPage` (Báo cáo tổng Các dự án): gọi trực tiếp `GET /api/reports/portfolio?period=...&status=...` từ Backend (không gọi `store.getPortfolioReport` ở Frontend nữa).
  - Bổ sung trạng thái loading mượt mà và tự động tải lại báo cáo mỗi khi có thay đổi dữ liệu trong dự án.

- **`F4` — Gỡ bỏ 100% Dữ liệu Mock-up & Chế độ Offline ở Frontend Runtime:**
  - Trong `App.jsx`:
    - Không import hay nạp `seedData.json` làm fallback khi chạy thật, không ghi state bảng dữ liệu vào `localStorage` (`localStorage` chỉ giữ JWT token + `activeTab` + `activeProjectId`).
    - Nếu Backend chưa khởi động hoặc lỗi mạng: hiển thị màn hình thông báo **"Không thể kết nối Backend Java 21 (`http://localhost:3001`)"** kèm hướng dẫn ngắn và nút **Thử kết nối lại** (tuyệt đối không hiển thị dữ liệu mô phỏng giả).
    - Gỡ bỏ badge `Offline mẫu` khỏi `Topbar.jsx` và `LoginPage.jsx`; chỉ hiển thị trạng thái kết nối thực tế (`Đã kết nối PostgreSQL · JWT`).
    - Gỡ bỏ đăng nhập nhanh dựa trên `seedData.json` offline; danh sách gợi ý đăng nhập (nếu có) lấy 100% từ `GET /api/auth/demo-accounts` (hoặc ẩn khi chạy production DB sạch).
  - Trong `fileStorage.js`: khi chạy thật, 100% file tải lên đẩy thẳng qua `POST /api/files/upload` và xem trực tiếp từ `GET /api/files/{fileId}/content?token=<jwt>` (không lưu base64 vào `localStorage`).

- **`F5` — Kiểm thử Toàn diện 3 Tầng (Unit + Integration + Build):**
  - Viết JUnit 5 test mới cho `GET /api/projects/{id}/fulfillment/summary`, `targetDurationDays` Bước 3 Đấu thầu, ràng buộc `UNIQUE` trên DB, và `BootstrapAdminInitializer`.
  - Cập nhật & chạy toàn bộ Vitest Frontend (dùng mock `backendAdapter` trong test UI thay vì giữ mock-up trong code production) + Vite production build.

---

## 4. Hợp đồng Input / Output & Ràng buộc (Edge Cases)
- Mọi endpoint mới đều tuân thủ vỏ bọc chuẩn `ApiResponse<T>`: `{ success, status, code, message, data, timestamp }` và bắt buộc `Authorization: Bearer <jwt>`.
- **Edge cases bắt buộc xử lý:**
  - Dự án mới chưa có BOM / chưa có lô nhập mua → `GET /api/projects/{id}/fulfillment/summary` trả mảng rỗng `[]`, không lỗi 500.
  - `targetDurationDays <= 0` hoặc `>= biddingDurationDays` → trả `400 INVALID_DOC_DEADLINE`.
  - Trùng `username` hoặc `email` khi tạo nhân sự → trả `409 DUPLICATE_CODE`.
  - Backend bị tắt giữa chừng khi người dùng đang thao tác → Frontend hiển thị thông báo lỗi rõ ràng, không làm hỏng state và cho phép bấm thử lại.
  - Token JWT hết hạn (`401`) → tự động xóa JWT và đưa về `LoginPage`.

---

## 5. Tiêu chí hoàn thành (DoD)
- [ ] File DDL chuẩn `backend/src/main/resources/db/schema-postgresql.sql` khớp 100% với 12 Entity JPA và có đủ `PK`, `FK`, `UNIQUE`, `INDEX`.
- [ ] Backend cung cấp đủ 100% nghiệp vụ (bao gồm `/fulfillment/summary`, `targetDurationDays`, `/overview-report`, `/reports/portfolio`, `BootstrapAdminInitializer`) và `backend\mvnw.cmd -f backend\pom.xml -o test` PASS 100%.
- [ ] Frontend runtime **không còn sử dụng `seedData.json` hay `Chế độ Offline mẫu`**; toàn bộ dữ liệu + báo cáo + file đều lấy 100% từ Backend Java 21.
- [ ] `npm test`, `npm --prefix frontend test`, `npm --prefix frontend run build` và đóng gói Fat JAR Backend đều PASS 100%.
- [ ] Cập nhật trạng thái `done` vào `PLAN-011`, `SPEC-011` và `docs/INDEX.md`.
