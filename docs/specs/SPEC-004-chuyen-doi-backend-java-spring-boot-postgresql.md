---
id: SPEC-004
title: "Chuyển đổi Backend sang Java 21 (Spring Boot 3 + Maven Wrapper + Spring Data JPA + PostgreSQL)"
status: done # draft | approved | done
updated_at: 2026-12-16
---

# Đặc Tả Kỹ Thuật: SPEC-004 — Chuyển đổi Backend sang Java 21 (Spring Boot 3 + Spring Data JPA + PostgreSQL)

## 1. Mục tiêu
- Thay thế trực tiếp toàn bộ thư mục `backend/` (NestJS + TypeScript + JSON Local) bằng **Java 21 LTS + Spring Boot 3.4 + Maven Wrapper (`mvnw.cmd` / `mvnw`) + Spring Data JPA + PostgreSQL**.
- Bảo toàn **100% hợp đồng REST API** (`/api/...`, cổng `3001`, CORS mở cho Frontend ReactJS) và toàn bộ nghiệp vụ, quy tắc kiểm soát, mã lỗi HTTP (`400`, `404`, `409`) của:
  - `SPEC-001`: Danh mục nền (`Users`, `Partners`, `Products`, `Locations`, `Projects`, `Allocations`).
  - `SPEC-002`: Quy trình Đấu thầu & Nhận dự án 4 bước (`BidPackages`, 6 bộ hồ sơ bắt buộc, hạn nội bộ `< submissionDeadline`, khóa sau duyệt + Leader mở khóa, SLA ngày/giờ, chuyển giao thành Dự án).
  - `SPEC-003`: Quy trình 5 Bước Cấp hàng–Thi công–Nghiệm thu (`Procurements`, `Deliveries`, `Classification`, `Constructions`, `Acceptances`) và Báo cáo Tổng quan 1 Dự án / Báo cáo Tổng quan Tất cả Dự án (`Reports`).
- Gỡ bỏ hoàn toàn module `Workflows` (10 bước DAG cũ đã loại bỏ ở `SPEC-003`) và cập nhật Tech Stack trong `AGENTS.md`.
- Cung cấp sẵn `backend/docker-compose.yml` (PostgreSQL 16) để chạy local nhanh, cơ chế tự nạp dữ liệu mẫu Yên Bài 04 (`backend/data/seed.json`) khi bảng rỗng, và profile test (`application-test.yml` với H2 chế độ `MODE=PostgreSQL`) để `.\mvnw.cmd test` chạy độc lập PASS 100% mà không cần bật sẵn PostgreSQL.

---

## 2. Phạm vi & Danh sách chức năng chính

### `F1` — Khởi tạo dự án Java 21 Spring Boot 3, Maven Wrapper & Kết nối PostgreSQL
- Cấu trúc chuẩn Maven (`backend/pom.xml`, `backend/mvnw`, `backend/mvnw.cmd`, `backend/.mvn/wrapper/`), Java 21, Spring Boot 3.4 (`spring-boot-starter-web`, `spring-boot-starter-data-jpa`, `spring-boot-starter-validation`, `postgresql`, `h2` scope `test`, `spring-boot-starter-test`).
- Cấu hình `application.yml`:
  - `server.port: ${PORT:3001}`
  - PostgreSQL datasource qua biến môi trường (`DB_URL`, `DB_USERNAME`, `DB_PASSWORD`) với giá trị mặc định local `jdbc:postgresql://localhost:5432/yb04_project_db`.
  - `spring.jpa.hibernate.ddl-auto: update`, CORS cho phép Frontend gọi `/api/**`.
- Cung cấp `backend/docker-compose.yml` chạy PostgreSQL 16 (port `5432`, database `yb04_project_db`).
- `GlobalExceptionHandler` (`@RestControllerAdvice`) + `DomainException` + enum `ErrorCode` chuẩn hóa toàn bộ lỗi nghiệp vụ trả về `{ "code": "...", "message": "..." }` đúng HTTP Status (`400`, `404`, `409`).

### `F2` — Thiết kế Lược đồ Cơ sở dữ liệu PostgreSQL (JPA Entities & Repositories) & Seed Initializer
- 11 bảng quan hệ chính trên PostgreSQL (khóa chính `VARCHAR(64)` tương thích 100% ID hiện tại như `proj-yb04`, `prd-yb-01`, `user-1`):
  1. `users` (`id`, `full_name`, `phone`, `email`, `department`, `active`)
  2. `partners` (`id`, `code`, `name`, `type`, `tax_code`, `address`, `contacts_json`, `active`) — unique `(type, code)`
  3. `products` (`id`, `sku`, `name`, `category`, `brand`, `manufacturer_id`, `origin`, `origin_type`, `default_requires_installation`, `unit`, `unit_price_vat`, `note`, `active`) — unique `sku`
  4. `projects` (`id`, `code`, `name`, `leader_id`, `contractor_ids_json`, `start_date`, `due_date`, `total_budget`, `external_cost_budget`, `source_bid_package_id`, `status`, `description`) — unique `code`
  5. `location_nodes` (`id`, `project_id`, `parent_id`, `code`, `name`, `level_type`, `address`, `contacts_json`, `active`)
  6. `project_allocations` (`id`, `project_id`, `product_id`, `total_qty`, `unit_price_vat`, `origin_type`, `requires_installation`, `fulfillment_status`, `contractor_splits_json`, `site_allocations_json`, `received_qty`, `inspected`, `installed_qty`, `note`)
  7. `bid_packages` (`id`, `code`, `base_name`, `folder_period`, `display_name`, `created_at`, `created_by`, `overall_status`, `linked_project_id`, `step1_json`, `step2_json`, `step3_json`, `step4_json`) — unique `code`
  8. `procurement_batches` (`id`, `project_id`, `code`, `assignee_id`, `assignee_role`, `supplier_id`, `supplier_contact_name`, `supplier_contact_phone`, `route_note`, `ordered_at`, `supplier_promised_at`, `received_at`, `items_json`, `documents_json`, `status`, `note`)
  9. `delivery_batches` (`id`, `project_id`, `code`, `procurement_batch_id`, `assignee_id`, `location_node_id`, `receiver_contact_name`, `receiver_contact_phone`, `planned_delivery_at`, `delivered_at`, `delivery_terms_note`, `incident_note`, `items_json`, `shipping_cost`, `extra_costs_json`, `total_delivery_cost`, `handover_receipt_files_json`, `status`)
  10. `construction_tasks` (`id`, `project_id`, `code`, `assignee_id`, `location_node_id`, `installer_id`, `uses_external_workers`, `external_workers_json`, `payment_commitment_files_json`, `promised_handover_at`, `completed_at`, `handover_confirmed`, `items_json`, `construction_status`, `issue_reason`, `labor_cost`, `allowance_extra_costs_json`, `total_construction_cost`, `note`)
  11. `acceptance_dossiers` (`id`, `project_id`, `assignee_id`, `assignee_role`, `stakeholder_notes`, `documents_json`, `acceptance_status`, `completed_at`) — unique `project_id`
- `SeedDataInitializer`: khi `app.seed.enabled=true` và bảng `users` đang trống, tự động đọc `backend/data/seed.json` (86 sản phẩm Yên Bài 04 + 2 dự án + 4 gói thầu + dữ liệu mẫu 5 bước) nạp vào PostgreSQL trong 1 transaction.

### `F3` — 6 Module Danh mục Nền & Dự án (`SPEC-001`)
- `UsersController` & `UsersService`: `GET / POST /api/users`, `PATCH /api/users/{id}`.
- `PartnersController` & `PartnersService`: `GET /api/partners?type=`, `POST /api/partners`, `PATCH /api/partners/{id}` (chống trùng code trong cùng `type`).
- `ProductsController` & `ProductsService`: `GET /api/products?category=`, `POST /api/products`, `PATCH /api/products/{id}` (chống trùng `sku`, kiểm tra `originType`, `defaultRequiresInstallation`, `manufacturerId` phải là `SUPPLIER`).
- `LocationsController` & `LocationsService`: `GET /api/locations?projectId=`, `POST /api/locations`, `PATCH /api/locations/{id}` (4 cấp `AREA -> SCHOOL -> BRANCH -> FACILITY`, chống vòng lặp `409 LOCATION_CYCLE_DETECTED`).
- `ProjectsController` & `ProjectsService`: `GET / POST /api/projects`, `PATCH /api/projects/{id}` (kiểm tra `leaderId`, `contractorIds` loại `CONTRACTOR`, `totalBudget >= 0`, `externalCostBudget >= 0`).
- `AllocationsController` & `AllocationsService`: `GET / POST /api/projects/{projectId}/allocations`, `PATCH /api/projects/{projectId}/allocations/{allocationId}` (chỉ cho phân bổ xuống nút lá `400 ALLOCATION_NON_LEAF_NODE`, chống vượt tổng khối lượng `400 ALLOCATION_EXCEEDED`, kế thừa `originType` & `requiresInstallation`).

### `F4` — Module Đấu thầu & Nhận Dự án 4 Bước (`SPEC-002`)
- `BiddingController` & `BiddingService` tại `/api/bid-packages`:
  - `GET / POST /api/bid-packages`, `PATCH /api/bid-packages/{id}` (tự sinh `folderPeriod` `MM/YYYY` theo `Asia/Ho_Chi_Minh`, tự ghép `displayName`).
  - Bước 1–2: `PATCH /{id}/step1`, `POST /{id}/step1/files`, `PATCH /{id}/step2`, `POST /{id}/step2/files`.
  - Bước 3: `PATCH /{id}/step3`, `POST /{id}/step3/documents`, `PATCH /{id}/step3/documents/{docId}`, `POST /{id}/step3/documents/{docId}/files`, `PATCH /{id}/step3/documents/{docId}/review`, `POST /{id}/step3/documents/{docId}/request-unlock`, `POST /{id}/step3/documents/{docId}/unlock`, `GET /{id}/step3/evaluation` (6 hồ sơ bắt buộc có `PHAN_BO_CHI_PHI`, hạn nội bộ `< submissionDeadline`, khóa sau duyệt `409 DOCUMENT_LOCKED_APPROVED`, Leader mở khóa, đánh giá SLA 48h/24h/5h quy đổi ngày/giờ).
  - Bước 4 & Chuyển giao: `PATCH /{id}/step4`, `POST /{id}/step4/files`, `POST /{id}/convert-to-project` (tạo bản ghi `ProjectEntity` mới có `sourceBidPackageId` và chặn chuyển giao 2 lần `409 ALREADY_CONVERTED_TO_PROJECT`).

### `F5` — Module Quy trình 5 Bước Cấp hàng–Thi công–Nghiệm thu (`SPEC-003`)
- `FulfillmentController` & `FulfillmentService` tại `/api/projects/{id}/...`:
  - **Bước 1:** `GET / POST /api/projects/{id}/procurements`, `PATCH .../procurements/{batchId}`, `POST .../procurements/{batchId}/files` (1 `assigneeId`, kiểm tra `SUPPLIER`, tự yêu cầu `HD_VAO` + `CO_CQ`/`GTCNXX` theo `originType`, thiếu trả `400 MISSING_ORIGIN_CERTIFICATE`).
  - **Bước 2 & 3:** `GET / POST /api/projects/{id}/deliveries`, `PATCH .../deliveries/{batchId}`, `POST .../deliveries/{batchId}/files`, `PATCH /api/projects/{id}/allocations/{allocId}/classification` (chia kho tạm `400 INVALID_SPLIT_QTY`, bắt ghi chú kho tạm, tự cộng `totalDeliveryCost`, bắt Biên bản giao nhận `400 MISSING_REQUIRED_FILE`, tự đồng bộ `Không LĐ` → `completed` vs `Có LĐ` → `waiting_installation`).
  - **Bước 4:** `GET / POST /api/projects/{id}/constructions`, `PATCH .../constructions/{taskId}`, `POST .../constructions/{taskId}/commitment-files` (chặn hàng `Không LĐ` với `409 INSTALLATION_NOT_REQUIRED`, bắt Họ tên + SĐT + Cam kết thanh toán cho NCTM `400 MISSING_NCTM_COMMITMENT`, đúng 3 trạng thái `400 INVALID_CONSTRUCTION_STATUS`, tự cộng `totalConstructionCost`).
  - **Bước 5:** `GET / PATCH /api/projects/{id}/acceptance`, `POST .../acceptance/documents`, `POST .../acceptance/documents/{docId}/files`, `PATCH .../acceptance/documents/{docId}` (kế thừa file Hợp đồng từ `SPEC-002`, kiểm soát 3 trạng thái duyệt, chặn đóng nếu Bước 4 chưa xong `409 CONSTRUCTION_NOT_COMPLETED` hoặc hồ sơ chưa duyệt `409 ACCEPTANCE_DOCS_NOT_APPROVED`).

### `F6` — Module Báo cáo Tổng quan & Báo cáo Toàn Công ty (`SPEC-003`)
- `ReportsController` & `ReportsService`:
  - `GET /api/projects/{id}/overview-report?now=&activeOnly=` — trả về `ProjectOverviewReport` (`workloadPie`, `workloadPieActive`, `personnelProgress` kèm `tasks[]` drill-down, `twoPhaseProgress` tách biệt GĐ1 & GĐ2, `externalCosts` 4 nhóm + `topExtraItems`, `goodsFunnel`, `riskAlerts`).
  - `GET /api/reports/portfolio?period=&status=&now=&activeOnly=` — trả về `PortfolioReport` (4 biểu đồ toàn công ty + `externalCosts.byProject` + `projectHealthMatrix` + `businessFunnel` gồm `Win Rate %`).

---

## 3. Hợp đồng Input / Output & Mã lỗi chuẩn
- **Base URL:** `http://localhost:3001/api` (Content-Type: `application/json`).
- **Response lỗi chuẩn:** `{ "code": "<ERROR_CODE>", "message": "<Thông báo tiếng Việt rõ nghĩa>" }`.
- **HTTP Status & Mã lỗi giữ nguyên 100%:**
  - `400 Bad Request`: `INVALID_INPUT`, `INVALID_DATE_RANGE`, `ALLOCATION_EXCEEDED`, `ALLOCATION_NON_LEAF_NODE`, `INVALID_DOC_DEADLINE`, `INVALID_FILE_TYPE`, `FILE_TOO_LARGE`, `MISSING_REQUIRED_FILE`, `INVALID_BIDDING_DURATION`, `INVALID_ENUM_VALUE`, `MISSING_ORIGIN_CERTIFICATE`, `MISSING_NCTM_COMMITMENT`, `INVALID_SPLIT_QTY`, `INVALID_CONSTRUCTION_STATUS`
  - `404 Not Found`: `ENTITY_NOT_FOUND`, `DOCUMENT_ITEM_NOT_FOUND`
  - `409 Conflict`: `DUPLICATE_CODE`, `LOCATION_CYCLE_DETECTED`, `PARTNER_TYPE_MISMATCH`, `STEP_PREREQUISITE_NOT_MET`, `INVALID_STATE_TRANSITION`, `INCOMPLETE_REQUIRED_DOCUMENTS`, `DOCUMENT_LOCKED_APPROVED`, `ALREADY_CONVERTED_TO_PROJECT`, `USER_INACTIVE`, `INSTALLATION_NOT_REQUIRED`, `CONSTRUCTION_NOT_COMPLETED`, `ACCEPTANCE_DOCS_NOT_APPROVED`

---

## 4. Ràng buộc & Edge Cases
1. **Input Validation chặt chẽ (Guard Clauses):** Từ chối `null`, chuỗi rỗng / toàn khoảng trắng, số âm (`< 0`), số lượng `<= 0`, định dạng ngày sai, file cấm (`.exe`, `.bat`, `.sh`, `.js`), file `> 25MB`.
2. **Toàn vẹn quan hệ & giao dịch (`@Transactional`):** Mọi thao tác cập nhật liên bảng (VD: chuyển gói thầu thành dự án, chốt Bước 2 đồng bộ trạng thái `ProjectAllocation`, nạp seed) chạy trong transaction đảm bảo không lệch dữ liệu.
3. **Giá trị biên Báo cáo:** Dự án rỗng / chưa có đầu việc / `totalBudget == 0` luôn trả về `0` (tuyệt đối không trả `NaN`/`Infinity`); dự án không có `sourceBidPackageId` hiển thị Giai đoạn 1 riêng (`hasLinkedBid: false`, `0/0`), không trộn sang Giai đoạn 2.
4. **Không phụ thuộc NestJS/Node trong `backend/`:** Xóa sạch mã nguồn NestJS (`package.json`, `tsconfig.json`, `src/*.ts`, `node_modules/` trong `backend/`), giữ lại `backend/data/seed.json` làm nguồn seed cho Java. Core Domain JS (`src/`, `tests/`) và Frontend (`frontend/`) ở root vẫn giữ nguyên và chạy test PASS 100%.

---

## 5. Tiêu chí hoàn thành (DoD)
- [x] Thư mục `backend/` được chuyển đổi hoàn toàn sang dự án **Java 21 + Spring Boot 3 + Maven Wrapper (`mvnw.cmd`) + Spring Data JPA + PostgreSQL** (không còn file NestJS/TypeScript cũ).
- [x] Đủ 11 JPA Entities, Repositories, Services, Controllers, `GlobalExceptionHandler`, `SeedDataInitializer` và `docker-compose.yml` cho PostgreSQL.
- [x] Bộ kiểm thử JUnit 5 + Spring Boot Test (`MockMvc` / Integration tests) bao phủ toàn bộ 9 module (`Master Data`, `Bidding 4 bước`, `Fulfillment 5 bước`, `Reports`) chạy `.\mvnw.cmd test` PASS 100% và đóng gói `.\mvnw.cmd package -DskipTests` thành công.
- [x] Không có placeholder (`// TODO`, `// TBD`, hàm rỗng), tuân thủ Input Validation & Clean Code.
- [x] Đã cập nhật `AGENTS.md` (Tech Stack Backend → Java 21 Spring Boot + PostgreSQL), đánh dấu `[x]` toàn bộ trong `PLAN-004` và cập nhật trạng thái `done` trong `docs/INDEX.md`.
