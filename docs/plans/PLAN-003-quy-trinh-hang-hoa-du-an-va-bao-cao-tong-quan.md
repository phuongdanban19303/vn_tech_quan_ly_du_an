---
id: PLAN-003
spec: "docs/specs/SPEC-003-quy-trinh-hang-hoa-du-an-va-bao-cao-tong-quan.md"
status: done # draft | approved | in-progress | done
updated_at: 2026-12-16
---

# Kế Hoạch Triển Khai: PLAN-003 — Tái cấu trúc Không gian Dự án (5 Bước Cấp hàng–Thi công), Tổng quan Dự án & Báo cáo Tổng thể

## 1. Tóm tắt phạm vi & Lộ trình thực thi
- Đối chiếu 1-1 với [SPEC-003](../specs/SPEC-003-quy-trinh-hang-hoa-du-an-va-bao-cao-tong-quan.md) (`status: approved`), bao phủ đủ 8 khối chức năng (`F1`–`F8`) và phương án **Giữ / Hợp nhất / Bỏ** luồng cũ (gỡ bỏ 10 bước DAG/Kanban cũ & tab Đối tiền rời rạc; mỗi bước chỉ cần 1 người đảm nhiệm `assigneeId`) qua 3 giai đoạn với 10 task nguyên tử (`T1`–`T10`):
  - **Giai đoạn 1 (`T1`–`T6`):** Core Pure Domain Logic trong `src/domain/` theo chuẩn TDD (`RED → GREEN → REFACTOR` với `node:test`).
  - **Giai đoạn 2 (`T7`):** Mở rộng Backend **NestJS (TypeScript)** với `FulfillmentModule` & `ReportsModule` + JSON local store + unit test & build.
  - **Giai đoạn 3 (`T8`–`T10`):** Tái cấu trúc Frontend **ReactJS (Vite + TailwindCSS)**: tinh gọn Sidebar, chuyển đổi dữ liệu mẫu Yên Bài 04 sang 5 bước cấp hàng–thi công, dựng Quy trình 5 Bước, thiết kế lại **Tổng quan Dự án** và dựng mới **Báo cáo Tổng quan Tất cả Dự án** (4 biểu đồ tương tác + Drill-down + Phễu hàng hóa + Cảnh báo điểm nghẽn + Sức khỏe dự án) + kiểm chứng toàn hệ thống.

---

## 2. Phân rã chức năng & Checklist thực thi

### Giai đoạn 1 — Core Pure Domain Logic (TDD)

- [x] **T1 (`F1`) — Mở rộng Sản phẩm (`originType`, `defaultRequiresInstallation`), Dự án & Phân bổ Hàng hóa (`Có LĐ / Không LĐ`)**
  - **Mô tả:** Bổ sung mã lỗi `SPEC-003` vào `src/domain/errors.js` (`MISSING_ORIGIN_CERTIFICATE`, `MISSING_NCTM_COMMITMENT`, `INVALID_SPLIT_QTY`, `INSTALLATION_NOT_REQUIRED`, `CONSTRUCTION_NOT_COMPLETED`, `ACCEPTANCE_DOCS_NOT_APPROVED`, `INVALID_CONSTRUCTION_STATUS`); mở rộng `createProduct` / `updateProduct` thêm `originType` (`IMPORTED` | `DOMESTIC_VN`) và `defaultRequiresInstallation` (`boolean`); mở rộng `createProject` thêm `externalCostBudget` (`>= 0`) và `sourceBidPackageId`; mở rộng `createAllocation` / `updateAllocation` kế thừa `originType`, `requiresInstallation`, `fulfillmentStatus` và hàm `updateAllocationClassification`.
  - **File test:** `tests/fulfillment-classification.test.js`
  - **File code:** `src/domain/errors.js`, `src/domain/products.js`, `src/domain/allocations.js`
  - **Lệnh kiểm chứng:** `node --test tests/fulfillment-classification.test.js`

- [x] **T2 (`F2`) — Bước 1: Nhập mua (`ProcurementBatch`) & Kiểm soát Chứng từ Nguồn gốc (`HD_VAO`, `CO_CQ`, `GTCNXX`)**
  - **Mô tả:** Cài đặt `createProcurementBatch`, `updateProcurementBatch`, `addProcurementDocument`: kiểm tra 1 người đảm nhiệm `assigneeId` (active `User`) + `assigneeRole` (`NGUOI_MUA_HANG` | `KE_TOAN_MUA_HANG`), `supplierId` (đối tác loại `SUPPLIER`), mốc thời gian (`orderedAt`, `supplierPromisedAt >= orderedAt`, `receivedAt >= orderedAt`); khi chuyển sang `received`, bắt buộc có `HD_VAO` và kiểm tra động theo `originType` của các hàng hóa trong lô (`IMPORTED` bắt `CO_CQ`, `DOMESTIC_VN` bắt `GTCNXX`, lô hỗn hợp bắt đủ cả hai, thiếu trả `400 MISSING_ORIGIN_CERTIFICATE`).
  - **File test:** `tests/fulfillment-step1-procurement.test.js`
  - **File code:** `src/domain/fulfillment-procurement.js`
  - **Lệnh kiểm chứng:** `node --test tests/fulfillment-step1-procurement.test.js`

- [x] **T3 (`F3, F4`) — Bước 2: Giao nhận, Chia lô Kho tạm, Chi phí Giao nhận & Bước 3 Rẽ nhánh (`Có LĐ / Không LĐ`)**
  - **Mô tả:** Cài đặt `createDeliveryBatch`, `updateDeliveryBatch`, `addDeliveryReceiptFile`, `applyDeliveryAndClassifyAllocations`: kiểm tra 1 `assigneeId`, `locationNodeId` phải là nút lá hợp lệ; kiểm tra phát sinh chia kho `siteReceivedQty + offsiteStoredQty === totalDeliveredQty` (`400 INVALID_SPLIT_QTY`) và bắt buộc có `offsiteWarehouseNote` hoặc `incidentNote` khi `offsiteStoredQty > 0`; kiểm tra `shippingCost >= 0`, `extraCosts[].amount >= 0`, tự tính `totalDeliveryCost`; chặn chốt `delivered` nếu thiếu file *Biên bản giao nhận* (`400 MISSING_REQUIRED_FILE`); khi `delivered`, tự áp dụng cổng Bước 3: mặt hàng `Không LĐ` chuyển thẳng `completed`, mặt hàng `Có LĐ` chuyển `waiting_installation` chờ Bước 4.
  - **File test:** `tests/fulfillment-step2-3-delivery.test.js`
  - **File code:** `src/domain/fulfillment-delivery.js`
  - **Lệnh kiểm chứng:** `node --test tests/fulfillment-step2-3-delivery.test.js`

- [x] **T4 (`F5`) — Bước 4: Thi công / Lắp đặt (Chỉ cho `Có LĐ`), NCTM, 3 Trạng thái & Chi phí Thi công**
  - **Mô tả:** Cài đặt `createConstructionTask`, `updateConstructionTask`, `addConstructionCommitmentFile`: chặn tạo phiếu thi công nếu chứa mặt hàng `requiresInstallation === false` (`409 INSTALLATION_NOT_REQUIRED`); kiểm tra 1 `assigneeId`, `installerId` (nếu có phải đúng loại `INSTALLER`); khi `usesExternalWorkers === true`, bắt buộc có ít nhất 1 `externalWorkers` đủ Họ tên & SĐT và có file *Cam kết thanh toán* (`400 MISSING_NCTM_COMMITMENT`); chỉ chấp nhận đúng 3 trạng thái `dang_nhan_lam` | `da_xong` | `khong_lam_duoc` (`400 INVALID_CONSTRUCTION_STATUS`), bắt buộc `issueReason` khi `khong_lam_duoc` và `completedAt` + `handoverConfirmed: true` khi `da_xong`; kiểm tra `laborCost >= 0`, `allowanceExtraCosts[].amount >= 0` và tự tính `totalConstructionCost`.
  - **File test:** `tests/fulfillment-step4-construction.test.js`
  - **File code:** `src/domain/fulfillment-construction.js`
  - **Lệnh kiểm chứng:** `node --test tests/fulfillment-step4-construction.test.js`

- [x] **T5 (`F6`) — Bước 5: Bàn giao Nghiệm thu (`AcceptanceDossier`) & Kiểm soát Trạng thái Duyệt Hồ sơ**
  - **Mô tả:** Cài đặt `initializeAcceptanceDossier` (1 `assigneeId` + `assigneeRole`: `NGUOI_PHU_TRACH_DA` | `KE_TOAN`, tự khởi tạo 3 nhóm hồ sơ bắt buộc: `HOP_DONG` kế thừa từ `SPEC-002` nếu có `sourceBidPackageId`, `BIEN_BAN_BAN_GIAO`, `BO_CHUNG_TU_CO_CQ` đối chiếu từ Bước 1), `addAcceptanceDocument`, `uploadAcceptanceFile`, `updateAcceptanceDocumentStatus` (`chua_nop` | `chua_duoc_duyet` | `da_duoc_duyet`, chặn `da_duoc_duyet` nếu chưa có file), và `completeAcceptanceDossier` (chặn đóng nghiệm thu nếu còn hàng `Có LĐ` chưa `da_xong` với `409 CONSTRUCTION_NOT_COMPLETED` hoặc còn hồ sơ bắt buộc chưa `da_duoc_duyet` với `409 ACCEPTANCE_DOCS_NOT_APPROVED`).
  - **File test:** `tests/fulfillment-step5-acceptance.test.js`
  - **File code:** `src/domain/fulfillment-acceptance.js`
  - **Lệnh kiểm chứng:** `node --test tests/fulfillment-step5-acceptance.test.js`

- [x] **T6 (`F7, F8`) — Động cơ Phân tích Tổng quan 1 Dự án & Báo cáo Tổng quan Tất cả Dự án**
  - **Mô tả:** Cài đặt `buildProjectOverviewReport` và `buildPortfolioReport` (có bộ lọc `period` / `status`): tổng hợp chuẩn 4 bộ dữ liệu biểu đồ — (1) `workloadPie[]` (% khối lượng việc theo nhân sự, loại bỏ 0%, cờ `overloaded` khi `> 40%`), (2) `personnelProgress[]` (% hoàn thành & danh sách `tasks[]` phục vụ click drill-down kèm dự án, giai đoạn, %, trạng thái, quá hạn), (3) `twoPhaseProgress` tách biệt tuyệt đối `preProject` (`SPEC-002`) vs `execution` (`SPEC-003`) không gộp chung và không đếm trùng, (4) `externalCosts` tách 4 nhóm (`Vận chuyển B2`, `Phát sinh B2`, `Thi công B4`, `Phụ cấp B4`), tính `costRatioPercent`, `isOverBudget`, `topExtraItems[]`, `byProject[]`; kèm `goodsFunnel`, `riskAlerts[]`, `projectHealthMatrix[]` và `businessFunnel` (`Win Rate %`). Kiểm chứng chặt chia cho 0, dự án không có gói thầu và dữ liệu rỗng.
  - **File test:** `tests/project-analytics.test.js`
  - **File code:** `src/domain/project-analytics.js`
  - **Lệnh kiểm chứng:** `node --test tests/project-analytics.test.js` và `npm test`

---

### Giai đoạn 2 — Backend NestJS (`backend/`)

- [x] **T7 (`Backend Fulfillment & Reports`) — Mở rộng Error Codes, JSON Store, `FulfillmentModule` & `ReportsModule`**
  - **Mô tả:** Bổ sung mã lỗi `SPEC-003` vào `backend/src/common/error-codes.ts`; mở rộng `DatabaseState` trong `JsonStoreService` thêm `procurements`, `deliveries`, `constructions`, `acceptances`; dựng `FulfillmentModule` (controller/service/DTO cho Bước 1–5 và cập nhật phân loại `Có LĐ/Không LĐ`) và `ReportsModule` (`GET /api/projects/:id/overview-report` & `GET /api/reports/portfolio`), đăng ký vào `AppModule`, viết unit test đầy đủ.
  - **File test:** `backend/test/fulfillment-reports.spec.ts`
  - **File code:** `backend/src/common/error-codes.ts`, `backend/src/storage/json-store.service.ts`, `backend/src/app.module.ts`, `backend/src/modules/fulfillment/*`, `backend/src/modules/reports/*`
  - **Lệnh kiểm chứng:** `npm --prefix backend test` và `npm --prefix backend run build`

---

### Giai đoạn 3 — Tái cấu trúc Frontend ReactJS (`frontend/`) & Kiểm chứng Toàn hệ thống

- [x] **T8 (`Frontend Domain, Seed & Store`) — Đồng bộ Pure Domain, Chuyển đổi Dữ liệu mẫu Yên Bài 04 & Nâng cấp `dataStore`**
  - **Mô tả:** Đồng bộ toàn bộ pure domain mới sang `frontend/src/domain/`; cập nhật `frontend/src/data/seedData.json` gắn `originType` và `defaultRequiresInstallation` hợp lý cho 86 sản phẩm Yên Bài 04, bổ sung dữ liệu mẫu thực tế cho Bước 1–5 (gồm đợt nhập mua hàng nhập khẩu & SX tại VN, đợt giao nhận có phát sinh gửi kho tạm 50% + chi phí vận chuyển/phát sinh, phiếu thi công có NCTM + cam kết thanh toán + chi phí phụ cấp, hồ sơ nghiệm thu Bước 5, liên kết `sourceBidPackageId` để biểu đồ 2 giai đoạn và Báo cáo Tổng thể hiển thị sống động); mở rộng `frontend/src/services/dataStore.js` với toàn bộ method Bước 1–5 và báo cáo.
  - **File test:** `frontend/src/services/dataStore.test.js`
  - **File code:** `frontend/src/domain/*`, `frontend/src/data/seedData.json`, `frontend/src/services/dataStore.js`
  - **Lệnh kiểm chứng:** `npm --prefix frontend test`

- [x] **T9 (`F1–F6`) — Tái cấu trúc Không gian Dự án: Tinh gọn Sidebar, Dựng Quy trình 5 Bước Cấp hàng–Thi công & Nâng cấp Hàng hóa / Địa điểm**
  - **Mô tả:** Cập nhật `Sidebar.jsx`, `Topbar.jsx`, `App.jsx`: thêm **Báo cáo Tổng quan Tất cả Dự án** ở nhóm Toàn Công ty, thay `WorkflowPage` (10 bước DAG/Kanban cũ) & bỏ tab `PaymentsPage` rời rạc bằng **Quy trình Cấp hàng & Thi công (5 Bước)** (`FulfillmentPage.jsx` + 5 panel Bước 1–5), gỡ bỏ các component/page thừa (`WorkflowPage.jsx`, `PaymentsPage.jsx`, `components/Workflow/*`), nâng cấp `AllocationsPage.jsx` (cột `Có LĐ / Không LĐ`, `Nguồn gốc`, trạng thái vòng đời hàng), `ProductsPage.jsx` (2 trường mặc định) và `LocationsPage.jsx` (hiển thị nhanh trạng thái giao/lắp theo điểm).
  - **File test:** `frontend/src/pages/FulfillmentPage.test.jsx`
  - **File code:** `frontend/src/components/Layout/Sidebar.jsx`, `frontend/src/components/Layout/Topbar.jsx`, `frontend/src/App.jsx`, `frontend/src/pages/FulfillmentPage.jsx`, `frontend/src/components/Fulfillment/*`, `frontend/src/pages/AllocationsPage.jsx`, `frontend/src/pages/LocationsPage.jsx`, `frontend/src/pages/ProductsPage.jsx`
  - **Lệnh kiểm chứng:** `npm --prefix frontend test` và `npm --prefix frontend run build`

- [x] **T10 (`F7, F8`) — Thiết kế lại `DashboardPage` (Tổng quan Dự án) & Dựng mới `PortfolioReportPage` (Báo cáo Tổng quan Tất cả Dự án) + Kiểm chứng Toàn hệ thống**
  - **Mô tả:** Dựng bộ component biểu đồ SVG/interactive sạch, không phụ thuộc nặng (`PersonnelWorkloadDonut.jsx`, `PersonnelProgressBarWithDrilldown.jsx` bấm vào nhân sự mở danh sách đầu việc chi tiết, `TwoPhaseProgressChart.jsx` tách rõ Giai đoạn 1 Tiền dự án vs Giai đoạn 2 Triển khai, `ExternalCostChart.jsx` 4 nhóm chi phí ngoài + `%` vượt định mức + Top phát sinh, `GoodsFunnelAndRisks.jsx`, `ProjectHealthMatrix.jsx`); lắp ráp hoàn chỉnh `DashboardPage.jsx` và `PortfolioReportPage.jsx` (có bộ lọc Tháng/Quý/Năm và trạng thái dự án). Sau đó chạy kiểm chứng toàn bộ test & build trên cả 3 khối (`root`, `backend`, `frontend`).
  - **File test:** `frontend/src/pages/DashboardPage.test.jsx`, `frontend/src/pages/PortfolioReportPage.test.jsx`
  - **File code:** `frontend/src/components/Analytics/*`, `frontend/src/pages/DashboardPage.jsx`, `frontend/src/pages/PortfolioReportPage.jsx`
  - **Lệnh kiểm chứng:** `npm test` và `npm --prefix backend test` và `npm --prefix backend run build` và `npm --prefix frontend test` và `npm --prefix frontend run build`

---

## 3. Nhật ký cập nhật

| Ngày | Nội dung cập nhật | Kết quả kiểm chứng |
| :--- | :--- | :--- |
| 2026-12-16 | Khởi tạo `PLAN-003` từ `SPEC-003` (`status: approved`), phân rã 10 task nguyên tử (`T1`–`T10`) | Đã duyệt Plan |
| 2026-12-16 | Hoàn thành toàn bộ `T1`–`T10` theo chuẩn TDD: Core Domain 5 bước + Analytics Engine (`src/domain/`), Backend NestJS (`FulfillmentModule`, `ReportsModule`), tái cấu trúc Frontend (gỡ 10 bước DAG & Đối tiền cũ, dựng Quy trình 5 Bước, thiết kế lại Tổng quan Dự án & Báo cáo Tổng thể) | Root: 44/44 PASS · Backend: 4/4 PASS & `tsc` OK · Frontend: 9 files / 19/19 PASS & Vite build OK |
