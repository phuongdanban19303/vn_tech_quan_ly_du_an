---
id: SPEC-005
title: "Tinh gọn Quy trình 5 Bước theo Lô hàng (Bỏ ràng buộc chọn sản phẩm lẻ)"
status: done # draft | approved | done
updated_at: 2026-12-16
---

# Đặc Tả Kỹ Thuật: SPEC-005 — Tinh gọn Quy trình 5 Bước theo Lô hàng (Bỏ ràng buộc chọn sản phẩm lẻ)

## 1. Mục tiêu
- Tinh gọn tối đa thao tác nhập liệu thực tế cho nhân sự vận hành dự án (đúng tinh thần tài liệu `Quy_Trinh_Quan_Ly_Hang_Hoa_Mua_Vao_Va_Cap_Du_An.docx`): **bỏ hoàn toàn ràng buộc phải tạo và chọn từng mặt hàng lẻ (`allocationId` / `productId`)** ở Bước 1, Bước 2, Bước 3 và Bước 4.
- Chuyển toàn bộ Quy trình 5 Bước sang **quản lý theo Lô hàng / Đợt hàng (`Batch-First`)**:
  - Nhân viên chỉ cần gõ **1 dòng Tên lô hàng** (VD: *"Lô Smart TV Samsung 55–65 inch"*, *"Lô Chăn màn & Thảm nỉ bán trú"*), tích chọn **Nguồn gốc** (`Nhập khẩu` / `SX tại VN` / `Hỗn hợp`) và tích chọn **Phân loại LĐ** (`Có LĐ` / `Không LĐ`), có thể đính kèm sẵn file Excel/PDF bảng kê chi tiết của lô nếu cần tra cứu.
- Bảo toàn **100% nghiệp vụ cốt lõi và kiểm soát rủi ro**:
  - Chứng từ đầu vào động theo nguồn gốc (`HD_VAO` + `CO_CQ` / `GTCNXX`).
  - Phát sinh chia kho tạm tại điểm nhận theo tỷ lệ `%` (VD: `50%` tại điểm nhận + `50%` gửi kho tạm + ghi chú kho tạm) và tự cộng chi phí giao nhận.
  - Cổng rẽ nhánh Bước 3 (`Không LĐ` hoàn thành ngay sau Bước 2; `Có LĐ` buộc qua Bước 4).
  - Bước 4 Thi công với NCTM, đúng 3 trạng thái và chi phí thi công/phụ cấp.
  - Bước 5 Bàn giao nghiệm thu với 3 trạng thái duyệt và cổng chặn hoàn tất.
  - Toàn bộ 4 biểu đồ tương tác + Drill-down + Cảnh báo điểm nghẽn trên **Tổng quan Dự án** và **Báo cáo tổng Các dự án**.
- Đồng bộ đầy đủ trên cả 3 lớp: **Core Domain (`src/domain/`)**, **Backend Java Spring Boot + PostgreSQL (`backend/`)**, và **Frontend ReactJS (`frontend/`)**.

---

## 2. Phạm vi & Danh sách chức năng chính

### `F1` — Bước 1: Nhập mua theo Lô hàng (`ProcurementBatch`)
- Bỏ bắt buộc mảng `items: [{ allocationId, qty }]` (chuyển sang tùy chọn để tương thích ngược dữ liệu cũ).
- Trường lõi mới của Lô Nhập mua:
  - `batchName` *(bắt buộc, chuỗi không rỗng)*: Tên lô hàng / đợt mua (VD: *"Lô Smart TV Samsung 55–65 inch"*).
  - `originScope` *(bắt buộc)*:
    - `IMPORTED` (*Hàng nhập khẩu*) → khi chốt `received` bắt buộc có `HD_VAO` + `CO_CQ`.
    - `DOMESTIC_VN` (*SX tại Việt Nam*) → khi chốt `received` bắt buộc có `HD_VAO` + `GTCNXX`.
    - `MIXED` (*Hỗn hợp Nhập khẩu & SX VN*) → khi chốt `received` bắt buộc đủ cả `HD_VAO` + `CO_CQ` + `GTCNXX`.
  - `requiresInstallation` *(boolean, mặc định `true`)*: Gắn nhãn sẵn **`Có LĐ`** hoặc **`Không LĐ`** cho cả lô ngay từ Bước 1 (có thể chỉnh ở Bước 3).
  - `quantitySummary` *(chuỗi tùy chọn)*: Mô tả nhanh quy mô lô (VD: *"77 chiếc TV"*, *"379 bộ chăn màn & thảm"*).
  - `itemListFile` *(tùy chọn)*: Đính kèm nhanh file Excel/PDF bảng kê danh mục chi tiết của lô (nếu muốn lưu tra cứu, không bắt buộc).
- Giữ nguyên: `assigneeId` (1 người: `NGUOI_MUA_HANG` | `KE_TOAN_MUA_HANG`), `supplierId` (`SUPPLIER`), đầu mối NCC, `orderedAt`, `supplierPromisedAt >= orderedAt`, `receivedAt >= orderedAt`, `routeNote`, `documents[]`, `status` (`ordered` | `in_transit` | `received`).

### `F2` — Bước 2: Giao nhận theo Lô hàng, Chia Kho tạm (`%`) & Chi phí Giao nhận (`DeliveryBatch`)
- Bỏ bắt buộc chọn từng sản phẩm lẻ `items[]`.
- Trường lõi mới của Đợt Giao nhận:
  - `procurementBatchId` *(tùy chọn)*: Chọn trực tiếp từ 1 Lô Nhập mua ở Bước 1 (tự kế thừa `batchName` và `requiresInstallation`), hoặc gõ trực tiếp `batchName` mới nếu giao độc lập.
  - `batchName` *(bắt buộc nếu không liên kết `procurementBatchId`)*: Tên lô hàng giao nhận.
  - `requiresInstallation` *(boolean)*: Kế thừa từ Lô Bước 1 hoặc chọn trực tiếp (`Có LĐ` / `Không LĐ`).
  - `siteReceivedPercent` *(số nguyên `0..100`, mặc định `100`)* và `offsiteStoredPercent` *(số nguyên `0..100`, mặc định `0`)* với ràng buộc **`siteReceivedPercent + offsiteStoredPercent === 100`** (`400 INVALID_SPLIT_QTY`).
  - Khi `offsiteStoredPercent > 0`, bắt buộc phải có `offsiteWarehouseNote` hoặc `incidentNote` không rỗng (`400 INVALID_INPUT`) để ghi rõ gửi nhờ kho nào (VD: *"Điểm A chỉ chứa 50%, 50% gửi kho phụ Ba Vì"*).
- Giữ nguyên: 1 `assigneeId`, `locationNodeId` (nút lá Cây Địa điểm), đầu mối nhận hàng, `plannedDeliveryAt`, `deliveredAt`, `deliveryTermsNote`, `shippingCost >= 0`, `extraCosts[]`, `totalDeliveryCost` tự cộng, `handoverReceiptFiles[]` (bắt buộc khi chốt `delivered`), `status` (`scheduled` | `in_delivery` | `delivered`).

### `F3` — Bước 3: Cổng Phân loại & Điều hướng Lắp đặt theo Lô hàng (`Batch Classification Gate`)
- Không còn bảng phân loại 86 dòng sản phẩm lẻ; Bước 3 hiển thị trực tiếp **danh sách các Lô hàng** của dự án, chia rõ 2 nhánh:
  - **Nhánh `Không LĐ` (`requiresInstallation === false`):** Ngay khi lô đạt `delivered` ở Bước 2 → tự động đạt trạng thái **`Hoàn thành ngay (→ Bước 5)`**, bỏ qua hoàn toàn Bước 4.
  - **Nhánh `Có LĐ` (`requiresInstallation === true`):** Ngay khi lô đạt `delivered` ở Bước 2 → tự động chuyển **`Chờ lắp đặt (→ Bước 4)`**; chỉ đạt `Hoàn thành` khi phiếu Bước 4 tương ứng đạt `da_xong` và xác nhận bàn giao.
- Cho phép 1 click đổi nhanh `Có LĐ ↔ Không LĐ` và `originScope` (`IMPORTED` / `DOMESTIC_VN` / `MIXED`) trực tiếp trên từng Lô hàng (API `PATCH /api/projects/{id}/procurements/{batchId}` hoặc `/deliveries/{batchId}`).

### `F4` — Bước 4: Thi công / Lắp đặt theo Lô hàng `Có LĐ` (`ConstructionTask`)
- Bỏ bắt buộc `items: [{ allocationId, qty }]`.
- Trường lõi mới của Phiếu Thi công:
  - `deliveryBatchId` / `procurementBatchId` *(tùy chọn)*: Chọn trực tiếp 1 **Lô `Có LĐ`** đang chờ lắp đặt; nếu cố tạo phiếu thi công cho 1 Lô gắn nhãn `Không LĐ` → chặn ngay với `409 INSTALLATION_NOT_REQUIRED`.
  - `workTitle` *(bắt buộc)*: Tên lô / hạng mục thi công lắp đặt (tự điền theo tên lô nếu chọn từ Lô `Có LĐ`, VD: *"Lắp đặt Lô Smart TV 65 inch tại MN Yên Bài"*).
- Giữ nguyên 100%: 1 `assigneeId`, `locationNodeId` (nút lá), `installerId` (`INSTALLER`), **NCTM** (`usesExternalWorkers`, `externalWorkers[{fullName, phone}]`, `paymentCommitmentFiles` bắt buộc khi chốt `da_xong` → `400 MISSING_NCTM_COMMITMENT`), ngày thợ cam kết / ngày hoàn thành, **đúng 3 trạng thái** (`dang_nhan_lam` | `da_xong` | `khong_lam_duoc` bắt `issueReason`), `laborCost >= 0`, `allowanceExtraCosts[]`, `totalConstructionCost` tự cộng.

### `F5` — Bước 5 BGNThu, Phễu Lô hàng & Tinh gọn Sidebar
- **Bước 5 (`AcceptanceDossier`):** Cổng đóng nghiệm thu (`complete`) kiểm tra theo **Lô hàng** thay vì 86 phân bổ lẻ: chặn nếu còn phiếu Bước 4 chưa `da_xong` / chưa `handoverConfirmed` (`409 CONSTRUCTION_NOT_COMPLETED`), còn Lô `Có LĐ` đã giao chưa có phiếu thi công xong, còn Lô `Không LĐ` chưa `delivered` (`409 STEP_PREREQUISITE_NOT_MET`), hoặc còn hồ sơ bắt buộc Bước 5 chưa `da_duoc_duyet` (`409 ACCEPTANCE_DOCS_NOT_APPROVED`).
- **Phễu Vòng đời Lô hàng (`Batch Funnel`):** Trên Tổng quan Dự án & Báo cáo tổng Các dự án, thanh phễu hiển thị số liệu trực quan theo **số Lô hàng**: *Tổng số lô nhập mua* → *Đã nhập kho đủ chứng từ (B1)* → *Đã giao nhận (B2) & Số lô có gửi kho tạm* → *Nhánh Không LĐ xong ngay vs Nhánh Có LĐ (chờ lắp / đang thi công / xong / không làm được)*.
- **Tinh gọn Menu Sidebar (đề xuất gỡ bỏ 2 mục nhập liệu nặng không còn cần ở giai đoạn này):**
  - **Toàn Công ty & Tiền Dự án:** `Báo cáo tổng Các dự án` · `Đấu thầu & Nhận dự án`
  - **Triển khai Dự án (gọn còn 3 mục trọng tâm):** `Tổng quan Dự án` · `Quy trình Cấp hàng (5 Bước)` · `Cây Địa điểm Triển khai` *(bỏ tab `Hàng hóa & Phân bổ Dự án` khỏi menu chính)*
  - **Danh mục Nền (gọn còn 2 mục):** `Nhà thầu / NCC / Thợ` · `Nhân sự (Vai trò động)` *(bỏ tab `Sản phẩm / Thiết bị` khỏi menu chính; bảng kê chi tiết hàng hóa được đính kèm file Excel trực tiếp ở Dự toán/Hợp đồng/Lô hàng)*

---

## 3. Hợp đồng Input / Output & API
- Giữ nguyên toàn bộ đường dẫn REST API trên Backend Java Spring Boot (`/api/projects/{id}/procurements`, `/deliveries`, `/constructions`, `/acceptance`, `/overview-report`, `/api/reports/portfolio`), bổ sung các trường mới ở dạng JSON/Cột JPA:
  - `ProcurementBatch`: thêm `batchName`, `originScope` (`IMPORTED` | `DOMESTIC_VN` | `MIXED`), `requiresInstallation`, `quantitySummary`.
  - `DeliveryBatch`: thêm `batchName`, `requiresInstallation`, `siteReceivedPercent`, `offsiteStoredPercent`, `offsiteWarehouseNote`.
  - `ConstructionTask`: thêm `deliveryBatchId`, `procurementBatchId`, `workTitle`.
  - `goodsFunnel` trong `OverviewReport` & `PortfolioReport`: bổ sung đầy đủ bộ đếm theo lô (`unitMode: "BATCH"`, `totalBatches`, `purchasedBatches`, `deliveredBatches`, `offsiteStoredBatches`, `nonInstallTotalBatches`, `nonInstallDoneBatches`, `installTotalBatches`, `installWaitingBatches`, `installInProgressBatches`, `installDoneBatches`, `installFailedBatches`).
- Mã lỗi chuẩn giữ nguyên 100%: `400 INVALID_INPUT`, `INVALID_ENUM_VALUE`, `INVALID_DATE_RANGE`, `INVALID_SPLIT_QTY`, `MISSING_ORIGIN_CERTIFICATE`, `MISSING_REQUIRED_FILE`, `MISSING_NCTM_COMMITMENT`, `INVALID_CONSTRUCTION_STATUS`; `404 ENTITY_NOT_FOUND`; `409 DUPLICATE_CODE`, `PARTNER_TYPE_MISMATCH`, `INSTALLATION_NOT_REQUIRED`, `CONSTRUCTION_NOT_COMPLETED`, `ACCEPTANCE_DOCS_NOT_APPROVED`, `STEP_PREREQUISITE_NOT_MET`.

---

## 4. Ràng buộc & Edge Cases
1. `batchName` (B1, B2) và `workTitle` (B4) không được `null`, rỗng hoặc chỉ chứa khoảng trắng (`400 INVALID_INPUT`).
2. `originScope` chỉ nhận đúng 3 giá trị `IMPORTED`, `DOMESTIC_VN`, `MIXED` (`400 INVALID_ENUM_VALUE`).
3. `siteReceivedPercent` và `offsiteStoredPercent` phải nằm trong `[0..100]` và có tổng đúng bằng `100` (`400 INVALID_SPLIT_QTY`); nếu `offsiteStoredPercent > 0` bắt buộc có `offsiteWarehouseNote` hoặc `incidentNote` không rỗng (`400 INVALID_INPUT`).
4. Cổng Bước 3 → Bước 4: Nếu `deliveryBatchId` hoặc `procurementBatchId` tham chiếu tới một lô có `requiresInstallation === false`, chặn tạo phiếu thi công ngay với `409 INSTALLATION_NOT_REQUIRED`.
5. Dự án mới chưa có lô nào (`totalBatches === 0`): mọi tỷ lệ `%` trên Phễu và Biểu đồ trả về `0`, không sinh `NaN`/`Infinity`.

---

## 5. Tiêu chí hoàn thành (DoD)
- [x] Core Domain (`src/domain/fulfillment-*.js`, `project-analytics.js`) cập nhật hoàn chỉnh mô hình quản lý theo Lô hàng, toàn bộ `npm test` PASS 100%.
- [x] Backend Java Spring Boot + PostgreSQL (`entity`, `FulfillmentService`, `ReportsService`) cập nhật đồng bộ + JUnit 5 Integration Tests (`mvnw test`) PASS 100% và build JAR thành công.
- [x] Frontend ReactJS (`FulfillmentPage` + 5 panel, `LocationsPage`, `Sidebar`, `App`, `GoodsFunnelAndRisks`, `seedData.json`) tinh gọn hoàn toàn theo Lô hàng, không còn bắt buộc chọn sản phẩm lẻ, test Vitest PASS 100% và build Vite thành công.
- [x] Không có placeholder, tuân thủ Input Validation & Guard Clauses; đã đánh dấu `[x]` trong `PLAN-005` và cập nhật `docs/INDEX.md`.
