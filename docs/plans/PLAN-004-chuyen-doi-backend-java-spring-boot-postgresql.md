---
id: PLAN-004
spec: "docs/specs/SPEC-004-chuyen-doi-backend-java-spring-boot-postgresql.md"
status: done # draft | approved | in-progress | done
updated_at: 2026-12-16
---

# Kế Hoạch Triển Khai: PLAN-004 — Chuyển đổi Backend sang Java 21 (Spring Boot 3 + Spring Data JPA + PostgreSQL)

## 1. Tóm tắt phạm vi & Lộ trình thực thi
- Đối chiếu 1-1 với [SPEC-004](../specs/SPEC-004-chuyen-doi-backend-java-spring-boot-postgresql.md) (`status: approved`): thay thế hoàn toàn thư mục `backend/` NestJS cũ bằng **Java 21 + Spring Boot 3.4 + Maven Wrapper (`mvnw.cmd`) + Spring Data JPA + PostgreSQL**, giữ nguyên 100% hợp đồng REST API (`/api/...`, cổng `3001`) và toàn bộ quy tắc nghiệp vụ của `SPEC-001`, `SPEC-002`, `SPEC-003` qua 8 task nguyên tử (`T1`–`T8`).
- Thực hiện theo chuẩn TDD (`RED → GREEN → REFACTOR`) trên JUnit 5 + Spring Boot Test (`MockMvc` + H2 `MODE=PostgreSQL` trong `application-test.yml`), đồng thời cung cấp `docker-compose.yml` cho PostgreSQL 16 chạy thực tế.

---

## 2. Phân rã chức năng & Checklist thực thi

- [x] **T1 (`F1`) — Gỡ NestJS cũ, Khởi tạo khung Spring Boot 3 (Java 21) + Maven Wrapper + PostgreSQL Config & Exception Handling**
  - **Mô tả:** Xóa mã nguồn NestJS/TypeScript trong `backend/` (giữ nguyên `backend/data/seed.json`); khởi tạo `backend/pom.xml`, Maven Wrapper (`mvnw`, `mvnw.cmd`, `.mvn/wrapper/maven-wrapper.properties`), `Yb04BackendApplication.java`, `application.yml` (PostgreSQL port `3001`, `ddl-auto: update`), `application-test.yml` (H2 `MODE=PostgreSQL`), `backend/docker-compose.yml` (PostgreSQL 16), `CorsConfig.java`, `ErrorCode.java` (đủ toàn bộ mã lỗi `SPEC-001..003`), `DomainException.java`, `GlobalExceptionHandler.java` và `ValidationUtils.java`.
  - **File test:** `backend/src/test/java/com/yb04/backend/BackendContextAndExceptionTest.java`
  - **File code:** `backend/pom.xml`, `backend/mvnw`, `backend/mvnw.cmd`, `backend/docker-compose.yml`, `backend/src/main/resources/application.yml`, `backend/src/test/resources/application-test.yml`, `backend/src/main/java/com/yb04/backend/Yb04BackendApplication.java`, `backend/src/main/java/com/yb04/backend/common/*`
  - **Lệnh kiểm chứng:** `.\mvnw.cmd -f backend\pom.xml test -Dtest=BackendContextAndExceptionTest`

- [x] **T2 (`F2`) — Thiết kế 11 JPA Entities (PostgreSQL + JSONB), 11 Repositories & `SeedDataInitializer`**
  - **Mô tả:** Xây dựng đầy đủ 11 `@Entity` (`UserEntity`, `PartnerEntity`, `ProductEntity`, `ProjectEntity`, `LocationNodeEntity`, `ProjectAllocationEntity`, `BidPackageEntity`, `ProcurementBatchEntity`, `DeliveryBatchEntity`, `ConstructionTaskEntity`, `AcceptanceDossierEntity`) với `@JdbcTypeCode(SqlTypes.JSON)` cho các mảng/cấu trúc con, 11 `JpaRepository` và `SeedDataInitializer` tự động nạp 86 sản phẩm + 2 dự án + 4 gói thầu + dữ liệu mẫu 5 bước từ `backend/data/seed.json` khi bảng `users` rỗng.
  - **File test:** `backend/src/test/java/com/yb04/backend/SeedDataInitializerTest.java`
  - **File code:** `backend/src/main/java/com/yb04/backend/entity/*`, `backend/src/main/java/com/yb04/backend/repository/*`, `backend/src/main/java/com/yb04/backend/config/SeedDataInitializer.java`
  - **Lệnh kiểm chứng:** `.\mvnw.cmd -f backend\pom.xml test -Dtest=SeedDataInitializerTest`

- [x] **T3 (`F3`) — 6 Module Danh mục Nền & Dự án (`Users`, `Partners`, `Products`, `Locations`, `Projects`, `Allocations`)**
  - **Mô tả:** Triển khai Services + REST Controllers (`/api/users`, `/api/partners`, `/api/products`, `/api/locations`, `/api/projects`, `/api/projects/{projectId}/allocations`) giữ nguyên mọi ràng buộc: chống trùng code/SKU (`409 DUPLICATE_CODE`), kiểm tra loại đối tác (`409 PARTNER_TYPE_MISMATCH`), chống vòng lặp cây địa điểm (`409 LOCATION_CYCLE_DETECTED`), phân bổ chỉ tại nút lá (`400 ALLOCATION_NON_LEAF_NODE`), chống vượt khối lượng (`400 ALLOCATION_EXCEEDED`), kế thừa `originType` & `requiresInstallation`.
  - **File test:** `backend/src/test/java/com/yb04/backend/MasterDataAndProjectsIntegrationTest.java`
  - **File code:** `backend/src/main/java/com/yb04/backend/module/users/*`, `partners/*`, `products/*`, `locations/*`, `projects/*`, `allocations/*`
  - **Lệnh kiểm chứng:** `.\mvnw.cmd -f backend\pom.xml test -Dtest=MasterDataAndProjectsIntegrationTest`

- [x] **T4 (`F4`) — Module Đấu thầu & Nhận Dự án 4 Bước (`SPEC-002`)**
  - **Mô tả:** Triển khai `BiddingSlaEvaluator`, `BiddingService`, `BiddingController` (`/api/bid-packages/**`): tự sinh `folderPeriod` (`MM/YYYY` UTC+7) & `displayName`, validate file đính kèm (cấm `.exe/.bat/.sh/.js`, `<= 25MB`), cổng B1 → B2 → B3 (6 hồ sơ bắt buộc có `PHAN_BO_CHI_PHI`, hạn nội bộ `< submissionDeadline`, khóa sau duyệt `409 DOCUMENT_LOCKED_APPROVED`, Leader mở khóa, đánh giá SLA 48h/24h/5h quy đổi ngày/giờ) → B4 ký hợp đồng → `POST /{id}/convert-to-project` (`@Transactional`, chặn chuyển giao 2 lần `409 ALREADY_CONVERTED_TO_PROJECT`).
  - **File test:** `backend/src/test/java/com/yb04/backend/BiddingIntegrationTest.java`
  - **File code:** `backend/src/main/java/com/yb04/backend/module/bidding/*`
  - **Lệnh kiểm chứng:** `.\mvnw.cmd -f backend\pom.xml test -Dtest=BiddingIntegrationTest`

- [x] **T5 (`F5`) — Module Quy trình 5 Bước Cấp hàng–Thi công–Nghiệm thu (`SPEC-003`)**
  - **Mô tả:** Triển khai `FulfillmentService` & `FulfillmentController` (`/api/projects/{id}/procurements`, `deliveries`, `allocations/{allocId}/classification`, `constructions`, `acceptance`): B1 Nhập mua (1 `assigneeId`, `SUPPLIER`, tự yêu cầu `HD_VAO` + `CO_CQ`/`GTCNXX` → `400 MISSING_ORIGIN_CERTIFICATE`), B2 Giao nhận (chia kho tạm `400 INVALID_SPLIT_QTY`, bắt ghi chú kho tạm, tự cộng `totalDeliveryCost`, bắt Biên bản giao nhận `400 MISSING_REQUIRED_FILE`), B3 rẽ nhánh tự động `Không LĐ` → `completed` vs `Có LĐ` → `waiting_installation`, B4 Thi công (chặn `Không LĐ` `409 INSTALLATION_NOT_REQUIRED`, NCTM Họ tên + SĐT + Cam kết thanh toán `400 MISSING_NCTM_COMMITMENT`, đúng 3 trạng thái `400 INVALID_CONSTRUCTION_STATUS`), B5 BGNThu (kế thừa Hợp đồng từ `SPEC-002`, 3 trạng thái duyệt, chặn chốt khi B4 chưa xong `409 CONSTRUCTION_NOT_COMPLETED` hoặc HS chưa duyệt `409 ACCEPTANCE_DOCS_NOT_APPROVED`).
  - **File test:** `backend/src/test/java/com/yb04/backend/FulfillmentIntegrationTest.java`
  - **File code:** `backend/src/main/java/com/yb04/backend/module/fulfillment/*`
  - **Lệnh kiểm chứng:** `.\mvnw.cmd -f backend\pom.xml test -Dtest=FulfillmentIntegrationTest`

- [x] **T6 (`F6`) — Module Báo cáo Tổng quan 1 Dự án & Báo cáo Toàn Công ty (`SPEC-003`)**
  - **Mô tả:** Triển khai `ReportsService` & `ReportsController` (`GET /api/projects/{id}/overview-report`, `GET /api/reports/portfolio?period=&status=`): tính chính xác `workloadPie` (`> 40%` quá tải, loại 0%), `personnelProgress` kèm `tasks[]` drill-down, `twoPhaseProgress` tách biệt GĐ1 Tiền dự án vs GĐ2 Triển khai (không trộn khi không gắn thầu), `externalCosts` 4 nhóm + `costRatioPercent` + `isOverBudget` + `topExtraItems` + `byProject`, `goodsFunnel`, `riskAlerts`, `projectHealthMatrix` và `businessFunnel` (`Win Rate %`). Kiểm chứng chặt chia cho 0 / dự án rỗng.
  - **File test:** `backend/src/test/java/com/yb04/backend/ReportsIntegrationTest.java`
  - **File code:** `backend/src/main/java/com/yb04/backend/module/reports/*`
  - **Lệnh kiểm chứng:** `.\mvnw.cmd -f backend\pom.xml test -Dtest=ReportsIntegrationTest`

- [x] **T7 (Full Verification & Build)** — Kiểm chứng Toàn bộ Test & Đóng gói Backend Java + Root + Frontend
  - **Mô tả:** Chạy đầy đủ test & build trên cả 3 khối: Backend Java (`mvnw test` & `mvnw package -DskipTests`), Root Core Domain (`npm test`), và Frontend ReactJS (`npm --prefix frontend test` & `build`), xác nhận 100% PASS và không còn bất kỳ file NestJS thừa hay placeholder nào.
  - **File test:** Toàn bộ test suites (`backend/src/test/**`, `tests/*.test.js`, `frontend/src/**/*.test.*`)
  - **File code:** Toàn bộ dự án
  - **Lệnh kiểm chứng:** `backend\mvnw.cmd -f backend\pom.xml test` và `backend\mvnw.cmd -f backend\pom.xml package -DskipTests` và `npm test` và `npm --prefix frontend test`

- [x] **T8 (Cập nhật Tài liệu & `AGENTS.md`)** — Cập nhật Tech Stack Backend mới & Hoàn tất Hồ sơ
  - **Mô tả:** Cập nhật `AGENTS.md` (Tech Stack Backend sang Java 21 + Spring Boot 3 + Spring Data JPA + PostgreSQL), đánh dấu `[x]` toàn bộ trong `PLAN-004` (`status: done`), cập nhật DoD & `status: done` trong `SPEC-004` và `docs/INDEX.md`.
  - **File test:** Không áp dụng (tài liệu)
  - **File code:** `AGENTS.md`, `docs/plans/PLAN-004-chuyen-doi-backend-java-spring-boot-postgresql.md`, `docs/specs/SPEC-004-chuyen-doi-backend-java-spring-boot-postgresql.md`, `docs/INDEX.md`
  - **Lệnh kiểm chứng:** Rà soát chéo `docs/INDEX.md`, `SPEC-004`, `PLAN-004`

---

## 3. Nhật ký cập nhật

| Ngày | Nội dung cập nhật | Kết quả kiểm chứng |
| :--- | :--- | :--- |
| 2026-12-16 | Khởi tạo `PLAN-004` từ `SPEC-004` (`status: approved`), phân rã 8 task nguyên tử (`T1`–`T8`) | Đã duyệt Plan |
| 2026-12-16 | Hoàn thành chuyển đổi toàn bộ `backend/` sang **Java 21 + Spring Boot 3.5.5 + Maven Wrapper + Spring Data JPA + PostgreSQL** (`T1`–`T8`): 11 JPA Entities, 11 Repositories, `SeedDataInitializer`, 9 feature modules, `docker-compose.yml` PostgreSQL 16 & cập nhật `AGENTS.md` | Backend Java: 6 suites / 7/7 PASS & `yb04-project-backend-1.0.0.jar` OK · Root: 44/44 PASS · Frontend: 9 files / 19/19 PASS & Vite build OK |
