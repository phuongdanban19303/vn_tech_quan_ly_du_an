---
id: PLAN-006
spec_id: SPEC-006
title: "Kế hoạch Triển khai Bảng kê Hàng hóa Dự án (Import Excel) & Chi tiết SP theo Ngữ cảnh"
status: done # draft | approved | in-progress | done
updated_at: 2026-12-16
---

# Kế Hoạch Thực Thi: PLAN-006 — Bảng kê Hàng hóa Dự án & Chi tiết Tiến độ SP theo Ngữ cảnh

## 1. Chiến lược Triển khai
- Trọng tâm 100% **quản lý công việc, tiến độ triển khai và chi phí bên ngoài sản phẩm** — không làm bảng kế toán/đơn giá rườm rà.
- Thực hiện theo quy trình **TDD (`RED → GREEN → REFACTOR`)** trên cả 3 lớp: Core Domain (`src/domain/`), Backend Java Spring Boot (`backend/`), Frontend ReactJS (`frontend/`).

---

## 2. Phân rã Chức năng & Checklist Tiến độ

### Nhóm A — Core Domain & Unit Tests (`src/domain/`, `tests/`)
- [x] **T1 — Bộ phân tích & Import Bảng kê Excel/CSV/Copy–Paste (`F1`)**
  - *Test:* `tests/project-bom-import.test.js`
  - *Code:* `src/domain/project-bom-import.js`
  - *Chi tiết:* `parseProjectBomText`, `parseProjectBomRows`, `buildProjectBomCsvTemplate`, `applyProjectBomImport`; tự tìm header trong 10 dòng đầu, bỏ dòng `Tổng cộng`, tự suy diễn `category`, `originType`, `requiresInstallation`, khớp tên/mã nút lá Địa điểm, không bắt buộc đơn giá.
  - *Lệnh kiểm chứng:* `node --test tests/project-bom-import.test.js`

- [x] **T2 — Danh sách `exceptionItems` trong Tổng quan Dự án (`F4`)**
  - *Test:* `tests/project-analytics.test.js`
  - *Code:* `src/domain/project-analytics.js`
  - *Chi tiết:* Bổ sung `exceptionItems` lọc các mặt hàng đang gửi kho tạm (`OFFSITE_WAREHOUSE`), chưa giao đủ SL (`SHORT_DELIVERY`), hoặc lỗi lắp đặt (`INSTALL_FAILED`).
  - *Lệnh kiểm chứng:* `npm test`

### Nhóm B — Backend Java 21 + Spring Boot 3 + PostgreSQL (`backend/`)
- [x] **T3 — Bulk Import Bảng kê & `exceptionItems` trên API (`F5`)**
  - *Test:* `backend/src/test/java/com/yb04/backend/MasterDataAndProjectsIntegrationTest.java`, `ReportsIntegrationTest.java`
  - *Code:* `AllocationsController.java`, `AllocationsService.java`, `ReportsService.java`
  - *Chi tiết:* Endpoint `POST /api/projects/{id}/allocations/import` (`append` / `replace`, `unitPriceVat` mặc định `0`) và trường `exceptionItems` trong `GET /api/projects/{id}/overview-report`.
  - *Lệnh kiểm chứng:* `backend\mvnw.cmd -f backend\pom.xml -o test` và `backend\mvnw.cmd -f backend\pom.xml -o package -DskipTests`

### Nhóm C — Frontend ReactJS (`frontend/`)
- [x] **T4 — Mở lại tab `Bảng kê Hàng hóa Dự án` + Modal Import Excel (`.xlsx`/`.csv`/Copy–Paste) & Tinh gọn Cây Địa điểm (`F2`)**
  - *Code:* `frontend/src/domain/project-bom-import.js`, `frontend/src/utils/xlsxReader.js`, `frontend/src/services/dataStore.js`, `frontend/src/components/Layout/Sidebar.jsx`, `Topbar.jsx`, `App.jsx`, `frontend/src/pages/AllocationsPage.jsx`, `frontend/src/pages/LocationsPage.jsx`
  - *Chi tiết:* Không hiện cột Đơn giá/Thành tiền kế toán; vẫn ẩn tab `Sản phẩm / Thiết bị` ở Danh mục Nền.

- [x] **T5 — Chi tiết Sản phẩm theo Ngữ cảnh ở Bước 1–2–3 & Thẻ `Mặt hàng cần theo dõi` trên Dashboard (`F3`, `F4`)**
  - *Test:* `frontend/src/pages/FulfillmentPage.test.jsx`, `DashboardPage.test.jsx`, `MasterDataPages.test.jsx`, `LocationsPage.test.jsx`, `frontend/src/services/dataStore.test.js`
  - *Code:* `Step1ProcurementPanel.jsx`, `Step2DeliveryPanel.jsx`, `Step3ClassificationPanel.jsx`, `FulfillmentPage.jsx`, `DashboardPage.jsx`
  - *Lệnh kiểm chứng:* `npm --prefix frontend test` và `npm --prefix frontend run build`

### Nhóm D — Kiểm chứng tổng thể & Cập nhật Tài liệu
- [x] **T6 — Chạy toàn bộ test 3 lớp & chốt `SPEC-006`, `PLAN-006`, `docs/INDEX.md` sang `done`**
