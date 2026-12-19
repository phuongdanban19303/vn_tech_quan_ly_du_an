---
id: PLAN-005
spec_id: SPEC-005
title: "Kế hoạch Tinh gọn Quy trình 5 Bước theo Lô hàng (Bỏ chọn sản phẩm lẻ)"
status: done # draft | approved | in-progress | done
updated_at: 2026-12-16
---

# Kế Hoạch Thực Thi: PLAN-005 — Tinh gọn Quy trình 5 Bước theo Lô hàng (Batch-First)

## 1. Chiến lược & Nguyên tắc Triển khai
- Triển khai tuần tự theo mô hình **TDD (`RED → GREEN → REFACTOR`)** xuyên suốt 3 lớp:
  1. **Core Domain (`src/domain/` + `tests/`):** Chuyển Bước 1–5 & Phân tích Tổng quan/Báo cáo tổng sang Batch-First (`batchName`, `originScope`, `requiresInstallation`, `siteReceivedPercent`/`offsiteStoredPercent`, `workTitle`, `deliveryBatchId`/`procurementBatchId`, `goodsFunnel` theo Lô hàng), vẫn tương thích ngược khi payload cũ truyền `items[]`.
  2. **Backend Java 21 + Spring Boot 3 + PostgreSQL (`backend/`):** Đồng bộ JPA Entities, `FulfillmentService`, `ReportsService`, `backend/data/seed.json` và JUnit 5 Integration Tests (`mvnw.cmd -o test` + `package -DskipTests`).
  3. **Frontend ReactJS (`frontend/`):** Đồng bộ `frontend/src/domain/`, cập nhật `seedData.json` (tăng `STORAGE_KEY` lên `v3`), tinh gọn 5 Panel Bước 1–5 + `FulfillmentPage` + `GoodsFunnelAndRisks` + `LocationsPage`, gỡ bỏ 2 mục `Hàng hóa & Phân bổ Dự án` và `Sản phẩm / Thiết bị` khỏi `Sidebar.jsx` (giữ nguyên nhãn người dùng đã đổi: `Triển khai Dự án` và `Tổng quan Tiến độ`).

---

## 2. Phân rã Chức năng & Checklist Tiến độ

### Nhóm A — Core Domain & Unit Tests (`src/domain/`, `tests/`)
- [x] **T1 — Bước 1 Nhập mua theo Lô (`F1`)**
  - *Test:* `tests/fulfillment-procurement.test.js`
  - *Code:* `src/domain/fulfillment-procurement.js`
  - *Chi tiết:* Thêm `ORIGIN_SCOPES` (`IMPORTED`, `DOMESTIC_VN`, `MIXED`), hỗ trợ `batchName`, `originScope`, `requiresInstallation`, `quantitySummary`, `itemListFile`; chứng từ bắt buộc (`HD_VAO` + `CO_CQ` / `GTCNXX`) xác định theo `originScope` (hoặc suy diễn từ `items` nếu dữ liệu cũ); cho phép cập nhật `originScope` & `requiresInstallation`.
  - *Lệnh kiểm chứng:* `node --test tests/fulfillment-procurement.test.js`

- [x] **T2 — Bước 2 Giao nhận theo Lô, Chia kho tạm `%` & Bước 3 Cổng LĐ theo Lô (`F2`, `F3`)**
  - *Test:* `tests/fulfillment-delivery.test.js`
  - *Code:* `src/domain/fulfillment-delivery.js`
  - *Chi tiết:* Hỗ trợ `batchName`, `requiresInstallation`, kế thừa từ `procurementBatchId` nếu truyền `procurements`, chia kho tạm theo `%` (`siteReceivedPercent + offsiteStoredPercent === 100`, bắt ghi chú kho tạm khi `> 0`), thêm hàm `evaluateBatchClassificationGate(procurements, deliveries, constructions)` trả về 2 nhánh `Không LĐ` (xong ngay sau B2 → B5) và `Có LĐ` (chờ B4 / đang thi công / xong / không làm được).
  - *Lệnh kiểm chứng:* `node --test tests/fulfillment-delivery.test.js`

- [x] **T3 — Bước 4 Thi công theo Lô `Có LĐ` & Bước 5 Đóng nghiệm thu theo Lô (`F4`, `F5`)**
  - *Test:* `tests/fulfillment-construction.test.js`, `tests/fulfillment-acceptance.test.js`
  - *Code:* `src/domain/fulfillment-construction.js`, `src/domain/fulfillment-acceptance.js`
  - *Chi tiết:* Bỏ bắt buộc `items[]` ở Bước 4, thay bằng `workTitle` + `deliveryBatchId`/`procurementBatchId` (chặn `409 INSTALLATION_NOT_REQUIRED` nếu lô gắn `requiresInstallation === false`); Bước 5 kiểm tra điều kiện đóng theo danh sách Lô (`procurements`, `deliveries`, `constructions`) song song tương thích `allocations`.
  - *Lệnh kiểm chứng:* `node --test tests/fulfillment-construction.test.js tests/fulfillment-acceptance.test.js`

- [x] **T4 — Phễu Lô hàng & Phân tích Tổng quan / Báo cáo tổng (`F5`)**
  - *Test:* `tests/project-analytics.test.js`
  - *Code:* `src/domain/project-analytics.js`
  - *Chi tiết:* Cập nhật `buildTwoPhaseProgress`, `buildGoodsFunnel` (`unitMode: 'BATCH'`, đầy đủ bộ đếm lô hàng + giữ tương thích), `buildRiskAlerts` (cảnh báo gửi kho tạm theo `%` của lô), `extractExecutionTasks` (hiển thị tên lô / hạng mục rõ nghĩa).
  - *Lệnh kiểm chứng:* `npm test`

### Nhóm B — Backend Java 21 + Spring Boot 3 + PostgreSQL (`backend/`)
- [x] **T5 — Cập nhật JPA Entities, Services, Seed & Integration Tests**
  - *Test:* `backend/src/test/java/com/yb04/project/FulfillmentIntegrationTest.java`, `ReportsIntegrationTest.java`
  - *Code:* `ProcurementBatchEntity.java`, `DeliveryBatchEntity.java`, `ConstructionTaskEntity.java`, `FulfillmentService.java`, `ReportsService.java`, `SeedDataInitializer.java`, `backend/data/seed.json`
  - *Chi tiết:* Thêm các trường batch-first trên Entity + API `PATCH /api/projects/{id}/procurements/{batchId}` & `/deliveries/{batchId}` đổi nhanh `requiresInstallation` / `originScope`, chặn `409 INSTALLATION_NOT_REQUIRED` khi tạo B4 cho lô `Không LĐ`, cập nhật `goodsFunnel` theo Lô trên `ReportsService`.
  - *Lệnh kiểm chứng:* `backend\mvnw.cmd -f backend\pom.xml -o test` và `backend\mvnw.cmd -f backend\pom.xml -o package -DskipTests`

### Nhóm C — Frontend ReactJS & Tinh gọn Sidebar (`frontend/`)
- [x] **T6 — Đồng bộ Domain, `seedData.json`, `dataStore.js` (v3) và Tinh gọn Sidebar / Routes**
  - *Code:* `frontend/src/domain/*.js`, `frontend/src/data/seedData.json`, `frontend/src/store/dataStore.js`, `frontend/src/components/Layout/Sidebar.jsx`, `frontend/src/App.jsx`, `frontend/src/pages/LocationsPage.jsx`
  - *Chi tiết:* Đồng bộ toàn bộ domain JS, nâng `STORAGE_KEY` lên `v3` với seed sạch theo Lô hàng; gỡ 2 mục `Hàng hóa & Phân bổ Dự án` và `Sản phẩm / Thiết bị` khỏi `Sidebar.jsx` (giữ nguyên `Triển khai Dự án` và `Tổng quan Tiến độ`).

- [x] **T7 — Tinh gọn 5 Panel Quy trình Cấp hàng & Phễu Lô hàng trên Dashboard/Portfolio**
  - *Test:* `frontend/src/__tests__/*.test.jsx`
  - *Code:* `Step1ProcurementPanel.jsx`, `Step2DeliveryPanel.jsx`, `Step3ClassificationPanel.jsx`, `Step4ConstructionPanel.jsx`, `Step5AcceptancePanel.jsx`, `FulfillmentPage.jsx`, `GoodsFunnelAndRisks.jsx`, `DashboardPage.jsx`, `PortfolioReportPage.jsx`
  - *Chi tiết:* Gỡ hoàn toàn dropdown chọn sản phẩm lẻ ở B1–B4; B1 nhập Tên lô + tích Nguồn gốc + tích `Có LĐ`/`Không LĐ` + file bảng kê tùy chọn; B2 chọn Lô từ B1 + chia `%` kho tạm; B3 hiển thị bảng Lô hàng 2 nhánh + 1-click đổi `Có LĐ ↔ Không LĐ` & `Nguồn gốc`; B4 chọn Lô `Có LĐ` / nhập hạng mục; `GoodsFunnelAndRisks` hiển thị theo số Lô hàng.
  - *Lệnh kiểm chứng:* `npm --prefix frontend test` và `npm --prefix frontend run build`

### Nhóm D — Kiểm chứng tổng thể & Cập nhật Tài liệu
- [x] **T8 — Chạy toàn bộ test 3 lớp & Chốt `SPEC-005`, `PLAN-005`, `docs/INDEX.md` sang `done`**
  - *Lệnh kiểm chứng:* `npm test`, `backend\mvnw.cmd -f backend\pom.xml -o test`, `backend\mvnw.cmd -f backend\pom.xml -o package -DskipTests`, `npm --prefix frontend test`, `npm --prefix frontend run build`.
