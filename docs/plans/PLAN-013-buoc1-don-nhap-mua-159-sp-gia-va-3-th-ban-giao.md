---
id: PLAN-013
spec: "docs/specs/SPEC-013-buoc1-don-nhap-mua-159-sp-gia-va-3-th-ban-giao.md"
status: done
updated_at: 2026-12-18
---

# Kế Hoạch Triển Khai: PLAN-013 — Bước 1 Đơn Nhập Mua Đa Mặt Hàng, Đối Soát Định Mức & 3 TH Bàn Giao

> **Lưu ý (`Spec == Plan`):** Đây là **Plan dự kiến** bám sát `SPEC-013` (đang ở trạng thái `draft`). Chỉ bắt đầu viết test và code sau khi người dùng xác nhận duyệt cả `SPEC-013` và `PLAN-013`.

## 1. Tóm tắt phạm vi
- Gỡ bỏ tab `Bảng kê Hàng hóa Dự án` khỏi Sidebar dự án; bật lại `Danh mục Sản phẩm` (159 SP chung + Import Excel) ở nhóm *Danh mục Nền*.
- Nâng cấp Core Domain, Backend Java 21 + PostgreSQL Schema và Frontend Bước 1 sang mô hình **Đơn nhập mua** chứa nhiều mặt hàng (`Mã SP`, `Tên SP`, `SL`, `Đơn giá`, `Thành tiền`, `Tổng đơn`), hỗ trợ **3 TH Địa điểm NCC bàn giao** (`DIRECT_TO_SITE` dừng ở Bước 1, `COMPANY_WAREHOUSE`, `OTHER_HUB`), tùy chọn nạp **Định mức SP Hợp đồng** (Cách B) và **2 Góc nhìn quản trị** (Theo Người phụ trách & Tổng hợp Mặt hàng toàn dự án).

---

## 2. Phân rã chức năng & Checklist thực thi

- [x] **F1 — Core Domain: Chuẩn hóa Đơn nhập mua (`productId`, `unitPrice`, `lineTotal`, `totalAmount`, 3 TH bàn giao) & Hàm Tổng hợp theo Mặt hàng**
  - **Mô tả:**
    - Mở rộng `fulfillment-procurement.js`: thêm hằng số `DELIVERY_DESTINATION_TYPES` (`DIRECT_TO_SITE`, `COMPANY_WAREHOUSE`, `OTHER_HUB`), kiểm tra đầu vào cho 3 TH địa điểm (`DIRECT_TO_SITE` bắt buộc nút lá hợp lệ; `OTHER_HUB` bắt buộc `hubLocationNote`), hỗ trợ item gắn trực tiếp `productId` (không bắt buộc có `allocationId`), tự tính `lineTotal = qty * unitPrice` và `totalAmount = sum(lineTotal)`.
    - Mở rộng `fulfillment-pull-through.js`: lọc bỏ các đơn `deliveryDestinationType === 'DIRECT_TO_SITE'` khỏi `getReadyToDistributeBatches`; viết hàm pure `summarizeProjectProcurementByProduct(procurements, products, allocations, users)` cộng gộp SL/tiền/định mức thiếu–đủ/phân bổ người mua theo từng mặt hàng và `summarizeProcurementByAssignee(procurements, users)`.
    - Đồng bộ sang bản mirror tại `frontend/src/domain/`.
  - **File test:** `tests/fulfillment-procurement.test.js`, `tests/fulfillment-pull-through.test.js`
  - **File code:** `src/domain/fulfillment-procurement.js`, `src/domain/fulfillment-pull-through.js`, `frontend/src/domain/fulfillment-procurement.js`, `frontend/src/domain/fulfillment-pull-through.js`
  - **Lệnh kiểm chứng:** `node --test tests/fulfillment-procurement.test.js tests/fulfillment-pull-through.test.js`

- [x] **F2 — Core & Frontend Excel Import/Template cho Danh mục Sản phẩm (159 SP) và Danh sách Mặt hàng trong 1 Đơn nhập mua**
  - **Mô tả:**
    - Bổ sung entity type `PRODUCT` (import hàng loạt danh mục 159 SP) và parser `parseProcurementItemsSheet` + file mẫu `.xlsx` (`Mã SP`, `Tên SP`, `Số lượng`, `Đơn giá`) để nạp trực tiếp danh sách mặt hàng vào 1 Đơn nhập mua ở Bước 1.
  - **File test:** `tests/excel-bulk-import.test.js`, `frontend/src/utils/xlsxRoundTrip.test.js`
  - **File code:** `src/domain/excel-bulk-import.js`, `frontend/src/domain/excel-bulk-import.js`
  - **Lệnh kiểm chứng:** `node --test tests/excel-bulk-import.test.js`

- [x] **F3 — Backend Java 21 & PostgreSQL Schema: `POST /api/products/bulk`, 5 cột mới cho `procurement_batches` & Logic 3 TH bàn giao**
  - **Mô tả:**
    - Cập nhật `ProcurementBatchEntity.java` và `backend/src/main/resources/db/schema-postgresql.sql` thêm 5 cột (`delivery_destination_type`, `destination_location_node_id`, `destination_contact_name`, `destination_contact_phone`, `total_amount`).
    - Cập nhật `ProductsController.java` + `ProductsService.java`: thêm `POST /api/products/bulk` (Leader only, hỗ trợ import 159 SP, upsert/chống trùng SKU).
    - Cập nhật `FulfillmentService.java`:
      - Chấp nhận `items` gắn `productId` trực tiếp (không bắt buộc `allocationId`), kiểm tra `qty > 0`, `unitPrice >= 0`, tự điền `sku`, `productName`, `unit`, `originType`, `requiresInstallation`, tính `lineTotal` & `totalAmount`.
      - Validate 3 TH `deliveryDestinationType` (`DIRECT_TO_SITE` kiểm tra nút lá thuộc dự án; `OTHER_HUB` bắt buộc tên/địa chỉ tập kết; `COMPANY_WAREHOUSE` mặc định `"Kho chính Công ty"`).
      - Cập nhật `getFulfillmentSummary`: không đưa đơn `DIRECT_TO_SITE` vào `hubInventory`.
  - **File test:** `backend/src/test/java/com/yb04/backend/SchemaAndBusinessParityTest.java`
  - **File code:** `backend/src/main/java/com/yb04/backend/entity/ProcurementBatchEntity.java`, `backend/src/main/java/com/yb04/backend/module/products/ProductsController.java`, `backend/src/main/java/com/yb04/backend/module/products/ProductsService.java`, `backend/src/main/java/com/yb04/backend/module/fulfillment/FulfillmentService.java`, `backend/src/main/resources/db/schema-postgresql.sql`
  - **Lệnh kiểm chứng:** `backend\mvnw.cmd -f backend\pom.xml -o test`

- [x] **F4 — Frontend Navigation & Trang `Danh mục Sản phẩm` (159 SP)**
  - **Mô tả:**
    - Xóa `Bảng kê Hàng hóa Dự án` (`allocations`) khỏi `Sidebar.jsx`; thêm `Danh mục Sản phẩm` (`products`) vào `MASTER_NAV` (Leader only).
    - Cập nhật `router.js`, `Topbar.jsx`, `App.jsx`, `backendAdapter.js`, `dataStore.js`: hỗ trợ route `/products`, điều hướng `/projects/:id/allocations` → `/projects/:id/fulfillment`, nối `POST /api/products`, `PATCH /api/products/{id}`, `POST /api/products/bulk`.
    - Tạo trang `frontend/src/pages/ProductsPage.jsx` cho phép tìm kiếm, lọc nhóm, thêm/sửa sản phẩm và Import Excel danh mục 159 SP (kèm xuất file mẫu `.xlsx`).
  - **File test:** `frontend/src/utils/router.test.js`, `frontend/src/pages/MasterDataPages.test.jsx`
  - **File code:** `frontend/src/components/Layout/Sidebar.jsx`, `frontend/src/components/Layout/Topbar.jsx`, `frontend/src/utils/router.js`, `frontend/src/services/backendAdapter.js`, `frontend/src/services/dataStore.js`, `frontend/src/pages/ProductsPage.jsx`, `frontend/src/App.jsx`
  - **Lệnh kiểm chứng:** `npm --prefix frontend test -- src/utils/router.test.js src/pages/MasterDataPages.test.jsx`

- [x] **F5 — Frontend Bước 1 (`Step1ProcurementPanel.jsx`): Đơn nhập mua đa mặt hàng từ 159 SP, Định mức HĐ (Cách B), 3 TH bàn giao & 2 Góc nhìn**
  - **Mô tả:**
    - Đổi tên hiển thị sang **Đơn nhập mua**; thêm nút tùy chọn **"Nạp Định mức SP Hợp đồng (Excel)"** ngay trên đầu Bước 1 (dùng lại `onImportBom`).
    - Thêm **2 Góc nhìn chuyển đổi**:
      1. *Theo Người phụ trách & Đơn nhập mua*: thanh chip thống kê & lọc theo nhân sự (`Tất cả`, từng nhân sự kèm số đơn / SL / tổng tiền); mỗi thẻ đơn hiện đầy đủ badge 3 TH bàn giao, ngày đặt/hẹn giao/thực tế, bảng `Mã SP | Tên SP | ĐVT | SL | Đơn giá | Thành tiền`, tổng tiền đơn, và nút *Sửa đơn*.
      2. *Tổng hợp theo Mặt hàng toàn Dự án*: bảng đối soát từng mã SP (`Mã SP`, `Tên SP`, `Định mức HĐ`, `Tổng đã đặt`, `Thiếu/Đủ`, `Đơn giá`, `Tổng thành tiền`, `Chi tiết ai đang ôm đơn nào`) kèm tìm kiếm & lọc thiếu/đủ.
    - Nâng cấp Modal Tạo / Sửa Đơn nhập mua:
      - Chọn **3 TH Địa điểm bàn giao** (`TH1: Chở thẳng điểm lắp đặt` chọn từ `LocationTreeSelect`, `TH2: Về Kho Công ty`, `TH3: Điểm tập kết khác` nhập địa chỉ + đầu mối).
      - Bảng tích chọn trực tiếp từ toàn bộ **Danh mục Sản phẩm (159 SP)** (tìm nhanh, lọc, nhập SL + Đơn giá, tự tính Thành tiền + Tổng tiền) **hoặc** nút **Import Excel mặt hàng vào Đơn này**.
    - Cả Leader và Nhân viên đều xem được cột Đơn giá & Thành tiền (giữ chặt quyền chỉ Leader/người được giao mới sửa đơn).
    - Cập nhật `DashboardPage.jsx` (gỡ nút dẫn sang tab `allocations` cũ, chuyển sang tab `fulfillment`).
  - **File test:** `frontend/src/tests/step1PurchaseOrders.test.jsx`, `frontend/src/pages/FulfillmentPage.test.jsx`, `frontend/src/pages/DashboardPage.test.jsx`
  - **File code:** `frontend/src/components/Fulfillment/Step1ProcurementPanel.jsx`, `frontend/src/pages/FulfillmentPage.jsx`, `frontend/src/pages/DashboardPage.jsx`, `frontend/src/App.jsx`
  - **Lệnh kiểm chứng:** `npm --prefix frontend test; npm --prefix frontend run build`

- [x] **F6 — Kiểm chứng tổng thể 3 tầng & Cập nhật tài liệu**
  - **Mô tả:** Chạy toàn bộ test 3 tầng (`npm test`, `mvnw.cmd -o test` + `package`, `npm --prefix frontend test` + `build`), đánh dấu `[x]` toàn bộ `PLAN-013`, chuyển `SPEC-013`, `PLAN-013` và `docs/INDEX.md` sang `done`.
  - **Lệnh kiểm chứng:** `npm test; backend\mvnw.cmd -f backend\pom.xml -o test; npm --prefix frontend test; npm --prefix frontend run build`

---

## 3. Nhật ký cập nhật

| Ngày | Nội dung cập nhật | Kết quả kiểm chứng |
| :--- | :--- | :--- |
| 2026-12-17 | Khởi tạo Plan dự kiến từ `SPEC-013` (`status: in-progress`) | Chưa chạy |
| 2026-12-18 | Hoàn thành F1-F6 + fix `columnDefinition` DEFAULT trên `ProcurementBatchEntity` để Hibernate `ddl-auto: update` tự thêm cột an toàn | Core `72/72`, Backend `14/14`, Frontend `38/38` (15 files), Vite build PASS |
