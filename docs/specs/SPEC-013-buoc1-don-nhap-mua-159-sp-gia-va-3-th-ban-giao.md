---
id: SPEC-013
title: "Tái cấu trúc Bước 1 (Đơn nhập mua từ Danh mục 159 SP, Chia nhiều người, Đơn giá/Thành tiền & 3 TH Địa điểm bàn giao)"
status: done
updated_at: 2026-12-18
---

# Đặc Tả Kỹ Thuật: SPEC-013 — Bước 1 Đơn Nhập Mua Đa Mặt Hàng, Đối Soát Định Mức & 3 TH Bàn Giao

## 1. Mục tiêu
- **Gỡ bỏ tab rườm rà `Bảng kê Hàng hóa Dự án`** khỏi Sidebar dự án; thay vào đó đưa **Danh mục Sản phẩm chung** (kho 159 mặt hàng gốc dùng chung toàn công ty) vào khu *Danh mục Nền* và thực hiện toàn bộ việc chọn hàng, chia đơn cho nhiều người mua, quản lý đơn giá/thành tiền và kiểm soát thiếu–đủ ngay trong **Bước 1: Đơn nhập mua**.
- Cho phép **chia việc mua hàng linh hoạt cho nhiều nhân sự** (VD: dự án cần 100 mặt hàng hoặc 100 chiếc trong danh mục 159 SP → Leader ôm 80, Ông A ôm 10, Ông B ôm 10) qua các **Đơn nhập mua** (mỗi đơn chứa 1 hoặc nhiều mặt hàng khác nhau) kèm **2 góc nhìn đối soát tức thì**: theo *Người phụ trách & Đơn* và theo *Tổng hợp từng Mặt hàng toàn dự án*.
- Hỗ trợ tùy chọn nạp **Định mức Hợp đồng của dự án** (Cách B) ngay tại Bước 1 để tự động đối soát thiếu/đủ, đồng thời quản lý chặt **Đơn giá – Số lượng – Thành tiền** (cả Leader và Nhân viên đều xem được giá) và **3 Trường hợp Địa điểm NCC bàn giao** (`TH1` chở thẳng điểm lắp đặt — dừng ở Bước 1; `TH2` chở về Kho công ty; `TH3` chở đến Điểm tập kết khác).

---

## 2. Danh sách chức năng chính

- **`F1` — Quản lý Danh mục Sản phẩm chung (159 SP) & Gỡ bỏ mục `Bảng kê Hàng hóa Dự án`:**
  - Xóa `Bảng kê Hàng hóa Dự án` (`allocations`) khỏi Sidebar dự án; nếu truy cập URL cũ `/projects/:id/allocations` thì tự điều hướng sang `/projects/:id/fulfillment`.
  - Bật lại mục **`Danh mục Sản phẩm`** (`products`, URL `/products`) trong nhóm *Danh mục Nền (Tạo trước)* (chỉ Leader quản trị: xem, tìm kiếm, thêm, sửa, **Import Excel `.xlsx`/`.csv` hàng loạt** + tải file Excel mẫu).
  - Bổ sung API Backend `POST /api/products/bulk` (Leader only) để import danh mục 159 sản phẩm trong 1 request.

- **`F2` — Mô hình "Đơn nhập mua" chi tiết từng mặt hàng (`Mã SP`, `SL`, `Đơn giá`, `Thành tiền`) & 3 TH Địa điểm bàn giao:**
  - Đổi tên hiển thị *"Lô nhập mua"* → **"Đơn nhập mua"** trên toàn bộ giao diện Bước 1.
  - Mỗi dòng hàng trong `ProcurementBatchEntity.items` lưu chuẩn:
    - `productId`, `sku`, `productName`, `unit`, `allocationId` (nullable), `qty` (> 0), `unitPrice` (>= 0), `lineTotal` (`qty * unitPrice`), `originType` (`IMPORTED` | `DOMESTIC_VN`), `requiresInstallation` (boolean).
  - Thêm cột `total_amount` (`NUMERIC(18,2)`) lưu tổng thành tiền cả đơn (`sum(lineTotal)`).
  - Thêm 3 trường quản lý **Địa điểm NCC bàn giao** vào `procurement_batches`:
    - `delivery_destination_type`: enum bắt buộc gồm 3 giá trị:
      - `DIRECT_TO_SITE` (**TH1**): NCC chở thẳng đến điểm lắp đặt của dự án (bắt buộc chọn `destination_location_node_id` là nút lá hợp lệ trong Cây địa điểm của dự án). **Phạm vi SPEC-013: TH1 dừng ở Bước 1** (hiển thị rõ điểm trường nhận hàng, chưa tự động sinh phiếu Bước 2 và **không** xuất hiện trong khung "Chờ phân phát từ điểm tập kết" ở Bước 2).
      - `COMPANY_WAREHOUSE` (**TH2**): NCC chở về Kho / Trụ sở chính Công ty (mặc định nhãn `"Kho chính Công ty"`, cho phép ghi chú thêm địa chỉ/người nhận). Khi chốt `Đã nhập hàng`, tự đẩy vào danh sách *Hàng chờ phân phát* ở Bước 2.
      - `OTHER_HUB` (**TH3**): NCC chở đến 1 địa điểm tập kết khác (bắt buộc nhập `hub_location_note` tên/địa chỉ điểm tập kết + tùy chọn `destination_contact_name`, `destination_contact_phone`). Khi chốt `Đã nhập hàng`, tự đẩy vào danh sách *Hàng chờ phân phát* ở Bước 2.
    - `destination_location_node_id` (`VARCHAR(64)`, nullable, FK → `location_nodes(id)` khi là `DIRECT_TO_SITE`).
    - `destination_contact_name` (`VARCHAR(255)`), `destination_contact_phone` (`VARCHAR(64)`).

- **`F3` — Tích chọn từ 159 SP hoặc Import Excel mặt hàng ngay khi tạo/sửa Đơn nhập mua:**
  - Modal tạo/sửa **Đơn nhập mua** hiển thị trực tiếp danh sách toàn bộ **Danh mục Sản phẩm** (tìm nhanh theo Mã SP / Tên SP, lọc theo *Tất cả / Chưa mua đủ theo Định mức / Nhập khẩu / SX VN*).
  - Tích chọn từng mặt hàng → nhập **`Số lượng`** + **`Đơn giá`** (tự gợi ý từ `unitPriceVat` của sản phẩm, cho sửa theo giá NCC thực tế) → tự động tính `Thành tiền` từng dòng và `Tổng tiền Đơn`.
  - Hỗ trợ nút **Import Excel vào Đơn này** (file `.xlsx`/`.csv` gồm cột `Mã SP (SKU)`, `Số lượng`, `Đơn giá` + nút tải file mẫu `.xlsx`) để nạp nhanh hàng chục mặt hàng vào 1 Đơn nhập mua chỉ bằng 1 lần tải file.
  - Hỗ trợ **Chỉnh sửa mặt hàng / Đơn giá / Số lượng / Nơi bàn giao** trên Đơn nhập mua khi đơn chưa hoàn tất (hoặc do Leader sửa).

- **`F4` — Tùy chọn Nạp Định mức SP Hợp đồng (Cách B) ngay tại Bước 1:**
  - Trên thanh công cụ Bước 1, Leader có nút **"Định mức SP Hợp đồng (Tùy chọn)"** cho phép Import file Excel danh sách hàng trúng thầu (VD: 100 SP của dự án, dùng lại API `POST /api/projects/{id}/allocations/import`) hoặc xem/xóa định mức.
  - **Không bắt buộc nạp định mức** mới được tạo Đơn nhập mua: nếu chưa nạp, vẫn tích chọn trực tiếp từ 159 SP như bình thường; nếu đã nạp, hệ thống tự đối chiếu từng mã SP giữa `Định mức cần mua` và `Tổng SL đã giao mua`.

- **`F5` — 2 Góc nhìn Quản trị tại Bước 1 (Theo Người phụ trách & Tổng hợp theo Mặt hàng):**
  - **Tab/Góc nhìn 1 — Theo Người phụ trách & Đơn nhập mua (mặc định):**
    - Thanh chip lọc nhanh theo từng nhân sự: `Tất cả`, `[Tên nhân sự]: X đơn · Y mặt hàng · Tổng Z đ`.
    - Mỗi thẻ Đơn nhập mua hiện rõ: Mã đơn, Tên đơn, Người phụ trách (Leader đổi trực tiếp inline), NCC & SĐT, **Badge Địa điểm bàn giao (TH1 / TH2 / TH3)**, Thời gian (`Ngày đặt`, `Ngày NCC hẹn giao`, `Ngày bàn giao thực tế`), **Tổng tiền đơn**, bảng chi tiết mặt hàng (`Mã SP | Tên SP | ĐVT | SL | Đơn giá | Thành tiền`) và Chứng từ (`HĐ vào`, `CO-CQ / GTCNXX`).
  - **Tab/Góc nhìn 2 — Tổng hợp theo Mặt hàng toàn Dự án:**
    - Hàm pure domain `summarizeProjectProcurementByProduct(procurements, products, allocations, users)` cộng gộp mọi Đơn nhập mua theo `productId / sku`:
      - `sku`, `productName`, `unit`, `requiredQty` (từ định mức HĐ nếu có, ngược lại `null`), `orderedQty` (tổng SL đã chia mua), `receivedQty` (tổng SL đã bàn giao), `shortageQty` (`Math.max(0, requiredQty - orderedQty)` khi có định mức), `minUnitPrice`, `maxUnitPrice`, `avgUnitPrice`, `totalAmount`, `assignments` (mảng chi tiết `[{ batchId, batchCode, assigneeId, assigneeName, supplierId, qty, unitPrice, lineTotal, status, destinationType }]`).
    - Có ô tìm kiếm theo Mã/Tên SP và bộ lọc nhanh: `Tất cả`, `Còn thiếu chưa mua đủ`, `Đã giao đủ định mức`.
  - **Phân quyền xem Đơn giá & Thành tiền:** Cả **Leader** và **Nhân viên** trong dự án đều **xem được đầy đủ cột Đơn giá & Thành tiền** trên mọi đơn và bảng tổng hợp; Nhân viên chỉ được chỉnh sửa trạng thái/tải chứng từ trên đúng đơn được giao cho mình (`assigneeId === actor.id`).

---

## 3. Hợp đồng Input / Output

### 3.1. Backend REST API (Java 21 + Spring Boot 3)
- `POST /api/products/bulk` *(Mới — Leader only)*
  - **Input:** `{ rows: [{ sku, name, unit, category?, unitPriceVat?, originType?, defaultRequiresInstallation?, brand?, origin?, note? }] }`
  - **Output (`ApiResponse`):** `{ success: true, data: ProductEntity[] }` (upsert hoặc thêm mới danh sách SP; chặn trùng SKU nội bộ trong cùng lô import).
- `POST /api/projects/{projectId}/procurements` & `PATCH /api/projects/{projectId}/procurements/{batchId}` *(Mở rộng)*
  - **Input bổ sung:**
    ```json
    {
      "code": "NM-YB04-01",
      "batchName": "Đơn Điện máy - Samsung",
      "assigneeId": "user-3",
      "assigneeRole": "NGUOI_MUA_HANG",
      "supplierId": "par-sup-1",
      "orderedAt": "2026-12-17",
      "supplierPromisedAt": "2026-12-22",
      "receivedAt": null,
      "deliveryDestinationType": "DIRECT_TO_SITE | COMPANY_WAREHOUSE | OTHER_HUB",
      "destinationLocationNodeId": "loc-fac-th-vh-a",
      "hubLocationNote": "Kho chính Công ty / Kho xã Yên Bài",
      "destinationContactName": "Cô Nguyễn Thị Hoa",
      "destinationContactPhone": "0384501622",
      "items": [
        {
          "productId": "prod-tv-65",
          "allocationId": "alloc-yb-01",
          "qty": 37,
          "unitPrice": 14500000
        }
      ]
    }
    ```
  - **Output (`ApiResponse`):** `ProcurementBatchEntity` với `items` đã tự điền đầy đủ `sku`, `productName`, `unit`, `originType`, `requiresInstallation`, `lineTotal = qty * unitPrice` và `totalAmount = sum(lineTotal)`.
- `GET /api/projects/{projectId}/fulfillment/workspace` *(Giữ nguyên 1-call, tự động trả kèm các trường mới trên `procurements` và danh sách `products`)*.

### 3.2. SQL Schema (`procurement_batches` — PostgreSQL 16)
Bổ sung 5 cột (có giá trị mặc định an toàn để tương thích ngược dữ liệu cũ):
- `delivery_destination_type VARCHAR(32) NOT NULL DEFAULT 'OTHER_HUB' CHECK (delivery_destination_type IN ('DIRECT_TO_SITE', 'COMPANY_WAREHOUSE', 'OTHER_HUB'))`
- `destination_location_node_id VARCHAR(64) REFERENCES location_nodes (id) ON DELETE SET NULL`
- `destination_contact_name VARCHAR(255) NOT NULL DEFAULT ''`
- `destination_contact_phone VARCHAR(64) NOT NULL DEFAULT ''`
- `total_amount NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0)`

### 3.3. Lỗi / Mã trạng thái
- `400 INVALID_INPUT`: `qty <= 0`, `unitPrice < 0`, `deliveryDestinationType` ngoài 3 enum, thiếu `destinationLocationNodeId` khi chọn `DIRECT_TO_SITE`, thiếu `hubLocationNote` khi chọn `OTHER_HUB`, thiếu `productId` và `allocationId` trên dòng hàng, hoặc `orderedAt > supplierPromisedAt`.
- `404 ENTITY_NOT_FOUND`: `productId` hoặc `destinationLocationNodeId` không tồn tại.
- `409 DUPLICATE_CODE`: trùng mã Đơn nhập mua trong dự án hoặc trùng SKU khi tạo mới sản phẩm.
- `403 FORBIDDEN`: Nhân viên (STAFF) tạo đơn mới, sửa danh mục sản phẩm, hoặc sửa đơn không giao cho mình.

---

## 4. Ràng buộc & Edge Cases
- **Input validation chặt:** Mọi hàm public kiểm tra `null`, `undefined`, chuỗi rỗng/khoảng trắng, mảng rỗng, số âm (`qty <= 0`, `unitPrice < 0`, `NaN`, `Infinity`).
- **Tương thích ngược dữ liệu cũ:** Các đơn cũ trong PostgreSQL chưa có `deliveryDestinationType` mặc định quy về `OTHER_HUB`; các dòng `items` cũ chưa có `unitPrice` mặc định `0` (`lineTotal = 0`), chưa có `productId` tự suy ra từ `allocationId`.
- **TH1 dừng ở Bước 1:** `getReadyToDistributeBatches` (cả Core Domain, Frontend và Backend `/fulfillment/summary`) **chỉ** đưa các đơn `status === 'received'` có `deliveryDestinationType !== 'DIRECT_TO_SITE'` vào khung "Hàng đang ở Kho / Điểm tập kết chờ phân phát" ở Bước 2.
- **Định mức tùy chọn (Cách B):** Dự án chưa nạp định mức (`allocations = []`) vẫn tạo Đơn nhập mua bình thường từ danh mục 159 SP; cột `Định mức HĐ` hiển thị `—` và không báo lỗi thiếu.
- **Chia cùng 1 mặt hàng cho nhiều người (VD: 80 + 10 + 10):** Nếu 2 đơn khác nhau mua cùng `productId` với đơn giá khác nhau (VD 14tr và 14,5tr), bảng tổng hợp tự tính `totalAmount = sum(lineTotal)` chính xác từng dòng và tính đúng `avgUnitPrice = Math.round(totalAmount / orderedQty)` (không chia cho 0).
- **Tránh trùng mã đơn khi nhiều người tạo:** Mã đơn tự sinh kiểm tra tránh trùng mã hiện có trong dự án.

---

## 5. Tiêu chí hoàn thành (DoD)
- [x] Core Domain (`npm test`): tất cả unit test cũ + mới cho `F2`, `F3`, `F5` PASS 100%.
- [x] Backend Java 21 (`mvnw.cmd -o test` & `package`): tất cả integration test cũ + mới cho `POST /api/products/bulk`, `ProcurementBatch` 3 TH bàn giao, tính `lineTotal`/`totalAmount`, và lọc TH1 khỏi Hub summary PASS 100%.
- [x] Frontend (`npm --prefix frontend test` & `build`): toàn bộ test cũ + mới PASS 100%, gỡ hẳn tab `Bảng kê Hàng hóa Dự án`, bật `Danh mục Sản phẩm`, hoàn thiện Bước 1 (2 góc nhìn, tích chọn 159 SP, Import Excel, 3 TH bàn giao, giá hiển thị cho cả Leader & Nhân viên).
- [x] Cập nhật `docs/plans/PLAN-013-...md` và `docs/INDEX.md` sang trạng thái `done`.
