---
id: PLAN-011
spec: "docs/specs/SPEC-011-backend-100-phan-tram-bo-mockup-va-chuan-hoa-sql.md"
status: done
updated_at: 2026-12-17
---

# Kế Hoạch Triển Khai: PLAN-011 — 100% Backend Java 21, Bỏ Mock-up Frontend & Chuẩn hóa SQL PostgreSQL

## 1. Tóm tắt phạm vi
- Chuẩn hóa toàn bộ 12 bảng SQL PostgreSQL (`UNIQUE`, `INDEX`, `FK`, `JSONB`) kèm file DDL chuẩn `schema-postgresql.sql`.
- Chuyển nốt toàn bộ nghiệp vụ còn chạy ở client sang Backend Java 21 (Hub-and-Spoke `fulfillment/summary`, Bước 3 Đấu thầu `targetDurationDays` + auto deadline, `BootstrapAdminInitializer` cho DB sạch không dữ liệu giả).
- Gỡ bỏ hoàn toàn chế độ Offline / `seedData.json` mock-up ở runtime Frontend; nối 100% dữ liệu, báo cáo (`DashboardPage`, `PortfolioReportPage`) và file thật trực tiếp với Backend Java 21.

---

## 2. Phân rã chức năng & Checklist thực thi

- [x] **F1 — Chuẩn hóa JPA Entities (Unique/Index) & Tạo file DDL `schema-postgresql.sql`**
  - **Mô tả:** Bổ sung `@Table(uniqueConstraints = ..., indexes = ...)` vào các Entity (`UserEntity`, `ProjectEntity`, `LocationNodeEntity`, `ProjectAllocationEntity`, `BidPackageEntity`, `ProcurementBatchEntity`, `DeliveryBatchEntity`, `ConstructionTaskEntity`, `StoredFileEntity`), kiểm tra trùng `email`/`username` trong `UsersService`, và tạo file DDL chuẩn `backend/src/main/resources/db/schema-postgresql.sql`.
  - **File test:** `backend/src/test/java/com/yb04/backend/SchemaAndBusinessParityTest.java`
  - **File code:** `backend/src/main/java/com/yb04/backend/entity/*.java`, `backend/src/main/java/com/yb04/backend/module/users/UsersService.java`, `backend/src/main/resources/db/schema-postgresql.sql`
  - **Lệnh kiểm chứng:** `backend\mvnw.cmd -f backend\pom.xml -o test -Dtest=SchemaAndBusinessParityTest`

- [x] **F2 — Hoàn thiện Nghiệp vụ Backend còn thiếu (Hub-and-Spoke Summary, Bước 3 `targetDurationDays`, Bootstrap Admin sạch)**
  - **Mô tả:**
    - Thêm `GET /api/projects/{id}/fulfillment/summary` (`FulfillmentService.getFulfillmentSummary`) tính `unprocuredAllocations` và `hubInventory` trực tiếp từ PostgreSQL; tự suy luận `requiresInstallation` khi tạo lô nhập mua từ BOM.
    - Cập nhật `BiddingService.updateStep3` & `updateStep3Document` hỗ trợ `targetDurationDays` (`1 <= targetDurationDays < biddingDurationDays`) và tự tính `submissionDeadline` (`17:00+07:00`) từ `biddingStartAt + biddingDurationDays`.
    - Tạo `BootstrapAdminInitializer` (tạo 1 tài khoản Leader gốc khi DB trống và `SEED_ENABLED=false`) + cập nhật `application.yml` để hỗ trợ chạy DB sạch không dữ liệu mẫu.
  - **File test:** `backend/src/test/java/com/yb04/backend/SchemaAndBusinessParityTest.java`, `backend/src/test/java/com/yb04/backend/BiddingIntegrationTest.java`, `backend/src/test/java/com/yb04/backend/FulfillmentIntegrationTest.java`
  - **File code:** `backend/src/main/java/com/yb04/backend/module/fulfillment/FulfillmentService.java`, `backend/src/main/java/com/yb04/backend/module/fulfillment/FulfillmentController.java`, `backend/src/main/java/com/yb04/backend/module/bidding/BiddingService.java`, `backend/src/main/java/com/yb04/backend/config/BootstrapAdminInitializer.java`, `backend/src/main/resources/application.yml`
  - **Lệnh kiểm chứng:** `backend\mvnw.cmd -f backend\pom.xml -o test`

- [x] **F3 — Chuyển 2 Màn hình Báo cáo (`DashboardPage` & `PortfolioReportPage`) sang 100% API Backend**
  - **Mô tả:** Bổ sung `fetchProjectOverviewReport(projectId)` và `fetchPortfolioReport(filters)` trong `backendAdapter.js`; cập nhật `App.jsx` và `PortfolioReportPage.jsx` gọi trực tiếp API `GET /api/projects/{id}/overview-report` và `GET /api/reports/portfolio` kèm trạng thái loading & tự đồng bộ khi có mutation.
  - **File test:** `frontend/src/pages/DashboardPage.test.jsx`, `frontend/src/pages/PortfolioReportPage.test.jsx`
  - **File code:** `frontend/src/services/backendAdapter.js`, `frontend/src/App.jsx`, `frontend/src/pages/PortfolioReportPage.jsx`
  - **Lệnh kiểm chứng:** `npm --prefix frontend test`

- [x] **F4 — Gỡ bỏ 100% Dữ liệu Mock-up & Chế độ Offline ở Frontend Runtime**
  - **Mô tả:**
    - Loại bỏ hoàn toàn fallback sang `seedData.json` và `Chế độ Offline mẫu` trong `App.jsx`, `Topbar.jsx`, `LoginPage.jsx` và `fileStorage.js`.
    - Thêm màn hình thông báo lỗi kết nối Backend (`BackendUnavailableView`) kèm nút **Thử kết nối lại** khi server chưa bật hoặc mất kết nối.
    - Chỉ dùng `localStorage` cho JWT token, `activeTab` và `activeProjectId`; 100% state nghiệp vụ đến từ `GET /api/workspace/bootstrap` và các API REST.
  - **File test:** `frontend/src/services/apiClient.test.js`, `frontend/src/pages/AuthRbac.test.jsx`, toàn bộ bộ test Frontend
  - **File code:** `frontend/src/App.jsx`, `frontend/src/components/Layout/Topbar.jsx`, `frontend/src/pages/LoginPage.jsx`, `frontend/src/utils/fileStorage.js`
  - **Lệnh kiểm chứng:** `npm --prefix frontend test; npm --prefix frontend run build`

- [x] **F5 — Kiểm thử End-to-End 3 Tầng, Đóng gói JAR & Cập nhật `PLAN-011`/`SPEC-011`/`INDEX.md`**
  - **Mô tả:** Chạy toàn bộ test Core Domain (`npm test`), Backend Java 21 (`mvnw.cmd -o test` & `package -DskipTests`), Frontend (`npm --prefix frontend test` & `build`); đánh dấu `[x]` và cập nhật `done` trong `PLAN-011`, `SPEC-011`, `docs/INDEX.md`.
  - **File test:** Toàn bộ test 3 tầng
  - **File code:** `docs/plans/PLAN-011-backend-100-phan-tram-bo-mockup-va-chuan-hoa-sql.md`, `docs/specs/SPEC-011-backend-100-phan-tram-bo-mockup-va-chuan-hoa-sql.md`, `docs/INDEX.md`
  - **Lệnh kiểm chứng:** `npm test; backend\mvnw.cmd -f backend\pom.xml -o test; backend\mvnw.cmd -f backend\pom.xml -o package -DskipTests; npm --prefix frontend test; npm --prefix frontend run build`

---

## 3. Nhật ký cập nhật

| Ngày | Nội dung cập nhật | Kết quả kiểm chứng |
| :--- | :--- | :--- |
| 2026-12-17 | Khởi tạo `PLAN-011` từ `SPEC-011` (`status: draft`) | Chưa chạy |
| 2026-12-17 | Hoàn thành F1–F5: Chuẩn hóa 12 bảng SQL & `schema-postgresql.sql`, API Hub-and-Spoke `/fulfillment/summary`, Bước 3 `targetDurationDays`, `BootstrapAdminInitializer` (DB sạch 1 Leader `admin@yb04.vn`), chuyển 100% Báo cáo + dữ liệu sang Backend và bỏ hoàn toàn mock-up/Offline ở Frontend | Core `69/69` PASS · Backend JUnit `12/12` PASS + Fat JAR OK · Frontend `12/12` files (`27/27` tests) PASS + Vite build OK |
